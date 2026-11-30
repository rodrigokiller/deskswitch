import type { Messages } from "../shared/locale";
import { Mark } from "./icons";
import { Segmented } from "./ui";
import { useComputerDisplay } from "./ComputerDisplay";
import type { Sync } from "./useSync";
import { SyncSettings } from "./SyncSettings";
import { ComputerSettings } from "./ComputerSettings";
import { InputSettings } from "./InputSettings";
import { ClipboardSettings } from "./ClipboardSettings";
import { WindowSettings } from "./WindowSettings";
import { ShortcutSettings } from "./ShortcutSettings";
import { usePreferenceView } from "./usePreferences";
import type { ProfileState } from "./Profiles";
import { AwakeSettings } from "./AwakeSettings";
import type { Awake } from "./Awake";

export function Settings({
  text,
  theme,
  setTheme,
  language,
  setLanguage,
  version,
  openAbout,
  sync,
  awake,
  profiles,
}: {
  text: Messages;
  theme: string;
  setTheme: (value: string) => void;
  language: string;
  setLanguage: (value: string) => void;
  version: string;
  openAbout: () => void;
  sync: Sync;
  awake: Awake;
  profiles: ProfileState;
}) {
  const prefs = usePreferenceView();
  const computers = useComputerDisplay();
  return (
    <div className="view settings">
      <div className="settings-col">
        <section className="block">
          <h2 className="label">{text.appearance}</h2>
          <p className="muted">{text.settingsIntro}</p>
          <div className="prefs">
            <div className="pref">
              <span>{text.theme}</span>
              <Segmented label={text.theme} value={theme} onChange={setTheme} options={(["system", "light", "dark"] as const).map((value) => ({ value, label: text[value] }))} />
            </div>
            <div className="pref">
              <span>{text.language}</span>
              <Segmented
                label={text.language}
                value={language}
                onChange={setLanguage}
                options={[
                  { value: "system", label: text.system },
                  { value: "pt-BR", label: "Português do Brasil" },
                  { value: "en", label: "English" },
                ]}
              />
            </div>
          </div>
          <p className="hint">{text.layoutNote}</p>
        </section>
        <section className="block">
          <h2 className="label">{text.computerDisplay}</h2>
          <div className="prefs">
            <div className="pref">
              <span>{text.computerKeys}</span>
              <Segmented
                label={text.computerKeys}
                value={computers.display.keys}
                onChange={(value) => computers.set("keys", value)}
                options={[
                  { value: "port", label: text.computerKeysPort },
                  { value: "both", label: text.computerKeysBoth },
                  { value: "computer", label: text.computerKeysComputer },
                ]}
              />
            </div>
            <div className="pref">
              <span>{text.computerLead}</span>
              <Segmented
                label={text.computerLead}
                value={computers.display.lead}
                onChange={(value) => computers.set("lead", value)}
                options={[
                  { value: "port", label: text.computerLeadPort },
                  { value: "computer", label: text.computerLeadComputer },
                ]}
              />
            </div>
            <div className="pref">
              <span>{text.computerUnnamed}</span>
              <Segmented
                label={text.computerUnnamed}
                value={computers.display.unnamed}
                onChange={(value) => computers.set("unnamed", value)}
                options={[
                  { value: "show", label: text.computerUnnamedShow },
                  { value: "collapse", label: text.computerUnnamedCollapse },
                ]}
              />
            </div>
          </div>
          <p className="hint">{text.computerDisplayNote}</p>
        </section>
        <ComputerSettings sync={sync} prefs={prefs} text={text} />
        <WindowSettings prefs={prefs} text={text} />
        <ShortcutSettings prefs={prefs} profiles={profiles} text={text} />
        <AwakeSettings awake={awake} sync={sync.view} text={text} />
        <SyncSettings sync={sync} text={text} />
        <InputSettings sync={sync.view} text={text} />
        <ClipboardSettings sync={sync.view} text={text} />
        <section className="block">
          <h2 className="label">{text.about}</h2>
          <div className="about">
            <Mark />
            <div className="about-id">
              <strong>DeskSwitch</strong>
              <span className="num muted">{version}</span>
            </div>
            <button className="btn" type="button" onClick={openAbout}>
              {text.aboutOpen}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
