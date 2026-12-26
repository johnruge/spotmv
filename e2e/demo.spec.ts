import { expect, test, type Page } from "@playwright/test";

function pane(page: Page, name: string) {
  return page.getByRole("region", { name, exact: true });
}

test("two playlists open side by side, complete and in order", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto("/demo");
  await page.getByRole("button", { name: "Open Everything, all at once on the left" }).click();
  await page.getByRole("button", { name: "Open Odds and ends on the right" }).click();

  // 144 songs is more than one page of results. The extra row is the header.
  const left = pane(page, "Everything, all at once").getByRole("row");
  await expect(left).toHaveCount(145);
  await expect(left.nth(1)).toContainText("Borrowed Harbor");
  await expect(left.nth(144)).toContainText("Slow Signal");

  const right = pane(page, "Odds and ends").getByRole("row");
  await expect(right.nth(2)).toContainText("Podcast episode");
  await expect(right.nth(3)).toContainText("Unavailable");
  await expect(right.nth(4)).toContainText("Local file");
  expect(errors).toEqual([]);
});

test("opening a playlist on the other side swaps the two", async ({ page }) => {
  await page.goto("/demo");
  await page.getByRole("button", { name: "Open Road trip on the left" }).click();
  await page.getByRole("button", { name: "Open Rainy day on the right" }).click();
  await page.getByRole("button", { name: "Open Road trip on the right" }).click();

  await expect(page.getByRole("heading", { level: 2 })).toHaveText(["Rainy day", "Road trip"]);
});

test("a playlist that can't be opened says why", async ({ page }) => {
  await page.goto("/demo");
  await page.getByRole("button", { name: "Open A friend's mix on the left" }).click();

  await expect(pane(page, "A friend's mix").getByRole("alert")).toHaveText(
    "Only the owner can open this playlist.",
  );
});
