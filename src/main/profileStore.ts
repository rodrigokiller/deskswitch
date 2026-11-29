import { join } from "node:path";
import { isProfile, upgradeProfile, type InputProfile } from "../shared/profiles";
import { LocalListFile } from "./localListFile";

export class ProfileStore {
  private file: LocalListFile<InputProfile>;
  constructor(folder: string) {
    this.file = new LocalListFile(join(folder, "input-profiles.json"), isProfile, (profile) => profile.id);
  }
  async list() {
    return (await this.file.list()).map(upgradeProfile);
  }
  change(operation: "save" | "remove", value: unknown): Promise<InputProfile[]> {
    return this.file.update((stored) => {
      const profiles = stored.map(upgradeProfile);
      if (operation === "save" && isProfile(value)) {
        const saved = upgradeProfile(value);
        if (saved.shortcut !== undefined && profiles.some((item) => item.id !== saved.id && item.shortcut === saved.shortcut)) throw new Error("Profile shortcut already assigned");
        const index = profiles.findIndex((item) => item.id === saved.id);
        if (index < 0) {
          if (profiles.length >= 128) throw new Error("Profile limit");
          profiles.push(saved);
        } else profiles[index] = saved;
      } else if (operation === "remove" && typeof value === "string" && profiles.some((item) => item.id === value))
        profiles.splice(
          profiles.findIndex((item) => item.id === value),
          1,
        );
      else throw new Error("Invalid profile change");
      return profiles;
    });
  }
}
