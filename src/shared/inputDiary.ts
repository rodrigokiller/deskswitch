// The Keyboard and mouse diary: the last sessions on this computer, kept so that a session that went wrong can be
// explained afterwards, on both computers. Times and counts only: never which key was pressed or where the cursor went.

/** How a session ended, as this computer saw it. */
export type InputEnd =
  | "edge" // receiving: the cursor left through the edge here
  | "returned" // sending: the other computer gave keyboard and mouse back (its edge, its way home or silence there)
  | "ended" // receiving: the other computer ended it
  | "home" // the way home, asked on this computer
  | "secure" // a protected screen of Windows
  | "noAnswer" // sending: the other never answered the start
  | "refused" // sending: the other said no to the start
  | "silent" // the other stopped giving signs of life
  | "gone" // the connection to the other computer dropped
  | "screens" // sending by following: a screen shows this computer again
  | "away" // sending: this computer locked or went to a protected screen
  | "off" // the option was turned off here
  | "closed" // the app closed
  | "replaced"; // receiving: a new session took its place

export const inputEnds: readonly InputEnd[] = ["edge", "returned", "ended", "home", "secure", "noAnswer", "refused", "silent", "gone", "screens", "away", "off", "closed", "replaced"];
/** Ends that mean something went wrong. */
const troubledEnds: readonly InputEnd[] = ["secure", "noAnswer", "refused", "silent", "gone"];

export interface InputTally {
  moves: number;
  /** Presses, not releases. */
  clicks: number;
  wheels: number;
  /** Presses, not releases. */
  keys: number;
}
export interface InputDiaryEntry extends InputTally {
  role: "sent" | "received";
  /** The other computer's name. */
  name: string;
  started: number;
  ended: number;
  end: InputEnd;
  /** When the last keyboard or mouse event was captured here (sending) or arrived (receiving). */
  lastEvent: number | null;
  /** When the other computer last gave a sign of life in this session; null if it never did (before 0.38.0). */
  lastHeard: number | null;
  /** Receiving: moves the cursor did not follow, read back from Windows right after each one. */
  unfollowed?: number;
  /** Receiving: events Windows refused to play. */
  refused?: number;
  /** Receiving: the program in front at the last click, and whether it runs as administrator (null: could not tell). */
  front?: { program: string; admin: boolean | null };
}

export const diaryLength = 30;
export const emptyTally = (): InputTally => ({ moves: 0, clicks: 0, wheels: 0, keys: 0 });

/** The diary with a new session at the top, the oldest dropped past the limit. */
export function withEntry(diary: readonly InputDiaryEntry[], entry: InputDiaryEntry): InputDiaryEntry[] {
  return [entry, ...diary].slice(0, diaryLength);
}

/** A session that went wrong, or where Windows did not do what was sent: worth a look. */
export function troubled(entry: InputDiaryEntry) {
  return troubledEnds.includes(entry.end) || (entry.unfollowed ?? 0) > 0 || (entry.refused ?? 0) > 0;
}

const count = (value: unknown) => typeof value === "number" && Number.isInteger(value) && value >= 0 && value < 1e12;
const time = (value: unknown) => typeof value === "number" && Number.isFinite(value) && value > 0;

/** The diary as read from its file: anything out of shape is left out, never trusted. */
export function diaryEntries(raw: unknown): InputDiaryEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .flatMap((item): InputDiaryEntry[] => {
      if (!item || typeof item !== "object") return [];
      const value = item as Record<string, unknown>;
      if (value.role !== "sent" && value.role !== "received") return [];
      if (typeof value.name !== "string" || value.name.length > 64 || !inputEnds.includes(value.end as InputEnd)) return [];
      if (!time(value.started) || !time(value.ended) || !["moves", "clicks", "wheels", "keys"].every((key) => count(value[key]))) return [];
      if ((value.lastEvent !== null && !time(value.lastEvent)) || (value.lastHeard !== null && !time(value.lastHeard))) return [];
      const front = value.front as Record<string, unknown> | undefined;
      const frontOk = front && typeof front === "object" && typeof front.program === "string" && front.program.length <= 260 && (front.admin === null || typeof front.admin === "boolean");
      return [
        {
          role: value.role,
          name: value.name,
          started: value.started as number,
          ended: value.ended as number,
          end: value.end as InputEnd,
          moves: value.moves as number,
          clicks: value.clicks as number,
          wheels: value.wheels as number,
          keys: value.keys as number,
          lastEvent: value.lastEvent as number | null,
          lastHeard: value.lastHeard as number | null,
          ...(count(value.unfollowed) ? { unfollowed: value.unfollowed as number } : {}),
          ...(count(value.refused) ? { refused: value.refused as number } : {}),
          ...(frontOk ? { front: { program: front.program as string, admin: front.admin as boolean | null } } : {}),
        },
      ];
    })
    .slice(0, diaryLength);
}

/** The words the diary is written with, in the app's language. */
export interface DiaryWords {
  sent: string;
  received: string;
  moves: string;
  clicks: string;
  keys: string;
  wheels: string;
  lastEvent: string;
  lastHeard: string;
  neverHeard: string;
  unfollowed: string;
  refused: string;
  front: string;
  frontUnknown: string;
  admin: string;
  adminMaybe: string;
  ends: Record<InputEnd, string>;
}

/** Seconds, or minutes and seconds, for how long something took. */
export function span(ms: number, locale: string) {
  const seconds = Math.max(0, Math.round(ms / 100) / 10);
  if (seconds < 60) return `${seconds.toLocaleString(locale, { maximumFractionDigits: seconds < 10 ? 1 : 0 })} s`;
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)} min ${whole % 60} s`;
}

/** One session in words: what, with whom, when and how it ended, then what was counted. */
export function diaryLines(entry: InputDiaryEntry, words: DiaryWords, locale: string): string[] {
  const at = new Date(entry.started).toLocaleString(locale, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const number = (value: number) => value.toLocaleString(locale);
  const lines = [
    `${at} · ${entry.role === "sent" ? words.sent : words.received} ${entry.name} · ${span(entry.ended - entry.started, locale)} · ${words.ends[entry.end]}`,
    [
      `${words.moves}: ${number(entry.moves)}`,
      `${words.clicks}: ${number(entry.clicks)}`,
      `${words.keys}: ${number(entry.keys)}`,
      `${words.wheels}: ${number(entry.wheels)}`,
      ...(entry.lastEvent !== null ? [words.lastEvent.replace("{time}", span(entry.ended - entry.lastEvent, locale))] : []),
      entry.lastHeard !== null ? words.lastHeard.replace("{time}", span(entry.ended - entry.lastHeard, locale)) : words.neverHeard,
    ].join(" · "),
  ];
  const windows = [
    ...(entry.unfollowed ? [words.unfollowed.replace("{n}", number(entry.unfollowed))] : []),
    ...(entry.refused ? [words.refused.replace("{n}", number(entry.refused))] : []),
    ...(entry.front
      ? [
          `${entry.front.program ? words.front.replace("{program}", entry.front.program) : words.frontUnknown}${entry.front.admin === true ? ` (${words.admin})` : entry.front.admin === null ? ` (${words.adminMaybe})` : ""}`,
        ]
      : []),
  ];
  if (windows.length) lines.push(windows.join(" · "));
  return lines;
}

/** The whole diary as plain text, to paste in a message. */
export function diaryText(diary: readonly InputDiaryEntry[], words: DiaryWords, locale: string, heading: string) {
  return [heading, "", ...diary.flatMap((entry) => [...diaryLines(entry, words, locale), ""])].join("\n").trimEnd();
}
