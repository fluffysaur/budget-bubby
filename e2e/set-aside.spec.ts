import { test, expect, type Page } from "@playwright/test";

/** Set-aside tiles on Budget: log an open one, look up a done one. */

const section = (page: Page) => page.getByTestId("set-aside-section");
const tile = (page: Page, name: string) =>
    section(page).getByRole("button", { name: new RegExp(`Alex, ${name}`) });

async function openBudgetAsAlex(page: Page) {
    await page.goto("/spend/budget");
    await page
        .getByRole("button", { name: "Select Financial Perspective" })
        .click();
    await page.getByRole("option", { name: /Alex/ }).click();
    await expect(tile(page, "Savings")).toBeVisible();
}

/** Logs what remains on a tile through the prefilled form. */
async function complete(page: Page, name: string) {
    await tile(page, name).click();
    const form = page.getByRole("dialog");
    await expect(
        form.getByRole("button", { name, exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await form.getByRole("button", { name: "Add", exact: true }).click();
    await expect(form).toBeHidden();
    await expect(tile(page, name)).toHaveAttribute("data-done", "true");
}

test.describe("Set aside on a phone", () => {
    test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width: 360, height: 800 });
        await openBudgetAsAlex(page);
    });

    test("tiles sit two across and fit the screen", async ({ page }) => {
        const boxes = await section(page)
            .locator("[data-testid^='set-aside-tile-']")
            .evaluateAll((els) =>
                els.map((el) => el.getBoundingClientRect().toJSON()),
            );
        expect(boxes.length).toBeGreaterThan(1);
        expect(boxes[0].top).toBe(boxes[1].top);
        for (const box of boxes) {
            expect(box.right).toBeLessThanOrEqual(360);
            expect(box.height).toBeGreaterThanOrEqual(44);
        }
    });

    test("logging what remains completes the tile without touching Left", async ({
        page,
    }) => {
        const left = page.getByRole("progressbar", {
            name: "Monthly budget spent",
        });
        const before = await left.getAttribute("aria-valuenow");
        await complete(page, "Savings");
        await expect(left).toHaveAttribute("aria-valuenow", before!);
    });

    test("a done tile opens its expenses, filtered", async ({ page }) => {
        await complete(page, "Tithing");
        await tile(page, "Tithing").click();
        await expect(page).toHaveURL(/\/spend\/expenses$/);
        // Only the entry just logged is listed, in view
        const entry = page
            .getByRole("button", { name: /Edit Tithing/ })
            .filter({ visible: true });
        await expect(entry).toHaveCount(1);
        await expect(entry).toBeInViewport();
    });

    test("a past month dates the entry on its last day", async ({ page }) => {
        await page.getByRole("button", { name: /previous month/i }).click();
        await expect(tile(page, "Savings")).toBeVisible();
        await tile(page, "Savings").click();
        const form = page.getByRole("dialog");
        await expect(form.getByText(/\b(28|29|30|31) \w{3}/)).toBeVisible();
    });
});
