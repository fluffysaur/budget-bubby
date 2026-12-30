import { test, expect } from "@playwright/test";
import { pickOption } from "./helpers/select";

test.describe("Settings page", () => {
    test.beforeEach(async ({ page }) => {
        await page.addInitScript(() => {
            localStorage.setItem(
                "bb_onboarding_v1",
                '{"seen":true,"hatched":true}',
            );
        });
    });

    test("mobile: own header, no app chrome, drill into a group and back", async ({
        page,
        isMobile,
    }) => {
        test.skip(!isMobile, "Mobile-only settings layout");
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto("/settings");

        await expect(page.getByTestId("settings-row-general")).toBeVisible();
        await expect(page.locator("header").first()).toBeHidden();
        await expect(
            page.getByRole("navigation", { name: "Mobile Navigation" }),
        ).toBeHidden();
        await expect(page.getByTestId("app-version-label")).toBeVisible();

        await page.getByTestId("settings-row-notifications").click();
        await expect(page).toHaveURL(/\/settings\/notifications$/);
        await expect(page.getByTestId("toggle-push-enabled")).toBeVisible();

        await page.getByTestId("settings-back-btn").click();
        await expect(page).toHaveURL(/\/settings$/);
        await expect(page.getByTestId("settings-row-ai")).toBeVisible();
    });

    for (const width of [360, 700]) {
        test(`phone header stays put, full width, while the page scrolls at ${width}px`, async ({
            page,
            isMobile,
        }) => {
            test.skip(!isMobile, "Phone-only settings header");
            await page.setViewportSize({ width, height: 600 });
            // No 4px page entrance rise, so the header can be measured right away
            await page.emulateMedia({ reducedMotion: "reduce" });
            await page.goto("/settings/notifications");
            const header = page.getByTestId("settings-subheader");
            await expect(page.getByTestId("toggle-push-enabled")).toBeVisible();
            const scrolled = await page.locator("main").evaluate((main) => {
                main.scrollTop = 400;
                return main.scrollTop;
            });
            expect(scrolled).toBeGreaterThan(0);

            const box = (await header.boundingBox())!;
            expect(box.x).toBeCloseTo(0, 0);
            expect(box.y).toBeCloseTo(0, 0);
            expect(box.width).toBeCloseTo(width, 0);
            const margins = await header.evaluate((el) => {
                const { marginTop, marginLeft, marginRight } =
                    getComputedStyle(el);
                return [marginTop, marginLeft, marginRight];
            });
            expect(margins).toEqual(["0px", "0px", "0px"]);
        });
    }

    test("desktop: two panes with General selected", async ({
        page,
        isMobile,
    }) => {
        test.skip(isMobile, "Desktop-only settings layout");
        await page.setViewportSize({ width: 1280, height: 800 });
        await page.goto("/settings");

        await expect(page.getByTestId("toggle-sound-enabled")).toBeVisible();
        await expect(page.getByTestId("settings-row-general")).toHaveAttribute(
            "aria-current",
            "page",
        );
        await expect(page.getByTestId("settings-back-btn")).toHaveCount(0);

        await page.getByTestId("settings-row-notifications").click();
        await expect(page.getByTestId("toggle-push-enabled")).toBeVisible();
        await expect(page.locator("header").first()).toBeVisible();
    });

    test("desktop: group list stays put while the detail pane scrolls", async ({
        page,
        isMobile,
    }) => {
        test.skip(isMobile, "Desktop-only settings layout");
        await page.setViewportSize({ width: 1280, height: 600 });
        // No 4px page entrance rise, so rows can be measured right away.
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.goto("/settings/notifications");
        await expect(page.getByTestId("toggle-push-enabled")).toBeVisible();
        const groupRow = page.getByTestId("settings-row-general");
        const before = await groupRow.boundingBox();
        const scrolled = await page.locator("main").evaluate((main) => {
            main.scrollTop = 400;
            return main.scrollTop;
        });

        expect(scrolled).toBeGreaterThan(0);
        await expect(
            page.getByTestId("toggle-push-enabled"),
        ).not.toBeInViewport();
        expect((await groupRow.boundingBox())?.y).toBeCloseTo(before!.y, 0);
    });

    test("notifications: funding nudge toggle and payday persist", async ({
        page,
        isMobile,
    }) => {
        test.skip(!isMobile, "Mobile-only viewport test");
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto("/settings/notifications");
        const toggle = page.getByTestId("toggle-allocation-funding");
        await expect(toggle).toBeVisible();

        await expect(page.getByTestId("input-payday-day")).toContainText("15");
        await expect(page.getByTestId("input-funding-offset")).toContainText(
            "3d after",
        );
        await pickOption(page, "Payday", "25");

        await page.reload();
        await expect(page.getByTestId("input-payday-day")).toContainText("25");
    });
});
