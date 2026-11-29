import { randomUUID } from "node:crypto";
import { readFile, rename, rm, writeFile } from "node:fs/promises";

export class LocalListFile<Item> {
  private pending: Promise<unknown> = Promise.resolve();
  constructor(
    private file: string,
    private valid: (item: unknown) => item is Item,
    private key: (item: Item) => string,
    private recoverInvalidContents = false,
  ) {}

  private checked(value: unknown): Item[] {
    if (!Array.isArray(value) || value.length > 128 || !value.every(this.valid) || new Set(value.map(this.key)).size !== value.length) throw new Error("Invalid local list");
    return value;
  }

  async list(): Promise<Item[]> {
    let content: string;
    try {
      content = await readFile(this.file, "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw error;
    }
    try {
      return this.checked(JSON.parse(content));
    } catch (error) {
      if (this.recoverInvalidContents) return [];
      throw error;
    }
  }

  update(change: (items: Item[]) => Item[]): Promise<Item[]> {
    const next = this.pending.then(async () => {
      const items = this.checked(change(await this.list()));
      const temporary = `${this.file}.${randomUUID()}.tmp`;
      try {
        await writeFile(temporary, JSON.stringify(items), "utf8");
        await rename(temporary, this.file);
      } finally {
        await rm(temporary, { force: true });
      }
      return items;
    });
    this.pending = next.catch(() => {});
    return next;
  }
}
