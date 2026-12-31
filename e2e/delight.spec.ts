import { test, expect, type Page } from "@playwright/test";

/** The avatar ignores taps while the member is loading, so wait for it. */
async function readyAvatar(page: Page) {
    const avatar = page.getByTestId("bubby-avatar");
    await expect(avatar).toHaveAttribute("data-hatched", "true");
    return avatar;
}

async function addExpense(page: Page, isMobile: boolean) {
    if (isMobile) {
        await page
            .getByRole("navigation", { name: "Mobile Navigation" })
            .getByRole("button", { name: "Add" })
            .click();
    } else {
        await page
            .getByRole("banner")
            .getByRole("button", { name: "Add Expense" })
            .click();
    }
    const modal = page.getByRole("dialog");
    await expect(modal).toBeVisible();
    await modal.locator('input[placeholder="0.00"]').fill("4.20");
    await modal.locator("#expense-item").fill("Kopi");
    const food = modal.getByRole("button", { name: /Food & Dining/i }).first();
    if (await food.isVisible()) await food.click();
    await modal.getByRole("button", { name: /^Add$/i }).click();
    await expect(modal).not.toBeVisible();
}

test.describe("Bubby", () => {
    test("feeding: add an expense, see the toast and a fed Bubby", async ({
        page,
        isMobile,
    }) => {
        await page.goto("/");
        await expect(page.getByTestId("home-greeting-card")).toBeVisible();
        // Phones hide the header Bubby while the greeting penguin is on screen
        await expect(page.getByTestId("bubby-avatar")).toHaveCount(
            isMobile ? 0 : 1,
        );

        // A section menu: phones drop the header Bubby on inner pages
        await page.goto("/plan");
        const avatar = page.getByTestId("bubby-avatar");
        await expect(avatar).toBeVisible();

        await addExpense(page, isMobile);

        await expect(page.getByText("Cha-ching!")).toBeVisible();
        await expect(avatar).toHaveAttribute("data-mood", "normal");
        // The logger's fed dot lights up in the Bubby sheet
        await avatar.click();
        await expect(
            page.getByRole("dialog").locator('[data-fed="true"]').first(),
        ).toBeAttached();
    });

    test("the Home tasks button opens the Bubby sheet", async ({ page }) => {
        await page.goto("/");
        await expect(page.getByTestId("home-greeting-card")).toHaveAttribute(
            "data-hatched",
            "true",
        );
        const tasks = page.getByTestId("home-greeting-tasks");
        await expect(tasks).toBeVisible();
        await tasks.click();
        await expect(
            page.getByRole("dialog").getByRole("heading", { name: "Bubby" }),
        ).toBeVisible();
    });

    test("Bubby's line still opens the sheet once the quests are done", async ({
        page,
    }) => {
        // Phones hide the header Bubby here, so the bubble is the only way in
        await page.setViewportSize({ width: 360, height: 800 });
        // Count the inbox quest as done today (SGT)
        await page.addInitScript(() => {
            const today = new Date(Date.now() + 8 * 60 * 60 * 1000)
                .toISOString()
                .slice(0, 10);
            localStorage.setItem(
                "bb_bubby_v2",
                JSON.stringify({ exercise: { "inbox-clear": [today] } }),
            );
        });
        await page.goto("/");
        await page.getByTestId("home-greeting-pet").click();
        // Keys, not taps: toasts cover the bubble for a few seconds
        await page.getByTestId("home-greeting-tasks").press("Enter");
        const sheet = page.getByRole("dialog");
        await sheet.getByTestId("no-spend-checkin-btn").click();
        await expect(
            sheet
                .getByRole("list", { name: "Today's quests" })
                .locator('li[data-done="false"]'),
        ).toHaveCount(0);
        await page.keyboard.press("Escape");
        await expect(sheet).toHaveCount(0);

        await expect(page.getByTestId("bubby-avatar")).toHaveCount(0);
        await page
            .getByRole("button", { name: /Open Bubby quests$/ })
            .press("Enter");
        await expect(
            sheet.getByRole("heading", { name: "Bubby" }),
        ).toBeVisible();
    });

    test("Bubby docks into the header once the greeting scrolls away", async ({
        page,
    }) => {
        await page.setViewportSize({ width: 390, height: 600 });
        await page.goto("/");
        await expect(page.getByTestId("home-greeting-pet")).toBeVisible();
        await expect(page.getByTestId("bubby-avatar")).toHaveCount(0);

        await page.evaluate(() =>
            document.querySelector("main")?.scrollBy(0, 400),
        );
        await expect(page.getByTestId("bubby-avatar")).toBeVisible();

        await page.evaluate(() =>
            document.querySelector("main")?.scrollTo(0, 0),
        );
        await expect(page.getByTestId("bubby-avatar")).toHaveCount(0);
        await expect(page.getByTestId("home-greeting-pet")).toBeVisible();
    });

    test("tapping Bubby opens the sheet, and petting a penguin there ticks the quest", async ({
        page,
    }) => {
        await page.goto("/plan");
        await (await readyAvatar(page)).click();

        const sheet = page.getByRole("dialog");
        await expect(
            sheet.getByRole("heading", { name: "Bubby" }),
        ).toBeVisible();
        // A penguin each, side by side, each with its own meters
        await expect(sheet.getByTestId("bubby-penguin")).toHaveCount(2);
        await expect(
            sheet.getByRole("img", { name: "Nourishment, your Bubby" }),
        ).toBeVisible();
        await expect(
            sheet.getByRole("img", { name: "Fitness, your Bubby" }),
        ).toBeVisible();
        // Header shows only the logged-in user's Bubby (not a pair)
        await expect(page.getByTestId("bubby-pair")).toHaveCount(0);
        const pet = sheet
            .getByRole("list", { name: "Today's quests" })
            .locator("li", { hasText: "Pet Bubby" });
        // Tapping the avatar alone does not pet
        await expect(pet).toHaveAttribute("data-done", "false");
        await sheet.getByRole("button", { name: "Pet your Bubby" }).click();
        await expect(pet).toHaveAttribute("data-done", "true");
    });
});

test.describe("Bubby with reduced motion", () => {
    test.use({ reducedMotion: "reduce" });

    test("runs no animations on Bubby", async ({ page }) => {
        await page.goto("/plan");
        const avatar = await readyAvatar(page);
        await avatar.click();
        await page.keyboard.press("Escape");

        const running = await page.evaluate(
            () =>
                Array.from(
                    document.querySelectorAll("svg.bubby, svg.bubby *"),
                ).flatMap((el) =>
                    el.getAnimations().filter((a) => a.playState === "running"),
                ).length,
        );
        expect(running).toBe(0);
    });
});

test.describe("Piggy on a phone", () => {
    test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width: 360, height: 800 });
    });

    test("leads with the piggy; history and trophies open in sheets", async ({
        page,
    }) => {
        await page.goto("/plan/piggy");
        const drop = page.getByRole("button", { name: /^Drop Coin into/ });
        await expect(drop).toBeInViewport();
        await expect(page.getByTestId("piggy-shelf-new")).toBeAttached();
        // The shelf scrolls sideways; the page never does
        expect(
            await page.evaluate(() => {
                const main = document.querySelector("main")!;
                return main.scrollWidth - main.clientWidth;
            }),
        ).toBeLessThanOrEqual(0);

        await page.getByRole("button", { name: /^Coin History/ }).click();
        const history = page.getByRole("dialog", { name: "Coin History" });
        await expect(history.getByTestId("piggy-history-panel")).toBeVisible();
        await history
            .getByRole("button", { name: "Close Coin History" })
            .click();
        await expect(history).toBeHidden();

        await page.getByRole("button", { name: /^Trophies/ }).click();
        const trophies = page.getByRole("dialog", { name: "Trophies" });
        await trophies
            .getByRole("button", { name: /^View history for/ })
            .first()
            .click();
        await expect(history).toBeVisible();
        await history
            .getByRole("button", { name: "Close Coin History" })
            .click();
        await expect(history).toBeHidden();
        await expect(trophies).toBeVisible();
    });
});
