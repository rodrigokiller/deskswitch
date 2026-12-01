import type { Messages } from "../shared/locale";
import { Segmented } from "./ui";
import { useComputerDisplay } from "./ComputerDisplay";
import type { Sync } from "./useSync";
import { SyncSettings } from "./SyncSettings";
import { ComputerSettings } from "./ComputerSettings";
import { InputWays } from "./InputWays";
import { useUsb } from "./UsbSettings";
import { ClipboardSettings } from "./ClipboardSettings";
import { WindowSettings } from "./WindowSettings";
import { ShortcutSettings } from "./ShortcutSettings";
import { usePreferenceView } from "./usePreferences";
import type { ProfileState } from "./Profiles";
import { AwakeSettings } from "./AwakeSettings";
import { useAwakeHidden, type Awake } from "./Awake";
import type { InventoryEntry } from "../shared/monitor";
import type { ShortcutPair, ShortcutsView } from "./useNav";
import { useInput } from "./useInput";
import { useClipboard } from "./useClipboard";

export const settingsPages = ["general", "screens", "shortcuts", "awake", "sync", "input", "clipboard"] as const;
export type SettingsPage = (typeof settingsPages)[number];
const groups: { key: "settingsHere" | "settingsBetween"; pages: SettingsPage[] }[] = [
  { key: "settingsHere", pages: ["general", "screens", "shortcuts", "awake"] },
  { key: "settingsBetween", pages: ["sync", "input", "clipboard"] },
];

// Settings, one page at a time: the pages for this computer, then the ones between paired computers. Each key in the
// list says the state of its page, so the list reads as an overview before anything is opened.
export function Settings({
  text,
  theme,
  setTheme,
  language,
  setLanguage,
  sync,
  awake,
  profiles,
  page,
  setPage,
  entries,
  shortcuts,
  changeShortcuts,
  openShortcuts,
}: {
  text: Messages;
  theme: string;
  setTheme: (value: string) => void;
  language: string;
  setLanguage: (value: string) => void;
  sync: Sync;
  awake: Awake;
  profiles: ProfileState;
  page: SettingsPage;
  setPage: (page: SettingsPage) => void;
  entries: InventoryEntry[];
  /** The shortcuts list as the window's history keeps it. */
  shortcuts: ShortcutsView;
  changeShortcuts: (patch: Partial<ShortcutsView>) => void;
  /** Opens the shortcuts page as a new step: narrowed to a pair, searched, or whole. */
  openShortcuts: (to?: { pair?: ShortcutPair; query?: string }) => void;
}) {
  const hidden = useAwakeHidden();
  // Hidden by Coffee break, Keep awake has no page: a step of the history that led to it shows General.
  const shownPage = hidden && page === "awake" ? "general" : page;
  const prefs = usePreferenceView();
  const input = useInput().view;
  const usb = useUsb().view;
  const clipboard = useClipboard().view;
  const paired = sync.view.peers.length;
  const titles: Record<SettingsPage, string> = {
    general: text.settingsGeneral,
    screens: text.settingsScreens,
    shortcuts: text.shortcutsSection,
    awake: text.awakeTitle,
    sync: text.sync,
    input: text.inputTitle,
    clipboard: text.clipTitle,
  };
  const states: Partial<Record<SettingsPage, string>> = {
    awake: awake.view.state.active ? text.awakeOn : text.awakeOff,
    sync: sync.view.enabled ? (paired ? `${text.syncOnLabel} · ${paired}` : text.syncOnLabel) : text.syncOffLabel,
    // The network way, and the USB switch beside it when it is followed.
    input: `${{ off: text.inputOff, receive: text.inputReceive, both: text.inputBoth }[input.settings.mode]}${usb.settings.enabled && usb.settings.device ? " · USB" : ""}`,
    clipboard: { off: text.clipOff, receive: text.clipReceive, both: text.clipBoth }[clipboard.settings.mode],
  };
  return (
    <div className="view settings">
      <nav className="settings-nav" aria-label={text.settings}>
        {groups.map((group) => (
          <div className="settings-group" key={group.key}>
            <h2 className="label">{text[group.key]}</h2>
            {group.pages
              .filter((item) => !(hidden && item === "awake"))
              .map((item) => (
                <button
                  key={item}
                  type="button"
                  className="settings-item"
                  aria-current={shownPage === item ? "page" : undefined}
                  aria-label={titles[item]}
                  aria-description={states[item]}
                  onClick={() => setPage(item)}
                >
                  <span className="settings-item-name">{titles[item]}</span>
                  {states[item] && (
                    <span className="settings-item-state" aria-hidden="true">
                      {states[item]}
                    </span>
                  )}
                </button>
              ))}
          </div>
        ))}
      </nav>
      <div className="settings-page" key={shownPage}>
        <div className="settings-col">
          {shownPage === "general" && (
            <>
              <Appearance text={text} theme={theme} setTheme={setTheme} language={language} setLanguage={setLanguage} />
              <WindowSettings prefs={prefs} text={text} />
            </>
          )}
          {shownPage === "screens" && (
            <>
              <ComputersOnScreens text={text} />
              <ComputerSettings sync={sync} prefs={prefs} text={text} />
            </>
          )}
          {shownPage === "shortcuts" && (
            <ShortcutSettings prefs={prefs} profiles={profiles} text={text} shown={shortcuts} change={changeShortcuts} seePair={(pair) => openShortcuts({ pair })} showAll={() => openShortcuts()} />
          )}
          {shownPage === "awake" && <AwakeSettings awake={awake} sync={sync.view} prefs={prefs} changeKey={() => openShortcuts({ query: text.shortcutCoffee })} text={text} />}
          {shownPage === "sync" && <SyncSettings sync={sync} text={text} />}
          {shownPage === "input" && <InputWays sync={sync.view} entries={entries} text={text} />}
          {shownPage === "clipboard" && <ClipboardSettings sync={sync.view} text={text} />}
        </div>
      </div>
    </div>
  );
}

function Appearance({ text, theme, setTheme, language, setLanguage }: { text: Messages; theme: string; setTheme: (value: string) => void; language: string; setLanguage: (value: string) => void }) {
  return (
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
  );
}

function ComputersOnScreens({ text }: { text: Messages }) {
  const computers = useComputerDisplay();
  return (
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
  );
}
