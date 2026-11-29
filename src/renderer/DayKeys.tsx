import type { Messages } from "../shared/locale";

// Monday first: the work week reads as one run of keys.
export const weekOrder = [1, 2, 3, 4, 5, 6, 0];
// 2024-01-07 was a Sunday: day d of the week falls on the 7th plus d.
export function dayName(day: number, width: "short" | "long") {
  const name = new Date(2024, 0, 7 + day).toLocaleDateString(document.documentElement.lang, { weekday: width }).replace(/\.$/, "");
  return name.charAt(0).toLocaleUpperCase() + name.slice(1);
}
export const clockText = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
export function clockMinutes(value: string) {
  const [hours, minutes] = value.split(":").map(Number);
  return Number.isInteger(hours) && Number.isInteger(minutes) ? hours! * 60 + minutes! : null;
}
/** "Every day", "Weekdays", "Weekends", or the days' short names. */
export function daysSummary(days: number[], text: Messages) {
  const set = new Set(days);
  if (set.size === 7) return text.everyDay;
  if (set.size === 5 && [1, 2, 3, 4, 5].every((day) => set.has(day))) return text.weekdays;
  if (set.size === 2 && set.has(0) && set.has(6)) return text.weekends;
  return weekOrder
    .filter((day) => set.has(day))
    .map((day) => dayName(day, "short"))
    .join(", ");
}

// The days of the week as a row of latching keys.
export function DayKeys({ days, label, toggle }: { days: number[]; label: string; toggle: (day: number) => void }) {
  return (
    <div className="seg day-keys" role="group" aria-label={label}>
      {weekOrder.map((day) => (
        <button key={day} type="button" aria-pressed={days.includes(day)} aria-label={dayName(day, "long")} title={dayName(day, "long")} onClick={() => toggle(day)}>
          {dayName(day, "short")}
        </button>
      ))}
    </div>
  );
}
