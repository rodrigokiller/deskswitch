import assert from "node:assert/strict";
import { test } from "node:test";
import { ProfileImports, type ImportDeps } from "./profileImport";
import { isProfile, thisComputer, type InputProfile } from "../shared/profiles";
import type { SyncPeer } from "../shared/sync";

const state = { monitors: [], computers: [], at: 1, profiles: true as const };
const peer = (patch: Partial<SyncPeer> = {}): SyncPeer => ({ id: "nb", name: "Notebook", online: true, state, ...patch });

// The Notebook's side: two monitors under its own paths, one of them the Desktop reaches too.
const notebook = (profiles: InputProfile[]) =>
  new ProfileImports({
    peers: () => [],
    ask: async () => null,
    local: () => profiles,
    around: () => ({ screens: [], me: "nb", copyName: "{name} (de {peer})" }),
    describer: async () => (target) => ({ physical: target.path === "nb:studio" ? "TST:STUDIO27A" : target.path === "nb:field" ? "TST:FIELD15A" : null, name: target.name }),
    save: async () => {},
  });
function desktop(peers: SyncPeer[], ask: ImportDeps["ask"], saved: InputProfile[] = []) {
  const imports = new ProfileImports({
    peers: () => peers,
    ask,
    local: () => saved,
    around: () => ({ screens: [{ path: "pc:studio", name: "Studio 27", physical: "TST:STUDIO27A" }], me: "pc", copyName: "{name} (de {peer})" }),
    describer: async () => (target) => ({ physical: null, name: target.name }),
    save: async (profile) => {
      if (profile.name === "Recusado") throw new Error("refused");
      saved.push(profile);
    },
  });
  return { imports, saved };
}
const theirs: InputProfile[] = [
  {
    id: "work",
    name: "Trabalho",
    targets: [
      { path: "nb:studio", name: "Studio 27", input: 15 },
      { path: "nb:field", name: "Field 15", input: 17 },
    ],
    shortcut: "Ctrl+Alt+1",
    awake: [{ computer: thisComputer, mode: "on" }],
  },
  { id: "field", name: "Campo", targets: [{ path: "nb:field", name: "Field 15", input: 17 }] },
  { id: "bad", name: "Recusado", targets: [{ path: "nb:studio", name: "Studio 27", levels: { brightness: 9 } }] },
];

test("a paired computer's profiles are offered as they would be saved here, and copied one by one", async () => {
  const there = notebook(theirs);
  // The list crosses the session as JSON.
  const { imports, saved } = desktop([peer()], async () => JSON.parse(JSON.stringify(await there.shared())), [
    { id: "own", name: "Trabalho", targets: [{ path: "pc:studio", name: "Studio 27", input: 17 }] },
  ]);
  const [offer] = await imports.offers();
  assert.equal(offer!.state, "ready");
  assert.deepEqual(
    offer!.profiles.map((item) => [item.name, item.status, item.saveAs, item.targets.length, item.left.length]),
    [
      ["Trabalho", "ready", "Trabalho (de Notebook)", 1, 1],
      ["Campo", "empty", "Campo", 0, 1],
      ["Recusado", "ready", "Recusado", 1, 0],
    ],
  );
  const results = await imports.run([
    { peer: "nb", id: "work" },
    { peer: "nb", id: "bad" },
    { peer: "nb", id: "work" },
  ]);
  assert.deepEqual(
    results.map((item) => [item.name, item.status, item.saveAs, item.kept, item.total]),
    [
      ["Trabalho", "imported", "Trabalho (de Notebook)", 1, 2],
      ["Recusado", "failed", "Recusado", 1, 1],
      // Picked twice: by then the copy is here and does the same.
      ["Trabalho", "same", "Trabalho (de Notebook) 2", 1, 2],
    ],
  );
  assert.equal(saved.length, 2);
  const copy = saved[1]!;
  assert.equal(isProfile(copy), true);
  assert.deepEqual(copy.targets, [{ path: "pc:studio", name: "Studio 27", input: 15 }]);
  assert.deepEqual(copy.awake, [{ computer: "nb", name: "Notebook", mode: "on" }]);
  assert.equal(copy.shortcut, undefined);
  assert.notEqual(copy.id, "work");
});

test("a computer that is away, on an earlier version or silent offers nothing, and nothing unasked is copied", async () => {
  const asked: string[] = [];
  const { imports, saved } = desktop(
    [
      peer({ id: "off", online: false, state: null }),
      peer({ id: "old", state: { monitors: [], computers: [], at: 1 } }),
      peer({ id: "mute" }),
      peer({ id: "junk" }),
      peer({ id: "fresh", state: null }),
    ],
    async (id) => {
      asked.push(id);
      return id === "junk" ? [{ id: "x", name: "", targets: [] }] : id === "fresh" ? [] : null;
    },
  );
  assert.deepEqual(
    (await imports.offers()).map((offer) => offer.state),
    ["offline", "old", "noAnswer", "noAnswer", "ready"],
  );
  assert.deepEqual(asked, ["mute", "junk", "fresh"]);
  await assert.rejects(imports.run([{ peer: "mute", id: "work" }]), /Unknown offer/);
  await assert.rejects(imports.run([{ peer: "nobody", id: "work" }]), /Unknown offer/);
  await assert.rejects(imports.run([]), /Invalid import/);
  await assert.rejects(imports.run("x"), /Invalid import/);
  assert.equal(saved.length, 0);
});

test("a copy takes the name the owner typed, and a name that is not one copies nothing", async () => {
  const there = notebook(theirs);
  const { imports, saved } = desktop([peer()], async () => there.shared(), [{ id: "own", name: "Jogo", targets: [{ path: "pc:studio", name: "Studio 27", input: 17 }] }]);
  await imports.offers();
  for (const name of ["", "   ", "x".repeat(65), "a\u0000b", 7]) await assert.rejects(imports.run([{ peer: "nb", id: "work", name: name as string }]), /Invalid import/);
  assert.equal(saved.length, 1);
  const results = await imports.run([{ peer: "nb", id: "work", name: "  Escritório " }]);
  assert.deepEqual(
    results.map((item) => [item.name, item.saveAs, item.status]),
    [["Escritório", "Escritório", "imported"]],
  );
  assert.equal(saved[1]!.name, "Escritório");
  // A typed name that is taken here is told apart like any other.
  const [clash] = await imports.run([{ peer: "nb", id: "bad", name: "jogo" }]);
  assert.deepEqual([clash!.name, clash!.saveAs, clash!.status], ["jogo", "jogo (de Notebook)", "imported"]);
  assert.equal(saved[2]!.name, "jogo (de Notebook)");
});

test("a list is forgotten with its computer", async () => {
  const there = notebook(theirs);
  const { imports, saved } = desktop([peer()], async () => there.shared());
  await imports.offers();
  imports.forget("nb");
  await assert.rejects(imports.run([{ peer: "nb", id: "work" }]), /Unknown offer/);
  assert.equal(saved.length, 0);
});
