import { mkdtempSync, readdirSync, readFileSync, renameSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeEach, expect, test, vi } from "vitest";
import { HistoryFiles } from "./history-files";
import { deletePrivate, readPrivate, writePrivate } from "./storage";

let folder: string;

beforeEach(() => {
  folder = path.join(mkdtempSync(path.join(tmpdir(), "spotmv-")), "data");
  vi.stubEnv("SPOTMV_DIR", folder);
});

test("a private file is unreadable on disk, and refused once it's changed or renamed", () => {
  writePrivate("session", { note: "invented" });
  const file = path.join(folder, "session");
  expect(readFileSync(file, "latin1")).not.toContain("invented");
  expect(statSync(file).mode & 0o777).toBe(0o600);
  expect(readPrivate("session")).toEqual({ note: "invented" });

  renameSync(file, path.join(folder, "other"));
  expect(readPrivate("other")).toBeNull();
  const bytes = readFileSync(path.join(folder, "other"));
  bytes[bytes.length - 1]! ^= 1;
  writeFileSync(file, bytes);
  expect(readPrivate("session")).toBeNull();
});

test("saves are deleted after 30 days, and all of them when disconnecting", async () => {
  const history = new HistoryFiles("invented");
  const save = (n: number) => ({ id: `00000000-0000-0000-0000-00000000000${n}`, at: `2025-01-0${n}T00:00:00Z`, what: [], lists: [] });
  await history.put(save(1));
  await history.put(save(2));
  const [account] = readdirSync(path.join(folder, "history"));
  const old = Date.now() / 1000 - 31 * 24 * 60 * 60;
  utimesSync(path.join(folder, "history", account!, save(1).id), old, old);

  expect((await history.list()).map(({ id }) => id)).toEqual([save(2).id]);
  expect(readdirSync(path.join(folder, "history", account!))).toEqual([save(2).id]);
  deletePrivate("history");
  expect(await history.list()).toEqual([]);
});
