import { test, expect } from "@playwright/test";

/** Phone inner pages: back link, avatar view switcher, docked month pill. */
test.describe("Inner page header on phones", () => {
    test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width: 360, height: 800 });
    });

    test("back link returns to the section menu", async ({ page }) => {
        await page.goto("/accounts/cards");
        const header = page.getByRole("banner");
        await expect(
            header.getByRole("heading", { level: 1, name: "Credit Cards" }),
        ).toBeVisible();
        await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
        await expect(header.getByTestId("notification-bell-btn")).toBeHidden();
        await header.getByRole("button", { name: "Back to Accounts" }).click();
        await expect(page.getByTestId("section-menu")).toBeVisible();
    });

    test("avatar switches view", async ({ page }) => {
        await page.goto("/spend/expenses");
        const avatar = page
            .getByRole("banner")
            .getByRole("button", { name: /^Select Financial Perspective/ });
        const box = (await avatar.boundingBox())!;
        expect(box.x + box.width).toBeLessThanOrEqual(360);
        await avatar.click();
        const option = page.getByRole("option", { name: /Alex/ });
        const optionBox = (await option.boundingBox())!;
        expect(optionBox.x).toBeGreaterThanOrEqual(0);
        expect(optionBox.x + optionBox.width).toBeLessThanOrEqual(360);
        await option.click();
        await expect(avatar).toHaveAccessibleName(
            "Select Financial Perspective, now Alex",
        );
    });

    test("month pill docks between the page name and the avatar", async ({
        page,
    }) => {
        // A month with enough demo spends to scroll
        await page.clock.setFixedTime(new Date("2026-10-28T12:00:00+08:00"));
        await page.goto("/spend/expenses");
        await expect(page.getByTestId("expenses-summary")).toBeVisible();
        await expect
            .poll(() =>
                page.locator("main").evaluate((el) => {
                    el.scrollTop = 400;
                    return el.scrollTop;
                }),
            )
            .toBeGreaterThan(200);

        const header = page.getByRole("banner");
        const dock = header.getByTestId("mobile-month-dock");
        await expect(dock).toBeVisible();
        const title = (await header
            .getByRole("button", { name: "Back to Spend" })
            .boundingBox())!;
        const avatar = (await header
            .getByRole("button", { name: /^Select Financial Perspective/ })
            .boundingBox())!;
        await expect
            .poll(async () => (await dock.boundingBox())!.x)
            .toBeGreaterThanOrEqual(title.x + title.width);
        const pill = (await dock.boundingBox())!;
        expect(pill.x + pill.width).toBeLessThanOrEqual(avatar.x);
        const next = (await dock
            .getByRole("button", { name: "Next month" })
            .boundingBox())!;
        expect(Math.round(next.height)).toBeGreaterThanOrEqual(44);
    });

    test("last month's surplus is banked from the bell", async ({ page }) => {
        await page.clock.setFixedTime(new Date("2026-11-20T12:00:00+08:00"));
        // Opening last month saves its budget row, which the check needs
        await page.goto("/spend/budget");
        await page.getByRole("button", { name: "Previous month" }).click();
        await expect(page.getByTestId("budget-left-amount")).toContainText(
            /S\$\d/,
        );
        await page
            .getByRole("navigation", { name: "Mobile Navigation" })
            .getByRole("button", { name: /^Home/ })
            .click();

        await expect(page.getByTestId("home-notification")).toBeVisible();
        await page.getByTestId("notification-bell-btn").click();
        const row = page.getByTestId(/^notification-surplus-/);
        await expect(row).toContainText(/S\$[\d,.]+ from Oct/);
        await row.getByRole("button", { name: /^Bank:/ }).click();
        await page
            .getByRole("dialog")
            .getByRole("button", { name: "Bank Surplus" })
            .click();
        await expect(page.getByRole("dialog")).toHaveCount(0);
        await page.getByTestId("notification-bell-btn").click();
        await expect(
            page.getByRole("heading", { name: "Needs you" }),
        ).toBeVisible();
        await expect(row).toHaveCount(0);
    });
});
