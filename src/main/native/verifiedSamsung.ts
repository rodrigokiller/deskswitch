import { execFileSync } from "node:child_process";
import { topology } from "./topology";

// The physical tests covered one serial on the desktop DisplayPort path.
export function isVerifiedSamsung(id: string): boolean {
  const instance = /^\\\\\?\\(DISPLAY#SAM7173#[^#]+)#\{[\da-f-]+\}$/i.exec(id)?.[1];
  if (!instance) return false;
  const target = topology().find((item) => item.id === id && item.pathKnown);
  if (target?.connector !== 10 || target.name !== "LS27A600U") return false;
  const query = `$ErrorActionPreference='Stop'
    Get-CimInstance -Namespace root/wmi -ClassName WmiMonitorID -OperationTimeoutSec 3 | Where-Object {
      $_.Active -and (-join ($_.SerialNumberID | Where-Object {$_} | ForEach-Object {[char]$_})) -ceq 'HNMX200072'
    } | ForEach-Object { $_.InstanceName -replace '_[0-9]+$','' }`;
  try {
    const active = execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", query], { encoding: "utf8", timeout: 5000, windowsHide: true });
    return active.trim().toUpperCase() === instance.replaceAll("#", "\\").toUpperCase();
  } catch {
    return false;
  }
}
