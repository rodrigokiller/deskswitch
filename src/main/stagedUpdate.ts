import { net } from "electron";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createWriteStream, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import { once } from "node:events";
import { basename, dirname, join } from "node:path";
import { stagedFolders, stagedManifest, type StagedManifest } from "../shared/stagedUpdate";

const tar = join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe");
const powershell = join(process.env.SystemRoot ?? "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");

export type StagedPhase = "download" | "prepare";

// The next version prepared beside the installed app. prepare() downloads the release's zipped app folder, checks its
// size and SHA-512, and unpacks it into `<install>.next`; swap() starts a small PowerShell script that waits for this
// app to end, renames the folders, carries over what the installer left (the uninstaller), shows the new version in
// Windows' app list and, when asked, opens the app again. Nothing here runs in a development build.
export class StagedUpdate {
  private readonly folders: { next: string; old: string };
  private readonly exe: string;
  private prepared: StagedManifest | null = null;
  private abort: AbortController | null = null;

  constructor(
    private readonly installDir: string,
    private readonly cacheDir: string,
  ) {
    this.folders = stagedFolders(installDir);
    this.exe = basename(process.execPath);
  }

  /** Whether this Windows can unpack a zip and run the swap. */
  static usable() {
    return process.platform === "win32" && existsSync(tar) && existsSync(powershell);
  }

  ready() {
    return this.prepared;
  }

  /** At start, nothing is prepared yet: folders left by a swap that was cut short go away. Never the install folder. */
  async tidy() {
    for (const folder of [this.folders.old, this.folders.next]) await rm(folder, { recursive: true, force: true, maxRetries: 3 }).catch(() => {});
  }

  /** Downloads and unpacks the version the manifest at `manifestUrl` describes. Throws when any step fails. */
  async prepare(manifestUrl: string, progress: (phase: StagedPhase, percent: number) => void) {
    this.cancel();
    const abort = new AbortController();
    this.abort = abort;
    this.prepared = null;
    const response = await net.fetch(manifestUrl, { signal: abort.signal, cache: "no-store" });
    if (!response.ok) throw new Error(`Staged manifest: HTTP ${response.status}`);
    const manifest = stagedManifest(await response.json());
    if (!manifest) throw new Error("Staged manifest: not in shape");
    await mkdir(this.cacheDir, { recursive: true });
    const zip = join(this.cacheDir, manifest.file);
    await this.download(new URL(manifest.file, manifestUrl).href, zip, manifest, abort.signal, (percent) => progress("download", percent));
    await rm(this.folders.next, { recursive: true, force: true, maxRetries: 3 });
    await mkdir(this.folders.next, { recursive: true });
    await this.unpack(zip, manifest.files, abort.signal, (percent) => progress("prepare", percent));
    if (!existsSync(join(this.folders.next, this.exe))) throw new Error("Staged package: no app inside");
    await rm(zip, { force: true });
    if (abort.signal.aborted) throw new Error("Staged update cancelled");
    this.prepared = manifest;
    return manifest;
  }

  /** Starts the swap and returns at once; the caller quits the app. False when nothing was prepared or it did not start.
   * Synchronous, so it also runs while the app is quitting. */
  swap(relaunch: boolean) {
    if (!this.prepared) return false;
    try {
      mkdirSync(this.cacheDir, { recursive: true });
      const script = join(this.cacheDir, "swap.ps1");
      writeFileSync(script, swapScript, "utf8");
      const args = ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden", "-File", script];
      args.push("-AppPid", String(process.pid), "-Dir", this.installDir, "-Next", this.folders.next, "-Old", this.folders.old, "-Exe", this.exe);
      args.push("-Version", this.prepared.version, "-Start", relaunch ? "1" : "0", "-Log", join(this.cacheDir, "swap.log"), "-Launch", "1");
      // Started outside the app folder, which it is about to rename. A detached PowerShell has no console and does not
      // run; an attached one ends with the app, so this first run starts an independent copy of the script and leaves,
      // about half a second later, before the app quits.
      const launcher = spawnSync(powershell, args, { cwd: dirname(this.cacheDir), stdio: "ignore", windowsHide: true, timeout: 10_000 });
      if (launcher.status !== 0) throw launcher.error ?? new Error(`Staged update swap: launcher exited with ${launcher.status}`);
      console.log(`Staged update: swap started to ${this.prepared.version}`);
      this.prepared = null;
      return true;
    } catch (error) {
      console.error("Staged update swap:", error);
      return false;
    }
  }

  cancel() {
    this.abort?.abort();
    this.abort = null;
  }

  private async download(url: string, file: string, manifest: StagedManifest, signal: AbortSignal, progress: (percent: number) => void) {
    const response = await net.fetch(url, { signal, cache: "no-store" });
    if (!response.ok || !response.body) throw new Error(`Staged package: HTTP ${response.status}`);
    const hash = createHash("sha512");
    const out = createWriteStream(file);
    let received = 0;
    let shown = -1;
    try {
      for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
        received += chunk.length;
        if (received > manifest.size) throw new Error("Staged package: larger than the manifest says");
        hash.update(chunk);
        if (!out.write(chunk)) await once(out, "drain");
        const percent = Math.floor((received / manifest.size) * 100);
        if (percent !== shown) progress((shown = percent));
      }
    } finally {
      await new Promise<void>((resolve) => out.end(resolve));
    }
    if (received !== manifest.size || hash.digest("base64") !== manifest.sha512) {
      await rm(file, { force: true });
      throw new Error("Staged package: size or checksum does not match");
    }
  }

  // Windows' own tar unpacks zips; with -v it names each entry, which gives the progress.
  private unpack(zip: string, files: number, signal: AbortSignal, progress: (percent: number) => void) {
    return new Promise<void>((resolve, reject) => {
      const child = spawn(tar, ["-xvf", zip, "-C", this.folders.next], { windowsHide: true, signal });
      let seen = 0;
      let shown = -1;
      let rest = "";
      const count = (chunk: Buffer) => {
        const lines = (rest + chunk.toString("utf8")).split(/\r?\n/);
        rest = lines.pop() ?? "";
        seen += lines.filter(Boolean).length;
        const percent = Math.min(100, Math.floor((seen / files) * 100));
        if (percent !== shown) progress((shown = percent));
      };
      child.stderr.on("data", count);
      child.stdout.on("data", count);
      child.once("error", reject);
      child.once("exit", (code) => (code === 0 ? resolve() : reject(new Error(`Staged package: tar exited with ${code}`))));
    });
  }
}

// Waits for every DeskSwitch process from the install folder to end, then swaps the folders. When the installed folder
// cannot be moved (something holds a file in it), nothing changes and the old version opens again; when the new one
// cannot take its place, the old folder goes back. Files the installer put in the old folder that the package does not
// carry (the uninstaller) are copied over, and the version in Windows' app list follows.
const swapScript = String.raw`param([int]$AppPid, [string]$Dir, [string]$Next, [string]$Old, [string]$Exe, [string]$Version, [int]$Start, [string]$Log, [int]$Launch)
# Started by the app, this first run would end with it: it starts the real one on its own and leaves.
if ($Launch -eq 1) {
  $quoted = { param($Value) '"' + $Value + '"' }
  $list = '-NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File ' + (& $quoted $PSCommandPath) + ' -AppPid ' + $AppPid + ' -Dir ' + (& $quoted $Dir) + ' -Next ' + (& $quoted $Next) + ' -Old ' + (& $quoted $Old) + ' -Exe ' + (& $quoted $Exe) + ' -Version ' + $Version + ' -Start ' + $Start + ' -Log ' + (& $quoted $Log) + ' -Launch 0'
  Start-Process -FilePath (Join-Path $PSHOME 'powershell.exe') -ArgumentList $list -WindowStyle Hidden
  exit 0
}
$ErrorActionPreference = 'Stop'
function Note([string]$Text) { try { Add-Content -LiteralPath $Log -Value ((Get-Date).ToString('o') + ' ' + $Text) } catch {} }
function Open([string]$Folder) { if ($Start -eq 1) { Start-Process -FilePath (Join-Path $Folder $Exe) -ArgumentList '--updated' -WorkingDirectory $Folder } }
Note "swap to $Version"
try { Wait-Process -Id $AppPid -Timeout 30 -ErrorAction SilentlyContinue } catch {}
$prefix = $Dir.TrimEnd('') + ''
for ($i = 0; $i -lt 60; $i++) {
  $left = @(Get-CimInstance Win32_Process -Filter ("Name='" + $Exe + "'") | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith($prefix, [StringComparison]::OrdinalIgnoreCase) })
  if ($left.Count -eq 0) { break }
  Start-Sleep -Milliseconds 250
}
Note "app closed"
if (Test-Path -LiteralPath $Old) { Remove-Item -LiteralPath $Old -Recurse -Force -ErrorAction SilentlyContinue }
$moved = $false
for ($i = 0; $i -lt 40 -and -not $moved; $i++) {
  try { Move-Item -LiteralPath $Dir -Destination $Old; $moved = $true } catch { Start-Sleep -Milliseconds 250 }
}
if (-not $moved) { Note "could not move the installed folder; keeping it"; Open $Dir; exit 1 }
try { Move-Item -LiteralPath $Next -Destination $Dir } catch {
  Note "could not move the new folder: $_"
  try { Move-Item -LiteralPath $Old -Destination $Dir } catch { Note "could not move the old folder back: $_" }
  Open $Dir
  exit 1
}
Note "folders swapped"
try {
  Get-ChildItem -LiteralPath $Old -Recurse -File | ForEach-Object {
    $target = Join-Path $Dir $_.FullName.Substring($Old.Length).TrimStart('\')
    if (-not (Test-Path -LiteralPath $target)) {
      New-Item -ItemType Directory -Force -Path (Split-Path $target) | Out-Null
      Copy-Item -LiteralPath $_.FullName -Destination $target
    }
  }
} catch { Note "could not copy every installer file: $_" }
Note "installer files carried over"
try {
  Get-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*' -ErrorAction SilentlyContinue | Where-Object { $_.InstallLocation -and ($_.InstallLocation.TrimEnd('\') -ieq $Dir.TrimEnd('\')) } | ForEach-Object { Set-ItemProperty -LiteralPath $_.PSPath -Name DisplayVersion -Value $Version }
} catch { Note "could not update the app list: $_" }
Note "app list updated"
Open $Dir
Remove-Item -LiteralPath $Old -Recurse -Force -ErrorAction SilentlyContinue
Note "updated to $Version"
`;
