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

test("Home categories swipe sideways without widening the page", async ({
    page,
}) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.clock.setFixedTime(new Date("2026-10-28T12:00:00+08:00"));
    await page.goto("/");
    const row = page.getByTestId("category-row");
    const cards = row.getByRole("button");
    await expect(cards.nth(3)).toBeVisible();
    // The fourth card peeks in from the right edge
    const fourth = await cards.nth(3).boundingBox();
    expect(fourth!.x).toBeLessThan(360);
    expect(fourth!.x + fourth!.width).toBeGreaterThan(360);
    expect(
        await page
            .locator("main")
            .evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(0);

    await cards.last().focus();
    await expect(cards.last()).toBeInViewport({ ratio: 1 });
});
