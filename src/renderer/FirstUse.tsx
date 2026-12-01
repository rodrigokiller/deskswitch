import type { ReactNode } from "react";
import { isBuiltIn, type InventoryEntry } from "../shared/monitor";
import type { Messages } from "../shared/locale";
import { entryInputs } from "../shared/monitorInputs";
import { availableComputerInputs } from "../shared/inputComputer";
import { useMonitorNames } from "./MonitorNames";
import { Plate, PlateTop } from "./Plate";
import { State, type StateKind } from "./status";
import { ordinal, portName, unnamed } from "./format";

/** The first monitor whose inputs can be named after computers, if any. */
export function nameableMonitor(entries: InventoryEntry[]) {
  return entries.find((entry) => availableComputerInputs(entry).length > 0);
}

// What one monitor told this computer, in words: it answers and these are its inputs, it answers without a list
// that can be used, or it stayed silent, with what to do about it.
function found(entry: InventoryEntry, probing: boolean, scanning: boolean, text: Messages): { kind: StateKind; line: ReactNode; silent?: true } {
  if (isBuiltIn(entry.target)) return { kind: "unavailable", line: text.firstBuiltIn };
  if (!entry.target.pathKnown) return { kind: "unavailable", line: text.noPath };
  const { reading } = entry;
  if (probing || (scanning && (!reading || entry.stale))) return { kind: "running", line: text.reading };
  // A value that names no input is still an answer: the monitor talks.
  if (!reading || (reading.issue && reading.issue !== "unknownInput")) return { kind: "error", line: text.firstSilent, silent: true };
  const fixed = entryInputs(entry);
  if (fixed.issue || reading.issue || !fixed.ports.length) return { kind: "unknown", line: text.firstAnswersNoList };
  return {
    kind: "confirmed",
    line: (
      <>
        {text.firstAnswers}{" "}
        {fixed.ports.map((code, index) => (
          <span key={code}>
            {index > 0 && ", "}
            <b>{portName(entry, code, true)}</b>
          </span>
        ))}
      </>
    ),
  };
}

// The first-use guide: a plate like Sobre, shown once when the app first opens on a computer and kept in Sobre
// afterwards. It only reads: what each monitor answered, then two optional steps that lead to where they are done.
export function FirstUse({
  entries,
  text,
  busy,
  scanning,
  locked,
  read,
  nameComputers,
  openSync,
  onClose,
}: {
  entries: InventoryEntry[];
  text: Messages;
  busy: string | null;
  scanning: boolean;
  locked: boolean;
  read: (id: string) => void;
  nameComputers: () => void;
  openSync: () => void;
  onClose: () => void;
}) {
  const names = useMonitorNames();
  const online = entries.filter((entry) => entry.online);
  return (
    <Plate labelledBy="first-name" wide onClose={onClose}>
      <PlateTop id="first-name" line={text.firstTitle} close={text.aboutClose} onClose={onClose} />
      <div className="first">
        <p className="about-what">{text.firstIntro}</p>
        <section className="first-step" aria-labelledby="first-monitors">
          <div className="first-head">
            <span className="ord live">1</span>
            <h3 className="label" id="first-monitors">
              {text.firstMonitors}
            </h3>
          </div>
          {online.length ? (
            <ul className="first-rows">
              {online.map((entry) => {
                const state = found(entry, busy === entry.target.id, scanning, text);
                return (
                  <li className="first-row" key={entry.target.id}>
                    <span className="ord">{ordinal(entries.indexOf(entry))}</span>
                    <strong title={names.forTarget(entry.target) || undefined}>{names.forTarget(entry.target) || unnamed(entry.target, text)}</strong>
                    <State kind={state.kind}>{state.line}</State>
                    {state.silent && (
                      <button className="btn small" type="button" disabled={locked} onClick={() => read(entry.target.id)}>
                        {text.firstReadAgain}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="muted">{scanning ? text.loading : text.firstNone}</p>
          )}
        </section>
        <section className="first-step" aria-labelledby="first-computers">
          <div className="first-head">
            <span className="ord">2</span>
            <h3 className="label" id="first-computers">
              {text.firstComputers}
            </h3>
            <small>{text.firstOptional}</small>
          </div>
          <div className="first-line">
            <span>{text.firstComputersText}</span>
            <button className="btn" type="button" disabled={!nameableMonitor(entries)} onClick={nameComputers}>
              {text.firstComputersGo}
            </button>
          </div>
        </section>
        <section className="first-step" aria-labelledby="first-pair">
          <div className="first-head">
            <span className="ord">3</span>
            <h3 className="label" id="first-pair">
              {text.firstPair}
            </h3>
            <small>{text.firstOptional}</small>
          </div>
          <div className="first-line">
            <span>{text.firstPairText}</span>
            <button className="btn" type="button" onClick={openSync}>
              {text.firstPairGo}
            </button>
          </div>
        </section>
        <div className="first-foot">
          <button className="btn primary" type="button" autoFocus onClick={onClose}>
            {text.firstStart}
          </button>
          <span className="fine">{text.firstLater}</span>
        </div>
      </div>
    </Plate>
  );
}
