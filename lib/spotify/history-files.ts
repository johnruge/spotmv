import { createHash } from "node:crypto";
import { isSave, type HistoryStore, type Save } from "@/lib/music/history";
import { MusicError } from "@/lib/music/service";
import { deletePrivate, listPrivate, readPrivate, writePrivate } from "./storage";

export const HISTORY = "history";
/** Spotify doesn't allow its data to be kept for good. */
const KEPT_FOR = 30 * 24 * 60 * 60 * 1000;

/** Saves as files on this computer, one each, in a folder for each Spotify account. */
export class HistoryFiles implements HistoryStore {
  private readonly folder: string;

  constructor(userId: string) {
    this.folder = `${HISTORY}/${createHash("sha256").update(userId).digest("hex").slice(0, 16)}`;
  }

  async list(): Promise<readonly Save[]> {
    deleteOld();
    return listPrivate(this.folder)
      .map(({ name }) => readPrivate(name))
      .filter(isSave)
      .sort((a, b) => b.at.localeCompare(a.at));
  }

  async put(save: Save): Promise<void> {
    try {
      writePrivate(`${this.folder}/${save.id}`, save);
    } catch {
      throw new MusicError("no_backup", "The save couldn't be written to disk");
    }
  }
}

/** For every account that was ever connected here, not just this one. */
export function deleteOld(): void {
  for (const { name: folder } of listPrivate(HISTORY)) {
    for (const { name, changedAt } of listPrivate(folder)) {
      if (changedAt < Date.now() - KEPT_FOR) deletePrivate(name);
    }
  }
}
