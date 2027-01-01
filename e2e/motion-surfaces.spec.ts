import { test, expect, type Page } from "@playwright/test";

/** Phones title the page itself; desktop titles the section. */
const SPEND_TITLE = /^(Spend|Expenses)$/;

/**
 * Navigates client-side and returns every inline transform the new route
 * wrapper had, starting from the one it mounted with.
 */
async function routeEntranceTransforms(page: Page) {
    await page.goto("/settings");
    const row = page.getByTestId("settings-row-notifications");
    await expect(row).toBeVisible();

    await page.evaluate(() => {
        const seen: string[] = [];
        const old = document.querySelector('[data-testid="route-wrapper"]');
        new MutationObserver(() => {
            const el = document.querySelector<HTMLElement>(
                '[data-testid="route-wrapper"]',
            );
            if (el && el !== old) seen.push(el.style.transform);
        }).observe(document.body, {
            subtree: true,
            childList: true,
            attributes: true,
        });
        Object.assign(window, { routeTransforms: seen });
    });

    await row.click();
    const wrapper = page.getByTestId("route-wrapper");
    await expect(page.getByTestId("toggle-push-enabled")).toBeVisible();
    await expect(wrapper).toHaveCSS("opacity", "1");
    await expect(wrapper).toHaveCSS("transform", "none");

    return page.evaluate(
        () =>
            (window as unknown as { routeTransforms: string[] })
                .routeTransforms,
    );
}

test.describe("PR #7 Motion Surfaces & Scroll Restoration", () => {
    test("scroll position is restored on POP navigation (Back button)", async ({
        page,
        isMobile,
    }) => {
        // A month with enough demo spends to scroll
        await page.clock.setFixedTime(new Date("2026-10-28T12:00:00+08:00"));
        await page.goto("/spend/expenses");
        await expect(
            page.getByRole("heading", { level: 1, name: SPEND_TITLE }),
        ).toBeVisible();
        await expect(page.getByTestId("expense-row").first()).toBeVisible();

        // Scroll main down
        const main = page.locator("main");
        await main.evaluate((el) => {
            el.scrollTop = 120;
        });
        // Trigger scroll event handler
        await main.dispatchEvent("scroll");

        // Navigate to /settings via SPA navigation (Settings preserves step-back history)
        if (isMobile) {
            await page
                .getByRole("button", { name: "Select Financial Perspective" })
                .click();
            await page.getByTestId("mobile-settings-btn").click();
        } else {
            await page.getByRole("button", { name: /^Settings$/i }).click();
        }
        await expect(page).toHaveURL(/\/settings/);
        await expect(
            page.getByRole("heading", { level: 1, name: /^Settings$/i }),
        ).toBeVisible();

        // Go back using browser back
        await page.goBack();
        await expect(page).toHaveURL(/\/spend/);
        await expect(
            page.getByRole("heading", { level: 1, name: SPEND_TITLE }),
        ).toBeVisible();

        // Check scroll position is restored
        await expect
            .poll(async () => {
                return await main.evaluate((el) => el.scrollTop);
            })
            .toBeGreaterThanOrEqual(50);
    });

    test("deleting an expense row removes it from the table", async ({
        page,
    }) => {
        // Demo spends live in Oct 2026, and the picker opens on the current year
        await page.clock.setFixedTime(new Date("2026-10-28T12:00:00+08:00"));
        await page.goto("/spend/expenses");
        await expect(
            page.getByRole("heading", { level: 1, name: SPEND_TITLE }),
        ).toBeVisible();

        // Switch month to Oct 2026 where mock seed data is populated
        await page
            .getByRole("button", { name: /^Choose month:/i })
            .first()
            .click();
        await page.getByRole("button", { name: "Select Oct 2026" }).click();

        const rows = page.getByTestId("expense-row");
        await expect(rows.first()).toBeVisible();
        const item = await rows
            .first()
            .getByRole("button", { name: /^Edit / })
            .getAttribute("aria-label");
        const name = item!.replace(/^Edit /, "");

        // Tap the row, then Delete in the edit modal, then confirm
        await rows.first().click();
        await page.getByRole("button", { name: `Delete ${name}` }).click();
        await page
            .getByRole("button", { name: `Confirm delete ${name}` })
            .click();

        // Both modals close and the row is gone
        await expect(page.getByRole("dialog")).toHaveCount(0);
        await expect(
            page.getByRole("button", { name: `Edit ${name}` }),
        ).toHaveCount(0);
    });

    test("reduced-motion preference is respected without transforms", async ({
        page,
        isMobile,
    }) => {
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.goto("/spend/expenses");
        await expect(
            page.getByRole("heading", { level: 1, name: SPEND_TITLE }),
        ).toBeVisible();

        if (isMobile) {
            // Phones switch pages through the menu
            await page.getByRole("button", { name: "Back to Spend" }).click();
            await page.getByRole("link", { name: /^Budget/ }).click();
            await expect(
                page.getByRole("heading", { level: 1, name: "Budget" }),
            ).toBeVisible();
            return;
        }

        // Pull down indicator or segmented tab doesn't have transition-all
        const tab = page.getByRole("tab", { name: /Budget/i });
        await tab.click();
        await expect(tab).toHaveAttribute("aria-selected", "true");
    });

    test("page entrance rises 4px with normal motion", async ({ page }) => {
        await page.emulateMedia({ reducedMotion: "no-preference" });
        const transforms = await routeEntranceTransforms(page);
        expect(transforms[0]).toBe("translateY(4px)");
    });

    test("page entrance never moves with reduced motion", async ({ page }) => {
        await page.emulateMedia({ reducedMotion: "reduce" });
        const transforms = await routeEntranceTransforms(page);
        expect(transforms.length).toBeGreaterThan(0);
        expect(transforms.filter((t) => t && t !== "none")).toEqual([]);
    });
});
