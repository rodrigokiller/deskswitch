import type { ProfileAwakeResult } from "../shared/api";
import { createRoot } from "react-dom/client";
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { dictionaries, quietMessages, resolveLocale } from "../shared/locale";
import type { Assignment, InputProfile } from "../shared/profiles";
import { useInventory } from "./useInventory";
import { MonitorNamesProvider } from "./MonitorNames";
import { InputComputerAssignmentsProvider } from "./InputComputerAssignments";
import { ComputerDisplayProvider } from "./ComputerDisplay";
import { useUpdates } from "./useUpdates";
import { useSync } from "./useSync";
import { RemoteMonitors } from "./SyncMonitors";
import { useInputComputerAssignments } from "./InputComputerAssignments";
import { MonitorMap } from "./MonitorMap";
import { MonitorPanel } from "./MonitorPanel";
import { TargetDetails } from "./TargetDetails";
import { Rail, TargetTable, allMonitors } from "./TargetList";
import { PictureBoard, type BoardMonitor } from "./PictureBoard";
import { ordinal, portName, unnamed } from "./format";
import { useMonitorNames } from "./MonitorNames";
import { ProfileManager, QuickProfiles, useProfiles } from "./Profiles";
import { Settings } from "./Settings";
import { NavArrows, tabs, useNav } from "./useNav";
import { QuickPanel } from "./QuickPanel";
import { AwakeButton, AwakeHidden, useAwake } from "./Awake";
import { ComebackNotice, useComeback } from "./Comeback";
import { usePreference } from "./preferences";
import { Startup } from "./Startup";
import { Glyph, State, type StateKind } from "./status";
import { BlockHead } from "./ui";
import { Mark, icons } from "./icons";
import { About, StatusVersion } from "./About";
import { FirstUse, nameableMonitor } from "./FirstUse";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/shell.css";
import "./styles/monitors.css";
import "./styles/controls.css";
import "./styles/profiles.css";
import "./styles/quick.css";
import "./styles/awake.css";
import "./styles/about.css";

function App() {
  // The tab and the settings page are places of the window's history: the arrows of the title bar walk them.
  const nav = useNav();
  const tab = nav.place.tab,
    settingsPage = nav.place.page;
  const [id, setId] = useState(""),
    [version, setVersion] = useState(""),
    [applied, setApplied] = useState<InputProfile | null>(null),
    [awakeResults, setAwakeResults] = useState<ProfileAwakeResult[]>([]),
    [aboutOpen, setAboutOpen] = useState(false),
    [guideOpen, setGuideOpen] = useState(false),
    // The monitor whose Computers by input form the guide asked to open, until the form has opened.
    [naming, setNaming] = useState<string | null>(null),
    // How the last profile that applied itself ended: said in the bottom bar, the window stays where it is.
    [ownRun, setOwnRun] = useState<{ name: string; confirmed: number; total: number } | null>(null);
  const [theme, setTheme] = usePreference("theme", ["system", "light", "dark"]),
    [language, setLanguage] = usePreference("language", ["system", "pt-BR", "en"]);
  const locale = resolveLocale(language === "system" ? navigator.language : language);
  const awake = useAwake();
  // Coffee break: with Keep awake hidden, nothing in the window shows it and no text names it.
  const awakeHidden = awake.view.settings.hidden;
  const text = useMemo(() => (awakeHidden ? quietMessages(dictionaries[locale]) : dictionaries[locale]), [awakeHidden, locale]);
  const { entries, refresh, scanning, startupComplete, progress, error, busy, probe, switching, apply, results, clearResults } = useInventory();
  const inventoryBusy = scanning || error || !!busy || switching;
  const locked = inventoryBusy;
  const profiles = useProfiles();
  const updates = useUpdates();
  // Brightness and contrast stay open across monitors once opened, until closed again.
  const [pictureOpen, setPictureOpen] = useState(false);
  const sync = useSync();
  const comeback = useComeback();
  const { setRemote } = useInputComputerAssignments();
  // Computer names from paired computers, mapped onto the monitors this computer sees by their physical key.
  useEffect(() => {
    setRemote(
      sync.view.peers.flatMap((peer) =>
        (peer.state?.computers ?? []).flatMap((item) =>
          entries
            .filter((entry) => entry.target.physical === item.physical && entry.target.name)
            .map((entry) => ({ path: entry.target.id, model: entry.target.name, connector: entry.target.connector, input: item.input, computer: item.computer })),
        ),
      ),
    );
  }, [sync.view, entries]);
  const names = useMonitorNames();
  // "All monitors" is a selection of its own: the map shows no single screen and the panel shows every monitor.
  const everyMonitor = id === allMonitors;
  const pictureMonitors = entries.filter((entry) => entry.online && entry.target.pathKnown && entry.target.name);
  const chosen = entries.find((entry) => entry.target.id === id) ?? entries.find((entry) => entry.target.bounds?.x === 0 && entry.target.bounds?.y === 0 && entry.online) ?? entries[0];
  const selected = everyMonitor ? undefined : chosen;
  useLayoutEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dataset.theme = theme;
  }, [locale, theme]);
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    const update = () => {
      void window.api.setAppearance(theme === "system" ? media.matches : theme === "dark", locale).catch(() => {});
    };
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [theme, locale]);
  useEffect(() => {
    window.api.getVersion().then(setVersion, () => setVersion(""));
    // The first time the app opens on this computer, the guide comes with the window.
    window.api.getPreferences().then(
      (view) => view.firstUse && setGuideOpen(true),
      () => {},
    );
  }, []);
  // A profile that applied itself and went well is old news after a couple of minutes; one that did not stays.
  useEffect(() => {
    if (!ownRun || ownRun.confirmed !== ownRun.total) return;
    const timer = setTimeout(() => setOwnRun(null), 120_000);
    return () => clearTimeout(timer);
  }, [ownRun]);
  // A whole profile: picture and inputs first, then Keep awake on the computers it names. Null when another operation
  // kept it from starting.
  async function runProfile(profile: InputProfile) {
    setApplied(profile);
    setAwakeResults([]);
    if (!profile.targets.length) clearResults();
    const done = profile.targets.length ? await apply(profile.targets) : [];
    if (!done) return null;
    const wanted = profile.awake ?? [];
    if (!wanted.length) return { done, awake: [] };
    const asked = (status: ProfileAwakeResult["status"]) => wanted.map((item) => ({ computer: item.computer, name: item.name ?? "", mode: item.mode, status }));
    setAwakeResults(asked("sending"));
    const awake = await window.api.profileAwake(profile.id).catch(() => asked("noAnswer"));
    setAwakeResults(awake);
    return { done, awake };
  }
  // A global shortcut, the quick panel or the tray applies a profile as a click on it would, never while another
  // operation runs; the quick panel hears how it ended. One that applies itself (a set hour, the USB switch) leaves
  // the window on the page it is on and says how it ended in the bottom bar.
  useEffect(
    () =>
      window.api.onProfileActivate(({ id: profileId, own }) => {
        const profile = profiles.profiles.find((item) => item.id === profileId);
        if (!profile) return;
        const report = (confirmed: number, total: number, busy = false) =>
          void window.api.reportProfile({ id: profile.id, name: profile.name, confirmed, total, ...(busy ? { busy } : {}) }).catch(() => {});
        if (!startupComplete || locked || profiles.saving) return report(0, 0, true);
        if (!own) nav.open({ tab: "monitors" });
        setApplied(profile);
        setOwnRun(null);
        void runProfile(profile).then((outcome) => {
          if (!outcome) return report(0, 0, true);
          const outcomes = [
            ...outcome.done.flatMap((row) => [
              ...(row.status ? [row.status === "switchConfirmed" || row.status === "alreadyActive"] : []),
              ...(row.levelResults ?? []).map((level) => level.status === "levelConfirmed"),
            ]),
            ...outcome.awake.map((item) => item.status === "done"),
          ];
          const confirmed = outcomes.filter(Boolean).length;
          report(confirmed, outcomes.length);
          if (own) setOwnRun({ name: profile.name, confirmed, total: outcomes.length });
        });
      }),
    [startupComplete, locked, profiles.saving, profiles.profiles, apply],
  );
  if (!startupComplete) return <Startup progress={progress} version={version} text={text} />;

  // A key click: one switch on its own, with no profile behind the results.
  const switchKeys = (targets: Assignment[]) => {
    setApplied(null);
    setAwakeResults([]);
    setOwnRun(null);
    void apply(targets);
  };
  const switchProfile = (profile: InputProfile) => {
    setOwnRun(null);
    void runProfile(profile);
  };
  const closeGuide = () => {
    setGuideOpen(false);
    void window.api.firstUseSeen().catch(() => {});
  };
  const profileProps = { state: profiles, entries, text, locked, apply: switchProfile, applied, results, awake: awakeResults, switching };
  const online = entries.filter((entry) => entry.online).length;
  const status: { kind: StateKind; label: string } = switching
    ? { kind: "running", label: text.switching }
    : scanning
      ? { kind: "running", label: progress.total ? `${text.scanStep} ${progress.done + 1}/${progress.total} · ${progress.name || text.name}` : text.loading }
      : error
        ? { kind: "error", label: `${text.active}: ${online} · ${text.lastKnown}` }
        : { kind: "confirmed", label: `${text.active}: ${online}` };
  const result = selected && results.find((item) => item.path === selected.target.id && item.name === selected.target.name);
  return (
    <AwakeHidden.Provider value={awakeHidden}>
      <header className="bar">
        <div className="brand">
          <Mark />
          <span>DeskSwitch</span>
        </div>
        <NavArrows nav={nav} text={text} />
        <nav className="tabs">
          {tabs.map((item) => (
            <button key={item} type="button" className="tab" aria-label={text[item]} aria-current={tab === item ? "page" : undefined} onClick={() => nav.open({ tab: item })}>
              {icons[item]}
              <span>{text[item]}</span>
            </button>
          ))}
        </nav>
        <div className="bar-tools">
          {!awakeHidden && <AwakeButton awake={awake} sync={sync.view} text={text} openSettings={() => nav.open({ tab: "settings", page: "awake" })} />}
          <button className="icon-btn" type="button" aria-label={text.refresh} title={text.refresh} disabled={scanning || switching || !!busy} onClick={() => void refresh()}>
            <span className={scanning ? "spin" : undefined}>{icons.refresh}</span>
          </button>
          <button className="icon-btn" type="button" aria-label={text.aboutTitle} title={text.aboutTitle} aria-haspopup="dialog" aria-expanded={aboutOpen} onClick={() => setAboutOpen(true)}>
            {icons.info}
          </button>
        </div>
      </header>
      <main>
        <h1 className="sr-only">{text[tab]}</h1>
        {tab !== "settings" && (error || (!scanning && !entries.length) || comeback.stage !== "idle") && (
          <div className="alerts">
            <ComebackNotice view={comeback} entries={entries} text={text} />
            {!error && (scanning || entries.length) ? null : error ? (
              <p className="notice warn" role="alert">
                <Glyph kind="error" />
                <span>{text.scanError}</span>
                <button className="btn" type="button" disabled={scanning} onClick={() => void refresh()}>
                  {text.retry}
                </button>
              </p>
            ) : (
              <p className="notice">
                <span>{text.empty}</span>
              </p>
            )}
          </div>
        )}
        {tab === "monitors" && (
          <div className="view split">
            <div className="stage-col scroll">
              <BlockHead text={text} help={text.mapHelp} title={<h2 className="label">{text.layout}</h2>}>
                <Rail entries={entries} selected={everyMonitor ? allMonitors : selected?.target.id} select={setId} text={text} all={pictureMonitors.length > 1} />
              </BlockHead>
              <MonitorMap
                entries={entries}
                selected={selected?.target.id}
                select={setId}
                text={text}
                busy={busy}
                locked={locked}
                apply={switchKeys}
                unconfirmed={error}
                scanning={scanning}
                paired={sync.view.peers.length > 0}
              />
              <RemoteMonitors view={sync.view} entries={entries} text={text} locked={locked} />
              <QuickProfiles {...profileProps} manage={() => nav.open({ tab: "profiles" })} />
            </div>
            <aside className="side scroll">
              {selected ? (
                <MonitorPanel
                  syncView={sync.view}
                  pictureOpen={pictureOpen}
                  togglePicture={() => setPictureOpen((open) => !open)}
                  key={selected.target.id}
                  entry={selected}
                  entries={entries}
                  index={entries.indexOf(selected)}
                  text={text}
                  probing={busy === selected.target.id}
                  locked={locked}
                  topologyUnconfirmed={error}
                  read={() => void probe(selected.target.id)}
                  apply={(targets) => {
                    // Keep the target selected even if the switch removes it from the default choice.
                    setId(selected.target.id);
                    switchKeys(targets);
                  }}
                  result={result}
                  naming={naming === selected.target.id}
                  named={() => setNaming(null)}
                />
              ) : everyMonitor ? (
                <section className="inspector" aria-label={text.allMonitorsTitle}>
                  <PictureBoard
                    text={text}
                    monitors={pictureMonitors.map((entry): BoardMonitor => ({
                      id: entry.target.id,
                      name: entry.target.name,
                      title: names.forTarget(entry.target) || unnamed(entry.target, text),
                      ordinal: ordinal(entries.indexOf(entry)),
                      hdr: !!entry.target.hdr,
                      detail: entry.lastInput !== null ? portName(entry, entry.lastInput) : undefined,
                    }))}
                  />
                </section>
              ) : (
                <p className="muted">{scanning ? text.loading : text.select}</p>
              )}
            </aside>
          </div>
        )}
        {tab === "profiles" && <ProfileManager {...profileProps} openSync={() => nav.open({ tab: "settings", page: "sync" })} />}
        {tab === "diagnostics" && (
          <div className="view split">
            <div className="diag-col scroll">
              <BlockHead text={text} title={<h2 className="label">{text.inventory}</h2>} />
              <p className="muted">{text.diagIntro}</p>
              {entries.length > 0 && <TargetTable entries={entries} selected={chosen?.target.id} select={setId} text={text} busy={busy} topologyUnconfirmed={error} />}
            </div>
            <aside className="side scroll">
              {chosen ? (
                <TargetDetails
                  key={chosen.target.id}
                  entry={chosen}
                  index={entries.indexOf(chosen)}
                  text={text}
                  probing={busy === chosen.target.id}
                  disabled={locked}
                  topologyUnconfirmed={error}
                  read={() => void probe(chosen.target.id)}
                />
              ) : (
                <p className="muted">{scanning ? text.loading : text.select}</p>
              )}
            </aside>
          </div>
        )}
        {tab === "settings" && (
          <Settings
            text={text}
            theme={theme}
            setTheme={setTheme}
            language={language}
            setLanguage={setLanguage}
            sync={sync}
            awake={awake}
            profiles={profiles}
            page={settingsPage}
            setPage={(page) => nav.open({ tab: "settings", page })}
            entries={entries}
            shortcuts={nav.place.shortcuts}
            changeShortcuts={nav.shortcuts}
            openShortcuts={(to) => nav.open({ tab: "settings", page: "shortcuts", ...to })}
            openMonitors={() => nav.open({ tab: "monitors" })}
          />
        )}
      </main>
      <footer className="status">
        <div className="status-left">
          <span role="status">
            <State kind={status.kind}>{status.label}</State>
          </span>
          {ownRun && !switching && (
            <button
              className="status-key"
              type="button"
              title={text.profileOwnShow}
              onClick={() => {
                setOwnRun(null);
                nav.open({ tab: "monitors" });
              }}
            >
              <State kind={ownRun.confirmed === ownRun.total ? "confirmed" : "error"}>
                {(ownRun.confirmed === ownRun.total ? text.profileOwnDone : text.profileOwnPartial)
                  .replace("{name}", ownRun.name)
                  .replace("{confirmed}", String(ownRun.confirmed))
                  .replace("{total}", String(ownRun.total))}
              </State>
            </button>
          )}
        </div>
        <span>{text.session}</span>
        {sync.view.pairing?.role === "responder" && sync.view.pairing.stage === "confirm" && (
          <button className="status-update" type="button" onClick={() => nav.open({ tab: "settings", page: "sync" })}>
            {text.syncRequest}: {sync.view.pairing.name}
          </button>
        )}
        <StatusVersion updates={updates} version={version} text={text} openAbout={() => setAboutOpen(true)} />
      </footer>
      {aboutOpen && (
        <About
          text={text}
          updates={updates}
          computer={sync.view.me.name}
          onClose={() => setAboutOpen(false)}
          openFirstUse={() => {
            setAboutOpen(false);
            setGuideOpen(true);
          }}
        />
      )}
      {guideOpen && !aboutOpen && (
        <FirstUse
          entries={entries}
          text={text}
          busy={busy}
          scanning={scanning}
          locked={locked}
          read={(target) => void probe(target)}
          nameComputers={() => {
            const entry = nameableMonitor(entries);
            closeGuide();
            if (!entry) return;
            setId(entry.target.id);
            setNaming(entry.target.id);
            nav.open({ tab: "monitors" });
          }}
          openSync={() => {
            closeGuide();
            nav.open({ tab: "settings", page: "sync" });
          }}
          onClose={closeGuide}
        />
      )}
    </AwakeHidden.Provider>
  );
}
// The same page serves the main window and the quick panel by the clock.
const quickView = new URLSearchParams(location.search).get("view") === "quick";
createRoot(document.getElementById("root")!).render(
  <MonitorNamesProvider>
    <InputComputerAssignmentsProvider>
      <ComputerDisplayProvider>{quickView ? <QuickPanel /> : <App />}</ComputerDisplayProvider>
    </InputComputerAssignmentsProvider>
  </MonitorNamesProvider>,
);
