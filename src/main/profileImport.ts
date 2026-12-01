import { randomUUID } from "node:crypto";
import {
  fitShared,
  importCandidate,
  importableName,
  importedProfile,
  shareProfile,
  sharedProfiles,
  type ImportContext,
  type ImportPick,
  type ImportResult,
  type ProfileOffer,
  type SharedProfile,
  type SharedTarget,
} from "../shared/profileImport";
import type { Assignment, InputProfile } from "../shared/profiles";
import type { SyncPeer } from "../shared/sync";

export interface ImportDeps {
  peers(): SyncPeer[];
  /** Asks a paired computer for its list; null when it did not answer. */
  ask(peerId: string): Promise<unknown>;
  /** Profiles saved here, as they are now. */
  local(): InputProfile[];
  /** This computer's monitors, its id among paired computers and the copy's name in the language of the interface. */
  around(): Pick<ImportContext, "screens" | "me" | "copyName">;
  /** How this computer describes a profile's monitor to a paired one: its physical key and the name it has here. */
  describer(): Promise<(target: Assignment) => Pick<SharedTarget, "physical" | "name">>;
  save(profile: InputProfile): Promise<unknown>;
}

// Copying profiles between paired computers. Each side hands its list over on request and decides alone what it
// saves: a copy is made only from a list this computer asked for, never from what a page sends.
export class ProfileImports {
  private readonly offered = new Map<string, SharedProfile[]>();
  constructor(private readonly deps: ImportDeps) {}

  /** This computer's profiles for a paired computer that asked. */
  async shared(): Promise<SharedProfile[]> {
    const describe = await this.deps.describer();
    return fitShared(this.deps.local().map((profile) => shareProfile(profile, describe)));
  }

  private context(peer: { id: string; name: string }): ImportContext {
    return { ...this.deps.around(), profiles: this.deps.local(), peer };
  }

  /** Every paired computer with what it offers, read now. */
  offers(): Promise<ProfileOffer[]> {
    return Promise.all(
      this.deps.peers().map(async (item): Promise<ProfileOffer> => {
        const peer = { id: item.id, name: item.name };
        if (!item.online) return { peer, state: "offline", profiles: [] };
        // Its state says whether it knows the request; before the first state arrives, asking is the way to know.
        if (item.state && !item.state.profiles) return { peer, state: "old", profiles: [] };
        const list = sharedProfiles(await this.deps.ask(item.id));
        if (!list) {
          this.offered.delete(item.id);
          return { peer, state: "noAnswer", profiles: [] };
        }
        this.offered.set(item.id, list);
        const context = this.context(peer);
        return { peer, state: "ready", profiles: list.map((profile) => importCandidate(profile, context)) };
      }),
    );
  }

  /** Saves the picked profiles one by one, each judged against the list as it stands by then. */
  async run(value: unknown): Promise<ImportResult[]> {
    if (!Array.isArray(value) || !value.length || value.length > 128) throw new Error("Invalid import");
    const picks = (value as ImportPick[]).map((pick) => {
      const peer = pick && typeof pick.peer === "string" ? this.deps.peers().find((item) => item.id === pick.peer) : undefined;
      const profile = peer && typeof pick.id === "string" ? this.offered.get(peer.id)?.find((item) => item.id === pick.id) : undefined;
      if (!peer || !profile) throw new Error("Unknown offer");
      // A name of the owner's choosing stands for the profile's own; one already taken here still gets the copy's name.
      const name = pick.name === undefined ? profile.name : importableName(pick.name);
      if (!name) throw new Error("Invalid import");
      return { peer: { id: peer.id, name: peer.name }, profile: { ...profile, name } };
    });
    const results: ImportResult[] = [];
    for (const { peer, profile } of picks) {
      const candidate = importCandidate(profile, this.context(peer));
      const base = { peer: peer.name, name: candidate.name, saveAs: candidate.saveAs, kept: candidate.targets.length, total: profile.targets.length, left: candidate.left };
      if (candidate.status === "same") results.push({ ...base, status: "same", ...(candidate.existing ? { existing: candidate.existing } : {}) });
      else if (candidate.status === "empty") results.push({ ...base, status: "failed" });
      else
        try {
          await this.deps.save(importedProfile(candidate, randomUUID()));
          results.push({ ...base, status: "imported" });
        } catch {
          results.push({ ...base, status: "failed" });
        }
    }
    return results;
  }

  /** A paired computer left: its list is no longer something to pick from. */
  forget(peerId: string) {
    this.offered.delete(peerId);
  }
}
