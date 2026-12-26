import type { Messages } from "../shared/locale";
import { BlockHead, Segmented } from "./ui";
import { shownAs, useComputerDisplay, type Shown } from "./ComputerDisplay";
import { Glyph } from "./status";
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
  openMonitors,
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
  /** Opens the Monitors page, where a screen is told whose picture it shows. */
  openMonitors: () => void;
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
    // Short words, so the name of the page is never cut: the network way, and the USB switch beside it when it is followed.
    input: `${{ off: text.inputOff, receive: text.navReceives, both: text.navOn }[input.settings.mode]}${usb.settings.enabled && usb.settings.device ? " · USB" : ""}`,
    clipboard: { off: text.clipOff, receive: text.navReceives, both: text.navOnShe }[clipboard.settings.mode],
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
              <ComputersOnScreens me={sync.view.me.name || text.thisComputer} other={sync.view.peers[0]?.name ?? text.computerSampleOther} text={text} />
              <ComputerSettings sync={sync} prefs={prefs} text={text} />
            </>
          )}
          {shownPage === "shortcuts" && (
            <ShortcutSettings prefs={prefs} profiles={profiles} text={text} shown={shortcuts} change={changeShortcuts} seePair={(pair) => openShortcuts({ pair })} showAll={() => openShortcuts()} />
          )}
          {shownPage === "awake" && <AwakeSettings awake={awake} sync={sync.view} prefs={prefs} changeKey={() => openShortcuts({ query: text.shortcutCoffee })} text={text} />}
          {shownPage === "sync" && <SyncSettings sync={sync} text={text} />}
          {shownPage === "input" && <InputWays sync={sync.view} entries={entries} prefs={prefs} openMonitors={openMonitors} text={text} />}
          {shownPage === "clipboard" && <ClipboardSettings sync={sync.view} text={text} />}
        </div>
      </div>
    </div>
  );
}

function Appearance({ text, theme, setTheme, language, setLanguage }: { text: Messages; theme: string; setTheme: (value: string) => void; language: string; setLanguage: (value: string) => void }) {
  return (
    <section className="block">
      <BlockHead title={<h2 className="label">{text.appearance}</h2>} help={`${text.settingsIntro} ${text.layoutNote}`} text={text} />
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
    </section>
  );
}

// How screens and keys name what is on each input: one choice, shown at once on a sample screen.
function ComputersOnScreens({ me, other, text }: { me: string; other: string; text: Messages }) {
  const computers = useComputerDisplay();
  const { display } = computers;
  const shown = shownAs(display);
  // The sample: three inputs, two with a computer, the middle one without, and the last one on screen.
  const inputs = [
    { port: "DP 1", computer: me },
    { port: "HDMI 1", computer: "" },
    { port: "HDMI 2", computer: other, current: true },
  ];
  const keys = display.unnamed === "collapse" ? inputs.filter((input) => input.computer || input.current) : inputs;
  const lead = display.lead === "computer";
  return (
    <section className="block">
      <BlockHead title={<h2 className="label">{text.computerDisplay}</h2>} help={text.computerDisplayNote} text={text} />
      <div className="prefs">
        <div className="pref">
          <span>{text.computerShow}</span>
          <Segmented<Shown>
            label={text.computerShow}
            value={shown}
            onChange={computers.show}
            options={[
              { value: "port", label: text.computerKeysPort },
              { value: "computer", label: text.computerKeysComputer },
              { value: "both", label: text.computerShowBoth },
            ]}
          />
        </div>
        <div className="pref">
          <span>{text.computerUnnamed}</span>
          <Segmented
            label={text.computerUnnamed}
            value={display.unnamed}
            onChange={(value) => computers.set("unnamed", value)}
            options={[
              { value: "show", label: text.computerUnnamedShow },
              { value: "collapse", label: text.computerUnnamedCollapse },
            ]}
          />
        </div>
      </div>
      <figure className="sample">
        <figcaption className="label">{text.computerSample}</figcaption>
        <div className="sample-tile" aria-hidden="true">
          <div className="tile-face">
            <div className="tile-body">
              <div className="tile-read" data-state="confirmed">
                <Glyph kind="confirmed" />
                <span className="tile-input">{lead ? other : "HDMI 2"}</span>
              </div>
              <span className="tile-pc">{lead ? "HDMI 2" : other}</span>
              <div className="keys tile-keys" data-tall={display.keys === "both" || undefined}>
                {keys.map((input) => {
                  const [main, sub] =
                    !input.computer || display.keys === "port"
                      ? [input.port, ""]
                      : display.keys === "computer"
                        ? [input.computer, ""]
                        : lead
                          ? [input.computer, input.port]
                          : [input.port, input.computer];
                  return (
                    <span key={input.port} className="key" data-current={input.current || undefined}>
                      {display.keys === "both" ? (
                        <span className="key-lines">
                          <span className="key-main">{main}</span>
                          <span className="key-sub">{sub}</span>
                        </span>
                      ) : (
                        main
                      )}
                    </span>
                  );
                })}
                {keys.length < inputs.length && <span className="key more">+{inputs.length - keys.length}</span>}
              </div>
            </div>
            <div className="tile-umd">
              <span className="tile-name">{text.computerSampleScreen}</span>
            </div>
          </div>
        </div>
      </figure>
    </section>
  );
}
