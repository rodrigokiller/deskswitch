import assert from "node:assert/strict";
import { test } from "node:test";
import { brandedName, monitorNames } from "./monitorAlias";

test("an unnamed screen shows its brand; a name from a paired computer follows the physical screen; a local name wins", () => {
  assert.equal(brandedName("LS27A600U", "SAM7173:HNMX200072"), "Samsung LS27A600U");
  assert.equal(brandedName("ASUS VG27A", "AUS27A1:X"), "ASUS VG27A");
  assert.equal(brandedName("Built-in", "BOE0A1B:1"), "Built-in");
  assert.equal(brandedName("", "SAM7173:1"), "");
  const samsung = { id: "path-nb", name: "LS27A600U", pathKnown: true, physical: "SAM7173:HNMX200072" };
  const shared = new Map([["SAM7173:HNMX200072", "Samsung"]]);
  assert.equal(monitorNames([], shared).forTarget(samsung), "Samsung");
  assert.equal(monitorNames([], new Map()).forTarget(samsung), "Samsung LS27A600U");
  assert.equal(monitorNames([{ path: "path-nb", name: "LS27A600U", alias: "Lateral" }], shared).forTarget(samsung), "Lateral");
});
