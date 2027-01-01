import { test, expect } from "@playwright/test";

test("a category on Home opens its detail, then its spends", async ({
    page,
}) => {
    await page.clock.setFixedTime(new Date("2026-10-28T12:00:00+08:00"));
    await page.goto("/");
    await page.getByRole("button", { name: /^Food/ }).first().click();
    const sheet = page.getByRole("dialog", { name: "Food" });
    await expect(sheet).toContainText("Left per day");

    await sheet.getByRole("button", { name: "See Spends" }).click();
    await expect(page).toHaveURL(/\/spend\/expenses$/);
    await expect(
        page.getByRole("button", { name: /remove filter Food/i }),
    ).toBeVisible();
    await expect(sheet).toBeHidden();
    // Closing the sheet must not step back to Home
    await page.waitForTimeout(500);
    await expect(page).toHaveURL(/\/spend\/expenses$/);
});

test("Home shows every category in two columns without widening the page", async ({
    page,
}) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.clock.setFixedTime(new Date("2026-10-28T12:00:00+08:00"));
    await page.goto("/");
    const tiles = page.getByTestId("category-tiles").getByRole("button");
    await expect(tiles.nth(3)).toBeVisible();
    const [first, second, third] = await Promise.all(
        [0, 1, 2].map(async (n) => (await tiles.nth(n).boundingBox())!),
    );
    expect(second.y).toBe(first.y);
    expect(second.x + second.width).toBeLessThanOrEqual(360);
    expect(third.x).toBe(first.x);
    expect(third.y).toBeGreaterThan(first.y);
    await expect(tiles.first()).toContainText(/S\$[\d,]+ (left|over)/);
    await expect(tiles.first().getByTestId("spent-of-budget")).toContainText(
        /S\$[\d,]+ \/ .*S\$[\d,]+/,
    );
    expect(
        await page
            .locator("main")
            .evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(0);
});
