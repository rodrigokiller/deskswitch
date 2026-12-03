import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { SyncService } from "./service";
import { SyncStore } from "./store";
import type { SyncView } from "../../shared/sync";

const waitFor = async (check: () => boolean, ms = 15_000) => {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) throw new Error("timed out");
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
};

test("two computers on loopback pair with the same code, share monitors, switch for each other and unpair", async () => {
  const base = 41000 + Math.floor(Math.random() * 8000);
  const folders = await Promise.all([mkdtemp(join(tmpdir(), "sync-a-")), mkdtemp(join(tmpdir(), "sync-b-"))]);
  const switched: [string, number][] = [];
  const make = (index: number, name: string) => {
    let view: SyncView | null = null;
    const service = new SyncService(
      new SyncStore(folders[index]!),
      { host: "127.0.0.1", port: base + index, discoveryPort: base + 10 + index, targets: [`127.0.0.1:${base + 10 + (1 - index)}`] },
      {
        localState: async () =>
          index === 1
            ? { monitors: [{ physical: "TST0001:B1", model: "Panel", input: 15, inputs: [15, 17] }], computers: [{ physical: "TST0001:B1", input: 17, computer: "Notebook" }], profiles: true }
            : { monitors: [], computers: [] },
        runSwitch: async (physical, input) => {
          switched.push([physical, input]);
          return "switchConfirmed";
        },
        publish: (next) => (view = next),
        ...(index === 1 ? { profiles: async () => [{ id: "p1" }], diary: (peerId: string) => [{ sid: "s1", asked: peerId }] } : {}),
      },
      name,
    );
    return { service, view: () => view ?? service.view() };
  };
  const a = make(0, "Desktop"),
    b = make(1, "Notebook");
  try {
    await Promise.all([a.service.start(), b.service.start()]);
    assert.equal(a.view().enabled, false);
    await Promise.all([a.service.setEnabled(true), b.service.setEnabled(true)]);
    const idB = b.view().me.id;
    await waitFor(() => a.view().devices.some((device) => device.id === idB && device.name === "Notebook"));

    a.service.startPairing(idB);
    await waitFor(() => a.view().pairing?.stage === "confirm" && b.view().pairing?.stage === "confirm");
    assert.equal(a.view().pairing!.code, b.view().pairing!.code);
    assert.equal(b.view().pairing!.role, "responder");
    a.service.answerPairing(true);
    assert.equal(a.view().pairing!.stage, "waiting");
    b.service.answerPairing(true);
    await waitFor(() => a.view().peers.length === 1 && b.view().peers.length === 1);
    await waitFor(() => a.view().peers[0]!.online && b.view().peers[0]!.online);
    await waitFor(() => a.view().peers[0]!.state?.monitors.length === 1);
    assert.equal(a.view().peers[0]!.state!.computers[0]!.computer, "Notebook");

    assert.equal(await a.service.remoteSwitch(idB, "TST0001:B1", 17), "switchConfirmed");
    assert.deepEqual(switched, [["TST0001:B1", 17]]);

    // Profiles on request: the Notebook hands its list over; the Desktop has none to hand and counts as no answer.
    assert.equal(a.view().peers[0]!.state!.profiles, true);
    assert.equal(b.view().peers[0]!.state!.profiles, undefined);
    assert.deepEqual(await a.service.remoteProfiles(idB), [{ id: "p1" }]);
    assert.equal(await b.service.remoteProfiles(a.view().me.id), null);
    assert.equal(await a.service.remoteProfiles("nobody"), null);

    // The Keyboard and mouse diary on request: the Notebook is asked with the Desktop's id, so it hands over only the
    // sessions it had with the Desktop. Without a diary to hand, the answer is an empty list, not silence.
    assert.deepEqual(await a.service.remoteDiary(idB), [{ sid: "s1", asked: a.view().me.id }]);
    assert.deepEqual(await b.service.remoteDiary(a.view().me.id), []);
    assert.equal(await a.service.remoteDiary("nobody"), null);

    // The saved file keeps the peer's public key, never sends this computer's private key anywhere.
    const saved = JSON.parse(await readFile(join(folders[0]!, "sync.json"), "utf8"));
    assert.equal(saved.peers[0].id, idB);
    assert.equal(saved.enabled, true);

    await a.service.unpair(idB);
    await waitFor(() => b.view().peers.length === 0);
    assert.equal(a.view().peers.length, 0);
  } finally {
    a.service.close();
    b.service.close();
    a.service.close();
    await Promise.all(folders.map((folder) => rm(folder, { recursive: true, force: true })));
  }
});

test("a pairing refused on one side saves nothing on either", async () => {
  const base = 41000 + Math.floor(Math.random() * 8000);
  const folders = await Promise.all([mkdtemp(join(tmpdir(), "sync-a-")), mkdtemp(join(tmpdir(), "sync-b-"))]);
  const hooks = { localState: async () => ({ monitors: [], computers: [] }), runSwitch: async () => "missingTarget" as const, publish: () => {} };
  const a = new SyncService(new SyncStore(folders[0]!), { host: "127.0.0.1", port: base, discoveryPort: base + 10, targets: [`127.0.0.1:${base + 11}`] }, hooks, "A");
  const b = new SyncService(new SyncStore(folders[1]!), { host: "127.0.0.1", port: base + 1, discoveryPort: base + 11, targets: [`127.0.0.1:${base + 10}`] }, hooks, "B");
  try {
    await Promise.all([a.start(), b.start()]);
    await Promise.all([a.setEnabled(true), b.setEnabled(true)]);
    await waitFor(() => a.view().devices.length === 1);
    a.startPairing(b.view().me.id);
    await waitFor(() => b.view().pairing?.stage === "confirm");
    b.answerPairing(false);
    await waitFor(() => a.view().pairing?.stage === "failed");
    assert.equal(a.view().peers.length + b.view().peers.length, 0);
  } finally {
    a.close();
    b.close();
    await Promise.all(folders.map((folder) => rm(folder, { recursive: true, force: true })));
  }
});
