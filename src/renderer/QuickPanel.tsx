import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { dictionaries, quietMessages, resolveLocale } from "../shared/locale";
import { inputLabel, samsungInputLabel } from "../shared/monitor";
import { ownLabel } from "../shared/monitorInputs";
import { computerForInput } from "../shared/inputComputer";
import { listedProfiles, type InputProfile } from "../shared/profiles";
import { Shortcut } from "./ShortcutField";
import type { KnownDisplay, ProfileOutcome } from "../shared/api";
import { PictureBoard, type BoardMonitor } from "./PictureBoard";
import { useMonitorNames } from "./MonitorNames";
import { useInputComputerAssignments } from "./InputComputerAssignments";
import { usePreference } from "./preferences";
import { State, type StateKind } from "./status";
import { Mark, icons } from "./icons";
import { AwakeControl, useAwake } from "./Awake";
import { useSync } from "./useSync";
import { ordinal, unnamed } from "./format";
import { QuickKeys } from "./QuickKeys";

// The quick panel by the clock: every monitor's inputs and brightness, the profiles, Keep awake and a way into the main
// window. It reads what the main process already knows (monitors and their confirmed inputs) and reads levels fresh
// on each opening.
export function QuickPanel() {
  const [theme] = usePreference("theme", ["system", "light", "dark"]),
    [language] = usePreference("language", ["system", "pt-BR", "en"]);
  const locale = resolveLocale(language === "system" ? navigator.language : language);
  const awake = useAwake();
  // Coffee break: hidden, Keep awake has no part of the panel, and the profiles that only set it are not listed.
  const awakeHidden = awake.view.settings.hidden;
  const text = useMemo(() => (awakeHidden ? quietMessages(dictionaries[locale]) : dictionaries[locale]), [awakeHidden, locale]);
  const names = useMonitorNames();
  const { assignments, load: loadComputers } = useInputComputerAssignments();
  const [known, setKnown] = useState<KnownDisplay[] | null>(null);
  const [allProfiles, setProfiles] = useState<InputProfile[]>([]);
  const profiles = listedProfiles(allProfiles, awakeHidden);
  const [opened, setOpened] = useState(0);
  const [switching, setSwitching] = useState(false);
  const [outcome, setOutcome] = useState<{ id: string; kind: StateKind; message: string } | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const sync = useSync();

  useLayoutEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.view = "quick";
  }, [locale, theme]);
  // Each opening refreshes what the panel shows; nothing here writes until a control is used.
  useEffect(() => {
    const refresh = () => {
      setOpened((value) => value + 1);
      window.api.getKnownDisplays().then(setKnown, () => setKnown([]));
      window.api.listProfiles().then(
        (listing) => setProfiles(listing.profiles),
        () => setProfiles([]),
      );
      void names.load();
      void loadComputers();
    };
    refresh();
    const offShown = window.api.onQuickShown(refresh);
    const offKnown = window.api.onKnownDisplays(setKnown);
    const offProfiles = window.api.onProfiles((listing) => setProfiles(listing.profiles));
    const offOutcome = window.api.onProfileOutcome((result: ProfileOutcome) => {
      // A profile may have moved levels: read them again.
      if (!result.busy) setOpened((value) => value + 1);
      setOutcome({
        id: result.id,
        kind: result.busy ? "error" : result.confirmed === result.total ? "confirmed" : "error",
        message: `${result.name}: ${result.busy ? text.quickProfileBusy : `${result.confirmed}/${result.total} ${text.quickProfileConfirmed}`}`,
      });
    });
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") void window.api.hideQuick();
    };
    window.addEventListener("keydown", escape);
    return () => {
      offShown();
      offKnown();
      offProfiles();
      offOutcome();
      window.removeEventListener("keydown", escape);
    };
  }, [text]);
  // The window takes the height of its content.
  useEffect(() => {
    const element = panel.current;
    if (!element) return;
    const observer = new ResizeObserver(() => void window.api.resizeQuick(Math.ceil(element.getBoundingClientRect().height)).catch(() => {}));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // With keys, the lit key says the port and the name beside it only the computer; without them, both in words.
  const monitors = (known ?? []).map((item, index): BoardMonitor => {
    const port =
      item.input === null
        ? undefined
        : (item.verifiedSamsungInputs && samsungInputLabel(item.input)) || (!item.verifiedSamsungInputs && ownLabel(item.target.own, item.input)) || inputLabel(item.input, item.mappingIssue);
    const computer = item.input === null ? undefined : computerForInput(item.target, item.input, assignments);
    const keys = item.ports.length > 0 && (!item.mappingIssue || !!item.verifiedSamsungInputs);
    return {
      id: item.target.id,
      name: item.target.name,
      title: names.forTarget(item.target) || unnamed(item.target, text),
      ordinal: ordinal(index),
      hdr: !!item.target.hdr,
      detail: keys ? computer : port && (computer ? `${port} · ${computer}` : port),
      keys: keys && (
        <QuickKeys
          item={item}
          index={index}
          text={text}
          locked={switching}
          busy={(on) => {
            setSwitching(on);
            if (!on) window.api.getKnownDisplays().then(setKnown, () => {});
          }}
        />
      ),
    };
  });
  return (
    <div className="quick-panel" ref={panel}>
      <header className="quick-head">
        <span className="brand">
          <Mark />
          <span>DeskSwitch</span>
        </span>
        <button className="btn quiet small" type="button" onClick={() => void window.api.openMainWindow()}>
          {text.quickOpen}
          {icons.arrow}
        </button>
      </header>
      {known === null ? null : monitors.length ? <PictureBoard key={opened} monitors={monitors.filter((monitor) => monitor.name)} text={text} /> : <p className="notice">{text.quickNoMonitors}</p>}
      <section className="quick-profiles" aria-label={text.quickProfiles}>
        <h3 className="label">{text.quickProfiles}</h3>
        {profiles.length ? (
          <div className="quick-keys">
            {profiles.map((item) => (
              <button
                key={item.id}
                type="button"
                className="quick-key"
                aria-label={`${text.apply}: ${item.name}`}
                onClick={() =>
                  void window.api.runProfile(item.id).then(
                    (sent) => setOutcome({ id: item.id, kind: sent ? "running" : "error", message: `${item.name}: ${sent ? text.quickProfileSent : text.quickProfileBusy}` }),
                    () => setOutcome({ id: item.id, kind: "error", message: `${item.name}: ${text.quickProfileBusy}` }),
                  )
                }
              >
                {icons.bolt}
                <span>{item.name}</span>
                {item.shortcut !== undefined && <Shortcut accelerator={item.shortcut} text={text} />}
              </button>
            ))}
          </div>
        ) : (
          <p className="muted">{text.noProfiles}</p>
        )}
        <p className="fader-status" role="status">
          {outcome && <State kind={outcome.kind}>{outcome.message}</State>}
        </p>
      </section>
      {!awakeHidden && (
        <section className="quick-awake" aria-label={text.awakeTitle}>
          <h3 className="label">{text.awakeTitle}</h3>
          <AwakeControl awake={awake} sync={sync.view} text={text} />
        </section>
      )}
    </div>
  );
}
