import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import {
  chmodSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

/**
 * Private files for this copy, encrypted, in a folder git ignores and only you
 * can open. The key is kept somewhere else, so a copy of the project folder gives
 * nothing away. It doesn't protect from someone using your own account.
 */
function locate(name: string): string {
  const folder = process.env.SPOTMV_DIR || path.join(/* turbopackIgnore: true */ process.cwd(), ".spotmv");
  return path.join(/* turbopackIgnore: true */ folder, name);
}

function readKey(): Buffer {
  const file = process.env.SPOTMV_DIR
    ? `${process.env.SPOTMV_DIR}-key`
    : path.join(/* turbopackIgnore: true */ homedir(), ".config", "spotmv", "key");
  try {
    const key = readFileSync(file);
    if (key.length === 32) return key;
  } catch {
    // The first time, there is none yet.
  }
  const key = randomBytes(32);
  mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  writeFileSync(file, key, { mode: 0o600 });
  return key;
}

/** Null if there is no such file, or it was changed or belongs to another key. */
export function readPrivate(name: string): unknown {
  try {
    const file = readFileSync(locate(name));
    const decipher = createDecipheriv("aes-256-gcm", readKey(), file.subarray(0, 12), { authTagLength: 16 });
    // Tied to its name, so one file can't be passed off as another.
    decipher.setAAD(Buffer.from(name));
    decipher.setAuthTag(file.subarray(12, 28));
    return JSON.parse(Buffer.concat([decipher.update(file.subarray(28)), decipher.final()]).toString("utf8"));
  } catch {
    return null;
  }
}

/** Written beside the old file and then swapped in, so a crash can't leave half of one. */
export function writePrivate(name: string, value: unknown): void {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", readKey(), iv, { authTagLength: 16 });
  cipher.setAAD(Buffer.from(name));
  const secret = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);

  const file = locate(name);
  mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  chmodSync(locate(""), 0o700);
  writeFileSync(`${file}.new`, Buffer.concat([iv, cipher.getAuthTag(), secret]), { mode: 0o600 });
  renameSync(`${file}.new`, file);
}

/** Deletes a file, or a folder and everything in it. */
export function deletePrivate(name: string): void {
  rmSync(locate(name), { recursive: true, force: true });
}

/** The files in a folder, by the names the functions above take. */
export function listPrivate(folder: string): { readonly name: string; readonly changedAt: number }[] {
  try {
    return readdirSync(locate(folder)).map((entry) => {
      const name = `${folder}/${entry}`;
      return { name, changedAt: statSync(locate(name)).mtimeMs };
    });
  } catch {
    return [];
  }
}
