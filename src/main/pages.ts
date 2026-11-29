import { app, ipcMain, type IpcMainInvokeEvent, type WebContents } from "electron";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export type PageRole = "main" | "quick";

/** The renderer page for a window: the built file, or the local development server. */
export function pageUrl(view?: "quick") {
  // Chromium reports file URLs with an upper-case drive letter, while __dirname keeps the case of the launch folder.
  // Without the same case, the sender check would refuse every IPC call.
  const file = pathToFileURL(join(__dirname, "../renderer/index.html").replace(/^[a-z]:/, (drive) => drive.toUpperCase())).href;
  const localServer = !app.isPackaged && process.env.NODE_ENV === "development" ? process.env.ELECTRON_RENDERER_URL : undefined;
  const url = new URL(localServer ?? file);
  if (localServer && (url.protocol !== "http:" || url.hostname !== "127.0.0.1")) throw new Error("Invalid development origin");
  if (view) url.searchParams.set("view", view);
  return url;
}

// The pages allowed to call the main process: each window's top frame at its own address. The quick panel reaches
// only the channels listed for it.
export class Pages {
  private readonly pages = new Map<WebContents, { role: PageRole; href: string }>();

  add(contents: WebContents, role: PageRole, href: string) {
    this.pages.set(contents, { role, href });
    contents.once("destroyed", () => this.pages.delete(contents));
  }
  check(event: IpcMainInvokeEvent, roles: readonly PageRole[]) {
    const page = this.pages.get(event.sender);
    const frame = event.senderFrame;
    if (!page || !frame || frame !== event.sender.mainFrame || frame.url !== page.href || !roles.includes(page.role)) throw new Error("Unexpected IPC sender");
  }
  send(role: PageRole | "all", channel: string, ...args: unknown[]) {
    for (const [contents, page] of this.pages) if ((role === "all" || page.role === role) && !contents.isDestroyed()) contents.send(channel, ...args);
  }
}

export const both = ["main", "quick"] as const;
export const mainOnly = ["main"] as const;

/** ipcMain handlers that check their sender first; dispose() removes every one it registered. */
export class Handlers {
  private readonly channels: string[] = [];
  constructor(private readonly pages: Pages) {}
  handle(channel: string, roles: readonly PageRole[], handler: (...args: unknown[]) => unknown) {
    ipcMain.handle(channel, (event, ...args: unknown[]) => {
      this.pages.check(event, roles);
      return handler(...args);
    });
    this.channels.push(channel);
  }
  dispose() {
    for (const channel of this.channels.splice(0)) ipcMain.removeHandler(channel);
  }
}
