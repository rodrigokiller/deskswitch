// The update prepared beside the installed app (src/main/stagedUpdate.ts): the app folder zipped with Windows' own tar,
// and the manifest that tells the app its size, SHA-512 and number of entries. Used by the release and by its test.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";

const tar = join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe");
export const stagedManifestName = "deskswitch-update.json";

/** Zips `folder` into `outDir` for `version` and writes the manifest beside it. Returns both paths. */
export async function packageStaged(folder, outDir, version) {
  const name = `DeskSwitch-${version}-win.zip`;
  const zip = join(outDir, name);
  await rm(zip, { force: true });
  execFileSync(tar, ["-a", "-c", "-f", zip, "-C", folder, "."], { windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
  const files = execFileSync(tar, ["-tf", zip], { windowsHide: true, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
    .split(/\r?\n/)
    .filter(Boolean).length;
  const hash = createHash("sha512");
  for await (const chunk of createReadStream(zip)) hash.update(chunk);
  const manifest = { version, file: name, size: (await stat(zip)).size, sha512: hash.digest("base64"), files };
  const manifestFile = join(outDir, stagedManifestName);
  await writeFile(manifestFile, JSON.stringify(manifest, null, 2));
  return { zip, manifest: manifestFile, data: manifest };
}
