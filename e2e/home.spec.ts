import { expect, test } from "@playwright/test";

test("the home page loads with its security headers and nothing blocked", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));

  const response = await page.goto("/", { waitUntil: "networkidle" });

  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  // The preview plays by itself, and gets as far as its first change.
  await page.locator("figure").scrollIntoViewIfNeeded();
  await expect(page.getByText("Move 20 songs to Only SZA")).toBeVisible({ timeout: 10_000 });
  // A script or style the policy blocks is reported as a console error.
  expect(errors).toEqual([]);

  const headers = response!.headers();
  expect(headers["content-security-policy"]).toContain("'nonce-");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["x-powered-by"]).toBeUndefined();
});
