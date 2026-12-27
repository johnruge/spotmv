import { beforeEach, expect, test } from "vitest";
import { goBack, readLibrary, type ReadList } from "./apply";
import { DEMO_LIBRARY } from "./demo-library";
import { FakeMusicService } from "./fake";
import { planReturn, withSave, type Save } from "./history";
import { MusicError } from "./service";

let service: FakeMusicService;
let saves: readonly Save[];

const [first, second] = DEMO_LIBRARY.playlists.filter(({ owned, items }) => owned && items.length > 10);
const [A, B] = [first!.id, second!.id];
const uris = (list: Pick<ReadList, "items">) => list.items.map(({ track }) => track.uri);
const lists = async () => (await readLibrary(service)).lists;

beforeEach(() => {
  service = new FakeMusicService(DEMO_LIBRARY);
  saves = [];
});

/** Moves the first song of one playlist to the end of another, and keeps the save. */
async function move(from: string, to: string, id: string): Promise<void> {
  const before = await lists();
  const [uri] = uris(before.get(from)!);
  await service.addTracks(to, [uri!]);
  await service.removeTracks(from, [uri!]);
  const now = await lists();
  saves = withSave(saves, {
    id, at: "2025-01-01T00:00:00Z", what: [],
    lists: [from, to].map((list) => ({
      id: list, name: list, before: uris(before.get(list)!), after: uris(now.get(list)!),
    })),
  });
}

async function returnTo(id: string, beforeWriting?: () => Promise<void>) {
  const current = await lists();
  const { changed, writes } = planReturn(saves, id, current);
  return goBack(service, changed.map(({ now }) => current.get(now.id)!), writes, () => {}, beforeWriting);
}

test("going back undoes that save and every later one, in the old order", async () => {
  const start = await lists();
  await move(A, B, "one");
  const between = await lists();
  await move(B, A, "two");
  await move(A, B, "three");

  expect((await returnTo("two")).status).toBe("done");
  let now = await lists();
  expect([A, B].map((id) => uris(now.get(id)!))).toEqual([A, B].map((id) => uris(between.get(id)!)));

  expect((await returnTo("one")).status).toBe("done");
  now = await lists();
  expect([A, B].map((id) => uris(now.get(id)!))).toEqual([A, B].map((id) => uris(start.get(id)!)));
});

test("a deleted playlist is left out, and the others still go back", async () => {
  await move(A, B, "one");
  const current = new Map(await lists());
  current.delete(B);
  const { left, changed } = planReturn(saves, "one", current);
  expect(left).toEqual([{ name: B, why: "gone" }]);
  expect(changed.map(({ now }) => now.id)).toEqual([A]);
});

test("nothing is written if the backup can't be kept first", async () => {
  await move(A, B, "one");
  const before = await lists();
  const outcome = await returnTo("one", async () => {
    throw new MusicError("no_backup", "Disk full");
  });
  expect(outcome).toMatchObject({ status: "stopped", backup: null, error: { code: "no_backup" } });
  expect(uris((await lists()).get(A)!)).toEqual(uris(before.get(A)!));
});
