import { test, expect, type Page } from "@playwright/test";

/** Budget categories as rows, edited by tapping one. */

const row = (page: Page, name: string) =>
    page
        .locator("[data-testid^='budget-row-']")
        .filter({ has: page.getByRole("button", { name, exact: true }) });

const sheet = (page: Page) => page.getByTestId("allocation-sheet");

/** A Spend category's cap, from the sheet its row opens (one person's view). */
const allocated = async (page: Page, name: string) => {
    await row(page, name).getByRole("button").click();
    // Buffer is view-only, so its cap is a "Budget" line, not a field
    const figure =
        name === "Buffer"
            ? await sheet(page)
                  .locator("dt", { hasText: "Budget" })
                  .locator("+ dd")
                  .innerText()
            : await sheet(page).getByRole("textbox").inputValue();
    await sheet(page).getByRole("button", { name: "Close modal" }).click();
    await expect(sheet(page)).toBeHidden();
    return Number(figure.replace(/[^\d.]/g, ""));
};

/** One person's view, so the sheet has a single amount. */
async function openAsMember(page: Page) {
    await page.goto("/spend/budget");
    await page
        .getByRole("button", { name: "Select Financial Perspective" })
        .click();
    await page.getByRole("option", { name: /Alex/ }).click();
    await expect(row(page, "Food")).toBeVisible();
    await row(page, "Food").getByRole("button").click();
    await expect(sheet(page).getByRole("textbox")).toHaveCount(1);
    await sheet(page).getByRole("button", { name: "Close modal" }).click();
    await expect(sheet(page)).toBeHidden();
}

test.describe("Budget rows on a phone", () => {
    test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width: 360, height: 800 });
    });

    test("show both groups and fit the screen", async ({ page }) => {
        await page.goto("/spend/budget");
        await expect(
            page.getByRole("heading", { name: "Spend", exact: true, level: 2 }),
        ).toBeVisible();
        await expect(
            page.getByRole("heading", { name: "Set aside" }),
        ).toBeVisible();
        const boxes = await page
            .locator("[data-testid^='budget-row-']")
            .evaluateAll((els) =>
                els.map((el) => el.getBoundingClientRect().toJSON()),
            );
        expect(boxes.length).toBeGreaterThan(2);
        for (const box of boxes) {
            expect(box.right).toBeLessThanOrEqual(360);
            expect(box.height).toBeGreaterThanOrEqual(44);
            expect(box.height).toBeLessThan(90);
        }
    });

    test("change one amount and Buffer takes the difference", async ({
        page,
    }) => {
        await openAsMember(page);
        const food = await allocated(page, "Food");
        const buffer = await allocated(page, "Buffer");

        // The floating month bar can cover the row, and a forced click would
        // hit the bar instead
        await row(page, "Food").evaluate((el) =>
            el.scrollIntoView({ block: "center", behavior: "instant" }),
        );
        // Anywhere on the row opens it, including the meter
        await row(page, "Food").getByRole("progressbar").click({ force: true });
        const amount = sheet(page).getByRole("textbox");
        await amount.fill(String(food + 30));
        await sheet(page)
            .getByRole("button", { name: /Increase/ })
            .click();
        const next = Number((await amount.inputValue()).replace(/,/g, ""));
        expect(next).toBeGreaterThan(food);
        // + goes to the next 5%, or as far as Buffer allows
        await expect(sheet(page).getByRole("slider")).toHaveAttribute(
            "aria-valuetext",
            /^\d+%$/,
        );
        await sheet(page).getByRole("button", { name: "Done" }).click();
        await expect(sheet(page)).toBeHidden();

        // The row no longer shows the cap; the sheet does
        expect(await allocated(page, "Food")).toBe(next);
        const moved = buffer - (await allocated(page, "Buffer"));
        expect(Math.abs(moved - (next - food))).toBeLessThanOrEqual(1);

        // Saved, not just shown: the plan reopens with the exact amount
        await row(page, "Food").getByRole("button").click();
        expect(
            Number((await amount.inputValue()).replace(/,/g, "")),
        ).toBeCloseTo(next, 2);
    });

    test("an empty Buffer leads to the full editor", async ({ page }) => {
        await openAsMember(page);
        await row(page, "Food").getByRole("button").click();
        await sheet(page).getByRole("textbox").fill("99999");
        await expect(
            sheet(page).getByRole("button", { name: "Done" }),
        ).toBeDisabled();
        await sheet(page)
            .getByRole("button", { name: "Move from another category" })
            .click();
        await expect(sheet(page)).toBeHidden();
        const editor = page.getByRole("dialog");
        await expect(
            editor.getByRole("tab", { name: "Categories" }),
        ).toBeVisible();
        // Still there once the sheet has finished closing
        await page.waitForTimeout(600);
        await expect(editor).toBeVisible();
        expect(new URL(page.url()).pathname).toBe("/spend/budget");
    });

    test("Combined shows an amount per person; Buffer is view-only", async ({
        page,
    }) => {
        await page.goto("/spend/budget");
        await row(page, "Food").getByRole("button").click();
        await expect(sheet(page).getByRole("textbox")).toHaveCount(2);
        await sheet(page).getByRole("button", { name: "Close modal" }).click();
        await expect(sheet(page)).toBeHidden();

        await row(page, "Buffer").getByRole("button").click();
        await expect(sheet(page).getByText("Budget")).toBeVisible();
        await expect(sheet(page).getByRole("textbox")).toHaveCount(0);
    });

    test("past months are view-only", async ({ page }) => {
        await page.goto("/spend/budget");
        await page.getByRole("button", { name: /previous month/i }).click();
        await row(page, "Food").getByRole("button").click();
        await expect(sheet(page).getByText("Budget")).toBeVisible();
        await expect(sheet(page).getByRole("textbox")).toHaveCount(0);
    });
});
