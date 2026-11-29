import assert from "node:assert/strict";
import { test } from "node:test";
import { dictionaries, messageGroups, resolveLocale } from "./locale";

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
