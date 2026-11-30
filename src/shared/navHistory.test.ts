import assert from "node:assert/strict";
import { test } from "node:test";
import { canGoBack, canGoForward, navLimit, navPlace, openPlace, replacePlace, startNav, walkNav } from "./navHistory";

test("opening adds after the place shown and drops the ones ahead", () => {
  let history = startNav("monitors");
  assert.equal(canGoBack(history), false);
  assert.equal(canGoForward(history), false);
  history = openPlace(openPlace(history, "profiles"), "settings");
  assert.deepEqual(history, { list: ["monitors", "profiles", "settings"], at: 2 });
  history = walkNav(walkNav(history, -1), -1);
  assert.equal(navPlace(history), "monitors");
  assert.equal(canGoForward(history), true);
  history = openPlace(history, "diagnostics");
  assert.deepEqual(history, { list: ["monitors", "diagnostics"], at: 1 });
});

test("the place already shown is not added twice, and the ends hold", () => {
  const same = (a: { tab: string }, b: { tab: string }) => a.tab === b.tab;
  const start = startNav({ tab: "monitors" });
  assert.equal(openPlace(start, { tab: "monitors" }, same), start);
  assert.equal(walkNav(start, -1), start);
  assert.equal(walkNav(start, 1), start);
});

test("what a place remembers is replaced in place and survives a walk", () => {
  let history = openPlace(startNav({ tab: "shortcuts", query: "" }), { tab: "pair", query: "" });
  history = replacePlace(walkNav(history, -1), { tab: "shortcuts", query: "home" });
  assert.equal(history.list.length, 2);
  assert.equal(canGoForward(history), true);
  history = walkNav(walkNav(history, 1), -1);
  assert.deepEqual(navPlace(history), { tab: "shortcuts", query: "home" });
});

test("keeps the newest places only", () => {
  let history = startNav(0);
  for (let place = 1; place <= navLimit + 10; place++) history = openPlace(history, place);
  assert.equal(history.list.length, navLimit);
  assert.equal(navPlace(history), navLimit + 10);
  assert.equal(history.list[0], 11);
});
