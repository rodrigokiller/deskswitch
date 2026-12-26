import type { Messages } from "../shared/locale";
import { BlockHead, Segmented } from "./ui";
import type { PreferenceState } from "./usePreferences";

// What closing and minimizing the window do, and starting with Windows. The main process keeps them, since it acts
// on them while no page is visible. Closing goes to the tray by default; Quit in the tray menu ends the app.
export function WindowSettings({ prefs, text }: { prefs: PreferenceState; text: Messages }) {
  const { view, failed, run } = prefs;
  if (!view?.tray) return null;
  return (
    <section className="block">
      <BlockHead title={<h2 className="label">{text.windowSection}</h2>} help={text.windowNote} text={text} />
      <div className="prefs">
        <div className="pref" data-find="close">
          <span>{text.closeAction}</span>
          <Segmented
            label={text.closeAction}
            value={view.closeToTray ? "tray" : "quit"}
            onChange={(value) => void run(window.api.setPreference("closeToTray", value === "tray"))}
            options={[
              { value: "tray", label: text.closeTray },
              { value: "quit", label: text.closeQuit },
            ]}
          />
        </div>
        <div className="pref" data-find="minimize">
          <span>{text.minimizeAction}</span>
          <Segmented
            label={text.minimizeAction}
            value={view.minimizeToTray ? "tray" : "taskbar"}
            onChange={(value) => void run(window.api.setPreference("minimizeToTray", value === "tray"))}
            options={[
              { value: "taskbar", label: text.minimizeTaskbar },
              { value: "tray", label: text.minimizeTray },
            ]}
          />
        </div>
        <div className="pref" data-find="login">
          <span>{text.openAtLogin}</span>
          {view.loginAvailable ? (
            <Segmented
              label={text.openAtLogin}
              value={view.openAtLogin ? "on" : "off"}
              onChange={(value) => void run(window.api.setPreference("openAtLogin", value === "on"))}
              options={[
                { value: "on", label: text.openAtLoginOn },
                { value: "off", label: text.openAtLoginOff },
              ]}
            />
          ) : (
            <span className="fine">{text.openAtLoginInstalled}</span>
          )}
        </div>
      </div>
      {failed && (
        <p className="notice warn" role="alert">
          <span>{text.preferencesError}</span>
        </p>
      )}
    </section>
  );
}
