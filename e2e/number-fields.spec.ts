import { test, expect, type Page } from "@playwright/test";

// Mock data mode (see playwright.config.ts). Keys are pressed one at a time,
// because filling a field in one go skips the typing rules.

const dialog = (page: Page) => page.getByRole("dialog").last();

test.describe("Number fields", () => {
    test("balances fill from the cents, keep a minus and save", async ({
        page,
    }) => {
        await page.goto("/accounts/balances");
        await page
            .getByRole("button", { name: /update balance for/i })
            .first()
            .click();
        const balance = dialog(page).getByRole("textbox", { name: "Balance" });

        // Tapping selects the old balance, so typing replaces it
        await balance.click();
        await balance.press("1");
        await expect(balance).toHaveValue("0.01");
        await page.keyboard.type("234567");
        await expect(balance).toHaveValue("12,345.67");
        await page.keyboard.press("Backspace");
        await expect(balance).toHaveValue("1,234.56");

        // Empty is not 0
        await dialog(page)
            .getByRole("button", { name: "Clear Balance" })
            .click();
        await expect(balance).toHaveValue("");
        await expect(balance).toBeFocused();
        await dialog(page)
            .getByRole("button", { name: "Save Balance" })
            .click();
        await expect(balance).toHaveAccessibleDescription(
            /valid numeric balance/,
        );

        await balance.click();
        await page.keyboard.type("987654");
        await dialog(page)
            .getByRole("button", { name: "Negative Balance" })
            .click();
        await expect(balance).toHaveValue("-9,876.54");
        await dialog(page)
            .getByRole("button", { name: "Save Balance" })
            .click();
        await expect(page.getByRole("dialog")).toBeHidden();
        await expect(
            page.getByTestId("account-row").filter({ hasText: "9,876.54" }),
        ).toHaveCount(1);
    });

    test("goal targets type normally with commas", async ({ page }) => {
        await page.goto("/plan/goals");
        await page
            .getByRole("button", { name: /Add Goal|New Goal/ })
            .first()
            .click();
        const target = dialog(page).getByRole("textbox", { name: "Target *" });
        await target.click();
        await page.keyboard.type("12500.5");
        await expect(target).toHaveValue("12,500.5");

        // Editing in the middle keeps the caret with the digits
        await target.evaluate((el: HTMLInputElement) =>
            el.setSelectionRange(1, 1),
        );
        await page.keyboard.type("99");
        await expect(target).toHaveValue("1,992,500.5");

        // Button edits count as changes for the discard prompt
        await dialog(page)
            .getByRole("button", { name: "Clear Target *" })
            .click();
        await page.keyboard.press("Escape");
        await expect(page.getByText(/discard/i).first()).toBeVisible();
    });

    test("due days step between 1 and 31", async ({ page }) => {
        await page.goto("/accounts/cards");
        await page
            .getByRole("button", { name: "Add Credit Card" })
            .first()
            .click();
        const day = dialog(page).getByRole("textbox", {
            name: "Statement Day",
        });
        const more = dialog(page).getByRole("button", {
            name: "Increase Statement Day",
        });
        await day.click();
        await page.keyboard.type("30");
        await more.click();
        await expect(day).toHaveValue("31");
        await expect(more).toBeDisabled();
    });
});
