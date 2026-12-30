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
