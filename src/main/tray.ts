import { Menu, Tray, nativeImage, nativeTheme, type MenuItemConstructorOptions, type Rectangle } from "electron";
import { join } from "node:path";

export interface TrayActions {
  /** Left click: the quick panel, beside the icon. */
  quick(anchor: Rectangle): void;
  /** Right click: the menu as it is now (profiles and Keep awake change while the app runs). */
  menu(): MenuItemConstructorOptions[];
  /** The owner clicked the last notice. */
  balloonClick?(): void;
}

// The icon by the clock. It lives as long as the app; close() removes it and tolerates repeated calls.
export class AppTray {
  private tray: Tray | null = null;

  private readonly images: Record<"dark" | "light", Electron.NativeImage>;
  private readonly themeChanged = () => this.tray?.setImage(this.image());

  /** The folder with tray-{dark,light}-{16,24,32}.png (scripts/icon.mjs). */
  constructor(
    folder: string,
    private readonly actions: TrayActions,
  ) {
    // Sharp at 100%, 150% and 200% display scaling, drawn at each size rather than scaled down.
    const load = (theme: "dark" | "light") => {
      const image = nativeImage.createEmpty();
      for (const [scaleFactor, size] of [
        [1, 16],
        [1.5, 24],
        [2, 32],
      ] as const)
        image.addRepresentation({ scaleFactor, width: size, height: size, buffer: nativeImage.createFromPath(join(folder, `tray-${theme}-${size}.png`)).toPNG() });
      return image;
    };
    this.images = { dark: load("dark"), light: load("light") };
    const tray = new Tray(this.image());
    tray.setToolTip("DeskSwitch");
    tray.on("click", () => this.actions.quick(tray.getBounds()));
    tray.on("right-click", () => tray.popUpContextMenu(Menu.buildFromTemplate(this.actions.menu())));
    tray.on("balloon-click", () => this.actions.balloonClick?.());
    this.tray = tray;
    nativeTheme.on("updated", this.themeChanged);
  }

  /** The taskbar follows Windows' own theme, which may differ from the app's. */
  private image() {
    return this.images[nativeTheme.shouldUseDarkColorsForSystemIntegratedUI ? "dark" : "light"];
  }

  bounds() {
    return this.tray && !this.tray.isDestroyed() ? this.tray.getBounds() : null;
  }
  tooltip(text: string) {
    if (this.tray && !this.tray.isDestroyed()) this.tray.setToolTip(text);
  }
  balloon(title: string, content: string) {
    if (this.tray && !this.tray.isDestroyed()) this.tray.displayBalloon({ title, content, iconType: "info" });
  }
  close() {
    nativeTheme.off("updated", this.themeChanged);
    if (this.tray && !this.tray.isDestroyed()) this.tray.destroy();
    this.tray = null;
  }
}
