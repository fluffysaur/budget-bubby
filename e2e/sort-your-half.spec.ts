import { expect, test, type Page } from "@playwright/test";

/**
 * Your half of a shared spend, in your own category (#514). In demo mode you
 * are Alex, Hobbies is Sam's own category, and three captures wait in Sort.
 */

/** Sort's code loads on demand, slowly from a busy dev server. */
const SORT_LOADS = { timeout: 30_000 };

async function addSamsHobby(page: Page, isMobile: boolean, item: string) {
    if (isMobile) {
        await page
            .getByRole("navigation", { name: "Mobile Navigation" })
            .getByRole("button", { name: "Add" })
            .click();
    } else {
        await page
            .getByRole("button", { name: /Add Expense/i })
            .first()
            .click();
    }
    const modal = page.getByRole("dialog");
    await modal.locator('input[placeholder="0.00"]').fill("40");
    await modal.getByRole("textbox", { name: /Description/ }).fill(item);
    await modal.getByRole("button", { name: /^More Today/ }).click();
    // Payer first: the categories are the payer's
    await modal
        .getByLabel("Payer Selection")
        .getByRole("button", { name: "Sam" })
        .click();
    await modal.getByRole("button", { name: "Shared", exact: true }).click();
    await modal.getByRole("button", { name: "Hobbies", exact: true }).click();
    await modal.getByRole("button", { name: /^Add$/ }).click();
    await expect(modal).toBeHidden();
    await expect(page.getByText(item).first()).toBeVisible();
}

test("sorts Sam's spend with one tap and remembers the choice", async ({
    page,
    isMobile,
}) => {
    // Three full page loads
    test.slow();
    await page.goto("/spend/expenses");
    await addSamsHobby(page, isMobile, "Pottery Class");

    await page.goto("/inbox");
    const sheet = page.getByRole("dialog", { name: "To Sort" });
    await expect(sheet.getByText("4 to sort")).toBeVisible(SORT_LOADS);
    const card = page.getByTestId("half-card");
    await expect(card).toHaveAccessibleName("Pottery Class");
    await expect(card.getByRole("group", { name: "Sam's half" })).toContainText(
        "Hobbies",
    );
    await expect(
        card.getByRole("group", { name: "Your half", exact: true }),
    ).toContainText("20.00");

    await card.getByRole("button", { name: "Food", exact: true }).click();
    await expect(card).toBeHidden();
    await expect(sheet.getByText("3 to sort")).toBeVisible();
    await expect(page.getByText("Always use Food for Hobbies?")).toBeVisible();
    await page.getByRole("button", { name: "Always", exact: true }).click();
    await expect(page.getByText("Always Food for Hobbies")).toBeVisible();

    // Added without leaving the page, so it happens in the running app
    await sheet.getByRole("button", { name: "Close modal" }).click();
    await addSamsHobby(page, isMobile, "Paint Set");
    await page.goto("/inbox");
    await expect(page.getByTestId("inbox-card")).toBeVisible(SORT_LOADS);
    await expect(sheet.getByText("3 to sort")).toBeVisible();
    await expect(page.getByTestId("half-card")).toHaveCount(0);
});
