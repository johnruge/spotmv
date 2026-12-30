import { expect, test, type Page } from "@playwright/test";

const MINE = "http://127.0.0.1:3101";

/** Signs in without visiting Spotify: reads where the browser would be sent, and comes back from there. */
async function connect(page: Page): Promise<void> {
  await page.goto(`${MINE}/playlists`);
  await expect(page.getByRole("link", { name: "Connect Spotify" })).toHaveAttribute("href", "/connect");
  const leaving = await page.request.get(`${MINE}/connect`, { maxRedirects: 0 });
  const asked = new URL(leaving.headers().location!);
  expect(asked.origin).toBe("https://accounts.spotify.com");
  expect(asked.searchParams.get("code_challenge_method")).toBe("S256");
  expect(asked.searchParams.get("redirect_uri")).toBe(`${MINE}/callback`);

  // Someone else's link back to us doesn't sign anyone in.
  await page.goto(`${MINE}/callback?code=invented&state=guessed`);
  await expect(page.getByRole("alert").first()).toContainText("connection dropped");

  const again = await page.request.get(`${MINE}/connect`, { maxRedirects: 0 });
  const state = new URL(again.headers().location!).searchParams.get("state");
  await page.goto(`${MINE}/callback?code=invented&state=${state}`);
  await expect(page.getByRole("region", { name: "Long drive" })).toContainText("130 songs");
}

test("connecting, moving an artist for real, going back and disconnecting", async ({ page, context }) => {
  await connect(page);
  await page.getByRole("button", { name: /^Short walk/ }).click();

  await page.getByRole("button", { name: "Move The Odds to a playlist" }).nth(1).click();
  await page.keyboard.type("short");
  await page.keyboard.press("Enter");
  // So far it may only look, so applying goes to Spotify to ask. The browser is stopped on its way there.
  const apply = async () => {
    const leaving = page.waitForRequest((request) => request.url().startsWith("https://accounts.spotify.com/"));
    await page.getByRole("button", { name: "Review" }).click();
    await page.getByRole("button", { name: "Apply changes" }).click();
    const { searchParams } = new URL((await leaving).url());
    // Being stopped takes a moment, and would cut off the next page if that was opened first.
    await expect.poll(() => page.evaluate(() => location.protocol).catch(() => "")).toBe("chrome-error:");
    return searchParams;
  };
  const searchParams = await apply();
  expect(searchParams.get("scope")).toContain("playlist-modify-private");

  // Saying no changes nothing, and the changes are still there.
  await page.goto(`${MINE}/callback?error=access_denied&state=${searchParams.get("state")}`);
  await expect(page.getByRole("status")).toContainText("still waiting");
  await expect(page.getByRole("region", { name: "Long drive" })).toContainText("65 songs");

  // A yes to some other request, such as one from another tab, isn't a yes to this one.
  await apply();
  await page.goto(`${MINE}/playlists?agreed=00000000-0000-0000-0000-000000000000`);
  await expect(page.getByRole("status")).toContainText("still waiting");

  await page.goto(`${MINE}/callback?code=edit&state=${(await apply()).get("state")}`);
  await expect(page.getByRole("status")).toContainText("Saved");

  // What Spotify has now, not just what the page shows.
  await page.reload();
  await expect(page.getByRole("region", { name: "Long drive" })).toContainText("65 songs");
  await expect(page.getByRole("region", { name: "Short walk" })).toContainText("71 songs");

  await expect(page.getByRole("region", { name: "Short walk" }).getByRole("button", { name: /^The Odds 68 songs/ })).toBeVisible();

  // The history outlasts the page, and going back can itself be gone back from.
  for (const [length, count] of [["130 songs", 1], ["65 songs", 2]] as const) {
    await page.getByRole("button", { name: "History" }).click();
    await expect(page.getByRole("button", { name: /^Go back to before:/ })).toHaveCount(count);
    await expect(page.getByText("may not have finished")).toHaveCount(0);
    await page.getByRole("button", { name: /^Go back to before:/ }).first().click();
    await page.getByRole("dialog", { name: "Go back" }).getByRole("button", { name: "Go back" }).click();
    await expect(page.getByRole("status")).toContainText("Back to before");
    await page.reload();
    await expect(page.getByRole("region", { name: "Long drive" })).toContainText(length);
  }

  // Nothing in the browser can read the sign-in.
  expect(await page.evaluate(() => document.cookie)).toBe("");
  const cookies = await context.cookies(MINE);
  expect(cookies).toHaveLength(1);
  expect(cookies[0]).toMatchObject({ httpOnly: true, sameSite: "Lax" });

  await page.getByRole("button", { name: "Your Spotify" }).click();
  await page.getByRole("button", { name: "Disconnect" }).click();
  await expect(page.getByRole("heading", { name: "Connect your Spotify" })).toBeVisible();
  expect((await page.request.get(`${MINE}/api/playlists`)).status()).toBe(401);
});

test("the routes refuse anyone else", async ({ request }) => {
  const add = (base: string, headers?: Record<string, string>) =>
    request.post(`${base}/api/playlists/short/items`, { headers, data: { uris: ["spotify:track:t1"] } });

  expect((await request.get(`${MINE}/api/playlists`)).status()).toBe(401);
  expect((await add(MINE, { origin: MINE })).status()).toBe(401);
  // Another website, a domain pointed at this computer, and the public website.
  expect((await add(MINE, { origin: "https://elsewhere.example" })).status()).toBe(404);
  expect((await add(MINE, { host: "elsewhere.example:3101", origin: MINE })).status()).toBe(404);
  expect((await add("http://localhost:3100")).status()).toBe(404);
  expect((await request.get("http://localhost:3100/playlists")).url()).toContain("/setup");
  expect((await request.get("http://localhost:3100/connect")).status()).toBe(404);
});
