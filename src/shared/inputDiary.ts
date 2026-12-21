// The Keyboard and mouse diary: the last sessions on this computer, kept so that a session that went wrong can be
// explained afterwards, on both computers. Times and counts only: never which key was pressed or where the cursor went.
// A paired computer can be asked for its own account of the sessions it had with this one; the same session id on both
// sides puts the two accounts together.

import { newerVersion } from "./stagedUpdate";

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
  | "replaced" // receiving: a new session took its place
  | "taken"; // receiving: this computer's own mouse crossed to another computer, and a session gone quiet gave way

export const inputEnds: readonly InputEnd[] = ["edge", "returned", "ended", "home", "secure", "noAnswer", "refused", "silent", "gone", "screens", "away", "off", "closed", "replaced", "taken"];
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
/** A program by its file name, and whether it runs as administrator (null: Windows would not say). */
export interface DiaryProgram {
  program: string;
  admin: boolean | null;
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
  /** The session's id, the same on both computers: what puts their two accounts together. */
  sid?: string;
  /** The other computer's Sync id: a paired computer is only ever given the sessions it took part in. */
  peer?: string;
  /** Receiving: moves the cursor did not follow, read back from Windows right after each one. */
  unfollowed?: number;
  /** Receiving: events Windows refused to play. */
  refused?: number;
  /** Receiving: the program in front at the last click. */
  front?: DiaryProgram;
  /** Sending: moves that found this computer's cursor away from where it waits during the session. Nothing here moves
   * it then, so another program did. */
  displaced?: number;
  /** Sending: Windows kept this computer's cursor inside part of the screen, as a program asked. */
  confined?: true;
  /** Sending: the program in front when the cursor was first found moved. */
  mover?: DiaryProgram;
}

export const diaryLength = 30;
/** The first version that keeps a diary and hands it to a paired computer that asks. */
export const diaryVersion = "0.40.0";
export const emptyTally = (): InputTally => ({ moves: 0, clicks: 0, wheels: 0, keys: 0 });

/** The diary with a new session at the top, the oldest dropped past the limit. */
export function withEntry(diary: readonly InputDiaryEntry[], entry: InputDiaryEntry): InputDiaryEntry[] {
  return [entry, ...diary].slice(0, diaryLength);
}

/** A session that went wrong, or where Windows or another program did not let things go as sent: worth a look. */
export function troubled(entry: InputDiaryEntry) {
  return troubledEnds.includes(entry.end) || (entry.unfollowed ?? 0) > 0 || (entry.refused ?? 0) > 0 || (entry.displaced ?? 0) > 0 || entry.confined === true;
}

const count = (value: unknown) => typeof value === "number" && Number.isInteger(value) && value >= 0 && value < 1e12;
const time = (value: unknown) => typeof value === "number" && Number.isFinite(value) && value > 0;
const id = (value: unknown): value is string => typeof value === "string" && value.length > 0 && value.length <= 64;
function program(value: unknown): DiaryProgram | null {
  if (!value || typeof value !== "object") return null;
  const item = value as Record<string, unknown>;
  if (typeof item.program !== "string" || item.program.length > 260 || (item.admin !== null && typeof item.admin !== "boolean")) return null;
  return { program: item.program, admin: item.admin };
}

/** A diary as read from its file or from a paired computer: anything out of shape is left out, never trusted. */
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
      const front = program(value.front);
      const mover = program(value.mover);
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
          ...(id(value.sid) ? { sid: value.sid } : {}),
          ...(id(value.peer) ? { peer: value.peer } : {}),
          ...(count(value.unfollowed) ? { unfollowed: value.unfollowed as number } : {}),
          ...(count(value.refused) ? { refused: value.refused as number } : {}),
          ...(front ? { front } : {}),
          ...(count(value.displaced) ? { displaced: value.displaced as number } : {}),
          ...(value.confined === true ? { confined: true as const } : {}),
          ...(mover ? { mover } : {}),
        },
      ];
    })
    .slice(0, diaryLength);
}

/** A paired computer's account of the sessions it had with this one, or why there is none. */
export interface PeerDiary {
  id: string;
  name: string;
  /** Its DeskSwitch version, when it says (from 0.38.0). */
  version: string | null;
  /** ok: it answered; offline: not connected now; old: its version keeps no diary; noAnswer: it did not answer. */
  status: "ok" | "offline" | "old" | "noAnswer";
  diary: InputDiaryEntry[];
}

/** Whether a paired computer is asked for its diary: connected, on a version that keeps one. One whose state has not
 * arrived yet is asked anyway, and counts as no answer if it stays silent. */
export function diaryAsk(online: boolean, state: { version?: string } | null): "ask" | "offline" | "old" {
  if (!online) return "offline";
  if (state && (!state.version || newerVersion(diaryVersion, state.version))) return "old";
  return "ask";
}

/** One session, with this computer's account and the other's when both kept it. */
export interface DiarySession {
  started: number;
  here: InputDiaryEntry | null;
  there: { name: string; entry: InputDiaryEntry } | null;
}

/** This computer's sessions and the paired computers' accounts, put together by session id, newest first. A session only
 * the other computer still keeps is listed too. */
export function pairSessions(here: readonly InputDiaryEntry[], peers: readonly PeerDiary[]): DiarySession[] {
  const sessions: DiarySession[] = here.map((entry) => ({ started: entry.started, here: entry, there: null }));
  for (const peer of peers)
    for (const entry of peer.diary) {
      const match = entry.sid ? sessions.find((session) => !session.there && session.here?.sid === entry.sid) : undefined;
      if (match) match.there = { name: peer.name, entry };
      else sessions.push({ started: entry.started, here: null, there: { name: peer.name, entry } });
    }
  return sessions.sort((a, b) => b.started - a.started);
}

/** The words the diary is written with, in the app's language. */
export interface DiaryWords {
  /** "{from} to {to}" */
  way: string;
  /** This computer, when it has no name yet. */
  here: string;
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
  displaced: string;
  confined: string;
  mover: string;
  /** A program Windows would not name. */
  unnamed: string;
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

/** One computer's account of a session: how it ended there, what was counted, and what Windows or another program did. */
export interface DiarySide {
  name: string;
  end: string;
  counts: string;
  /** What Windows or another program did, when there is anything to say. */
  windows: string | null;
  troubled: boolean;
}
function side(entry: InputDiaryEntry, name: string, words: DiaryWords, locale: string): DiarySide {
  const number = (value: number) => value.toLocaleString(locale);
  const named = (template: string, item: DiaryProgram) =>
    `${template.replace("{program}", item.program || words.unnamed)}${item.admin === true ? ` (${words.admin})` : item.admin === null ? ` (${words.adminMaybe})` : ""}`;
  const windows = [
    ...(entry.displaced ? [words.displaced.replace("{n}", number(entry.displaced))] : []),
    ...(entry.confined ? [words.confined] : []),
    ...(entry.mover ? [named(words.mover, entry.mover)] : []),
    ...(entry.unfollowed ? [words.unfollowed.replace("{n}", number(entry.unfollowed))] : []),
    ...(entry.refused ? [words.refused.replace("{n}", number(entry.refused))] : []),
    ...(entry.front ? [named(words.front, entry.front)] : []),
  ];
  return {
    name,
    end: words.ends[entry.end],
    counts: [
      `${words.moves}: ${number(entry.moves)}`,
      `${words.clicks}: ${number(entry.clicks)}`,
      `${words.keys}: ${number(entry.keys)}`,
      `${words.wheels}: ${number(entry.wheels)}`,
      ...(entry.lastEvent !== null ? [words.lastEvent.replace("{time}", span(entry.ended - entry.lastEvent, locale))] : []),
      entry.lastHeard !== null ? words.lastHeard.replace("{time}", span(entry.ended - entry.lastHeard, locale)) : words.neverHeard,
    ].join(" · "),
    windows: windows.length ? windows.join(" · ") : null,
    troubled: troubled(entry),
  };
}

/** A session in words: when, from which computer to which, how long, then each computer's account. */
export function sessionParts(session: DiarySession, me: string, words: DiaryWords, locale: string) {
  const mine = me || words.here;
  const first = session.here ?? session.there!.entry;
  const other = session.here ? session.here.name : session.there!.name;
  // Who sent, read from this computer's account, or from the other's when only it kept the session.
  const sentHere = session.here ? session.here.role === "sent" : session.there!.entry.role === "received";
  const at = new Date(first.started).toLocaleString(locale, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const way = words.way.replace("{from}", sentHere ? mine : other).replace("{to}", sentHere ? other : mine);
  const sides = [...(session.here ? [side(session.here, mine, words, locale)] : []), ...(session.there ? [side(session.there.entry, session.there.name, words, locale)] : [])];
  return { head: `${at} · ${way} · ${span(first.ended - first.started, locale)}`, sides, troubled: sides.some((item) => item.troubled) };
}

/** The sessions as plain text, to paste in a message: a heading, notes on the paired computers, then each session. */
export function sessionText(sessions: readonly DiarySession[], me: string, words: DiaryWords, locale: string, heading: string, notes: readonly string[] = []) {
  const blocks = sessions.map((session) => {
    const { head, sides } = sessionParts(session, me, words, locale);
    return [head, ...sides.map((item) => `  ${item.name}: ${[item.end, item.counts, item.windows].filter(Boolean).join(" · ")}`)].join("\n");
  });
  return [[heading, ...notes].join("\n"), ...blocks].join("\n\n");
}
