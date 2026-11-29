import { useId, useRef, useState } from "react";
import type { AwakePatch } from "../shared/api";
import type { AwakeSchedule } from "../shared/awake";
import type { Messages } from "../shared/locale";
import type { SyncView } from "../shared/sync";
import { AwakeControl, type Awake } from "./Awake";
import { Segmented } from "./ui";
import { State } from "./status";
import { icons } from "./icons";
import { DayKeys, clockMinutes, clockText } from "./DayKeys";

const endClock = (at: number) => new Date(at).toLocaleTimeString(document.documentElement.lang, { hour: "2-digit", minute: "2-digit" });

const yesNo = (text: Messages) => [
  { value: "yes", label: text.awakeYes },
  { value: "no", label: text.awakeNo },
];

// Keep awake in Settings: the manual modes, then what the screen does, the automatic triggers and the battery guards.
export function AwakeSettings({ awake, sync, text }: { awake: Awake; sync: SyncView; text: Messages }) {
  const { view } = awake;
  const { settings, state, power, computers } = view;
  const [failed, setFailed] = useState(false);
  const [program, setProgram] = useState("");
  const [running, setRunning] = useState<string[]>([]);
  const listId = useId();
  async function update(patch: AwakePatch) {
    setFailed(false);
    try {
      awake.setView(await window.api.updateAwake(patch));
    } catch {
      setFailed(true);
    }
  }
  // Quick changes in a row (two days, then both hours) build on the one still on its way, not on the last saved.
  const asked = useRef<AwakeSchedule | null>(null);
  const schedule = (patch: Partial<AwakeSchedule>) => {
    const next = { ...(asked.current ?? settings.schedule), ...patch };
    asked.current = next;
    void update({ schedule: next }).finally(() => {
      if (asked.current === next) asked.current = null;
    });
  };
  const addProgram = () => {
    const name = program.trim().toLowerCase();
    if (!name) return;
    const exe = name.endsWith(".exe") ? name : `${name}.exe`;
    setProgram("");
    if (!settings.programs.includes(exe)) void update({ programs: [...settings.programs, exe] });
  };
  return (
    <section className="block awake-settings">
      <h2 className="label">{text.awakeTitle}</h2>
      <AwakeControl awake={awake} sync={sync} text={text} />
      <div className="prefs">
        <div className="pref">
          <span>{text.awakeDisplay}</span>
          <Segmented
            label={text.awakeDisplay}
            value={settings.display ? "on" : "off"}
            onChange={(value) => void update({ display: value === "on" })}
            options={[
              { value: "on", label: text.awakeDisplayOn },
              { value: "off", label: text.awakeDisplayOff },
            ]}
          />
        </div>
      </div>
      <h3 className="label">{text.awakeAuto}</h3>
      <div className="prefs">
        <div className="pref">
          <span>{text.awakePrograms}</span>
          <Segmented label={text.awakePrograms} value={settings.whilePrograms ? "yes" : "no"} onChange={(value) => void update({ whilePrograms: value === "yes" })} options={yesNo(text)} />
        </div>
        {settings.whilePrograms && (
          <div className="pref-detail">
            {settings.programs.length ? (
              <ul className="chips">
                {settings.programs.map((name) => (
                  <li key={name} className="chip" data-on={state.program === name || undefined}>
                    <b>{name}</b>
                    <button
                      type="button"
                      className="chip-remove"
                      aria-label={`${text.awakeProgramRemove} ${name}`}
                      title={text.awakeProgramRemove}
                      onClick={() => void update({ programs: settings.programs.filter((item) => item !== name) })}
                    >
                      {icons.close}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="fine">{text.awakeProgramsEmpty}</p>
            )}
            <form
              className="awake-add"
              onSubmit={(event) => {
                event.preventDefault();
                addProgram();
              }}
            >
              <input
                className="field num"
                list={listId}
                maxLength={64}
                placeholder={text.awakeProgramsPlaceholder}
                aria-label={text.awakeProgramsPlaceholder}
                value={program}
                onFocus={() => window.api.runningPrograms().then(setRunning, () => setRunning([]))}
                onChange={(event) => setProgram(event.currentTarget.value)}
              />
              <datalist id={listId}>
                {running.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
              <button className="btn" type="submit" disabled={!program.trim() || settings.programs.length >= 16}>
                {text.awakeProgramsAdd}
              </button>
            </form>
          </div>
        )}
        <div className="pref">
          <span>{text.awakeScreen}</span>
          <Segmented label={text.awakeScreen} value={settings.whileOnScreen ? "yes" : "no"} onChange={(value) => void update({ whileOnScreen: value === "yes" })} options={yesNo(text)} />
        </div>
        {settings.whileOnScreen && (
          <div className="pref-detail">
            {computers.length ? (
              <label className="awake-computer">
                <span>{text.awakeScreenComputer}</span>
                <select className="field" value={settings.screenComputer ?? ""} onChange={(event) => void update({ screenComputer: event.currentTarget.value || null })}>
                  <option value="">{sync.me.name ? `${text.awakeScreenPick} (${sync.me.name})` : text.awakeScreenPick}</option>
                  {computers.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p className="fine">{text.awakeScreenNone}</p>
            )}
            {(settings.screenComputer || sync.me.name) && computers.length > 0 && (
              <State kind={state.onScreen === null ? "unknown" : state.onScreen ? "confirmed" : "idle"}>
                {state.onScreen === null ? text.awakeScreenUnknown : state.onScreen ? text.awakeScreenNow : text.awakeScreenNot}
              </State>
            )}
          </div>
        )}
        <div className="pref">
          <span>{text.awakeSchedule}</span>
          <Segmented label={text.awakeSchedule} value={settings.whileScheduled ? "yes" : "no"} onChange={(value) => void update({ whileScheduled: value === "yes" })} options={yesNo(text)} />
        </div>
        {settings.whileScheduled && (
          <div className="pref-detail">
            <DayKeys
              days={settings.schedule.days}
              label={text.awakeScheduleDays}
              toggle={(day) => {
                const days = (asked.current ?? settings.schedule).days;
                schedule({ days: days.includes(day) ? days.filter((item) => item !== day) : [...days, day] });
              }}
            />
            <div className="awake-hours">
              <label>
                <span>{text.awakeScheduleFrom}</span>
                <input
                  className="field num"
                  type="time"
                  required
                  value={clockText(settings.schedule.from)}
                  onChange={(event) => {
                    const from = clockMinutes(event.currentTarget.value);
                    if (from !== null && from !== settings.schedule.from) schedule({ from });
                  }}
                />
              </label>
              <label>
                <span>{text.awakeScheduleTo}</span>
                <input
                  className="field num"
                  type="time"
                  required
                  value={clockText(settings.schedule.to)}
                  onChange={(event) => {
                    const to = clockMinutes(event.currentTarget.value);
                    if (to !== null && to !== settings.schedule.to) schedule({ to });
                  }}
                />
              </label>
              {settings.schedule.to <= settings.schedule.from && <span className="fine">{settings.schedule.to === settings.schedule.from ? text.awakeScheduleAllDay : text.awakeScheduleNextDay}</span>}
            </div>
            {!settings.schedule.days.length ? (
              <p className="fine">{text.awakeScheduleNoDays}</p>
            ) : (
              <State kind={state.scheduleUntil !== null ? "confirmed" : "idle"}>
                {state.scheduleUntil !== null ? `${text.awakeScheduleNow} ${endClock(state.scheduleUntil)}.` : text.awakeScheduleNot}
              </State>
            )}
          </div>
        )}
      </div>
      <h3 className="label">{text.awakeGuards}</h3>
      {power.battery ? (
        <div className="prefs">
          <div className="pref">
            <span>{text.awakeOnlyAC}</span>
            <Segmented label={text.awakeOnlyAC} value={settings.onlyOnAC ? "yes" : "no"} onChange={(value) => void update({ onlyOnAC: value === "yes" })} options={yesNo(text)} />
          </div>
          <div className="pref">
            <span>{text.awakeBatteryFloor}</span>
            <Segmented label={text.awakeBatteryFloor} value={settings.batteryFloor ? "yes" : "no"} onChange={(value) => void update({ batteryFloor: value === "yes" })} options={yesNo(text)} />
          </div>
        </div>
      ) : (
        <p className="fine">{text.awakeNoBattery}</p>
      )}
      {failed && (
        <p className="notice warn" role="alert">
          <span>{text.awakeError}</span>
        </p>
      )}
      <p className="hint">
        {text.awakeNote} {text.awakeAutoNote}
      </p>
    </section>
  );
}
