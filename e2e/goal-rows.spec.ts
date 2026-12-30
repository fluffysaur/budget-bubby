import { test, expect, type Page } from "@playwright/test";

/** Goals as slim rows that open a sheet on tap. */

const cards = (page: Page) => page.locator("[data-testid^='goal-card-goal-']");

async function back(page: Page) {
    await page.evaluate(
        () =>
            new Promise<void>((resolve) => {
                window.addEventListener("popstate", () => resolve(), {
                    once: true,
                });
                window.history.back();
            }),
    );
}

const expectNoSidewaysScroll = async (page: Page) =>
    expect(
        await page.evaluate(() => {
            const main = document.querySelector("main")!;
            return main.scrollWidth - main.clientWidth;
        }),
    ).toBeLessThanOrEqual(0);

test.describe("Goal rows on a phone", () => {
    test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width: 360, height: 800 });
    });

    test("fit, open a sheet on tap and close again", async ({ page }) => {
        await page.goto("/plan/goals");
        await expect(page.getByTestId("goals-hero")).toBeVisible();
        const card = cards(page).first();
        await expect(card.getByTestId("goal-figure")).toContainText(
            /left to (fill|spend)|over/,
        );
        for (const box of await cards(page).evaluateAll((els) =>
            els.map((el) => el.getBoundingClientRect().toJSON()),
        )) {
            expect(box.right).toBeLessThanOrEqual(360);
            expect(box.height).toBeLessThan(90);
        }
        await expectNoSidewaysScroll(page);

        // Anywhere on the row opens it, including the ring
        await card.scrollIntoViewIfNeeded();
        const box = (await card.boundingBox())!;
        await page.mouse.click(box.x + 20, box.y + box.height / 2);
        const sheet = page.getByTestId("goal-sheet");
        await expect(sheet.getByText("Target Amount")).toBeVisible();
        await expect(
            sheet.getByRole("button", { name: /^\+ Spend from/ }),
        ).toBeInViewport();

        await back(page);
        await expect(sheet).toBeHidden();
        await expect(page).toHaveURL(/\/plan\/goals$/);
    });

    test("Back and closing a form leave the goal's sheet open", async ({
        page,
    }) => {
        await page.goto("/plan/goals");
        await cards(page).first().locator("h3 button").click();
        const sheet = page.getByTestId("goal-sheet");
        const edit = sheet.getByRole("button", { name: /^Edit / });
        const form = page.getByRole("heading", { name: "Edit Savings Goal" });
        const historyEntry = () =>
            page.evaluate(
                () =>
                    window.history.state?.__bubbyModalId as string | undefined,
            );
        await expect(sheet).toBeVisible();
        await expect.poll(historyEntry).toBeTruthy();
        const sheetEntry = await historyEntry();

        await edit.click();
        await expect(form).toBeVisible();
        await back(page);
        await expect(form).toBeHidden();
        await expect(sheet).toBeVisible();

        await edit.click();
        await page.getByRole("button", { name: "Cancel" }).click();
        await expect(form).toBeHidden();
        await expect(sheet).toBeVisible();
        // Cancel drops the form's history entry just after it closes
        await expect.poll(historyEntry).toBe(sheetEntry);

        await back(page);
        await expect(sheet).toBeHidden();
        await expect(page).toHaveURL(/\/plan\/goals$/);
    });

    test("the roadmap and projection open in sheets", async ({ page }) => {
        await page.goto("/plan/goals");
        await page.getByTestId("roadmap-summary").click();
        const roadmap = page.getByRole("dialog", { name: "Roadmap" });
        await expect(roadmap.getByTestId("roadmap-verdict")).toBeVisible();

        // The haircut form stacks over the sheet and closes back to it
        await roadmap
            .getByRole("button", { name: "How the roadmap works" })
            .click();
        await page.getByRole("button", { name: "Edit haircut" }).click();
        const haircut = page.getByRole("heading", {
            name: "Investment Haircut",
        });
        await expect(haircut).toBeVisible();
        await back(page);
        await expect(haircut).toBeHidden();
        await expect(roadmap).toBeVisible();

        await roadmap.getByRole("button", { name: "Close Roadmap" }).click();
        await expect(roadmap).toBeHidden();

        await page.getByRole("button", { name: "Projection" }).click();
        await expect(
            page
                .getByRole("dialog", { name: "Projection" })
                .getByTestId("projection-card"),
        ).toBeVisible();
    });

    test("a linked goal is highlighted, in view and opened", async ({
        page,
    }) => {
        await page.goto("/plan/goals");
        const id = (await cards(page).last().getAttribute("id"))!.replace(
            "goal-card-",
            "",
        );
        await page.goto(`/plan/goals?goalId=${id}`);
        const card = page.locator(`#goal-card-${id}`);
        await expect(
            card.getByTestId("goal-card-highlight-ring"),
        ).toBeAttached();
        await expect(card).toBeInViewport();
        const sheet = page.getByTestId("goal-sheet");
        await expect(
            sheet.getByRole("button", { name: /^\+ Spend from/ }),
        ).toBeInViewport();

        await sheet.getByRole("button", { name: /^Close / }).click();
        await expect(sheet).toBeHidden();
        await expect(page).toHaveURL(/\/plan\/goals$/);
    });
});
