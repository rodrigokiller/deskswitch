import { useId } from "react";
import type { Messages } from "../shared/locale";
import type { ProfileSchedule } from "../shared/profiles";
import { Segmented } from "./ui";
import { DayKeys, clockMinutes, clockText, daysSummary } from "./DayKeys";

/** "Every day 22:00". */
export function scheduleSummary(schedule: ProfileSchedule, text: Messages) {
  return `${daysSummary(schedule.days, text)} ${clockText(schedule.at)}`;
}

// A profile applied by itself: off unless the owner turns it on here. Every day at 22:00 to start with, the usual
// night profile.
export function ProfileScheduleFields({ value, onChange, text }: { value: ProfileSchedule | undefined; onChange: (next: ProfileSchedule | undefined) => void; text: Messages }) {
  const timeId = useId();
  return (
    <div className="editor-schedule">
      <div className="editor-schedule-head">
        <h3 className="label">{text.profileSchedule}</h3>
        <Segmented
          label={text.profileSchedule}
          value={value ? "yes" : "no"}
          onChange={(next) => onChange(next === "yes" ? (value ?? { days: [0, 1, 2, 3, 4, 5, 6], at: 22 * 60 }) : undefined)}
          options={[
            { value: "yes", label: text.awakeYes },
            { value: "no", label: text.awakeNo },
          ]}
        />
      </div>
      {value && (
        <div className="editor-schedule-fields">
          <DayKeys
            days={value.days}
            label={text.profileScheduleDays}
            toggle={(day) => {
              const days = value.days.includes(day) ? value.days.filter((item) => item !== day) : [...value.days, day].sort((a, b) => a - b);
              onChange({ ...value, days });
            }}
          />
          <label className="profile-schedule-time" htmlFor={timeId}>
            <span>{text.profileScheduleAt}</span>
            <input
              id={timeId}
              className="field num"
              type="time"
              required
              value={clockText(value.at)}
              onChange={(event) => {
                const at = clockMinutes(event.currentTarget.value);
                if (at !== null) onChange({ ...value, at });
              }}
            />
          </label>
          {!value.days.length && <span className="fine">{text.awakeScheduleNoDays}</span>}
        </div>
      )}
      <p className="fine">{text.profileScheduleNote}</p>
    </div>
  );
}
