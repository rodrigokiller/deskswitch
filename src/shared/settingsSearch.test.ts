import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { dictionaries, quietMessages } from "./locale";
import { needAnchor, placeOf, searchSettings, settingsIndex, settingsPages, type SettingsFacts } from "./settingsSearch";

const pt = dictionaries["pt-BR"];
const facts = (patch: Partial<SettingsFacts> = {}): SettingsFacts => ({ awakeHidden: false, tray: true, inputMode: "both", peers: 1, ...patch });
const ids = (query: string, patch: Partial<SettingsFacts> = {}, text = pt) => searchSettings(query, text, facts(patch)).map((match) => match.entry.id);

test("an option is found by its name, whatever the case and the accents", () => {
  assert.deepEqual(ids("bloqueio"), ["input-lock"]);
  assert.equal(ids("AREA de transferencia")[0], "clipboard");
  assert.equal(ids("cafe")[0], "key-coffee");
  assert.ok(ids("cafe").includes("coffee"));
  // Nothing typed, or only spaces, finds nothing.
  assert.deepEqual(ids(""), []);
  assert.deepEqual(ids("   "), []);
  assert.deepEqual(ids("zzzz"), []);
});

test("the names of the choices, the page and the block find an option too, after the ones found by name", () => {
  // A choice of the theme.
  assert.deepEqual(ids("escuro"), ["theme"]);
  // The page by its name comes first, then what lives in it.
  const keyboard = ids("teclado");
  assert.equal(keyboard[0], "input");
  assert.ok(keyboard.includes("input-follow") && keyboard.includes("usb"));
  assert.ok(keyboard.indexOf("key-input") < keyboard.indexOf("input-follow"));
  // Small words are left out when a longer one was typed, so a sentence still finds.
  assert.ok(ids("nome do computador").includes("computer-name"));
  assert.deepEqual(ids("tela de bloqueio"), ["input-lock"]);
  // One or two letters only count as the start of a word of the name.
  assert.deepEqual(ids("us"), ["usb"]);
  assert.ok(ids("e").includes("unnamed") && !ids("e").includes("theme"));
});

test("a result says where the option lives and marks what was typed", () => {
  const [lock] = searchSettings("bloqueio", pt, facts());
  assert.equal(lock!.place, "Teclado e mouse · Mais opções");
  assert.equal(lock!.label.slice(...lock!.mark!), "bloqueio");
  const [theme] = searchSettings("tema", pt, facts());
  assert.equal(theme!.place, "Geral · Aparência");
  const [area] = searchSettings("area", pt, facts());
  assert.equal(area!.place, "Entre computadores");
  assert.equal(area!.label.slice(...area!.mark!), "Área");
  // Found by a choice, nothing of the name is marked.
  assert.equal(searchSettings("escuro", pt, facts())[0]!.mark, null);
});

test("an option that is not on its page now says what brings it", () => {
  const missing = (query: string, patch: Partial<SettingsFacts>) => searchSettings(query, pt, facts(patch))[0]!.missing;
  assert.equal(missing("seguir as telas", {}), null);
  assert.equal(missing("seguir as telas", { inputMode: "receive" }), "both");
  assert.equal(missing("bloqueio", { inputMode: "receive" }), null);
  assert.equal(missing("bloqueio", { inputMode: "off" }), "on");
  assert.equal(missing("onde fica", { peers: 0 }), "peers");
  assert.equal(missing("onde fica", { inputMode: "off", peers: 0 }), "both");
  // Without the tray icon the window options do not exist.
  assert.ok(ids("fechar").includes("close"));
  assert.deepEqual(ids("fechar", { tray: false }), []);
});

test("with Keep awake hidden, nothing of it is found", () => {
  for (const dictionary of Object.values(dictionaries)) {
    const quiet = quietMessages(dictionary);
    for (const query of ["acordado", "awake", "programa", "program", "bateria", "battery"]) assert.deepEqual(ids(query, { awakeHidden: true }, quiet), [], query);
    for (const match of searchSettings("a", quiet, facts({ awakeHidden: true }), 99)) assert.doesNotMatch(`${match.label} ${match.place}`, /acordad|keep awake/i);
    // Coffee break keeps its shortcut, by its name alone.
    assert.deepEqual(ids(dictionary === pt ? "cafe" : "coffee", { awakeHidden: true }, quiet), ["key-coffee"]);
  }
  assert.ok(ids("acordado").includes("awake"));
});

test("every option has one mark, a page that exists and a name that tells it apart in both languages", () => {
  assert.equal(new Set(settingsIndex.map((entry) => entry.id)).size, settingsIndex.length);
  for (const page of settingsPages)
    assert.ok(
      settingsIndex.some((entry) => entry.id === page),
      page,
    );
  for (const dictionary of Object.values(dictionaries)) {
    const shown = settingsIndex.map((entry) => `${dictionary[entry.label]} | ${placeOf(entry, dictionary)}`);
    assert.equal(new Set(shown).size, shown.length, shown.filter((item, index) => shown.indexOf(item) !== index).join("; "));
  }
});

test("every option the search leads to is marked on its page", () => {
  const folder = join(import.meta.dirname, "..", "renderer");
  const source = readdirSync(folder)
    .filter((name) => name.endsWith(".tsx"))
    .map((name) => readFileSync(join(folder, name), "utf8"))
    .join("\n");
  const marks = new Set([...source.matchAll(/(?:data-find|find)="([a-z-]+)"/g)].map((found) => found[1]));
  // A shortcut opens the shortcuts list searched by its name: it needs no mark.
  for (const entry of settingsIndex.filter((item) => !item.shortcut)) assert.ok(marks.has(entry.id), `no mark for ${entry.id}`);
  assert.ok(marks.has(needAnchor));
  for (const mark of marks) assert.ok(mark === needAnchor || settingsIndex.some((entry) => entry.id === mark), `a mark the search does not know: ${mark}`);
});
