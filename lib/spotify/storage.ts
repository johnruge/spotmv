import { chmodSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

/** Private files for this copy, in a folder git ignores and only you can open. */
function locate(name: string): string {
  const folder = process.env.SPOTMV_DIR || path.join(/* turbopackIgnore: true */ process.cwd(), ".spotmv");
  return path.join(/* turbopackIgnore: true */ folder, name);
}

export function readPrivate(name: string): unknown {
  try {
    return JSON.parse(readFileSync(locate(name), "utf8"));
  } catch {
    return null;
  }
}

/** Written beside the old file and then swapped in, so a crash can't leave half of one. */
export function writePrivate(name: string, value: unknown): void {
  const file = locate(name);
  mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  chmodSync(path.dirname(file), 0o700);
  writeFileSync(`${file}.new`, JSON.stringify(value), { mode: 0o600 });
  renameSync(`${file}.new`, file);
}

export function deletePrivate(name: string): void {
  rmSync(locate(name), { force: true });
}
