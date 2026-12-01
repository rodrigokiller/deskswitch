import assert from "node:assert/strict";
import { test } from "node:test";
import { fitShared, importCandidate, importedProfile, importName, shareProfile, sharedProfiles, type ImportContext, type SharedProfile } from "./profileImport";
import { isProfile, thisComputer, type InputProfile } from "./profiles";

const studio = "TST:STUDIO27A";
const context = (profiles: InputProfile[] = []): ImportContext => ({
  screens: [
    { path: "here:studio", name: "Studio 27", physical: studio },
    { path: "here:panel", name: "Panel 24", physical: "TST:PANEL24A" },
    { path: "here:own", name: "", physical: "TST:OWN" },
  ],
  profiles,
  peer: { id: "peer-1", name: "Notebook" },
  me: "me-1",
  copyName: "{name} (de {peer})",
});
const shared = (patch: Partial<SharedProfile> = {}): SharedProfile => ({
  id: "there-1",
  name: "Trabalho",
  targets: [{ physical: studio, name: "Studio 27", input: 15, levels: { brightness: 45 } }],
  ...patch,
});

test("a shared profile names each monitor by its physical key, not by its path", () => {
  const profile: InputProfile = {
    id: "a",
    name: "Trabalho",
    targets: [
      { path: "there:studio", name: "Studio 27", input: 15 },
      { path: "there:gone", name: "Old 19", levels: { brightness: 10 } },
    ],
    shortcut: "Ctrl+Alt+1",
    schedule: { days: [1], at: 600 },
    awake: [{ computer: thisComputer, mode: "on" }],
  };
  const sent = shareProfile(profile, (target) => (target.path === "there:studio" ? { physical: studio, name: "Retrato" } : { physical: null, name: target.name }));
  assert.deepEqual(sent.targets, [
    { physical: studio, name: "Retrato", input: 15 },
    { physical: null, name: "Old 19", levels: { brightness: 10 } },
  ]);
  assert.equal(JSON.stringify(sent).includes("there:"), false);
  assert.deepEqual(sharedProfiles(JSON.parse(JSON.stringify([sent]))), [sent]);
});

test("what a paired computer sends is refused unless every profile is in shape", () => {
  assert.equal(sharedProfiles("x"), null);
  assert.equal(sharedProfiles([{ id: "a", name: "A", targets: "x" }]), null);
  assert.equal(sharedProfiles([shared(), shared()]), null, "repeated id");
  assert.equal(sharedProfiles([shared({ name: "" })]), null);
  assert.equal(sharedProfiles([shared({ targets: [{ physical: studio, name: "Studio 27", input: 999 }] })]), null);
  assert.equal(sharedProfiles([shared({ targets: [{ physical: 7 as unknown as string, name: "Studio 27", input: 15 }] })]), null);
  assert.equal(sharedProfiles([shared({ targets: [{ physical: studio, name: "Studio 27" }] })]), null, "a monitor with nothing to change");
  assert.equal(sharedProfiles([shared({ awake: [{ computer: "x", mode: "never" as "on" }] })]), null);
  // A shortcut is only shown, so one that is not a combination is dropped and the profile is kept.
  assert.deepEqual(sharedProfiles([{ ...shared(), shortcut: "<b>" }]), [shared()]);
  assert.deepEqual(sharedProfiles([{ ...shared(), shortcut: "ctrl+alt+f" }])![0]!.shortcut, "Ctrl+Alt+F");
  // A key from an earlier version, with the product code, is read as the monitor's key.
  assert.equal(sharedProfiles([shared({ targets: [{ physical: "SAM7173:HNMX200072", name: "S", input: 15 }] })])![0]!.targets[0]!.physical, "SAM:HNMX200072");
});

test("monitors are matched by physical key; the ones out of reach stay out and are named", () => {
  const candidate = importCandidate(
    shared({
      targets: [
        { physical: studio, name: "Retrato", input: 15, levels: { brightness: 45 } },
        { physical: "TST:FIELD15A", name: "Field 15", input: 17 },
        { physical: null, name: "Old 19", input: 17 },
      ],
      shortcut: "Ctrl+Alt+F",
      schedule: { days: [1, 2], at: 600 },
    }),
    context(),
  );
  assert.equal(candidate.status, "ready");
  assert.deepEqual(candidate.targets, [{ path: "here:studio", name: "Studio 27", input: 15, levels: { brightness: 45 } }]);
  assert.deepEqual(candidate.left, [{ name: "Field 15" }, { name: "Old 19", unseen: true }]);
  const saved = importedProfile(candidate, "new-id");
  assert.deepEqual(saved, { id: "new-id", name: "Trabalho", targets: candidate.targets });
  assert.equal(isProfile(saved), true);
  assert.equal("shortcut" in saved || "schedule" in saved, false);
});

test("a profile with no monitor within reach is not offered, even when it also keeps a computer awake", () => {
  const none = importCandidate(shared({ targets: [{ physical: "TST:FIELD15A", name: "Field 15", input: 17 }], awake: [{ computer: thisComputer, mode: "on" }] }), context());
  assert.equal(none.status, "empty");
  // A screen without a name here (a notebook's own panel) is not a target.
  assert.equal(importCandidate(shared({ targets: [{ physical: "TST:OWN", name: "Tela", levels: { brightness: 5 } }] }), context()).status, "empty");
  // One that only sets Keep awake comes whole.
  const awakeOnly = importCandidate(shared({ targets: [], awake: [{ computer: thisComputer, mode: 60 }] }), context());
  assert.equal(awakeOnly.status, "ready");
  assert.equal(isProfile(importedProfile(awakeOnly, "x")), true);
});

test("Keep awake changes sides: this computer there is the paired one here", () => {
  const candidate = importCandidate(
    shared({
      awake: [
        { computer: thisComputer, mode: "on" },
        { computer: "me-1", name: "Desktop", mode: 30 },
        { computer: "third", name: "Sala", mode: "off" },
      ],
    }),
    context(),
  );
  assert.deepEqual(candidate.awake, [
    { computer: "peer-1", name: "Notebook", mode: "on" },
    { computer: thisComputer, mode: 30 },
    { computer: "third", name: "Sala", mode: "off" },
  ]);
});

test("a name already taken here becomes the copy's name, and the same effect is not copied twice", () => {
  const local: InputProfile = { id: "l1", name: "trabalho", targets: [{ path: "here:studio", name: "Studio 27", input: 17 }] };
  const clash = importCandidate(shared(), context([local]));
  assert.equal(clash.status, "ready");
  assert.equal(clash.saveAs, "Trabalho (de Notebook)");
  // Imported once, the copy is found by what it does, under whatever name it has here.
  const copy = importedProfile(clash, "l2");
  const again = importCandidate(shared(), context([local, copy]));
  assert.equal(again.status, "same");
  assert.equal(again.existing, "Trabalho (de Notebook)");
  // Another level is another profile.
  assert.equal(importCandidate(shared({ targets: [{ physical: studio, name: "Studio 27", input: 15, levels: { brightness: 46 } }] }), context([local, copy])).status, "ready");
  // Shortcut and hours here do not make a profile different.
  assert.equal(importCandidate(shared(), context([{ ...copy, shortcut: "Ctrl+Alt+9", schedule: { days: [0], at: 1 } }])).status, "same");
});

test("copy names stay within the limit and count up when taken", () => {
  assert.equal(importName("Jogo", ["Outro"], "Notebook", "{name} (de {peer})"), "Jogo");
  assert.equal(importName("Jogo", ["JOGO"], "Notebook", "{name} (from {peer})"), "Jogo (from Notebook)");
  assert.equal(importName("Jogo", ["Jogo", "Jogo (de Notebook)"], "Notebook", "{name} (de {peer})"), "Jogo (de Notebook) 2");
  const long = importName("N".repeat(64), ["N".repeat(64)], "P".repeat(64), "{name} (de {peer})");
  assert.equal(long.length <= 64, true);
  assert.match(long, /^N+ \(de P{23}…\)$/);
});

test("a list too heavy for one message is cut at the last profile that fits", () => {
  const list = Array.from({ length: 5 }, (_, index) => shared({ id: `p${index}`, name: "x".repeat(60) }));
  const size = JSON.stringify(list[0]).length;
  assert.equal(fitShared(list).length, 5);
  assert.equal(fitShared(list, size * 2 + 6).length, 2);
});
