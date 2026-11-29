import assert from "node:assert/strict";
import test from "node:test";
import { settledInput } from "./round-policy";

test("an input can remain unchanged or change after an inconclusive first read", () => {
  assert.equal(settledInput(null, 15, 15, 17), true);
  assert.equal(settledInput(15, 17, 17, 17), true);
  assert.equal(settledInput(17, 17, 17, 17), true);
});

test("zero is neither confirmed DP nor a transport error; an unknown or rebounding input disarms writes", () => {
  for (const [first, fresh, last] of [
    [0, null, 0],
    [0, 15, 15],
    [17, 15, 15],
    [17, null, 17],
    [15, 15, null],
    [15, 17, 15],
  ] as const)
    assert.equal(settledInput(first, fresh, last, 17), false);
});
