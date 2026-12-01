// Builds the lock screen service (service/DeskSwitchLockService.cs) into build/service/, from where the installer
// carries it as a resource. It uses the C# compiler that ships with Windows (.NET Framework 4), so nothing is installed.
//
//   node scripts/service.mjs          builds
//   node scripts/service.mjs --test   builds, then runs the dry check below
//
// The dry check starts the built program as an ordinary user in its --dry mode: the same pipe and the same checks on
// each record, played nowhere. It injects no key and no click, installs nothing and needs no rights. The app's own
// encoder (src/shared/lockService.ts) writes the records, so both sides of the pipe are tested against each other.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

const root = join(import.meta.dirname, "..");
const source = join(root, "service", "DeskSwitchLockService.cs");
const out = join(root, "build", "service");
const exe = join(out, "DeskSwitchLockService.exe");
const csc = join(process.env.WINDIR ?? "C:\\Windows", "Microsoft.NET", "Framework64", "v4.0.30319", "csc.exe");

if (!existsSync(csc)) {
  console.error(`erro: o compilador C# do Windows não está em ${csc}.`);
  process.exit(1);
}
mkdirSync(out, { recursive: true });
execFileSync(csc, ["/nologo", "/target:winexe", "/platform:x64", "/optimize+", "/warn:4", "/warnaserror+", `/out:${exe}`, "/r:System.ServiceProcess.dll", "/r:System.Core.dll", source], {
  stdio: "inherit",
});
console.log(`service: ${exe}`);

if (process.argv.includes("--test")) {
  const { lockProtocol, lockRecord } = await import("../src/shared/lockService.ts");
  const folder = mkdtempSync(join(tmpdir(), "deskswitch-lock-"));
  const name = `DeskSwitchLockDry.${process.pid}`;
  const output = join(folder, "records.txt");
  const child = spawn(exe, ["--dry", name, output], { stdio: "ignore", windowsHide: true });
  const exited = new Promise((resolve) => child.once("exit", resolve));
  try {
    const socket = await new Promise((resolve, reject) => {
      const started = Date.now();
      const attempt = () => {
        const link = connect(`\\\\.\\pipe\\${name}`);
        link.once("connect", () => resolve(link));
        link.once("error", (error) => (Date.now() - started > 8000 ? reject(error) : setTimeout(attempt, 150)));
      };
      attempt();
    });
    const hello = await new Promise((resolve, reject) => {
      socket.once("data", resolve);
      socket.once("error", reject);
    });
    assert.deepEqual([...hello], [0x44, 0x53, lockProtocol, 0]);
    const a = { vk: 0x41, scan: 0x1e, extended: false };
    for (const event of [
      { k: "move", nx: 0, ny: 65535 },
      { k: "button", button: "left", down: true },
      { k: "button", button: "x2", down: false },
      { k: "wheel", delta: -120, horizontal: false },
      { k: "wheel", delta: 240, horizontal: true },
      { k: "key", key: a, down: true },
      { k: "key", key: { vk: 0x27, scan: 0x4d, extended: true }, down: false },
    ])
      socket.write(lockRecord(event));
    // A record out of shape ends the conversation: the ones after it are never read.
    socket.write(Uint8Array.from([9, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]));
    socket.write(lockRecord({ k: "key", key: a, down: false }));
    socket.end();
    assert.equal(await exited, 0);
    assert.deepEqual(readFileSync(output, "utf8").trim().split(/\r?\n/), [
      "move 0 65535",
      "button 0 down",
      "button 4 up",
      "wheel -120 vertical",
      "wheel 240 horizontal",
      "key 65 30 down",
      "key 39 77 extended up",
      "refused",
    ]);
    console.log("service: pipe, handshake and record checks OK (dry, nothing injected)");
  } finally {
    child.kill();
    rmSync(folder, { recursive: true, force: true });
  }
}
