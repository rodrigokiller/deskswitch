// Sobre: what this copy of the app is and the system it runs on, as the main process reads it.

export interface AboutInfo {
  version: string;
  /** The installed app; false for a development build. */
  installed: boolean;
  electron: string;
  chrome: string;
  node: string;
  /** Windows' own version number, such as "10.0.26200". */
  windows: string;
  arch: string;
  /** Where this copy keeps its settings. */
  data: string;
}

/** The pages Sobre opens in the browser; the addresses stay in the main process. */
export type AboutLink = "site" | "code" | "license";
export const aboutLinks = ["site", "code", "license"] as const satisfies readonly AboutLink[];

/** Windows as people name it: Windows 11 reports itself as 10.0 with a build from 22000 on. */
export function windowsName(release: string) {
  const [major, minor, build] = release.split(".").map(Number);
  if (major !== 10 || minor !== 0 || !Number.isInteger(build) || !build) return `Windows ${release}`;
  return `Windows ${build >= 22000 ? 11 : 10} · build ${build}`;
}

/** The facts as plain lines to paste in a message. The settings folder stays out: it carries the Windows user name. */
export function aboutText(info: AboutInfo, computer: string) {
  return [
    `DeskSwitch ${info.version}${info.installed ? "" : " (dev)"}`,
    `${windowsName(info.windows)} · ${info.arch}`,
    `Electron ${info.electron} · Chromium ${info.chrome} · Node ${info.node}`,
    ...(computer ? [`Computer: ${computer}`] : []),
  ].join("\n");
}

/** What the main process knows now, for the diagnostic copied from Sobre. Names, numbers and states only: no network
 * addresses, keys, serial numbers or folders. */
export interface DiagnosticFacts {
  monitors: {
    model: string;
    alias: string | null;
    connector: number;
    /** The input this computer last confirmed. */
    input: number | null;
    ports: number[];
    /** The owner declared its inputs. */
    own: boolean;
    computers: { input: number; computer: string }[];
    mappingIssue: boolean;
    stale: boolean;
    hdr: boolean;
  }[];
  sync: { enabled: boolean; peers: { name: string; online: boolean; version: string | null; input: boolean; clipboard: boolean }[] };
  input: { mode: string; follow: boolean; neighbors: { name: string; side: string }[]; state: string; problem: string | null; rivals: string[]; portals: string[] };
  lock: { available: boolean; state: string; version: string | null; problem: string | null; code: number | null };
  clipboard: { mode: string; problem: string | null };
  usb: { following: string | null; present: boolean | null; deskhop: boolean; devices: { name: string; key: string }[] };
}

/** The diagnostic's own lines, in English like the rest of what goes to whoever helps: one block per part of the app. */
export function diagnosticLines(facts: DiagnosticFacts): string[] {
  const list = (items: readonly string[]) => (items.length ? items.join(", ") : "none");
  const { sync, input, lock, clipboard, usb } = facts;
  return [
    `Monitors: ${facts.monitors.length}`,
    ...facts.monitors.map((monitor) =>
      [
        `  ${monitor.model}${monitor.alias ? ` "${monitor.alias}"` : ""}`,
        `connector ${monitor.connector}`,
        `input ${monitor.input ?? "unknown"}`,
        `inputs ${list(monitor.ports.map(String))}${monitor.own ? " (declared)" : ""}`,
        ...(monitor.computers.length ? [`computers ${monitor.computers.map((item) => `${item.input} ${item.computer}`).join(", ")}`] : []),
        ...(monitor.mappingIssue ? ["path unclear"] : []),
        ...(monitor.stale ? ["listing again"] : []),
        ...(monitor.hdr ? ["HDR"] : []),
      ].join(" · "),
    ),
    `Sync: ${sync.enabled ? "on" : "off"} · paired: ${sync.peers.length}`,
    ...sync.peers.map(
      (peer) =>
        `  ${peer.name} · ${peer.online ? "online" : "offline"} · ${peer.version ?? "version unknown"} · keyboard and mouse ${peer.input ? "yes" : "no"} · clipboard ${peer.clipboard ? "yes" : "no"}`,
    ),
    `Keyboard and mouse: ${input.mode} · follow ${input.follow ? "on" : "off"} · ${input.state}${input.problem ? ` · problem ${input.problem}` : ""}`,
    `  sides: ${list(input.neighbors.map((item) => `${item.name} ${item.side}`))} · screens to: ${list(input.portals)} · other programs: ${list(input.rivals)}`,
    `Lock screen service: ${lock.available ? lock.state : "not available here"}${lock.version ? ` ${lock.version}` : ""}${lock.problem ? ` · last problem ${lock.problem}` : ""}${lock.code !== null ? ` (Windows error ${lock.code})` : ""}`,
    `Clipboard: ${clipboard.mode}${clipboard.problem ? ` · problem ${clipboard.problem}` : ""}`,
    `USB follow: ${usb.following ? `${usb.following} · ${usb.present === null ? "not looked at" : usb.present ? "here" : "not here"}` : "off"} · DeskHop ${usb.deskhop ? "yes" : "no"}`,
    `USB devices: ${usb.devices.length}`,
    ...usb.devices.map((device) => `  ${device.name} (${device.key})`),
  ];
}
