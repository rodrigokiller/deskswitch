import assert from "node:assert/strict";
import { test } from "node:test";
import { MonitorLocks } from "./monitorLocks";

const later = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test("work on one monitor never overlaps and keeps a pause between turns; other monitors run alongside", async () => {
  const locks = new MonitorLocks();
  const events: string[] = [];
  const job = (id: string, name: string, ms: number) =>
    locks.run(id, async () => {
      events.push(`${name} start`);
      await later(ms);
      events.push(`${name} end`);
      return name;
    });
  const started = performance.now();
  const results = await Promise.all([job("samsung", "inputs", 40), job("samsung", "picture", 10), job("asus", "other", 5)]);
  assert.deepEqual(results, ["inputs", "picture", "other"]);
  assert.ok(events.indexOf("inputs end") < events.indexOf("picture start"));
  assert.ok(events.indexOf("other start") < events.indexOf("inputs end"));
  assert.ok(performance.now() - started >= 40 + 60 + 10 - 5);
});

test("a failed turn still releases the monitor for the next one", async () => {
  const locks = new MonitorLocks();
  await assert.rejects(
    locks.run("iiyama", async () => {
      throw new Error("bus error");
    }),
  );
  assert.equal(await locks.run("iiyama", async () => "next"), "next");
});
