// The update prepared beside the installed app (as VS Code does): a release carries the app folder zipped and a small
// manifest about it; the app downloads and unpacks it next to its own folder while it runs, and a restart only swaps
// the two folders. The installer stays as the way back when any step fails.

/** What a release says about its zipped app folder; checked before anything is downloaded. */
export interface StagedManifest {
  version: string;
  /** The zip's file name, in the same release. */
  file: string;
  size: number;
  /** SHA-512 of the zip in base64, as latest.yml writes it. */
  sha512: string;
  /** Entries in the zip, for the progress of unpacking. */
  files: number;
}

export const stagedManifestName = "deskswitch-update.json";

const isCount = (value: unknown, max: number): value is number => typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= max;

export function stagedManifest(value: unknown): StagedManifest | null {
  if (!value || typeof value !== "object") return null;
  const item = value as Record<string, unknown>;
  if (typeof item.version !== "string" || !/^\d{1,4}\.\d{1,4}\.\d{1,6}$/.test(item.version)) return null;
  if (typeof item.file !== "string" || !/^[\w.-]{1,128}\.zip$/.test(item.file)) return null;
  if (!isCount(item.size, 1024 ** 3) || !isCount(item.files, 100_000)) return null;
  if (typeof item.sha512 !== "string" || !/^[A-Za-z0-9+/]{86}==$/.test(item.sha512)) return null;
  return { version: item.version, file: item.file, size: item.size, sha512: item.sha512, files: item.files };
}

/** True when `candidate` is a later version than `current` (major.minor.patch). */
export function newerVersion(candidate: string, current: string) {
  const [a, b] = [candidate, current].map((version) => version.split(".").map(Number));
  for (let index = 0; index < 3; index++) {
    const x = a![index] ?? 0,
      y = b![index] ?? 0;
    if (x !== y) return x > y;
  }
  return false;
}

/** Folders beside the installed one: the next version is unpacked in `next`; the replaced one waits in `old`. */
export function stagedFolders(installDir: string) {
  const base = installDir.replace(/[\\/]+$/, "");
  return { next: `${base}.next`, old: `${base}.old` };
}
