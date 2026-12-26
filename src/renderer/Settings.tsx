import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import type { Messages } from "../shared/locale";
import { needAnchor, pageGroups, pageTitleKeys, searchSettings, shortcutLabelKeys, type Need, type SettingMatch, type SettingsPage } from "../shared/settingsSearch";
import { BlockHead, SearchField, Segmented, openMore } from "./ui";
import { shownAs, useComputerDisplay, type Shown } from "./ComputerDisplay";
import { Glyph } from "./status";
import type { Sync } from "./useSync";
import { SyncSettings } from "./SyncSettings";
import { ComputerSettings } from "./ComputerSettings";
import { InputWays, type OtherWay } from "./InputWays";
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

/** Where the search led: the option chosen and, when it is on a page, the mark that page puts on it. Counted, so
 * that choosing the same option twice shows it twice. */
interface Jump {
  id: string;
  page: SettingsPage;
  mark?: string;
  way?: OtherWay;
  /** Chosen by the keyboard: the option takes the focus, so the next key already changes it. */
  focus: boolean;
  count: number;
}
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Settings, one page at a time: the pages for this computer, then the ones between paired computers. Each key in the
// list says the state of its page, so the list reads as an overview before anything is opened. A search above the
// list finds any option by name: while something is typed, what was found takes the place of the list, and choosing
// a result opens its page, opens More options when it waits there, and marks the option for a moment.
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
  const states: Partial<Record<SettingsPage, string>> = {
    awake: awake.view.state.active ? text.awakeOn : text.awakeOff,
    sync: sync.view.enabled ? (paired ? `${text.syncOnLabel} · ${paired}` : text.syncOnLabel) : text.syncOffLabel,
    // Short words, so the name of the page is never cut: the network way, and the USB switch beside it when it is followed.
    input: `${{ off: text.inputOff, receive: text.navReceives, both: text.navOn }[input.settings.mode]}${usb.settings.enabled && usb.settings.device ? " · USB" : ""}`,
    clipboard: { off: text.clipOff, receive: text.navReceives, both: text.navOnShe }[clipboard.settings.mode],
  };

  const [query, setQuery] = useState("");
  const [jump, setJump] = useState<Jump | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const searching = query.trim().length > 0;
  const matches = searching ? searchSettings(query, text, { awakeHidden: hidden, tray: !!prefs.view?.tray, inputMode: input.settings.mode, peers: paired }) : [];
  const needs: Record<Need, string> = { on: text.findNeedOn, both: text.findNeedBoth, peers: text.findNeedPeers };
  const go = (match: SettingMatch, focus: boolean) => {
    const { entry } = match;
    const next = (rest: Pick<Jump, "mark" | "way">) => setJump((last) => ({ id: entry.id, page: entry.page, focus, count: (last?.count ?? 0) + 1, ...rest }));
    if (entry.shortcut) {
      // A shortcut is a row of the shortcuts list: the list opens searched by its name.
      const name = text[shortcutLabelKeys[entry.shortcut]];
      if (shownPage === "shortcuts") changeShortcuts({ query: name, pair: undefined, edit: undefined });
      else openShortcuts({ query: name });
      return next({});
    }
    // An option that is not on its page now leads to the choice that brings it.
    if (entry.more && !match.missing) openMore(entry.more);
    if (entry.page !== shownPage) setPage(entry.page);
    next(match.missing ? { mark: needAnchor } : { mark: entry.id, ...(entry.way ? { way: entry.way } : {}) });
  };
  // Walking to another page by any other way ends what the search had shown there.
  useEffect(() => {
    setJump((last) => (last && last.page !== shownPage ? null : last));
  }, [shownPage]);
  // The option found, brought into view and marked for a moment. The page may still be filling in: look for a few frames.
  useEffect(() => {
    if (!jump?.mark) return;
    let frame = 0,
      tries = 0,
      timer = 0,
      shown: HTMLElement | null = null;
    const look = () => {
      shown = document.querySelector<HTMLElement>(`.settings-page [data-find="${jump.mark}"]`);
      if (!shown) {
        if (++tries < 40) frame = requestAnimationFrame(look);
        return;
      }
      shown.scrollIntoView({ block: "center", behavior: reducedMotion() ? "auto" : "smooth" });
      shown.dataset.found = "";
      if (jump.focus) {
        const control =
          shown.querySelector<HTMLElement>('[aria-pressed="true"]:not(:disabled)') ?? shown.querySelector<HTMLElement>("button:not(:disabled), input:not(:disabled), select:not(:disabled)");
        if (!control) shown.tabIndex = -1;
        (control ?? shown).focus({ preventScroll: true });
      }
      timer = window.setTimeout(() => delete shown?.dataset.found, 2400);
    };
    look();
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      delete shown?.dataset.found;
    };
  }, [jump]);
  // Ctrl+F goes to the search from anywhere in Settings, except while a shortcut is being recorded or a dialog is open.
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "f" || !event.ctrlKey || event.altKey || event.shiftKey || event.metaKey) return;
      if ((event.target as Element | null)?.closest?.("[data-recording]") || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      field.current?.focus();
      field.current?.select();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const items = () => [...(results.current?.querySelectorAll<HTMLElement>(".find-item") ?? [])];
  const walk = (event: ReactKeyboardEvent, from: number) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const to = from + (event.key === "ArrowDown" ? 1 : -1);
      if (to < 0) field.current?.focus();
      else items()[Math.min(to, items().length - 1)]?.focus();
    } else if (event.key === "Escape") {
      setQuery("");
      field.current?.focus();
    }
  };
  return (
    <div className="view settings">
      <nav className="settings-nav" aria-label={text.settings} data-searching={searching || undefined}>
        <SearchField
          field={field}
          value={query}
          onChange={setQuery}
          label={text.findSetting}
          hint={text.findSettingHint}
          title={text.findSettingKey}
          clearLabel={text.shortcutSearchClear}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" && matches.length) {
              event.preventDefault();
              items()[0]?.focus();
            } else if (event.key === "Enter" && matches[0]) go(matches[0], true);
          }}
        />
        {searching ? (
          <div className="find-results" ref={results}>
            {matches.length ? (
              <>
                <p className="label" role="status">
                  {matches.length === 1 ? text.findOne : text.findMany.replace("{n}", String(matches.length))}
                </p>
                {matches.map((match, index) => (
                  <button
                    key={match.entry.id}
                    type="button"
                    className="settings-item find-item"
                    aria-current={jump?.id === match.entry.id ? "true" : undefined}
                    onClick={(event) => go(match, event.detail === 0)}
                    onKeyDown={(event) => walk(event, index)}
                  >
                    <span className="find-name">
                      {match.mark ? (
                        <>
                          {match.label.slice(0, match.mark[0])}
                          <b>{match.label.slice(...match.mark)}</b>
                          {match.label.slice(match.mark[1])}
                        </>
                      ) : (
                        match.label
                      )}
                    </span>
                    <span className="find-place">{match.place}</span>
                    {match.missing && <span className="find-missing">{needs[match.missing]}</span>}
                  </button>
                ))}
              </>
            ) : (
              <>
                <p className="find-none" role="status">
                  {text.findNone} “{query.trim()}”.
                </p>
                <p className="fine">{text.findNoneHint}</p>
              </>
            )}
          </div>
        ) : (
          pageGroups.map((group) => (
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
                    aria-label={text[pageTitleKeys[item]]}
                    aria-description={states[item]}
                    onClick={() => setPage(item)}
                  >
                    <span className="settings-item-name">{text[pageTitleKeys[item]]}</span>
                    {states[item] && (
                      <span className="settings-item-state" aria-hidden="true">
                        {states[item]}
                      </span>
                    )}
                  </button>
                ))}
            </div>
          ))
        )}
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
          {shownPage === "input" && (
            // Led here by the search, the page shows the other way that was found, or comes back from one left open.
            <InputWays jump={jump?.page === "input" ? jump : undefined} sync={sync.view} entries={entries} prefs={prefs} openMonitors={openMonitors} text={text} />
          )}
          {shownPage === "clipboard" && <ClipboardSettings sync={sync.view} text={text} />}
        </div>
      </div>
    </div>
  );
}

function Appearance({ text, theme, setTheme, language, setLanguage }: { text: Messages; theme: string; setTheme: (value: string) => void; language: string; setLanguage: (value: string) => void }) {
  return (
    <section className="block">
      <BlockHead title={<h2 className="label">{text.appearance}</h2>} help={`${text.settingsIntro} ${text.layoutNote}`} text={text} find="general" />
      <div className="prefs">
        <div className="pref" data-find="theme">
          <span>{text.theme}</span>
          <Segmented label={text.theme} value={theme} onChange={setTheme} options={(["system", "light", "dark"] as const).map((value) => ({ value, label: text[value] }))} />
        </div>
        <div className="pref" data-find="language">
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
      <BlockHead title={<h2 className="label">{text.computerDisplay}</h2>} help={text.computerDisplayNote} text={text} find="screens" />
      <div className="prefs">
        <div className="pref" data-find="show">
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
        <div className="pref" data-find="unnamed">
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
