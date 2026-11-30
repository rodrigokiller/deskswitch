import assert from "node:assert/strict";
import { test } from "node:test";
import { dictionaries, messageGroups, quietMessages, resolveLocale } from "./locale";
import { awakeMessages } from "./messages/awake";
import { coffeeMessages } from "./messages/coffee";

test("both locales provide the same nonempty messages", () => {
  assert.deepEqual(Object.keys(dictionaries.en).sort(), Object.keys(dictionaries["pt-BR"]).sort());
  for (const dictionary of Object.values(dictionaries)) for (const message of Object.values(dictionary)) assert.ok(message.trim());
});
test("each message key lives in exactly one group, with both languages", () => {
  const seen = new Set<string>();
  for (const group of messageGroups) {
    assert.deepEqual(Object.keys(group.en).sort(), Object.keys(group.ptBR).sort());
    for (const key of Object.keys(group.ptBR)) {
      assert.equal(seen.has(key), false, `duplicate message key: ${key}`);
      seen.add(key);
    }
  }
  assert.equal(seen.size, Object.keys(dictionaries["pt-BR"]).length);
});
test("resolves regional English and falls back to Brazilian Portuguese", () => {
  for (const language of ["en", "en-US", "EN-gb"]) assert.equal(resolveLocale(language), "en");
  for (const language of ["pt-BR", "pt", "fr", ""]) assert.equal(resolveLocale(language), "pt-BR");
});

test("with Keep awake hidden, no text outside its own pages names it", () => {
  // Its own messages and the Coffee break ones only show while it is not hidden; so does its shortcut's name.
  const own = new Set([...Object.keys(awakeMessages.ptBR), ...Object.keys(coffeeMessages.ptBR), "shortcutAwake"]);
  for (const dictionary of Object.values(dictionaries)) {
    const quiet = quietMessages(dictionary);
    assert.deepEqual(Object.keys(quiet), Object.keys(dictionary));
    for (const [key, message] of Object.entries(quiet)) if (!own.has(key)) assert.doesNotMatch(message, /acordad|keep awake/i, key);
    assert.match(dictionary.nameRequired, /acordado|Keep awake/);
  }
});
