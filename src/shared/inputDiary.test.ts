import assert from "node:assert/strict";
import { test } from "node:test";
import { diaryAsk, diaryEntries, diaryLength, pairSessions, sessionParts, sessionText, span, troubled, withEntry, type DiaryWords, type InputDiaryEntry, type PeerDiary } from "./inputDiary";

const entry = (overrides: Partial<InputDiaryEntry> = {}): InputDiaryEntry => ({
  role: "received",
  name: "Desktop",
  started: Date.UTC(2026, 11, 3, 14, 30, 5),
  ended: Date.UTC(2026, 11, 3, 14, 32, 15),
  end: "ended",
  moves: 1234,
  clicks: 12,
  wheels: 3,
  keys: 80,
  lastEvent: Date.UTC(2026, 11, 3, 14, 32, 13),
  lastHeard: Date.UTC(2026, 11, 3, 14, 32, 14, 600),
  ...overrides,
});

const words: DiaryWords = {
  way: "{from} para {to}",
  here: "Este computador",
  moves: "movimentos",
  clicks: "cliques",
  keys: "teclas",
  wheels: "rolagens",
  lastEvent: "último evento {time} antes do fim",
  lastHeard: "último sinal do outro {time} antes do fim",
  neverHeard: "o outro não deu sinal de vida",
  unfollowed: "movimentos que o cursor não obedeceu: {n}",
  refused: "eventos que o Windows recusou: {n}",
  front: "na frente no último clique: {program}",
  displaced: "movimentos com o cursor daqui fora do lugar: {n}",
  confined: "o cursor daqui ficou preso numa parte da tela",
  mover: "na frente quando o cursor saiu do lugar: {program}",
  unnamed: "um programa que o Windows não deixou identificar",
  admin: "aberto como administrador",
  adminMaybe: "talvez aberto como administrador",
  ends: {
    edge: "saiu pela borda",
    returned: "o outro devolveu",
    ended: "o outro encerrou",
    home: "atalho de voltar",
    secure: "tela protegida do Windows",
    noAnswer: "o outro não respondeu",
    refused: "o outro recusou",
    silent: "o outro parou de responder",
    gone: "a conexão caiu",
    screens: "as telas voltaram para cá",
    away: "este computador bloqueou",
    off: "opção desligada",
    closed: "DeskSwitch fechado",
    replaced: "outra sessão começou",
    taken: "o mouse daqui tomou a vez",
  },
};

const peer = (diary: InputDiaryEntry[], overrides: Partial<PeerDiary> = {}): PeerDiary => ({ id: "nb", name: "Notebook", version: "0.40.0", status: "ok", diary, ...overrides });

test("a diary read from its file or a paired computer keeps what is in shape and drops the rest", () => {
  const good = entry({ sid: "s1", peer: "pc", unfollowed: 3, refused: 0, front: { program: "outlook.exe", admin: null } });
  const sending = entry({ role: "sent", displaced: 40, confined: true, mover: { program: "ragexe.exe", admin: false } });
  const read = diaryEntries([
    good,
    sending,
    { ...entry(), end: "exploded" },
    { ...entry(), role: "watching" },
    { ...entry(), moves: -1 },
    { ...entry(), name: "x".repeat(65) },
    { ...entry(), lastEvent: "soon" },
    { ...entry(), front: { program: 7, admin: true }, sid: "x".repeat(65), confined: "yes" },
    null,
    "text",
  ]);
  assert.equal(read.length, 3);
  assert.deepEqual(read[0], good);
  assert.deepEqual(read[1], sending);
  // A malformed program, id or mark is left out; the session stays.
  assert.deepEqual([read[2]!.front, read[2]!.sid, read[2]!.confined], [undefined, undefined, undefined]);
  assert.deepEqual(diaryEntries({ not: "a list" }), []);
  assert.equal(diaryEntries(Array.from({ length: 50 }, () => entry())).length, diaryLength);
});

test("a new session goes on top, and the oldest drops past the limit", () => {
  let diary: InputDiaryEntry[] = [];
  for (let index = 0; index < diaryLength + 5; index++) diary = withEntry(diary, entry({ started: 1000 + index, ended: 2000 + index }));
  assert.equal(diary.length, diaryLength);
  assert.equal(diary[0]!.started, 1000 + diaryLength + 4);
  assert.equal(diary.at(-1)!.started, 1005);
});

test("a session is marked when it went wrong, or Windows or another program got in the way", () => {
  assert.equal(troubled(entry()), false);
  assert.equal(troubled(entry({ end: "home" })), false);
  for (const end of ["secure", "noAnswer", "refused", "silent", "gone"] as const) assert.equal(troubled(entry({ end })), true);
  assert.equal(troubled(entry({ unfollowed: 1 })), true);
  assert.equal(troubled(entry({ refused: 2 })), true);
  assert.equal(troubled(entry({ role: "sent", displaced: 1 })), true);
  assert.equal(troubled(entry({ role: "sent", confined: true })), true);
});

test("a paired computer is asked for its diary when connected and on a version that keeps one", () => {
  assert.equal(diaryAsk(false, { version: "0.40.0" }), "offline");
  assert.equal(diaryAsk(true, { version: "0.39.0" }), "old");
  assert.equal(diaryAsk(true, {}), "old");
  assert.equal(diaryAsk(true, { version: "0.40.0" }), "ask");
  assert.equal(diaryAsk(true, { version: "0.41.2" }), "ask");
  assert.equal(diaryAsk(true, null), "ask");
});

test("both accounts of a session go together by its id, newest first, and one only the other kept is listed too", () => {
  const here = [entry({ role: "sent", name: "Notebook", sid: "b", started: 3000, ended: 4000 }), entry({ role: "sent", name: "Notebook", sid: "a", started: 1000, ended: 2000 })];
  const there = [entry({ sid: "b", started: 3100, ended: 4100 }), entry({ sid: "old", started: 500, ended: 900 }), entry({ started: 2500, ended: 2600 })];
  const sessions = pairSessions(here, [peer(there)]);
  assert.deepEqual(
    sessions.map((session) => [session.here?.sid ?? null, session.there?.entry.sid ?? null, session.there?.name ?? null]),
    [
      ["b", "b", "Notebook"],
      [null, null, "Notebook"],
      ["a", null, null],
      [null, "old", "Notebook"],
    ],
  );
  assert.equal(pairSessions(here, []).length, 2);
});

test("a session reads as when, from which computer to which and how long, then each computer's account", () => {
  assert.equal(span(400, "pt-BR"), "0,4 s");
  assert.equal(span(12_400, "pt-BR"), "12 s");
  assert.equal(span(130_000, "pt-BR"), "2 min 10 s");
  const sent = entry({ role: "sent", name: "Notebook", sid: "s", end: "returned", displaced: 340, mover: { program: "ragexe.exe", admin: false } });
  const received = entry({ sid: "s", end: "edge", unfollowed: 15, front: { program: "outlook.exe", admin: true } });
  const [session] = pairSessions([sent], [peer([received])]);
  const parts = sessionParts(session!, "Desktop", words, "pt-BR");
  assert.match(parts.head, /^\d{2}\/12,? \d{2}:\d{2}:05 · Desktop para Notebook · 2 min 10 s$/);
  assert.equal(parts.troubled, true);
  assert.deepEqual(
    parts.sides.map((item) => [item.name, item.end, item.windows]),
    [
      ["Desktop", "o outro devolveu", "movimentos com o cursor daqui fora do lugar: 340 · na frente quando o cursor saiu do lugar: ragexe.exe"],
      ["Notebook", "saiu pela borda", "movimentos que o cursor não obedeceu: 15 · na frente no último clique: outlook.exe (aberto como administrador)"],
    ],
  );
  assert.equal(parts.sides[1]!.counts, "movimentos: 1.234 · cliques: 12 · teclas: 80 · rolagens: 3 · último evento 2 s antes do fim · último sinal do outro 0,4 s antes do fim");
  // Kept only by the other computer, which sent: the way reads from it to this one. A computer from before signs of life,
  // a program Windows would not name, and this computer still without a name.
  const only = sessionParts(
    { started: 1, here: null, there: { name: "Notebook", entry: entry({ role: "sent", lastHeard: null, lastEvent: null, front: { program: "", admin: null } }) } },
    "",
    words,
    "pt-BR",
  );
  assert.match(only.head, / · Notebook para Este computador · /);
  assert.match(only.sides[0]!.counts, /rolagens: 3 · o outro não deu sinal de vida$/);
  assert.match(only.sides[0]!.windows!, /não deixou identificar \(talvez aberto como administrador\)$/);
  const text = sessionText(pairSessions([sent, entry({ role: "sent", name: "Notebook", end: "silent" })], [peer([received])]), "Desktop", words, "pt-BR", "DeskSwitch 0.40.0, Desktop", [
    "Notebook: não respondeu",
  ]);
  const blocks = text.split("\n\n");
  assert.equal(blocks[0], "DeskSwitch 0.40.0, Desktop\nNotebook: não respondeu");
  assert.equal(blocks.length, 3);
  assert.match(blocks[1]!, /\n {2}Desktop: o outro devolveu · movimentos: 1\.234 .* · movimentos com o cursor daqui fora do lugar: 340 .*\n {2}Notebook: saiu pela borda · /);
  assert.ok(!text.endsWith("\n"));
});
