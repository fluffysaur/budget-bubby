import { test, expect, type Page } from "@playwright/test";

async function openBulkAdd(page: Page) {
    await page.goto("/spend/expenses");
    await page
        .getByRole("button", { name: /Bulk Add/i })
        .first()
        .click();
    const modal = page.getByRole("dialog");
    await expect(modal).toBeVisible();
    await expect(
        modal.getByRole("heading", { level: 2, name: "Bulk Add" }),
    ).toBeVisible();
    return modal;
}

test.describe("Bulk Add Expenses", () => {
    test("adds rows across two day groups", async ({ page, isMobile }) => {
        test.skip(isMobile, "Functional flow covered on chromium");
        // Mid-month, so yesterday stays inside the month the ledger shows
        await page.clock.setFixedTime(new Date("2026-11-20T12:00:00+08:00"));
        const modal = await openBulkAdd(page);

        await modal.getByLabel("Amount for row 1").fill("7.77");
        await modal.getByLabel("Description for row 1").fill("E2E bulk lunch");

        // "Another day" is a real button over the native date input
        await modal
            .getByRole("button", { name: "Another day" })
            .locator("xpath=following-sibling::input")
            .fill("2026-11-19");
        await expect(
            modal.getByRole("button", { name: "Yesterday: change day" }),
        ).toBeVisible();

        await modal.getByLabel("Amount for row 2").fill("3.33");
        await modal.getByLabel("Description for row 2").fill("E2E bulk grab");

        await modal.getByRole("button", { name: /^Add 2 for/ }).click();

        await expect(modal).not.toBeVisible();
        await expect(page.getByText("E2E bulk lunch").first()).toBeVisible();
        await expect(page.getByText("E2E bulk grab").first()).toBeVisible();
    });

    test("shows inline errors after Add", async ({ page, isMobile }) => {
        test.skip(isMobile, "Functional flow covered on chromium");
        const modal = await openBulkAdd(page);
        await expect(modal.getByRole("alert")).toHaveCount(0);
        await modal.getByLabel("Amount for row 1").fill("5.00");

        await modal.getByRole("button", { name: "Add", exact: true }).click();
        await expect(modal.getByText("Add description")).toBeVisible();
        await expect(modal).toBeVisible();
    });

    test("Cancel asks before discarding filled rows", async ({
        page,
        isMobile,
    }) => {
        test.skip(isMobile, "Functional flow covered on chromium");
        const modal = await openBulkAdd(page);
        await modal.getByLabel("Amount for row 1").fill("5.00");
        await modal.getByRole("button", { name: "Cancel" }).click();
        await expect(page.getByText("Discard 1 row?")).toBeVisible();
        await page.getByRole("button", { name: "Keep editing" }).click();
        await expect(modal.getByLabel("Amount for row 1")).toHaveValue("5.00");
    });

    test("mobile layout keeps Add visible and inputs zoom-safe", async ({
        page,
        isMobile,
    }) => {
        test.skip(!isMobile, "Mobile-only layout checks");
        const modal = await openBulkAdd(page);

        for (let i = 0; i < 5; i++) {
            await modal.getByRole("button", { name: "Add to Today" }).click();
        }
        // Only the newest row is open; the rest fold into lines
        await expect(modal.getByLabel("Amount for row 6")).toBeVisible();
        await expect(modal.getByLabel("Amount for row 1")).toHaveCount(0);

        // Our keypad covers the bar while typing; it comes back after Done
        await page
            .getByTestId("keypad-dock")
            .getByRole("button", { name: "Done" })
            .click();

        // Sticky Add bar stays inside the viewport
        const save = modal.getByRole("button", { name: "Add", exact: true });
        const box = await save.boundingBox();
        const viewport = page.viewportSize();
        expect(box).not.toBeNull();
        expect(viewport).not.toBeNull();
        expect(box!.y + box!.height).toBeLessThanOrEqual(viewport!.height);

        // No phone keyboard for amounts; 16px or more prevents iOS zoom on focus
        const amount = modal.getByLabel("Amount for row 6");
        await expect(amount).toHaveAttribute("inputmode", "none");
        const fontSize = await amount.evaluate(
            (el) => getComputedStyle(el).fontSize,
        );
        expect(parseFloat(fontSize)).toBeGreaterThanOrEqual(16);

        // No horizontal scroll
        const overflow = await page.evaluate(
            () =>
                document.documentElement.scrollWidth >
                document.documentElement.clientWidth,
        );
        expect(overflow).toBe(false);
    });
});
