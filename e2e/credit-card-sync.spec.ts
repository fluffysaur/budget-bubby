import { test, expect } from "@playwright/test";

test.describe("Credit Card Paid Cycle Sync", () => {
    test("syncs paid status between Credit Cards tab and notifications", async ({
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

        // Its bill is no longer a notification
        const list = page.getByRole("dialog", { name: "Notifications" });
        const openList = async () => {
            await page.goto("/");
            await expect(page.getByTestId("home-notification")).toBeVisible();
            await page.getByTestId("notification-bell-btn").click();
            await expect(
                list.getByRole("heading", { name: "Needs you" }),
            ).toBeVisible();
        };
        const pay = list.getByRole("button", {
            name: "Pay: OCBC 365 Dining & Groceries",
        });
        await openList();
        await expect(pay).toHaveCount(0);

        // Unmark OCBC 365 back in Credit Cards tab -> it comes back
        await page.goto("/accounts/cards");
        await page
            .getByRole("button", {
                name: /Mark OCBC 365 Dining & Groceries statement as Unpaid/i,
            })
            .click();

        await openList();
        await expect(pay).toBeVisible();
    });

    test("shows older unpaid statements in Active view and Accounts menu and lets them be marked paid there", async ({
        page,
    }) => {
        // Seed statements are for Oct 2026 (DBS 842.50 unpaid, UOB 620.00 paid, OCBC 350.20 unpaid).
        // On Dec 30, every card's latest closed cycle is Dec 2026 with nothing logged.
        await page.setViewportSize({ width: 360, height: 800 });
        await page.clock.setFixedTime(new Date("2026-12-30T12:00:00+08:00"));

        await page.goto("/accounts");
        const cardsRow = page
            .getByTestId("section-menu")
            .getByRole("link", { name: /^Credit Cards/ });
        await expect(cardsRow).toContainText("S$1,192.70");

        await cardsRow.click();
        await expect(page.getByTestId("credit-card-period-label")).toHaveText(
            "Current",
        );
        await expect(
            page.getByTestId("credit-card-unpaid-cc-00000000-0001-2026-10"),
        ).toBeVisible();
        await expect(
            page.getByTestId("credit-card-unpaid-cc-00000000-0003-2026-10"),
        ).toBeVisible();

        // Mark DBS's older Oct 2026 bill paid directly in Active view
        await page
            .getByRole("button", {
                name: /Mark DBS Altitude Visa Oct 2026 statement as Paid/i,
            })
            .click();
        await page.getByRole("button", { name: "Confirm" }).click();

        await expect(
            page.getByTestId("credit-card-unpaid-cc-00000000-0001-2026-10"),
        ).toBeHidden();

        // Accounts menu row updates to OCBC's S$350.20
        await page.getByRole("button", { name: "Back to Accounts" }).click();
        await expect(cardsRow).toContainText("S$350.20");
    });
});
