import { useState } from "react";
import { validInput } from "../shared/inputSwitch";
import { inputLabel, type InventoryEntry } from "../shared/monitor";
import { maxInputLabel, maxOwnInputs, validInputLabel, type OwnInput } from "../shared/monitorInputs";
import type { Messages } from "../shared/locale";
import { icons } from "./icons";
import { State } from "./status";
import { Segmented } from "./ui";
import { inputShort } from "./format";

const fill = (message: string, values: Record<string, string>) => message.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? "");
export const hexCode = (code: number) => `0x${code.toString(16).toUpperCase().padStart(2, "0")}`;
const day = (at: number) => new Date(at).toLocaleDateString(document.documentElement.lang, { day: "2-digit", month: "2-digit" });

// The owner's inputs for one monitor: a name for each code. A code comes from a reading (the input the monitor is on
// now) or is typed; a typed one stays marked until this computer reads it there. Saving changes no monitor.
export function OwnInputsEditor({ entry, text, close }: { entry: InventoryEntry; text: Messages; close: () => void }) {
  const { target, reading } = entry;
  const saved = target.own;
  // A list that contradicts the reading, or no list at all, is replaced; a short one is added to.
  const [replace, setReplace] = useState(saved?.replace ?? (entry.mappingIssue === "inputConflict" || !entry.lastPorts.length));
  const [rows, setRows] = useState<OwnInput[]>(saved?.inputs ?? []);
  const [code, setCode] = useState("");
  const [problem, setProblem] = useState<"code" | "taken" | "names" | "save" | null>(null);
  const [busy, setBusy] = useState(false);
  const current = entry.online && !entry.stale && reading && !reading.issue && validInput(reading.input) ? reading.input : null;
  const said = entry.lastPorts;
  const full = rows.length >= maxOwnInputs;
  const add = (value: number) => {
    if (rows.some((row) => row.code === value)) return setProblem("taken");
    // A standard code keeps its usual name as a start; any other is named after the code.
    const usual = inputLabel(value);
    setRows([...rows, { code: value, label: usual.startsWith("VCP") ? fill(text.ownDefaultName, { code: hexCode(value) }) : usual }]);
    setProblem(null);
  };
  const addTyped = () => {
    const value = /^(0x)?[\da-f]{1,2}$/i.test(code.trim()) ? parseInt(code.trim().replace(/^0x/i, ""), 16) : NaN;
    if (!validInput(value)) return setProblem("code");
    add(value);
    setCode("");
  };
  async function save(inputs: OwnInput[] | null) {
    const named = inputs?.map((row) => ({ code: row.code, label: row.label.trim() }));
    if (named && (named.some((row) => !validInputLabel(row.label)) || new Set(named.map((row) => row.label.toLocaleLowerCase())).size !== named.length)) return setProblem("names");
    setBusy(true);
    setProblem(null);
    try {
      await window.api.saveMonitorInputs(target.id, target.name, named?.length ? { replace, inputs: named } : null);
      close();
    } catch {
      setProblem("save");
      setBusy(false);
    }
  }
  const mismatch = current !== null && said.length > 0 && !said.includes(current);
  return (
    <form
      className="own"
      aria-label={text.ownEdit}
      onSubmit={(event) => {
        event.preventDefault();
        void save(rows);
      }}
    >
      <h3 className="label">{text.ownEdit}</h3>
      {said.length ? (
        <p className="own-said">
          <span>{text.ownSaid}</span>
          {said.map((port) => (
            <span key={port} className="key" data-struck={replace || undefined}>
              {inputShort(port)}
            </span>
          ))}
        </p>
      ) : (
        <p className="fine">{text.ownSaidNone}</p>
      )}
      <p className="fine">{mismatch ? fill(text.ownMismatch, { code: hexCode(current) }) : text.ownIntro}</p>
      {said.length > 0 && (
        <div className="own-line">
          <span>{text.ownReplace}</span>
          <Segmented
            label={text.ownReplace}
            value={replace ? "yes" : "no"}
            options={[
              { value: "yes", label: text.ownYes },
              { value: "no", label: text.ownNo },
            ]}
            onChange={(value) => setReplace(value === "yes")}
          />
        </div>
      )}
      {rows.length ? (
        <ul className="own-rows">
          {rows.map((row, index) => (
            <li key={row.code} className="own-row">
              <span className="own-code">{hexCode(row.code)}</span>
              <input
                className="field"
                aria-label={fill(text.ownNameField, { code: hexCode(row.code) })}
                maxLength={maxInputLabel}
                value={row.label}
                onChange={(event) => {
                  setProblem(null);
                  setRows(rows.map((item, at) => (at === index ? { ...item, label: event.target.value } : item)));
                }}
              />
              <button
                className="icon-btn small"
                type="button"
                aria-label={fill(text.ownRemove, { name: row.label || hexCode(row.code) })}
                title={fill(text.ownRemove, { name: row.label || hexCode(row.code) })}
                onClick={() => setRows(rows.filter((_, at) => at !== index))}
              >
                {icons.close}
              </button>
              <State kind={row.code === current ? "confirmed" : row.seenAt ? "stale" : "unknown"}>
                {row.code === current ? text.ownSeenNow : row.seenAt ? fill(text.ownSeenAt, { date: day(row.seenAt) }) : text.ownUnseen}
              </State>
            </li>
          ))}
        </ul>
      ) : (
        <p className="fine">{text.ownEmpty}</p>
      )}
      <div className="own-add">
        <button className="btn small" type="button" disabled={current === null || full || rows.some((row) => row.code === current)} onClick={() => current !== null && add(current)}>
          {icons.plus}
          {text.ownAddCurrent}
          {current !== null && <span className="num"> {hexCode(current)}</span>}
        </button>
        <span className="fine">{text.ownOrCode}</span>
        <input
          className="field"
          aria-label={text.ownCodeField}
          placeholder="0x11"
          maxLength={4}
          value={code}
          onChange={(event) => {
            setProblem(null);
            setCode(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            if (!full) addTyped();
          }}
        />
        <button className="btn small" type="button" disabled={full || !code.trim()} onClick={addTyped}>
          {text.ownAdd}
        </button>
      </div>
      {problem && (
        <p className="notice warn" role="alert">
          <span>{{ code: text.ownBadCode, taken: text.ownTaken, names: text.ownInvalid, save: text.ownSaveError }[problem]}</span>
        </p>
      )}
      <p className="fine">{text.ownHelp}</p>
      <div className="rename-actions">
        <button className="btn primary" type="submit" disabled={busy || (!rows.length && !saved)}>
          {text.ownSave}
        </button>
        <button className="btn" type="button" disabled={busy} onClick={close}>
          {text.cancel}
        </button>
        {saved && (
          <button className="btn quiet" type="button" disabled={busy} onClick={() => void save(null)}>
            {text.ownClear}
          </button>
        )}
      </div>
    </form>
  );
}
