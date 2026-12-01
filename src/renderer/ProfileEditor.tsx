import { useEffect, useState } from "react";
import { inputLabel, verifiedSamsungPorts, type InventoryEntry } from "../shared/monitor";
import { isProfile, type Assignment, type AssignmentLevels, type InputProfile } from "../shared/profiles";
import { ShortcutField } from "./ShortcutField";
import { shortcutOwner } from "./ShortcutSettings";
import { usePreferenceView } from "./usePreferences";
import { noLevels, type ImageFeature, type ImageLevels } from "../shared/imageLevels";
import type { Messages } from "../shared/locale";
import { entryInputs } from "../shared/monitorInputs";
import { assignmentPort, inputShort, ordinal, portName, unnamed, verifiedPorts } from "./format";
import { State } from "./status";
import { BlockHead } from "./ui";
import { useMonitorNames } from "./MonitorNames";
import { featureLabel, shownFeatures } from "./Picture";
import { LevelChips } from "./LevelChips";
import { ProfileAwakeFields } from "./ProfileAwakeFields";
import { useAwakeHidden } from "./Awake";
import { ProfileScheduleFields } from "./ProfileScheduleFields";

// Manual inputs are dashed: they are plans, not ports the monitor advertised. They stay out of the way until asked
// for, so each monitor shows its own ports first (asked by the owner on 01/12/2026).
const manualInputs = [15, 16, 17, 18, 3, 4, 1, 2];
type Row = { path: string; name: string; entry: InventoryEntry };

// The levels each monitor reports now, read once when the editor opens: they give each field its range and the
// "use current levels" button its values. Reading writes nothing.
function useCurrentLevels(rows: Row[]) {
  const [levels, setLevels] = useState<Map<string, ImageLevels>>(new Map());
  const key = rows.map((row) => `${row.path}\n${row.name}`).join("\n\n");
  useEffect(() => {
    let current = true;
    void (async () => {
      for (const row of rows) {
        let result: ImageLevels;
        try {
          result = await window.api.readPicture(row.path, row.name);
        } catch {
          result = { ...noLevels };
        }
        if (!current) return;
        setLevels((previous) => new Map(previous).set(row.path, result));
      }
    })();
    return () => {
      current = false;
    };
  }, [key]);
  return levels;
}

export function ProfileEditor({
  initial,
  profiles,
  entries,
  text,
  busy,
  cancel,
  save,
}: {
  initial: InputProfile;
  profiles: InputProfile[];
  entries: InventoryEntry[];
  text: Messages;
  busy: boolean;
  cancel: () => void;
  save: (value: InputProfile) => Promise<void>;
}) {
  const [name, setName] = useState(initial.name),
    [targets, setTargets] = useState(initial.targets),
    [shortcut, setShortcut] = useState(initial.shortcut),
    [awake, setAwake] = useState(initial.awake ?? []),
    [schedule, setSchedule] = useState(initial.schedule),
    // The monitors whose other inputs are on show.
    [others, setOthers] = useState<string[]>([]);
  const names = useMonitorNames();
  const prefs = usePreferenceView();
  // Hidden by Coffee break, a profile keeps its Keep awake as saved; the editor only leaves it out of sight.
  const awakeHidden = useAwakeHidden();
  const rows: Row[] = entries.filter((entry) => entry.online && entry.target.pathKnown).map((entry) => ({ path: entry.target.id, name: entry.target.name, entry }));
  const current = useCurrentLevels(rows);
  const missing = targets.filter((target) => !rows.some((row) => row.path === target.path && row.name === target.name));
  // One assignment per monitor keeps whatever the other half (input or picture) already holds.
  const edit = (row: Omit<Assignment, "input" | "levels">, change: (before: Assignment) => Assignment) =>
    setTargets((previous) => {
      const index = previous.findIndex((item) => item.path === row.path);
      const after = change(previous[index] ?? { path: row.path, name: row.name });
      const empty = after.input === undefined && !after.levels;
      if (index < 0) return empty ? previous : [...previous, after];
      return empty ? previous.filter((_, position) => position !== index) : previous.map((item, position) => (position === index ? after : item));
    });
  const setInput = (row: Omit<Assignment, "input" | "levels">, code: string) => edit(row, ({ input: _input, ...rest }) => ({ ...rest, ...(code ? { input: Number(code) } : {}) }));
  const setLevel = (row: Omit<Assignment, "input" | "levels">, feature: ImageFeature, value: number | undefined) =>
    edit(row, ({ levels, ...rest }) => {
      const next: AssignmentLevels = { ...levels };
      if (value === undefined) delete next[feature];
      else next[feature] = value;
      return { ...rest, ...(Object.keys(next).length ? { levels: next } : {}) };
    });
  const fillCurrent = () => {
    for (const row of rows) {
      const levels = current.get(row.path);
      if (!levels) continue;
      for (const feature of shownFeatures(row.entry.target.hdr, levels)) if (levels[feature]) setLevel(row, feature, levels[feature]!.current);
    }
  };
  const anyLevels = [...current.values()].some((levels) => levels.brightness || levels.contrast || levels.sdr);
  const value = { id: initial.id, name: name.trim(), targets, ...(shortcut !== undefined ? { shortcut } : {}), ...(awake.length ? { awake } : {}), ...(schedule ? { schedule } : {}) };
  return (
    <form
      className="editor"
      onSubmit={(event) => {
        event.preventDefault();
        if (isProfile(value) && !busy) void save(value);
      }}
    >
      <BlockHead text={text} help={text.inputsNote} title={<h2 className="label">{initial.name ? `${text.edit}: ${initial.name}` : text.newProfile}</h2>} />
      <label className="editor-name">
        <span className="label">{text.profileName}</span>
        <input className="field" autoFocus maxLength={64} required value={name} onChange={(event) => setName(event.target.value)} />
      </label>
      <div className="editor-shortcut">
        <span className="label">{text.profileShortcut}</span>
        <ShortcutField
          value={shortcut ?? null}
          label={text.profileShortcut}
          taken={shortcutOwner(text, prefs.view?.shortcuts, profiles, `profile:${initial.id}`, awakeHidden)}
          onChange={(accelerator) => {
            setShortcut(accelerator ?? undefined);
            return true;
          }}
          text={text}
        />
      </div>
      <div className="editor-inputs">
        <div className="editor-inputs-head">
          <h3 className="label">{text.profileChanges}</h3>
          <button className="btn quiet small" type="button" disabled={!anyLevels} onClick={fillCurrent}>
            {text.useCurrentLevels}
          </button>
        </div>
        <p className="fine">{text.keyLegend}</p>
        <p className="fine">{text.levelsNote}</p>
      </div>
      {entries.some((entry) => !entry.target.pathKnown) && <p className="notice">{text.omitUnsafe}</p>}
      {!rows.length && <p className="notice">{text.noEligible}</p>}
      <div className="assigns">
        {rows.map((row) => {
          const { entry, path, name } = row;
          const assignment = targets.find((item) => item.path === path && item.name === name);
          // The verified Samsung offers its proven inputs, as its keys do, whatever its own list says.
          const verified = verifiedPorts(entry);
          // So does a monitor with inputs its owner declared.
          const fixed = entryInputs(entry);
          const conflict = !!fixed.issue && !verified;
          const advertised = verified ? verifiedSamsungPorts : fixed.own ? fixed.ports : entry.stale ? [] : (entry.reading?.advertised ?? []);
          // The monitor's own ports: the list it declared and the input it was last seen on.
          const own = verified ? [...verifiedSamsungPorts] : fixed.own ? fixed.ports : [...new Set([...entry.lastPorts, ...(entry.lastInput !== null ? [entry.lastInput] : [])])];
          const extra = verified || conflict || fixed.own ? [] : manualInputs.filter((code) => !own.includes(code));
          // A monitor that declared nothing has only the manual ones to offer.
          const open = !own.length || others.includes(path);
          const options = [...new Set([...own, ...(open ? extra : []), ...(assignment?.input !== undefined ? [assignment.input] : [])])];
          const label = (code: number, short: boolean) => (verified || fixed.own ? portName(entry, code, short) : short ? inputShort(code, conflict) : inputLabel(code, conflict));
          const shown = names.forTarget(entry.target) || unnamed(entry.target, text);
          const levels = current.get(path);
          const features = shownFeatures(entry.target.hdr, levels ?? null).filter((feature) => levels?.[feature] || assignment?.levels?.[feature] !== undefined);
          return (
            <fieldset className="assign" key={path}>
              <legend className="sr-only">
                {shown} {entry.target.source}
              </legend>
              <div className="assign-target" aria-hidden="true">
                <span className="ord">{ordinal(entries.indexOf(entry))}</span>
                <span className="target-name">
                  <strong>{shown}</strong>
                  <small className="num">{entry.target.source}</small>
                </span>
              </div>
              <div className="assign-line">
                <span className="assign-label label">{text.profileInputRow}</span>
                <fieldset className="keys" disabled={conflict}>
                  <legend className="sr-only">{text.profileInputRow}</legend>
                  <label className="key skip">
                    <input className="sr-only" type="radio" name={path} value="" checked={assignment?.input === undefined} onChange={() => setInput({ path, name }, "")} />
                    <span>{text.unchanged}</span>
                  </label>
                  {options.map((code) => {
                    const manual = !advertised.includes(code);
                    return (
                      <label key={code} className="key" data-manual={manual || undefined} title={manual ? `${label(code, false)} · ${text.manualInput}` : label(code, false)}>
                        <input className="sr-only" type="radio" name={path} value={code} checked={assignment?.input === code} onChange={() => setInput({ path, name }, String(code))} />
                        <span>{label(code, true)}</span>
                        {manual && <span className="sr-only"> · {text.manualInput}</span>}
                      </label>
                    );
                  })}
                  {own.length > 0 && extra.length > 0 && (
                    <button
                      className="btn quiet small"
                      type="button"
                      aria-expanded={open}
                      title={text.otherInputsHint}
                      onClick={() => setOthers((previous) => (open ? previous.filter((item) => item !== path) : [...previous, path]))}
                    >
                      {open ? text.fewerInputs : text.otherInputs}
                    </button>
                  )}
                </fieldset>
              </div>
              {entry.mappingIssue && !verified && <p className="fine">{text[entry.mappingIssue]}</p>}
              <div className="assign-line">
                <span className="assign-label label">{text.profileLevelsRow}</span>
                <div className="level-fields">
                  {!levels ? (
                    <State kind="running">{text.levelsLoading}</State>
                  ) : !features.length ? (
                    <span className="fine">{text.levelsMissing}</span>
                  ) : (
                    features.map((feature) => {
                      const level = levels[feature];
                      const stored = assignment?.levels?.[feature];
                      return (
                        <label key={feature} className="level-field">
                          <span>{featureLabel(feature, text)}</span>
                          <input
                            className="field num"
                            type="number"
                            inputMode="numeric"
                            min={0}
                            max={level?.max}
                            placeholder={text.keepLevel}
                            aria-label={featureLabel(feature, text)}
                            value={stored ?? ""}
                            onChange={(event) => {
                              const raw = event.currentTarget.value;
                              const number = Math.round(Number(raw));
                              setLevel({ path, name }, feature, raw === "" || !Number.isFinite(number) ? undefined : Math.max(0, Math.min(level?.max ?? 0xffff, number)));
                            }}
                          />
                          {level && (
                            <small className="num" title={`${text.levelsOf} ${level.max}`}>
                              /{level.max}
                            </small>
                          )}
                        </label>
                      );
                    })
                  )}
                </div>
              </div>
            </fieldset>
          );
        })}
        {missing.map((target) => (
          <div className="assign missing" key={target.path}>
            <div className="assign-target">
              <State kind="unavailable">{names.forAssignment(target) || text.name}</State>
            </div>
            <div className="assign-missing">
              <span className="fine">{text.unmatched}</span>
              {target.input !== undefined && (
                <span className="key" data-manual>
                  {assignmentPort({ ...target, input: target.input }, entries)}
                </span>
              )}
              <LevelChips assignment={target} text={text} />
              <button className="btn quiet" type="button" onClick={() => setTargets((previous) => previous.filter((item) => item.path !== target.path))}>
                {text.remove}
              </button>
            </div>
          </div>
        ))}
      </div>
      {!awakeHidden && <ProfileAwakeFields value={awake} onChange={setAwake} text={text} />}
      <ProfileScheduleFields value={schedule} onChange={setSchedule} text={text} />
      <div className="editor-actions">
        <button className="btn primary" disabled={!isProfile(value) || busy}>
          {text.save}
        </button>
        <button className="btn" type="button" disabled={busy} onClick={cancel}>
          {text.cancel}
        </button>
        {!isProfile(value) && <span className="fine">{text.nameRequired}</span>}
      </div>
    </form>
  );
}
