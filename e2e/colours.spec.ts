import { test, expect } from "@playwright/test";

const OCEAN = "rgb(31, 95, 168)";
/** The scarf stays pale in bold themes. */
const OCEAN_SCARF = "rgb(143, 189, 242)";

test.describe("Colours", () => {
    test.beforeEach(async ({ page }) => {
        await page.addInitScript(() => {
            localStorage.setItem(
                "bb_onboarding_v1",
                '{"seen":true,"hatched":true}',
            );
        });
    });

    test("picks apply at once and are still there after a reload", async ({
        page,
        isMobile,
    }) => {
        if (isMobile) await page.setViewportSize({ width: 360, height: 780 });
        // No scale-in, so the swatches can be measured right away
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.goto("/settings/general");
        await page.getByRole("button", { name: "Change colours" }).click();

        const sheet = page.getByTestId("colours-sheet");
        const myBubby = sheet.getByRole("radiogroup", { name: "My Bubby" });
        const appTheme = sheet.getByRole("radiogroup", { name: "App Theme" });
        const done = sheet.getByRole("button", { name: "Done" });

        await expect(myBubby.locator("label")).toHaveCount(7);
        await expect(appTheme.locator("label")).toHaveCount(6);
        // Every choice fits on one line, with a full-size touch target
        for (const row of [myBubby, appTheme]) {
            const boxes = await row
                .locator("label")
                .evaluateAll((els) =>
                    els.map((el) => el.getBoundingClientRect().toJSON()),
                );
            expect(new Set(boxes.map((b) => Math.round(b.y))).size).toBe(1);
            for (const box of boxes) {
                expect(box.width).toBeGreaterThanOrEqual(44);
                expect(box.height).toBeGreaterThanOrEqual(44);
            }
        }

        await myBubby.locator("label").nth(4).click();
        await appTheme.locator("label").nth(3).click();
        await expect(
            myBubby.getByRole("radio", { name: "Ocean" }),
        ).toBeChecked();
        await expect(page.locator("html")).toHaveAttribute(
            "data-accent",
            "ocean",
        );
        await expect(done).toHaveCSS("background-color", OCEAN);
        await done.click();
        await expect(sheet).toBeHidden();

        await page.reload();
        await expect(page.locator("html")).toHaveAttribute(
            "data-accent",
            "ocean",
        );
        await page.getByRole("button", { name: "Change colours" }).click();
        await expect(
            myBubby.getByRole("radio", { name: "Ocean" }),
        ).toBeChecked();
        await expect(
            appTheme.getByRole("radio", { name: "Ocean" }),
        ).toBeChecked();
    });

    for (const textSize of ["100%", "130%"]) {
        test(`a bold theme's Home block ends behind the notification at ${textSize} text`, async ({
            page,
            isMobile,
        }) => {
            if (isMobile)
                await page.setViewportSize({ width: 360, height: 780 });
            await page.emulateMedia({ reducedMotion: "reduce" });
            await page.addInitScript((size) => {
                localStorage.setItem("budget_buddy_accent", "ocean");
                document.documentElement.style.fontSize = size;
            }, textSize);
            await page.goto("/");

            const slot = page.getByTestId("home-notification");
            const action = slot.getByRole("button").first();
            await expect(action).toBeVisible();
            await expect(action).toHaveCSS("background-color", OCEAN);
            await expect(action).toHaveCSS("color", "rgb(255, 255, 255)");
            await expect(page.getByTestId("home-sky-cloud").first()).toBeHidden();

            await expect(async () => {
                const block = await page.getByTestId("home-block").boundingBox();
                const row = await slot
                    .locator('[data-testid^="notification-"]')
                    .first()
                    .boundingBox();
                const end = block!.y + block!.height;
                expect(end).toBeGreaterThan(row!.y);
                expect(end).toBeLessThan(row!.y + row!.height);
            }).toPass();
        });
    }

    test("the Bubby sheet opens it, and the switcher wears the same colour", async ({
        page,
        isMobile,
    }) => {
        test.skip(!isMobile, "The switcher shows an initial on phones only");
        await page.setViewportSize({ width: 360, height: 780 });
        await page.goto("/spend");
        await page.getByTestId("bubby-avatar").first().click();
        await page
            .getByRole("button", { name: "Colours", exact: true })
            .click();
        const sheet = page.getByTestId("colours-sheet");
        await sheet
            .getByRole("radiogroup", { name: "My Bubby" })
            .locator("label")
            .nth(4)
            .click();
        await sheet.getByRole("button", { name: "Done" }).click();
        await expect(sheet).toBeHidden();

        await page
            .getByRole("button", { name: /Select Financial Perspective/ })
            .click();
        await page.getByRole("option", { name: "Alex" }).click();
        await expect(page.getByTestId("perspective-initial")).toHaveCSS(
            "background-color",
            OCEAN_SCARF,
        );
    });
});
