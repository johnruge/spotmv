import { expect, test, type Locator, type Page } from "@playwright/test";

const errors: string[] = [];

test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/demo");
  await expect(pane(page, "Road trip")).toBeVisible();
});

test.afterEach(() => {
  expect(errors).toEqual([]);
});

test("dragging an artist gathers their songs, and nothing is saved until it's applied", async ({ page }) => {
  await showSongs(page);
  await page.getByLabel("Search every playlist").fill("sza");
  const artist = page.getByRole("button", { name: /^SZA \d+ songs/ });
  await expect(artist).toContainText("20 songs in 8 playlists");
  await drag(page, artist, pane(page, "New playlist"));

  await expect(songsIn(page, "New playlist")).toHaveCount(20);
  await expect(pane(page, "Slow Sunday")).toContainText("11 songs");

  await page.getByRole("button", { name: "Review" }).click();
  const review = page.getByRole("dialog");
  await expect(review.getByRole("row", { name: /^Everything, all at once/ })).toHaveText(/144\s*124/);
  await expect(review.getByRole("row", { name: /^New playlist/ })).toHaveText(/0\s*20/);
  await review.getByRole("button", { name: "Apply changes" }).click();
  await expect(page.getByRole("status")).toContainText("Saved");

  await page.getByRole("button", { name: "Undo last save" }).click();
  // Each song goes back to its exact spot, which takes many small writes.
  await expect(page.getByRole("status")).toContainText("Undone", { timeout: 15_000 });
  await expect(pane(page, "New playlist")).toContainText("0 songs");
  await expect(pane(page, "Slow Sunday")).toContainText("22 songs");
  await expect(songsIn(page, "Slow Sunday").first()).toContainText("Love Galore");
});

test("a save that stops halfway loses nothing and can be put back", async ({ page }) => {
  await showSongs(page);
  await page.getByRole("button", { name: "Demo options" }).click();
  await page.getByRole("button", { name: "Drop the connection halfway" }).click();
  await drag(page, songsIn(page, "Road trip").first(), pane(page, "Slow Sunday"));
  await page.getByRole("button", { name: "Review" }).click();
  await page.getByRole("button", { name: "Apply changes" }).click();

  const problem = page.getByRole("dialog", { name: "Stopped partway" });
  await expect(problem).toContainText("No songs were lost");
  await problem.getByRole("button", { name: "Put everything back" }).click();
  await expect(page.getByRole("status")).toContainText("back as it was");

  await page.getByRole("button", { name: "Discard" }).click();
  await expect(pane(page, "Slow Sunday")).toContainText("22 songs");
  await expect(songsIn(page, "Road trip").first()).toContainText("Thinkin Bout You");
});

test("songs can be moved with only the keyboard", async ({ page }) => {
  await showSongs(page);
  await page.getByRole("listbox", { name: "Songs in Road trip" }).focus();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Shift+ArrowDown");
  await page.keyboard.press("m");
  await page.keyboard.type("new");
  await page.keyboard.press("Enter");

  await expect(songsIn(page, "New playlist")).toContainText(["Supermodel", "15 Step"]);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(pane(page, "New playlist")).toContainText("0 songs");
});

test("an artist can be gathered with only the keyboard", async ({ page }) => {
  await showSongs(page);
  await page.keyboard.press("/");
  await page.keyboard.type("sza");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: /^Move 20 songs by SZA/ })).toBeVisible();
  await page.keyboard.type("new");
  await page.keyboard.press("Enter");

  await expect(songsIn(page, "New playlist")).toHaveCount(20);
  await expect(page.getByRole("region", { name: "Search results" })).toBeHidden();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(pane(page, "New playlist")).toContainText("0 songs");
});

test("a playlist opens as artists, and dragging one takes all their songs", async ({ page }) => {
  const artists = page.getByRole("list", { name: "Artists in Slow Sunday" });
  await drag(page, artists.getByRole("button", { name: /^SZA 11 songs/ }), pane(page, "New playlist"));

  await expect(pane(page, "Slow Sunday")).toContainText("11 songs");
  const moved = page.getByRole("list", { name: "Artists in New playlist" }).getByRole("button", { name: /^SZA/ });
  await moved.click();
  await expect(page.getByRole("list", { name: "Songs by SZA" }).getByRole("listitem")).toHaveCount(11);
});

test("a search in a short playlist still leaves its songs in reach", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 667 });
  await showSongs(page);
  await pane(page, "Road trip").getByRole("button", { name: "Search Road trip" }).click();
  await page.keyboard.type("be");
  await songsIn(page, "Road trip").last().scrollIntoViewIfNeeded();
  await expect(songsIn(page, "Road trip").last()).toBeInViewport({ ratio: 0.9 });
});

test("an artist found in a playlist can be dragged from the search", async ({ page }) => {
  await showSongs(page);
  await pane(page, "Slow Sunday").getByRole("button", { name: "Search Slow Sunday" }).click();
  await page.keyboard.type("sza");
  const found = page.getByRole("list", { name: "Artists found" });
  await drag(page, found.getByRole("button", { name: /^SZA 11 songs/ }), pane(page, "New playlist"));
  await expect(songsIn(page, "New playlist")).toHaveCount(11);
});

test("the pointer shows what to try next, and never gets in the way", async ({ page }) => {
  const hint = (text: string) => page.getByText(text).first();
  await expect(hint("Drag this to another playlist")).toBeInViewport();
  const artist = page.getByRole("list", { name: "Artists in Road trip" }).getByRole("button", { name: /^SZA/ });
  await drag(page, artist, pane(page, "New playlist"));
  await expect(pane(page, "New playlist")).toContainText("3 songs");
  await expect(hint("Check it before it’s saved")).toBeAttached();
  await page.getByRole("button", { name: "Demo options" }).click();
  await page.getByRole("button", { name: "Hide the pointer" }).click();
  await expect(hint("Check it before it’s saved")).toHaveCount(0);
});

test("sorting shows the songs in their new order, and clicking a heading turns it around", async ({ page }) => {
  await page.getByRole("button", { name: "2 playlists" }).click();
  await page.getByRole("button", { name: "Sort Road trip" }).click();
  await page.getByRole("button", { name: "Length, shortest first" }).click();
  const lengths = async () => {
    const times = await songsIn(page, "Road trip").getByText(/^\d+:\d\d$/).allTextContents();
    return times.map((time) => Number(time.replace(":", "")));
  };
  const shortestFirst = await lengths();
  expect(shortestFirst).toHaveLength(28);
  expect(shortestFirst).toEqual(shortestFirst.toSorted((a, b) => a - b));

  await page.getByRole("button", { name: "Time, in order. Sort Road trip by length" }).click();
  expect(await lengths()).toEqual(shortestFirst.toReversed());
  // Turning it around replaces the first sort, so the playlist is only written once.
  await expect(page.getByRole("button", { name: "Review 1 change" })).toBeVisible();
});

test("comparing two playlists offers to copy what's missing", async ({ page }) => {
  await page.getByRole("button", { name: "Options for Road trip" }).click();
  await page.getByRole("button", { name: "Compare with…" }).click();
  await page.keyboard.type("slow");
  await page.keyboard.press("Enter");
  const result = page.getByRole("dialog", { name: "Road trip and Slow Sunday" });
  const copy = result.getByRole("button", { name: /^Copy \d+ songs? to Slow Sunday/ });
  const count = Number((await copy.getAttribute("aria-label"))!.match(/\d+/)![0]);
  expect(count).toBeGreaterThan(0);
  await copy.click();
  await expect(pane(page, "Slow Sunday")).toContainText(`${22 + count} songs`);
  await expect(pane(page, "Road trip")).toContainText("28 songs");
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true });

  test("holding an artist brings every playlist in reach to drop it on", async ({ page }) => {
    const touch = await page.context().newCDPSession(page);
    const send = (type: "touchStart" | "touchMove" | "touchEnd", at?: { x: number; y: number }) =>
      touch.send("Input.dispatchTouchEvent", { type, touchPoints: at ? [at] : [] });
    const middle = async (of: Locator) => {
      const { x, y, width, height } = (await of.boundingBox())!;
      return { x: x + width / 2, y: y + height / 2 };
    };
    await expect(page.getByRole("heading", { level: 2 })).toHaveText(["Road trip", "Slow Sunday"]);
    const gym = page.getByRole("list", { name: "Playlists" }).getByRole("button", { name: /^Gym, no skips/ });
    await expect(gym).not.toBeInViewport();

    const artist = page.getByRole("list", { name: "Artists in Slow Sunday" }).getByRole("button", { name: /^SZA/ });
    const start = await middle(artist);
    await send("touchStart", start);
    await expect(page.locator("html[data-dragging]")).toBeAttached();
    await send("touchMove", { x: start.x, y: start.y - 40 });
    await expect(gym).toBeInViewport({ ratio: 1 });
    await send("touchMove", await middle(gym));
    await expect(page.getByText("Move 11 songs to Gym, no skips")).toBeVisible();
    await send("touchEnd");

    await expect(pane(page, "Slow Sunday")).toContainText("11 songs");
    await expect(gym).toContainText("+11");
    await expect(page.getByRole("button", { name: "Review 1 change" })).toBeVisible();
  });
});

test("someone else's playlist refuses songs", async ({ page }) => {
  await showSongs(page);
  await drag(page, songsIn(page, "Road trip").first(), page.getByRole("button", { name: /^A friend's mix/ }));
  await expect(page.getByRole("button", { name: "Review" })).toBeHidden();
  await expect(pane(page, "Road trip")).toContainText("28 songs");
});

test("two playlists open side by side, and a third makes room for four", async ({ page }) => {
  const open = page.getByRole("heading", { level: 2 });
  await expect(open).toHaveText(["Road trip", "Slow Sunday", "Rainy day", "New playlist"]);
  await page.getByRole("button", { name: "2 playlists" }).click();
  await expect(open).toHaveText(["Road trip", "Slow Sunday"]);
  await page.getByRole("button", { name: /^Late shift/ }).click();
  await expect(page.getByRole("button", { name: "4 playlists" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: /^Rainy day/ }).click();
  // With every place taken, the last one changes.
  await page.getByRole("button", { name: /^Gym, no skips/ }).click();
  await expect(open).toHaveText(["Road trip", "Slow Sunday", "Late shift", "Gym, no skips"]);
});

async function showSongs(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Songs", exact: true }).click();
}

function pane(page: Page, name: string): Locator {
  return page.getByRole("region", { name, exact: true });
}

function songsIn(page: Page, name: string): Locator {
  return pane(page, name).getByRole("option");
}

async function drag(page: Page, from: Locator, to: Locator): Promise<void> {
  const start = (await from.boundingBox())!;
  const end = (await to.boundingBox())!;
  await page.mouse.move(start.x + 30, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, { steps: 8 });
  await page.mouse.up();
}
