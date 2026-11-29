import { spawnSync } from "node:child_process";
import { openSync, closeSync, mkdirSync, writeSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const directory = join(root, "validation", "ddc");
mkdirSync(directory, { recursive: true });
const path = join(directory, `${new Date().toISOString().replaceAll(":", "-")}-${process.pid}.jsonl`);
const fd = openSync(path, "wx");
console.log(`Registro local: ${path}`);
try {
  const round = ["--execute-round", "--observe-round", "--identify-only", "--control-hdmi-to-dp", "--observe-input"].includes(process.argv[2]);
  const result = spawnSync(process.execPath, ["--import", "tsx", round ? "scripts/ddc/round.ts" : "scripts/ddc/investigate.ts", ...process.argv.slice(2)], {
    cwd: root,
    timeout: round ? 250000 : 45000,
    windowsHide: true,
    stdio: ["ignore", fd, "inherit"],
  });
  if (result.status !== 0) {
    writeSync(fd, JSON.stringify({ utc: new Date().toISOString(), event: "supervisor-stop", status: result.status, signal: result.signal, error: result.error?.message }) + "\n");
    process.exitCode = 1;
  }
} finally {
  closeSync(fd);
}
