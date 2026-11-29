import { BrowserWindow, nativeTheme, screen, type Rectangle } from "electron";
import { join } from "node:path";
import { pageUrl, type Pages } from "./pages";
import { quickChannels } from "../shared/api";

const width = 380;
const margin = 10;

// The quick panel: every monitor's brightness, the profiles and Keep awake in a small window by the clock, opened from
// the tray icon or the global shortcut. It hides when it loses focus and is destroyed with the app.
export class QuickPanel {
  private window: BrowserWindow | null = null;
  private height = 460;
  private anchor: Rectangle | null = null;
  private closed = false;

  constructor(
    private readonly pages: Pages,
    private readonly surface: (dark: boolean) => string,
    /** Test instances keep it open: a focus change on the test desktop must not hide it under a test's click. */
    private readonly hideOnBlur = true,
  ) {}

  /** Opens beside the tray icon when one is given, otherwise at the bottom right of the screen under the cursor. */
  toggle(anchor?: Rectangle | null) {
    if (this.window?.isVisible()) this.hide();
    else this.show(anchor);
  }

  show(anchor?: Rectangle | null) {
    if (this.closed) return;
    this.anchor = anchor ?? null;
    const window = this.window ?? this.create();
    this.place();
    window.show();
    window.focus();
    if (!window.webContents.isLoading()) window.webContents.send(quickChannels.shown);
  }

  hide() {
    if (this.window && !this.window.isDestroyed()) this.window.hide();
  }

  /** The page measured its content: the window follows, kept on screen and anchored at the bottom. */
  resize(height: unknown) {
    if (typeof height !== "number" || !Number.isFinite(height)) throw new Error("Invalid panel height");
    this.height = Math.round(Math.min(Math.max(height, 120), 2000));
    if (this.window?.isVisible()) this.place();
  }

  close() {
    this.closed = true;
    if (this.window && !this.window.isDestroyed()) this.window.destroy();
    this.window = null;
  }

  private create() {
    const url = pageUrl("quick");
    const window = new BrowserWindow({
      width,
      height: this.height,
      show: false,
      frame: false,
      resizable: false,
      maximizable: false,
      minimizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      title: "DeskSwitch",
      backgroundColor: this.surface(nativeTheme.shouldUseDarkColors),
      webPreferences: { preload: join(__dirname, "../preload/index.js"), sandbox: true, contextIsolation: true, nodeIntegration: false },
    });
    window.setMenu(null);
    window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    window.webContents.on("will-navigate", (event) => event.preventDefault());
    this.pages.add(window.webContents, "quick", url.href);
    window.on("blur", () => {
      if (this.hideOnBlur && !window.webContents.isDevToolsOpened()) window.hide();
    });
    window.webContents.once("did-finish-load", () => {
      if (window.isVisible()) window.webContents.send(quickChannels.shown);
    });
    window.once("closed", () => {
      if (this.window === window) this.window = null;
    });
    void window.loadURL(url.href);
    this.window = window;
    return window;
  }

  private place() {
    const window = this.window;
    if (!window || window.isDestroyed()) return;
    const point = this.anchor ? { x: this.anchor.x + this.anchor.width / 2, y: this.anchor.y + this.anchor.height / 2 } : screen.getCursorScreenPoint();
    const { workArea, bounds } = screen.getDisplayNearestPoint(point);
    const height = Math.min(this.height, workArea.height - margin * 2);
    // The taskbar may sit on any edge: keep the panel inside the work area, next to the icon when there is one.
    const x = Math.round(Math.min(Math.max(this.anchor ? point.x - width / 2 : workArea.x + workArea.width - width - margin, workArea.x + margin), workArea.x + workArea.width - width - margin));
    const top = workArea.y > bounds.y;
    const y = Math.round(top ? workArea.y + margin : workArea.y + workArea.height - height - margin);
    window.setBounds({ x, y, width, height });
  }
}
