import { test, expect, type Page } from "@playwright/test";

async function openAddExpense(page: Page, isMobile: boolean) {
    await page.goto("/spend/expenses");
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
}

test("links a spend to a subscription, then ends it instead of deleting", async ({
    page,
    isMobile,
}) => {
    await page.clock.setFixedTime(new Date("2026-10-28T12:00:00+08:00"));
    await openAddExpense(page, isMobile);

    const form = page.getByRole("dialog");
    await form.locator('input[placeholder="0.00"]').fill("12.90");
    await form
        .getByRole("button", { name: "Pays for a recurring item" })
        .click();

    const sheet = page.getByTestId("pays-for-sheet");
    await sheet.getByRole("button", { name: /HBO Max/ }).click();
    await expect(sheet).toBeHidden();

    await expect(form.getByTestId("recurring-ticket")).toContainText("HBO Max");
    await expect(form.getByTestId("pays-for-note")).toContainText(
        /Counts .*12\.90/,
    );
    // The name was empty, so the item's fills it
    await expect(form.locator("#expense-item")).toHaveValue("HBO Max");
    await form.getByRole("button", { name: /^Add$/ }).click();
    await expect(form).toBeHidden();
    await expect(page.getByTestId("expense-recurring-mark")).toBeVisible();

    await page.goto("/plan/recurring");
    await page.getByText("HBO Max").first().click();
    await page.getByRole("button", { name: "Delete HBO Max" }).click();
    await expect(
        page.getByRole("heading", { name: "End It Instead?" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "End It", exact: true }).click();
    await expect(
        page.getByRole("heading", { name: "End It Instead?" }),
    ).toBeHidden();
});

test("adds a new subscription from the spend and links it", async ({
    page,
    isMobile,
}) => {
    await page.clock.setFixedTime(new Date("2026-10-28T12:00:00+08:00"));
    await openAddExpense(page, isMobile);

    const form = page.getByRole("dialog").first();
    await form.locator('input[placeholder="0.00"]').fill("45");
    await form.locator("#expense-item").fill("News Site");
    await form
        .getByRole("button", { name: "Pays for a recurring item" })
        .click();
    await page.getByRole("button", { name: "New Subscription" }).click();
    await page.getByRole("button", { name: "Save", exact: true }).click();

    // Back on the form, without being asked to discard it
    await expect(form.getByTestId("recurring-ticket")).toContainText(
        "News Site",
    );
    await expect(page.getByText("Discard unsaved changes?")).toHaveCount(0);
    await form.getByRole("button", { name: /^Add$/ }).click();
    await expect(page.getByTestId("expense-recurring-mark")).toBeVisible();
});

test("sorts a charge onto its subscription, updates the price and shows it paid", async ({
    page,
}) => {
    await page.clock.setFixedTime(new Date("2026-10-12T12:00:00+08:00"));
    await page.addInitScript(() => {
        if (sessionStorage.getItem("inbox-seeded")) return;
        sessionStorage.setItem("inbox-seeded", "1");
        const at = "2026-10-12T01:14:00Z";
        localStorage.setItem(
            "budget_bubby_mock_inbox_v1",
            JSON.stringify({
                items: [
                    {
                        id: "hbo",
                        household_id: "hh-00000000-0001",
                        member_id: "mem-00000000-0011",
                        source: "wallet",
                        kind: "expense",
                        merchant: "Hbo Max",
                        merchant_key: "hbo max",
                        amount: 12.9,
                        currency: "SGD",
                        captured_at: at,
                        status: "pending",
                        duplicate_dismissed: false,
                        created_at: at,
                    },
                ],
                rules: [],
                tokens: [],
            }),
        );
    });
    await page.goto("/inbox");
    const card = page.getByTestId("inbox-card");
    await expect(card.getByTestId("recurring-ticket")).toContainText("HBO Max");
    await page.getByRole("button", { name: "Confirm", exact: true }).click();

    await expect(page.getByText("HBO Max paid")).toBeVisible();
    await page.getByRole("button", { name: "Update", exact: true }).click();
    await expect(page.getByText("HBO Max updated")).toBeVisible();

    await page.goto("/plan/recurring");
    await expect(page.getByText(/^1 of \d+ paid in Oct$/)).toBeVisible();
    const row = page.getByRole("button", { name: /HBO Max/ });
    await expect(row).toContainText("PAID");
    await row.click();

    const sheet = page.getByRole("dialog", { name: "HBO Max" });
    await expect(sheet.getByText("Paid this month")).toBeVisible();
    // The saved price is the new one
    await expect(
        sheet.locator("dl > div").filter({ hasText: /^Amount/ }),
    ).toContainText("12.90");
    await sheet
        .getByRole("region", { name: "Payments" })
        .getByRole("button")
        .click();
    await expect(
        page
            .getByRole("dialog")
            .filter({
                has: page.getByRole("heading", { name: "Edit Expense" }),
            })
            .getByTestId("recurring-ticket"),
    ).toContainText("HBO Max");
});
