import { test, expect, type Page } from "@playwright/test";

async function openSettings(page: Page) {
    const desktopBtn = page.getByRole("button", { name: "Settings" });
    if (await desktopBtn.isVisible()) {
        await desktopBtn.click();
        return;
    }
    await page
        .getByRole("button", { name: "Select Financial Perspective" })
        .click();
    await page.getByTestId("mobile-settings-btn").click();
}

/** The device last saw this version; a reload keeps what the app stored. */
async function seedLastSeen(page: Page, version: string) {
    await page.addInitScript((seen) => {
        if (sessionStorage.getItem("whats-new-seeded")) return;
        localStorage.setItem("bb_whats_new_v1", seen);
        sessionStorage.setItem("whats-new-seeded", "1");
    }, version);
}

test.describe("What's new", () => {
    test("welcomes existing people to 0.15 once, with their new colours", async ({
        page,
    }) => {
        await page.setViewportSize({ width: 360, height: 740 });
        await seedLastSeen(page, "0.14.0");
        await page.goto("/");

        const welcome = page.getByTestId("big-welcome");
        const bubby = welcome.getByTestId("unwrap-bubby");
        await expect(bubby).toBeVisible({ timeout: 10000 });
        for (let i = 0; i < 3; i++) await bubby.click();

        await welcome
            .getByRole("radiogroup", { name: "App Theme" })
            .locator("label")
            .nth(3)
            .click();
        await expect(page.locator("html")).toHaveAttribute(
            "data-accent",
            "ocean",
        );
        await welcome.getByRole("button", { name: "Looks good" }).click();

        // Opened in any order, or not at all
        await welcome
            .getByRole("button", { name: "Open present 3 of 3" })
            .click();
        await expect(welcome.getByTestId("opened-present")).toHaveCount(1);
        await welcome.getByRole("button", { name: "Let's go" }).click();
        await expect(welcome).toBeHidden();
        await expect(page.getByTestId("home-greeting-card")).toBeVisible();

        await page.reload();
        await expect(page.getByTestId("home-greeting-card")).toBeVisible();
        await page.waitForTimeout(2500);
        await expect(welcome).toBeHidden();
        await expect(page.locator("html")).toHaveAttribute(
            "data-accent",
            "ocean",
        );
    });

    test("starts the welcome over when the app closes halfway", async ({
        page,
    }) => {
        await seedLastSeen(page, "0.14.0");
        await page.goto("/");
        const bubby = page.getByTestId("unwrap-bubby");
        await expect(bubby).toBeVisible({ timeout: 10000 });
        for (let i = 0; i < 3; i++) await bubby.click();
        await expect(page.getByTestId("welcome-colours")).toBeVisible();

        await page.reload();
        await expect(page.getByTestId("welcome-unwrap")).toBeVisible();
        await page.getByRole("button", { name: "Skip" }).click();
        await expect(page.getByTestId("big-welcome")).toBeHidden();
    });

    test("opens every update from Settings and replays the welcome", async ({
        page,
    }) => {
        await page.goto("/");
        await openSettings(page);

        await page.getByTestId("settings-whats-new-btn").click();
        const history = page.getByTestId("whats-new-history");
        await expect(history).toBeVisible();

        const older = history.getByTestId("whats-new-version-0.6.0");
        const toggle = older.getByRole("button").first();
        await expect(toggle).toHaveAttribute("aria-expanded", "false");
        await toggle.click();
        await expect(older.getByRole("listitem").first()).toBeVisible();

        const refresh = history.getByTestId("whats-new-version-0.15.0");
        const replay = refresh.getByRole("button", { name: "Replay welcome" });
        if (!(await replay.isVisible()))
            await refresh.getByRole("button").first().click();
        await replay.click();
        await expect(page.getByTestId("welcome-unwrap")).toBeVisible();
        await page.getByRole("button", { name: "Skip" }).click();
        await expect(page.getByTestId("big-welcome")).toBeHidden();
    });
});
