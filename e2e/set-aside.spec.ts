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

const sheet = (page: Page) => page.getByTestId("set-aside-sheet");

/** Logs what remains on a tile in one tap. */
async function complete(page: Page, name: string) {
    await tile(page, name).click();
    await sheet(page).getByRole("button", { name: /^Log S\$/ }).click();
    await expect(sheet(page)).toBeHidden();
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
        const left = page.getByTestId("budget-left-amount");
        await expect(left).toContainText(/S\$\d/);
        const before = await left.innerText();
        await complete(page, "Savings");
        await expect(left).toHaveText(before);
    });

    test("Undo takes the entry back", async ({ page }) => {
        await complete(page, "Tithing");
        await page
            .getByTestId("set-aside-undo")
            .getByRole("button", { name: "Undo" })
            .click();
        await expect(tile(page, "Tithing")).toHaveAttribute(
            "data-done",
            "false",
        );
    });

    test("the monthly amount moves in 5% steps and saves", async ({ page }) => {
        await tile(page, "Savings").click();
        await sheet(page)
            .getByRole("button", { name: /Monthly amount/ })
            .click();
        const share = sheet(page).getByRole("slider");
        const before = parseFloat(
            (await share.getAttribute("aria-valuetext"))!,
        );
        await sheet(page)
            .getByRole("button", { name: /^Decrease/ })
            .click();
        const after = Math.ceil(before / 5 - 1) * 5;
        await expect(share).toHaveAttribute("aria-valuetext", `${after}%`);
        await sheet(page).getByRole("button", { name: "Save" }).click();
        await expect(sheet(page)).toBeHidden();

        await tile(page, "Savings").click();
        await expect(
            sheet(page).getByRole("button", { name: /Monthly amount/ }),
        ).toContainText(`${after}%`);
    });

    test("a done tile opens its expenses, filtered", async ({ page }) => {
        await complete(page, "Tithing");
        await tile(page, "Tithing").click();
        await sheet(page).getByRole("button", { name: "See Entries" }).click();
        await expect(page).toHaveURL(/\/spend\/expenses$/);
        // Only the entry just logged is listed, in view
        const entry = page
            .getByRole("button", { name: /Edit Tithing/ })
            .filter({ visible: true });
        await expect(entry).toHaveCount(1);
        await expect(entry).toBeInViewport();
    });

    test("a past month dates the entry on its last day", async ({ page }) => {
        // Early in a month that day can read as "Yesterday", so pin mid-month
        await page.clock.setFixedTime(new Date("2026-11-20T12:00:00+08:00"));
        await openBudgetAsAlex(page);
        await page.getByRole("button", { name: /previous month/i }).click();
        await expect(tile(page, "Savings")).toBeVisible();
        await tile(page, "Savings").click();
        await sheet(page).getByRole("button", { name: "Other Amount" }).click();
        await expect(sheet(page)).toBeHidden();
        const form = page.getByRole("dialog");
        await expect(
            form.getByRole("button", { name: "Savings", exact: true }),
        ).toHaveAttribute("aria-pressed", "true");
        await expect(form.getByText(/\b(28|29|30|31) \w{3}/)).toBeVisible();
    });
});
