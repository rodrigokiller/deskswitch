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
