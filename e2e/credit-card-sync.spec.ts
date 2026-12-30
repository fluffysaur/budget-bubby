import { test, expect } from "@playwright/test";

test.describe("Credit Card Paid Cycle Sync", () => {
    test("syncs paid status between Credit Cards tab and Home alerts", async ({
        page,
    }) => {
        // Seed statements are for Oct 2026. Pin "today" before OCBC's next
        // billing day, otherwise the current cycle has no logged statement.
        await page.clock.setFixedTime(new Date("2026-11-20T12:00:00+08:00"));

        await page.goto("/accounts/cards");

        // Default view is Current
        await expect(page.getByTestId("credit-card-period-label")).toHaveText(
            "Current",
        );
        await expect(
            page.getByRole("button", { name: "Next Month" }),
        ).toBeDisabled();

        // Mark OCBC 365 Dining & Groceries paid in Credit Cards tab
        await page
            .getByRole("button", {
                name: /Mark OCBC 365 Dining & Groceries statement as Paid/i,
            })
            .click();
        await page.getByRole("button", { name: "Confirm" }).click();

        await expect(
            page.getByRole("button", {
                name: /Mark OCBC 365 Dining & Groceries statement as Unpaid/i,
            }),
        ).toBeVisible();

        // The card opens its sheet; the statement form stacks on it and Back
        // closes the form, then the sheet
        await page
            .getByRole("button", { name: /^OCBC 365 Dining & Groceries/ })
            .click();
        const sheet = page.getByRole("dialog", {
            name: "OCBC 365 Dining & Groceries",
        });
        await sheet
            .getByRole("button", {
                name: "Edit OCBC 365 Dining & Groceries statement",
            })
            .click();
        const form = page
            .getByRole("dialog")
            .filter({ hasText: "Edit Statement" })
            .filter({ has: page.getByRole("button", { name: "Save Statement" }) });
        await expect(form).toBeVisible();
        await page.goBack();
        await expect(form).toBeHidden();
        await expect(sheet).toBeVisible();
        await page.goBack();
        await expect(sheet).toBeHidden();
        await expect(page).toHaveURL(/\/accounts\/cards$/);

        // Navigate Home and verify OCBC 365 is no longer a bill alert
        await page.goto("/");
        const alerts = page.getByRole("region", { name: "Alerts" });
        await expect(alerts).toBeVisible();
        await expect(
            alerts.getByText(/OCBC 365 Dining & Groceries/),
        ).not.toBeVisible();

        // Unmark OCBC 365 back in Credit Cards tab -> reappears on Home
        await page.goto("/accounts/cards");
        await page
            .getByRole("button", {
                name: /Mark OCBC 365 Dining & Groceries statement as Unpaid/i,
            })
            .click();

        await page.goto("/");
        await expect(
            page
                .getByRole("region", { name: "Alerts" })
                .getByText(/OCBC 365 Dining & Groceries/),
        ).toBeVisible();
    });
});
