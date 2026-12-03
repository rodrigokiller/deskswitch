import assert from "node:assert/strict";
import { test } from "node:test";
import { diaryEntries, diaryLength, diaryLines, diaryText, span, troubled, withEntry, type DiaryWords, type InputDiaryEntry } from "./inputDiary";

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
  sent: "enviado para",
  received: "recebido de",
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
  frontUnknown: "na frente no último clique: um programa que o Windows não deixou identificar",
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
  },
};

test("the diary read from its file keeps what is in shape and drops the rest", () => {
  const good = entry({ unfollowed: 3, refused: 0, front: { program: "outlook.exe", admin: null } });
  const read = diaryEntries([
    good,
    { ...entry(), end: "exploded" },
    { ...entry(), role: "watching" },
    { ...entry(), moves: -1 },
    { ...entry(), name: "x".repeat(65) },
    { ...entry(), lastEvent: "soon" },
    { ...entry(), front: { program: 7, admin: true } },
    null,
    "text",
  ]);
  assert.equal(read.length, 2);
  assert.deepEqual(read[0], good);
  // A malformed program in front is left out, the session stays.
  assert.equal(read[1]!.front, undefined);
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

test("a session is marked when it went wrong or Windows did not do what was sent", () => {
  assert.equal(troubled(entry()), false);
  assert.equal(troubled(entry({ end: "home" })), false);
  for (const end of ["secure", "noAnswer", "refused", "silent", "gone"] as const) assert.equal(troubled(entry({ end })), true);
  assert.equal(troubled(entry({ unfollowed: 1 })), true);
  assert.equal(troubled(entry({ refused: 2 })), true);
});

test("a session reads as what, with whom and how it ended, then what was counted", () => {
  assert.equal(span(400, "pt-BR"), "0,4 s");
  assert.equal(span(12_400, "pt-BR"), "12 s");
  assert.equal(span(130_000, "pt-BR"), "2 min 10 s");
  const lines = diaryLines(entry({ unfollowed: 15, front: { program: "outlook.exe", admin: true } }), words, "pt-BR");
  assert.equal(lines.length, 3);
  assert.match(lines[0]!, /^\d{2}\/12,? \d{2}:\d{2}:05 · recebido de Desktop · 2 min 10 s · o outro encerrou$/);
  assert.equal(lines[1], "movimentos: 1.234 · cliques: 12 · teclas: 80 · rolagens: 3 · último evento 2 s antes do fim · último sinal do outro 0,4 s antes do fim");
  assert.equal(lines[2], "movimentos que o cursor não obedeceu: 15 · na frente no último clique: outlook.exe (aberto como administrador)");
  // A computer from before signs of life, a sent session with nothing from Windows to say, a program it would not name.
  const sent = diaryLines(entry({ role: "sent", name: "Notebook", end: "home", lastHeard: null, lastEvent: null }), words, "pt-BR");
  assert.equal(sent.length, 2);
  assert.match(sent[0]!, /enviado para Notebook .* atalho de voltar$/);
  assert.match(sent[1]!, /rolagens: 3 · o outro não deu sinal de vida$/);
  assert.match(diaryLines(entry({ front: { program: "", admin: null } }), words, "pt-BR")[2]!, /não deixou identificar \(talvez aberto como administrador\)$/);
  const text = diaryText([entry(), entry({ end: "silent" })], words, "pt-BR", "DeskSwitch 0.40.0, Notebook: histórico");
  assert.equal(text.split("\n")[0], "DeskSwitch 0.40.0, Notebook: histórico");
  assert.equal(text.split("\n\n").length, 3);
  assert.ok(!text.endsWith("\n"));
});
