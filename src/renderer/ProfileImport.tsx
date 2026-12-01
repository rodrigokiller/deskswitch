import { useEffect, useId, useRef, useState } from "react";
import type { InventoryEntry } from "../shared/monitor";
import { hasInput } from "../shared/profiles";
import { importableName, importName, type ImportCandidate, type ImportResult, type ProfileOffer } from "../shared/profileImport";
import { shortcutKeys } from "../shared/shortcuts";
import type { Messages } from "../shared/locale";
import { assignmentPort } from "./format";
import { BlockHead } from "./ui";
import { icons } from "./icons";
import { Glyph, State } from "./status";
import { useMonitorNames } from "./MonitorNames";
import { LevelChips } from "./LevelChips";
import { awakeComputerName, awakeModeLabel } from "./ProfileAwakeFields";
import { useAwakeHidden } from "./Awake";
import { scheduleSummary } from "./ProfileScheduleFields";

const fill = (message: string, values: Record<string, string | number>) => message.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));
const pickKey = (peer: string, id: string) => JSON.stringify([peer, id]);

// One profile of a paired computer, as it would be saved here. One that cannot come is a single hatched line with the
// reason; one that can shows its monitors, what stays out and what stays behind, and a box to mark it. The pencil
// gives the copy a name of the owner's choosing; giving one marks the row.
function Row({
  candidate,
  peer,
  checked,
  toggle,
  chosen,
  rename,
  taken,
  entries,
  text,
}: {
  candidate: ImportCandidate;
  peer: string;
  checked: boolean;
  toggle: () => void;
  /** The name the owner typed for the copy, if any. */
  chosen: string | undefined;
  rename: (name: string | null) => void;
  /** Names of the profiles saved here. */
  taken: string[];
  entries: InventoryEntry[];
  text: Messages;
}) {
  const names = useMonitorNames();
  const hidden = useAwakeHidden();
  const id = useId();
  const [editing, setEditing] = useState(false);
  if (candidate.status !== "ready") {
    const same = candidate.status === "same";
    const label = !same
      ? text.importEmpty
      : candidate.existing && candidate.existing.toLocaleLowerCase() !== candidate.name.toLocaleLowerCase()
        ? fill(text.importSameAs, { name: candidate.existing })
        : text.importSame;
    return (
      <li className="import-row" data-blocked>
        <span className="tick" aria-hidden="true" />
        <div className="import-main">
          <div className="import-name">
            <span>{candidate.name}</span>
            <State kind={same ? "confirmed" : "unavailable"}>{label}</State>
          </div>
        </div>
      </li>
    );
  }
  const behind = candidate.shortcut && candidate.schedule ? text.importNoShortcutSchedule : candidate.shortcut ? text.importNoShortcut : candidate.schedule ? text.importNoSchedule : null;
  const stays = fill(text.importStays, { peer });
  const shown = chosen ?? candidate.name;
  // A name taken here, typed or not, gets the copy's name.
  const saveAs = importName(shown, taken, peer, text.importCopyName);
  const commit = (value: string) => {
    const next = importableName(value);
    setEditing(false);
    // Cleared, or left as the name it would get anyway, it goes back to the profile's own.
    const custom = next && next !== candidate.name && next !== importName(candidate.name, taken, peer, text.importCopyName) ? next : null;
    rename(custom);
    if (custom && !checked) toggle();
  };
  return (
    // The whole row marks it; the box and the name are the labelled control.
    <li className="import-row" data-checked={checked || undefined} onClick={(event) => !(event.target as Element).closest("label, input, button") && toggle()}>
      <input id={id} className="sr-only" type="checkbox" checked={checked} onChange={toggle} />
      <label className="tick" htmlFor={id} aria-hidden="true">
        {icons.check}
      </label>
      <div className="import-main">
        <div className="import-name">
          {editing ? (
            <input
              className="field import-rename"
              aria-label={text.importRename}
              maxLength={64}
              defaultValue={saveAs}
              autoFocus
              onFocus={(event) => event.currentTarget.select()}
              onBlur={(event) => commit(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") commit(event.currentTarget.value);
                else if (event.key === "Escape") setEditing(false);
              }}
            />
          ) : (
            <>
              <label htmlFor={id}>{shown}</label>
              <button className="icon-btn" type="button" aria-label={`${text.importRename}: ${shown}`} title={text.importRename} onClick={() => setEditing(true)}>
                {icons.pencil}
              </button>
            </>
          )}
          {candidate.shortcut && (
            <kbd className="shortcut num" data-left title={stays}>
              {shortcutKeys(candidate.shortcut).join("+")}
            </kbd>
          )}
        </div>
        <ul className="chips">
          {candidate.targets.map((target) => (
            <li key={target.path} className="chip">
              <span>{names.forAssignment(target) || text.name}</span>
              {hasInput(target) && <b title={assignmentPort(target, entries, false)}>{assignmentPort(target, entries)}</b>}
              <LevelChips assignment={target} text={text} />
            </li>
          ))}
          {(hidden ? [] : (candidate.awake ?? [])).map((item) => (
            <li key={`awake:${item.computer}`} className="chip awake-chip">
              {icons.eye}
              <span>{awakeComputerName(item, text)}</span>
              <b>{awakeModeLabel(item.mode, text)}</b>
              <span className="sr-only"> · {text.awakeTitle}</span>
            </li>
          ))}
          {candidate.left.map((item, index) => (
            <li key={`left:${index}`} className="chip" data-out>
              <Glyph kind="unavailable" />
              <span>{item.name}</span>
            </li>
          ))}
          {candidate.schedule && (
            <li className="chip awake-chip schedule-chip" data-left title={stays}>
              {icons.clock}
              <b>{scheduleSummary(candidate.schedule, text)}</b>
            </li>
          )}
        </ul>
        {saveAs !== shown && (
          <p className="import-note">
            {text.importSaveAsLead} <strong>{saveAs}</strong>: {text.importSaveAsTail}
          </p>
        )}
        {candidate.left.map((item, index) => (
          <p className="import-note" key={index}>
            <strong>{item.name}</strong> {item.unseen ? fill(text.importUnseenTail, { peer }) : text.importLeftTail}
          </p>
        ))}
        {behind && <p className="import-note">{behind}</p>}
      </div>
    </li>
  );
}

// Profiles of the paired computers, read when this opens. Nothing is saved until the owner marks and confirms, and
// importing only saves: no monitor changes.
export function ProfileImport({
  entries,
  text,
  taken,
  close,
  done,
  openSync,
}: {
  entries: InventoryEntry[];
  text: Messages;
  /** Names of the profiles saved here: a copy with one of them is told apart. */
  taken: string[];
  close: () => void;
  done: (results: ImportResult[]) => void;
  openSync: () => void;
}) {
  const [offers, setOffers] = useState<ProfileOffer[] | null>(null);
  const [problem, setProblem] = useState<"read" | "import" | null>(null);
  const [marked, setMarked] = useState<ReadonlySet<string>>(new Set());
  const [chosen, setChosen] = useState<ReadonlyMap<string, string>>(new Map());
  const [busy, setBusy] = useState(false);
  const hidden = useAwakeHidden();
  const live = useRef(true);
  async function read() {
    setOffers(null);
    try {
      const next = await window.api.profileOffers();
      if (!live.current) return;
      setOffers(next);
      // A mark survives a new reading only while its profile can still come.
      const ready = new Set(next.flatMap((offer) => offer.profiles.filter((item) => item.status === "ready").map((item) => pickKey(offer.peer.id, item.id))));
      setMarked((old) => new Set([...old].filter((key) => ready.has(key))));
    } catch {
      if (!live.current) return;
      setOffers([]);
      setProblem("read");
    }
  }
  useEffect(() => {
    live.current = true;
    void read();
    return () => {
      live.current = false;
    };
  }, []);
  // Hidden by Coffee break, a profile that only sets Keep awake is not listed here either.
  const listed = (offer: ProfileOffer) => offer.profiles.filter((item) => !hidden || item.targets.length > 0 || item.left.length > 0);
  const picks = (offers ?? []).flatMap((offer) =>
    listed(offer).flatMap((item) => {
      const key = pickKey(offer.peer.id, item.id);
      return marked.has(key) ? [{ peer: offer.peer.id, id: item.id, ...(chosen.has(key) ? { name: chosen.get(key)! } : {}) }] : [];
    }),
  );
  async function run() {
    if (!picks.length || busy) return;
    setBusy(true);
    setProblem(null);
    try {
      const results = await window.api.importProfiles(picks);
      if (live.current) done(results);
    } catch {
      if (!live.current) return;
      await read();
      if (live.current) setProblem("import");
    } finally {
      if (live.current) setBusy(false);
    }
  }
  const retry = (
    <button className="btn" type="button" onClick={() => (setProblem(null), void read())}>
      {text.retry}
    </button>
  );
  return (
    <section className="import" aria-busy={offers === null || busy}>
      <BlockHead text={text} help={text.importHelp} title={<h2 className="label">{text.importTitle}</h2>} />
      <p className="muted">{text.importIntro}</p>
      {problem && (
        <p className="notice warn" role="alert">
          <span>{problem === "read" ? text.importReadFailed : text.importFailed}</span>
          {problem === "read" && retry}
        </p>
      )}
      {offers === null && <State kind="running">{text.importReading}</State>}
      {offers && !offers.length && problem !== "read" && (
        <p className="notice">
          <span>{text.importNoPeers}</span>
          <button className="btn" type="button" onClick={openSync}>
            {text.importOpenSync}
          </button>
        </p>
      )}
      {offers?.map((offer) => {
        const rows = listed(offer);
        const ready = rows.filter((item) => item.status === "ready").map((item) => pickKey(offer.peer.id, item.id));
        const all = ready.length > 0 && ready.every((key) => marked.has(key));
        return (
          <section className="import-peer" key={offer.peer.id}>
            <div className="import-peer-head">
              <h3>{offer.peer.name}</h3>
              <State kind={offer.state === "offline" ? "unavailable" : "confirmed"}>{offer.state === "offline" ? text.syncOffline : text.syncOnline}</State>
              {ready.length > 0 && (
                <button
                  className="btn small quiet"
                  type="button"
                  disabled={busy}
                  onClick={() => setMarked((old) => new Set(all ? [...old].filter((key) => !ready.includes(key)) : [...old, ...ready]))}
                >
                  {all ? text.importClear : text.importAll}
                </button>
              )}
            </div>
            {offer.state === "offline" && <p className="fine">{text.importOffline}</p>}
            {offer.state === "old" && <p className="fine">{text.importOld}</p>}
            {offer.state === "noAnswer" && (
              <p className="import-problem">
                <State kind="error">{text.importNoAnswer}</State>
                {retry}
              </p>
            )}
            {offer.state === "ready" && !rows.length && <p className="fine">{text.importNone}</p>}
            {rows.length > 0 && (
              <ul className="import-rows">
                {rows.map((item) => {
                  const key = pickKey(offer.peer.id, item.id);
                  return (
                    <Row
                      key={item.id}
                      candidate={item}
                      peer={offer.peer.name}
                      checked={marked.has(key)}
                      toggle={() => !busy && setMarked((old) => new Set(old.has(key) ? [...old].filter((other) => other !== key) : [...old, key]))}
                      chosen={chosen.get(key)}
                      rename={(name) => setChosen((old) => new Map([...old].filter(([other]) => other !== key).concat(name ? [[key, name]] : [])))}
                      taken={taken}
                      entries={entries}
                      text={text}
                    />
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}
      {offers && (
        <div className="editor-actions">
          <button className="btn primary" type="button" disabled={!picks.length || busy} onClick={() => void run()}>
            {picks.length === 0 ? text.importRunNone : picks.length === 1 ? text.importRunOne : fill(text.importRunMany, { count: picks.length })}
          </button>
          <button className="btn" type="button" disabled={busy} onClick={close}>
            {text.cancel}
          </button>
          <span className="fine">{text.importHarmless}</span>
        </div>
      )}
    </section>
  );
}

function screens(item: ImportResult, text: Messages) {
  if (!item.total) return "";
  if (item.kept < item.total) return fill(text.importScreensPart, { kept: item.kept, total: item.total });
  return item.total === 1 ? text.importScreensOne : fill(text.importScreensMany, { count: item.total });
}

// How the import ended, one row per profile: what came, under which name, and what stayed out.
export function ImportResults({ results, text }: { results: ImportResult[]; text: Messages }) {
  const peers = [...new Set(results.map((item) => item.peer))];
  return (
    <section className="results" role="status">
      <h3 className="results-title">
        <span className="label">{text.importResult}</span>
        <strong>{peers.join(", ")}</strong>
      </h3>
      <ul className="result-rows">
        {results.map((item, index) => (
          <li className="import-result" key={index}>
            <strong className="result-name">{item.status === "imported" ? item.saveAs : item.name}</strong>
            <span className="muted">{item.status === "imported" && screens(item, text)}</span>
            <div className="import-states">
              {item.status === "imported" && <State kind="confirmed">{item.saveAs !== item.name ? fill(text.importDoneRenamed, { name: item.name }) : text.importDone}</State>}
              {item.status === "imported" &&
                item.left.map((left, at) => (
                  <State key={at} kind="unavailable">
                    {fill(left.unseen ? text.importResultUnseen : text.importResultLeft, { name: left.name, peer: item.peer })}
                  </State>
                ))}
              {item.status === "same" && <State kind="unavailable">{fill(text.importResultSame, { name: item.existing ?? item.name })}</State>}
              {item.status === "failed" && <State kind="error">{text.importResultFailed}</State>}
            </div>
          </li>
        ))}
      </ul>
      {results.some((item) => item.status === "imported") && <p className="fine">{text.importResultNote}</p>}
    </section>
  );
}
