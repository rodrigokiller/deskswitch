import assert from "node:assert/strict";
import { test } from "node:test";
import { isImageFeature, isLevelValue, measuredLevel, percentOf, requestImageLevel, sdrSlider, sdrWhiteLevel, shareOf, verifyImageLevel } from "./imageLevels";

const before = { current: 64, max: 255 };
const forbidden = () => assert.fail("unexpected write");

test("only the three named image controls and valid native ranges are accepted; zero is a reading", () => {
  for (const value of ["brightness", "contrast", "sdr"]) assert.ok(isImageFeature(value));
  for (const value of ["input", "toString", "__proto__", 0x10, null]) assert.equal(isImageFeature(value), false);
  for (const value of [NaN, Infinity, -1, 1.2, 65536, "30", null]) assert.equal(isLevelValue(value), false);
  assert.deepEqual(measuredLevel(0, 255), { current: 0, max: 255 });
  assert.deepEqual(measuredLevel(100, 100), { current: 100, max: 100 });
  for (const invalid of [
    [0, 0],
    [101, 100],
    [NaN, 100],
    [0, 65536],
  ] as const)
    assert.equal(measuredLevel(invalid[0], invalid[1]), null);
});

test("missing identity, unreadable feature, stale range and unchanged value cannot write", () => {
  assert.deepEqual(
    requestImageLevel(30, before, () => false, forbidden),
    { status: "missingTarget", level: null },
  );
  assert.deepEqual(
    requestImageLevel(30, null, () => true, forbidden),
    { status: "levelUnreadable", level: null },
  );
  for (const value of [-1, 1.5, 256])
    assert.deepEqual(
      requestImageLevel(value, before, () => true, forbidden),
      { status: "levelRange", level: before },
    );
  assert.deepEqual(
    requestImageLevel(64, before, () => true, forbidden),
    { status: "levelConfirmed", level: before },
  );
});

test("a gesture sends exactly once, and only the independent readback can confirm a change", () => {
  for (const delivered of [true, false]) {
    let writes = 0;
    assert.deepEqual(
      requestImageLevel(
        0,
        before,
        () => true,
        () => {
          writes++;
          return delivered;
        },
      ),
      delivered ? "sent" : { status: "writeFailed", level: null },
    );
    assert.equal(writes, 1);
  }
  assert.deepEqual(verifyImageLevel(0, null), { status: "levelUnverified", level: null });
  assert.deepEqual(verifyImageLevel(0, before), { status: "levelDifferent", level: before });
  assert.deepEqual(verifyImageLevel(0, { current: 0, max: 255 }), { status: "levelConfirmed", level: { current: 0, max: 255 } });
});

test("SDR brightness maps the Windows 0 to 100 slider onto 80 to 480 nits and back", () => {
  assert.equal(sdrWhiteLevel(0), 1000);
  assert.equal(sdrWhiteLevel(100), 6000);
  assert.equal(sdrWhiteLevel(90), 5500);
  for (const slider of [0, 1, 37, 90, 100]) assert.equal(sdrSlider(sdrWhiteLevel(slider)), slider);
  // Out-of-range readings and requests stay on the slider.
  assert.equal(sdrSlider(800), 0);
  assert.equal(sdrSlider(9000), 100);
  assert.equal(sdrWhiteLevel(140), 6000);
  assert.equal(sdrWhiteLevel(-5), 1000);
});

test("Together gives each monitor the same share of its own range", () => {
  assert.equal(shareOf(50, { current: 0, max: 100 }), 50);
  assert.equal(shareOf(50, { current: 0, max: 255 }), 128);
  assert.equal(shareOf(120, { current: 0, max: 100 }), 100);
  assert.equal(percentOf([]), null);
  assert.equal(
    percentOf([
      { current: 80, max: 100 },
      { current: 51, max: 255 },
    ]),
    50,
  );
});
