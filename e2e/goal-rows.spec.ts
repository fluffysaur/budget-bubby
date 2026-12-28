import { test, expect, type Page } from "@playwright/test";

/** Goals as compact rows that open on tap. */

const cards = (page: Page) => page.locator("[data-testid^='goal-card-goal-']");

test.describe("Goal rows on a phone", () => {
    test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width: 360, height: 800 });
    });

    test("fit, open on tap and close again", async ({ page }) => {
        await page.goto("/plan/goals");
        const card = cards(page).first();
        const toggle = card.locator("h3 button");
        await expect(toggle).toHaveAttribute("aria-expanded", "false");
        await expect(card.getByTestId("goal-figure")).toContainText(
            /left to (fill|spend)|over/,
        );
        for (const box of await cards(page).evaluateAll((els) =>
            els.map((el) => el.getBoundingClientRect().toJSON()),
        )) {
            expect(box.right).toBeLessThanOrEqual(360);
            expect(box.height).toBeLessThan(110);
        }

        // Anywhere on the row opens it, including the ring
        await card.scrollIntoViewIfNeeded();
        const box = (await card.boundingBox())!;
        await page.mouse.click(box.x + 40, box.y + 40);
        await expect(toggle).toHaveAttribute("aria-expanded", "true");
        await expect(card.getByText("Target Amount")).toBeVisible();
        await expect(
            card.getByRole("button", { name: /^\+ Spend from/ }),
        ).toBeVisible();

        await toggle.click();
        await expect(card.getByText("Target Amount")).toBeHidden();
    });

    test("a linked goal opens, highlighted and in view", async ({ page }) => {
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
        await expect(card.locator("h3 button")).toHaveAttribute(
            "aria-expanded",
            "true",
        );
        await expect(card.locator("h3")).toBeInViewport();
        await expect(
            card.getByRole("button", { name: /^\+ Spend from/ }),
        ).toBeInViewport();
    });
});
