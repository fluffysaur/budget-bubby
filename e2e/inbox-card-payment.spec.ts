import { test, expect, type Page } from "@playwright/test";

// Card bill payments in the Inbox (#426), on demo data. The demo has a DBS
// card ending 4128 with an unpaid October statement of S$842.50, and a UOB
// card whose October statement is already paid.

const HOUSEHOLD = "hh-00000000-0001";
const ME = "mem-00000000-0011";

function payment(
    id: string,
    cardName: string,
    amount: number,
    minutesAgo: number,
    now = Date.now(),
) {
    const at = new Date(now - minutesAgo * 60_000).toISOString();
    return {
        id,
        household_id: HOUSEHOLD,
        member_id: ME,
        source: "payer",
        kind: "card_payment",
        merchant: cardName,
        merchant_key: cardName.toLowerCase(),
        amount,
        currency: "SGD",
        raw_amount: null,
        card_name: cardName,
        captured_at: at,
        status: "pending",
        suggested_category_id: null,
        likely_duplicate_of: null,
        expense_id: null,
        created_at: at,
    };
}

async function openInboxWith(page: Page, items: unknown[]) {
    await page.addInitScript(
        (state) => {
            if (!sessionStorage.getItem("inbox-seeded")) {
                localStorage.setItem(
                    "budget_bubby_mock_inbox_v1",
                    JSON.stringify(state),
                );
                sessionStorage.setItem("inbox-seeded", "1");
            }
        },
        { items, rules: [], tokens: [] },
    );
    await page.goto("/inbox");
    await expect(page.getByTestId("inbox-card")).toBeVisible();
}

test.describe("Inbox card payments", () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test("creates a statement for a picked card, then part-pays the matched card's", async ({
        page,
    }) => {
        await openInboxWith(page, [
            payment("pay-dbs", "DBS ••4128", 500, 5),
            payment("pay-citi", "Citibank card", 120, 60),
        ]);
        const card = page.getByTestId("inbox-card");

        // What needs something comes first. No Citibank card: pick one, and it has no unpaid statement
        await expect(card.getByText("Which card?")).toBeVisible();
        await card.getByRole("radio", { name: /UOB One Card/ }).click();
        await expect(card.getByText("No statement")).toBeVisible();
        await expect(card.getByLabel("Month")).not.toHaveValue("");
        await page.getByRole("button", { name: "Create & Pay" }).click();
        await expect(page.getByText("1 to sort")).toBeVisible();

        // Matched by last 4: part-pays October's S$842.50
        await expect(card.getByText("DBS Altitude Visa")).toBeVisible();
        await expect(card.getByText("Card payment")).toBeVisible();
        await expect(card.getByText("Part-paid")).toBeVisible();
        await expect(card.getByText("left")).toContainText("342.50");
        await page.getByRole("button", { name: "Confirm" }).click();
        await expect(
            page.getByText("All Sorted", { exact: true }),
        ).toBeVisible();
    });

    test("adds a second payment to the part-paid statement", async ({
        page,
    }) => {
        // October is the DBS card's current cycle, so its balance is still due.
        const now = new Date("2026-11-02T12:00:00+08:00");
        await page.clock.setFixedTime(now);
        await openInboxWith(page, [
            payment("pay-1", "DBS ••4128", 500, 5, now.getTime()),
            payment("pay-2", "DBS ••4128", 342.5, 60, now.getTime()),
        ]);
        const card = page.getByTestId("inbox-card");
        await expect(card.getByText("Part-paid")).toBeVisible();
        await page.getByRole("button", { name: "Confirm" }).click();
        await expect(page.getByText("1 to sort")).toBeVisible();

        // Finishes October rather than offering a new statement
        await expect(card.getByTestId("card-payment-statement")).toContainText(
            "Oct",
        );
        await expect(card.getByText("Paid", { exact: true })).toBeVisible();
        await expect(card.getByText("No statement")).toHaveCount(0);
        await page.getByRole("button", { name: "Confirm" }).click();
        await expect(
            page.getByText("All Sorted", { exact: true }),
        ).toBeVisible();
    });

    test("asks about a transfer to a card's bank, and remembers the answer", async ({
        page,
    }) => {
        const transfer = (id: string, amount: number, minutesAgo: number) => ({
            ...payment(id, "DBS Bank Ltd", amount, minutesAgo),
            source: "bank",
            kind: "expense",
            card_name: "OCBC",
        });
        await openInboxWith(page, [transfer("t1", 500, 5)]);
        const card = page.getByTestId("inbox-card");
        await expect(card.getByText("Paying a card?")).toBeVisible();
        await expect(
            card.getByText("Your DBS Altitude Visa is from this bank."),
        ).toBeVisible();

        // Not answered yet, so it asks rather than saves
        await page.getByRole("button", { name: "Confirm" }).click();
        await expect(card.getByRole("status")).toHaveText("Pick one to save");

        await card.getByRole("button", { name: "Card payment" }).click();
        await expect(card.getByText("DBS Altitude Visa")).toBeVisible();
        await expect(card.getByText("left")).toContainText("342.50");
        await card.getByRole("button", { name: "It's a spend" }).click();
        await card.getByRole("button", { name: "More" }).click();
        await page
            .getByRole("dialog", { name: "Category" })
            .getByRole("button", { name: "Card payment" })
            .click();
        await expect(card.getByText("DBS Altitude Visa")).toBeVisible();
        await page.getByRole("button", { name: "Confirm" }).click();
        await expect(
            page.getByText("All Sorted", { exact: true }),
        ).toBeVisible();

        // The next one to this payee is a card payment without asking
        await page.waitForFunction(() =>
            JSON.parse(
                localStorage.getItem("budget_bubby_mock_inbox_v1") ?? "{}",
            ).rules?.some(
                (r: { action: string }) => r.action === "card_payment",
            ),
        );
        await page.evaluate((next) => {
            const key = "budget_bubby_mock_inbox_v1";
            const state = JSON.parse(localStorage.getItem(key)!);
            localStorage.setItem(
                key,
                JSON.stringify({ ...state, items: [next] }),
            );
        }, transfer("t2", 342.5, 1));
        await page.goto("/inbox");
        await expect(card.getByText("DBS Altitude Visa")).toBeVisible();
        await expect(card.getByText("Paying a card?")).toHaveCount(0);
    });
});
