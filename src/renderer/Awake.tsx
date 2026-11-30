import { createContext, useContext, useEffect, useId, useRef, useState } from "react";
import { awakeDurations, emptyAwakeView, liveManual, untilClock, untilIn, type AwakeManual, type AwakeState, type AwakeSummary, type AwakeView } from "../shared/awake";
import type { Messages } from "../shared/locale";
import type { SyncView } from "../shared/sync";
import { State, type StateKind } from "./status";
import { Segmented } from "./ui";
import { icons } from "./icons";

export function useAwake() {
  const [view, setView] = useState<AwakeView>(emptyAwakeView);
  useEffect(() => {
    let live = true;
    window.api.getAwake().then(
      (current) => live && setView(current),
      () => {},
    );
    const off = window.api.onAwake(setView);
    return () => {
      live = false;
      off();
    };
  }, []);
  return { view, setView };
}
export type Awake = ReturnType<typeof useAwake>;
/** Coffee break: true while Keep awake is hidden on this computer. Whatever would show or name it reads this. */
export const AwakeHidden = createContext(false);
export const useAwakeHidden = () => useContext(AwakeHidden);

const clock = (at: number) => new Date(at).toLocaleTimeString(document.documentElement.lang, { hour: "2-digit", minute: "2-digit" });
const durationLabel = (minutes: (typeof awakeDurations)[number], text: Messages) => ({ 30: text.awake30, 60: text.awake60, 120: text.awake120, 240: text.awake240 })[minutes];

/** This computer's state in words, with its lamp: lit while held awake, unlit when Windows may sleep, amber when a guard holds it back. */
export function awakeLine(state: AwakeState | AwakeSummary, text: Messages, program?: string | null): { kind: StateKind; label: string } {
  if (state.blocked) return { kind: "error", label: state.blocked === "battery" ? text.awakePausedBattery : text.awakePausedUnplugged };
  if (!state.active) return { kind: "idle", label: text.awakeNormal };
  if (state.until !== null) return { kind: "confirmed", label: `${text.awakeOnUntil} ${clock(state.until)}` };
  if (state.reasons.includes("manual")) return { kind: "confirmed", label: text.awakeOn };
  if (state.reasons.includes("program")) return { kind: "confirmed", label: program ? text.awakeOnProgram.replace("{program}", program) : text.awakeOn };
  if (state.reasons.includes("screen")) return { kind: "confirmed", label: text.awakeOnScreen };
  return { kind: "confirmed", label: text.awakeOn };
}
function nextHour() {
  const at = new Date(Date.now() + 2 * 3_600_000);
  return `${String(at.getHours()).padStart(2, "0")}:00`;
}

// The manual modes for this computer, or for every connected paired computer at once, and how each one stands.
export function AwakeControl({ awake, sync, text }: { awake: Awake; sync: SyncView; text: Messages }) {
  const { view } = awake;
  const [everyone, setEveryone] = useState(false);
  const [time, setTime] = useState(nextHour);
  const [problem, setProblem] = useState<string | null>(null);
  const timeId = useId();
  const online = sync.peers.filter((peer) => peer.online);
  const manual = liveManual(view.settings.manual, Date.now());
  const line = awakeLine(view.state, text, view.state.program);
  async function apply(next: AwakeManual) {
    setProblem(null);
    try {
      const change = await window.api.setAwake(next, everyone && online.length > 0);
      awake.setView(change.view);
      const missed = change.peers.filter((peer) => !peer.done);
      if (missed.length) setProblem(`${missed.map((peer) => peer.name).join(", ")}: ${text.awakePeerNoAnswer}`);
    } catch {
      setProblem(text.awakeError);
    }
  }
  return (
    <div className="awake">
      {online.length > 0 && (
        <div className="awake-scope">
          <span className="label">{text.awakeScope}</span>
          <Segmented
            label={text.awakeScope}
            value={everyone ? "all" : "this"}
            onChange={(value) => setEveryone(value === "all")}
            options={[
              { value: "this", label: text.awakeScopeThis },
              { value: "all", label: text.awakeScopeAll },
            ]}
          />
        </div>
      )}
      <Segmented
        label={text.awakeTitle}
        value={manual.mode === "until" ? "until" : manual.mode}
        onChange={(value) => void apply(value === "off" ? { mode: "off" } : value === "on" ? { mode: "on" } : untilIn(Date.now(), Number(value)))}
        options={[
          { value: "off", label: text.awakeOff },
          ...awakeDurations.map((minutes) => ({ value: String(minutes), label: durationLabel(minutes, text) })),
          { value: "on", label: text.awakeAlways },
        ]}
      />
      <form
        className="awake-until"
        onSubmit={(event) => {
          event.preventDefault();
          const [hours, minutes] = time.split(":").map(Number);
          if (Number.isInteger(hours) && Number.isInteger(minutes)) void apply(untilClock(Date.now(), hours!, minutes!));
        }}
      >
        <label htmlFor={timeId}>{text.awakeUntilLabel}</label>
        <input id={timeId} className="field num" type="time" required value={time} onChange={(event) => setTime(event.currentTarget.value)} />
        <button className="btn small" type="submit">
          {text.awakeUntilApply}
        </button>
      </form>
      <ul className="awake-computers">
        <li>
          <strong>{text.awakeThis}</strong>
          <State kind={line.kind}>{line.label}</State>
        </li>
        {sync.peers.map((peer) => {
          const state = peer.online ? peer.state?.awake : undefined;
          const peerLine: { kind: StateKind; label: string } = !peer.online
            ? { kind: "unavailable", label: text.awakePeerOffline }
            : !state
              ? { kind: "unknown", label: text.awakePeerOld }
              : awakeLine(state, text);
          return (
            <li key={peer.id}>
              <strong>{peer.name}</strong>
              <State kind={peerLine.kind}>{peerLine.label}</State>
            </li>
          );
        })}
      </ul>
      {problem && (
        <p className="notice warn" role="alert">
          <span>{problem}</span>
        </p>
      )}
    </div>
  );
}

// The latch in the title bar: an eye that fills while this computer is held awake, with the end time when there is
// one. It opens the same control in a panel under the bar.
export function AwakeButton({ awake, sync, text, openSettings }: { awake: Awake; sync: SyncView; text: Messages; openSettings: () => void }) {
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const { state } = awake.view;
  useEffect(() => {
    if (!open) return;
    panel.current?.querySelector<HTMLElement>("button[aria-pressed=true], button")?.focus();
    const outside = (event: PointerEvent) => {
      if (!panel.current?.contains(event.target as Node) && !button.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  const line = awakeLine(state, text, state.program);
  return (
    <>
      <button
        ref={button}
        className="awake-btn"
        type="button"
        data-active={state.active || undefined}
        data-blocked={state.blocked || undefined}
        aria-expanded={open}
        aria-label={`${text.awakeTitle}: ${line.label}`}
        title={`${text.awakeTitle}: ${line.label}`}
        onClick={() => setOpen(!open)}
      >
        {icons.eye}
        {state.active && <span className="awake-btn-text">{state.until !== null ? clock(state.until) : text.awakeOn}</span>}
      </button>
      {open && (
        <div className="awake-panel" ref={panel} role="dialog" aria-label={text.awakeTitle}>
          <div className="block-head">
            <h2 className="label">{text.awakeTitle}</h2>
            <div className="block-tools">
              <button
                className="btn quiet small"
                type="button"
                onClick={() => {
                  setOpen(false);
                  openSettings();
                }}
              >
                {text.awakeOptions}
                {icons.arrow}
              </button>
            </div>
          </div>
          <AwakeControl awake={awake} sync={sync} text={text} />
        </div>
      )}
    </>
  );
}
