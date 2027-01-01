import { test, expect, type Locator, type Page } from "@playwright/test";

/** Set aside on Home from payday, by person in Combined, and the nudge link. */

const section = (page: Page) =>
    page.getByTestId("set-aside-section").filter({ visible: true });
const tile = (page: Page, name: RegExp) =>
    section(page).getByRole("button", { name });

/** The clock keeps running, so page animations finish. */
const setDay = (page: Page, day: string) =>
    page.clock.install({ time: new Date(`${day}T12:00:00+08:00`) });

async function openHome(page: Page, view?: "Alex" | "Sam") {
    await page.goto("/");
    if (view) {
        await page
            .getByRole("button", { name: "Select Financial Perspective" })
            .click();
        await page.getByRole("option", { name: new RegExp(view) }).click();
    }
    await expect(page.getByTestId("left-to-spend-amount")).toBeVisible();
}

/** Opens a tile and logs what is left. */
async function log(page: Page, openTile: Locator) {
    await openTile.click();
    const sheet = page.getByTestId("set-aside-sheet");
    await sheet.getByRole("button", { name: /^Log S\$/ }).click();
    await expect(sheet).toBeHidden();
}

test.describe("Set aside on Home", () => {
    test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width: 360, height: 800 });
    });

    test("waits for payday", async ({ page }) => {
        await setDay(page, "2026-12-14");
        await openHome(page, "Alex");
        await expect(page.getByTestId("recent-transactions")).toBeVisible();
        await expect(section(page)).toHaveCount(0);
    });

    test("logging every tile makes the card leave", async ({ page }) => {
        await setDay(page, "2026-12-15");
        await openHome(page, "Alex");
        await expect(section(page)).toBeVisible();
        // Combined's tiles stay up until Alex's budget loads, so wait for
        // Sam's to go before counting
        await expect(tile(page, /^Sam,/)).toHaveCount(0);
        const open = section(page).locator("[data-done='false']");
        const total = await open.count();
        expect(total).toBeGreaterThan(1);
        for (let left = total; left > 0; left--) {
            await expect(open).toHaveCount(left);
            await log(page, open.first());
        }
        await expect(section(page)).toHaveCount(0);

        // Budget keeps the finished checklist
        await page.getByRole("button", { name: "View Budget" }).click();
        await expect(section(page).getByText("All done")).toBeVisible();
    });

    test("Combined groups by person and logs for the owner", async ({
        page,
    }) => {
        await setDay(page, "2026-12-20");
        await openHome(page);
        await expect(
            section(page).getByRole("heading", { level: 3 }),
        ).toHaveText(["Alex", "Sam"]);

        const alexBefore = await tile(page, /^Alex, Tithing/).getAttribute(
            "aria-label",
        );
        await log(page, tile(page, /^Sam, Tithing/));
        await expect(tile(page, /^Sam, Tithing, done/)).toBeVisible();
        await expect(tile(page, /^Alex, Tithing/)).toHaveAttribute(
            "aria-label",
            alexBefore!,
        );
    });

    test("the nudge link opens the section on Budget", async ({ page }) => {
        await setDay(page, "2026-12-20");
        await page.goto("/spend/budget?show=set-aside&read=some-key");
        await expect(
            section(page).getByRole("heading", { name: "Set aside" }),
        ).toBeInViewport();
        await expect(page).toHaveURL(/\/spend\/budget$/);
    });
});
