import assert from "node:assert/strict";
import { test } from "node:test";
import { nextUpdate, updateError, type UpdateStatus } from "./update";

test("the development build stays off whatever the updater says", () => {
  assert.deepEqual(nextUpdate({ state: "off" }, { type: "downloaded", version: "1.0.0" }), { state: "off" });
});

test("a found version downloads, reports progress and becomes ready", () => {
  let status: UpdateStatus = { state: "idle" };
  status = nextUpdate(status, { type: "checking" });
  status = nextUpdate(status, { type: "available", version: "0.14.0" });
  assert.deepEqual(status, { state: "downloading", version: "0.14.0", percent: 0 });
  status = nextUpdate(status, { type: "progress", percent: 41.6 });
  assert.deepEqual(status, { state: "downloading", version: "0.14.0", percent: 42 });
  status = nextUpdate(status, { type: "downloaded", version: "0.14.0" });
  assert.deepEqual(status, { state: "ready", version: "0.14.0" });
});

test("later checks never hide a download in progress or a version ready to install", () => {
  const downloading: UpdateStatus = { state: "downloading", version: "0.14.0", percent: 10 };
  assert.equal(nextUpdate(downloading, { type: "checking" }), downloading);
  assert.equal(nextUpdate(downloading, { type: "none", at: 1 }), downloading);
  const ready: UpdateStatus = { state: "ready", version: "0.14.0" };
  for (const event of [{ type: "checking" }, { type: "none", at: 2 }, { type: "error", message: "net::ERR_INTERNET_DISCONNECTED", at: 3 }] as const) assert.equal(nextUpdate(ready, event), ready);
});

test("progress is clamped and a bad number counts as zero", () => {
  assert.deepEqual(nextUpdate({ state: "checking" }, { type: "progress", percent: 140 }), { state: "downloading", version: "", percent: 100 });
  assert.deepEqual(nextUpdate({ state: "checking" }, { type: "progress", percent: Number.NaN }), { state: "downloading", version: "", percent: 0 });
});

test("errors are sorted into what a person can act on", () => {
  assert.equal(updateError("net::ERR_INTERNET_DISCONNECTED"), "offline");
  assert.equal(updateError("getaddrinfo ENOTFOUND github.com"), "offline");
  assert.equal(updateError("Cannot find latest.yml in the latest release artifacts: HttpError: 404"), "feed");
  assert.equal(updateError("sha512 checksum mismatch, expected abc"), "corrupt");
  assert.equal(updateError("EPERM: operation not permitted, rename"), "disk");
  assert.equal(updateError("something else"), "other");
});

test("a version being installed stays so whatever the updater says next", () => {
  const installing = { state: "installing", version: "0.31.0" } as const;
  assert.equal(nextUpdate(installing, { type: "checking" }), installing);
  assert.equal(nextUpdate(installing, { type: "error", message: "net::ERR_INTERNET_DISCONNECTED", at: 1 }), installing);
});

test("a version prepared beside the app unpacks after the download and is ready to swap", () => {
  let status = nextUpdate({ state: "idle" }, { type: "available", version: "0.32.0" });
  status = nextUpdate(status, { type: "progress", percent: 100 });
  status = nextUpdate(status, { type: "preparing", percent: 40.4 });
  assert.deepEqual(status, { state: "preparing", version: "0.32.0", percent: 40 });
  // A check while unpacking does not hide it.
  assert.equal(nextUpdate(status, { type: "checking" }), status);
  assert.deepEqual(nextUpdate(status, { type: "downloaded", version: "0.32.0", fast: true }), { state: "ready", version: "0.32.0", fast: true });
  assert.deepEqual(nextUpdate(status, { type: "downloaded", version: "0.32.0" }), { state: "ready", version: "0.32.0" });
});
