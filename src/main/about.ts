import { app, shell } from "electron";
import { release } from "node:os";
import { aboutLinks, type AboutInfo, type AboutLink } from "../shared/about";

const addresses: Record<AboutLink, string> = {
  site: "https://sanguanini.dev",
  code: "https://github.com/rodrigokiller/deskswitch",
  license: "https://github.com/rodrigokiller/deskswitch/blob/main/LICENSE",
};

export function aboutInfo(): AboutInfo {
  return {
    version: app.getVersion(),
    installed: app.isPackaged,
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
    windows: release(),
    arch: process.arch,
    data: app.getPath("userData"),
  };
}

/** Opens one of Sobre's pages in the browser and nothing else. A test instance never opens the browser. */
export async function openAboutLink(link: unknown, test: boolean) {
  const known = aboutLinks.find((item) => item === link);
  if (!known) throw new Error("Invalid link");
  if (!test) await shell.openExternal(addresses[known]);
}
