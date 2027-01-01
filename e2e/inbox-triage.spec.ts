import { test, expect, type Page } from "@playwright/test";

// Demo mode seeds three pending items: Grab Food, Ntuc Fairprice, Starbucks.

async function freshInbox(page: Page) {
    await page.addInitScript(() => {
        if (!sessionStorage.getItem("inbox-cleared")) {
            localStorage.removeItem("budget_bubby_mock_inbox_v1");
            sessionStorage.setItem("inbox-cleared", "1");
        }
    });
    await page.goto("/inbox");
    const card = page.getByTestId("inbox-card");
    await expect(card).toBeVisible();
    return card;
}

function capture(
    id: string,
    merchant: string,
    amount: number,
    minutesAgo: number,
) {
    const at = new Date(Date.now() - minutesAgo * 60_000).toISOString();
    return {
        id,
        household_id: "hh-00000000-0001",
        member_id: "mem-00000000-0011",
        source: "wallet",
        kind: "expense",
        merchant,
        merchant_key: merchant.toLowerCase(),
        amount,
        currency: "SGD",
        captured_at: at,
        status: "pending",
        created_at: at,
    };
}

async function openWith(page: Page, items: unknown[]) {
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

async function drag(
    page: Page,
    dx: number,
    whilePressed?: () => Promise<void>,
) {
    const box = await page.getByTestId("inbox-card").boundingBox();
    if (!box) throw new Error("No inbox card");
    const y = box.y + box.height * 0.2;
    const x = box.x + box.width / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await whilePressed?.();
    for (let i = 1; i <= 10; i++) {
        await page.mouse.move(x + (dx * i) / 10, y);
    }
    await page.mouse.up();
}

test.describe("Inbox triage", () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test("swipe right confirms, swipe left discards with Undo, then Inbox Zero", async ({
        page,
    }) => {
        const card = await freshInbox(page);
        await expect(page.getByText("3 to sort")).toBeVisible();
        await expect(card.getByText("Grab Food")).toBeVisible();

        await drag(page, 300);
        await expect(page.getByText("2 to sort")).toBeVisible();

        await drag(page, -300);
        await expect(page.getByText("1 to sort")).toBeVisible();
        // The save's toast may still be on its way out
        await page
            .getByRole("button", { name: "Undo", exact: true })
            .last()
            .click();
        await expect(page.getByText("2 to sort")).toBeVisible();

        await page.getByRole("button", { name: "Discard" }).click();
        await expect(page.getByText("1 to sort")).toBeVisible();
        await page.getByRole("button", { name: "Discard" }).click();
        await expect(
            page.getByText("All Sorted", { exact: true }),
        ).toBeVisible();

        // The last one can still come back
        await page.getByRole("button", { name: "Undo Last" }).click();
        await expect(page.getByText("1 to sort")).toBeVisible();
    });

    test("a swipe works with the page selected", async ({ page }) => {
        await freshInbox(page);
        await drag(page, 300);
        await expect(page.getByText("2 to sort")).toBeVisible();
        await drag(page, -300, async () => {
            // Selected after the press, which can clear a selection
            await page.evaluate(() =>
                getSelection()?.selectAllChildren(document.body),
            );
            // WebKit on macOS drags selected text only after 150ms
            await page.waitForTimeout(250);
        });
        await expect(page.getByText("1 to sort")).toBeVisible();
    });

    test("a swipe that can't save asks for the category, then saves", async ({
        page,
    }) => {
        await openWith(page, [capture("z", "Zenith Trading", 12.6, 40)]);
        await drag(page, 250);
        const card = page.getByTestId("inbox-card");
        await expect(card.getByText("Pick a category to save")).toBeVisible();
        await expect(page.getByText("1 to sort")).toBeVisible();
        await card.getByRole("button", { name: "Food", exact: true }).click();
        await expect(
            page.getByText("All Sorted", { exact: true }),
        ).toBeVisible();
    });

    test("Enter finishes a rename without saving the card", async ({
        page,
    }) => {
        await openWith(page, [capture("z", "Zenith Trading", 12.6, 40)]);
        await page
            .getByRole("button", { name: "Edit name: Zenith Trading" })
            .click();
        await page.getByLabel("Name", { exact: true }).fill("Lunch");
        await page.keyboard.press("Enter");
        await expect(
            page.getByRole("button", { name: "Edit name: Lunch" }),
        ).toBeVisible();
        await expect(page.getByText("1 to sort")).toBeVisible();
    });

    test("the list settles a purchase captured twice", async ({ page }) => {
        await openWith(page, [
            capture("g1", "Gojek", 14.7, 200),
            capture("g2", "Gojek", 14.7, 201),
        ]);
        await expect(page.getByText("Same one?")).toBeVisible();
        await page.getByRole("tab", { name: "List" }).click();
        await page.getByRole("button", { name: "Keep both" }).click();
        await expect(page.getByTestId("sort-row")).toHaveCount(2);
        await page.getByRole("button", { name: "Undo", exact: true }).click();
        await expect(
            page.getByRole("button", { name: "Keep both" }),
        ).toBeVisible();
    });

    test("Home's notification and the Spend badge follow the count", async ({
        page,
    }) => {
        await freshInbox(page);
        await page.goto("/");
        const slot = page.getByTestId("home-notification");
        await expect(slot).toContainText("3 to sort");
        await expect(page.getByTestId("spend-inbox-badge")).toHaveText("3");

        await slot.getByRole("button", { name: /^Sort:/ }).click();
        await page.getByRole("button", { name: "Confirm" }).click();
        await expect(
            page.getByRole("heading", { name: "2 to sort" }),
        ).toBeVisible();

        await page.goto("/");
        await expect(slot).toContainText("2 to sort");
        await expect(page.getByTestId("spend-inbox-badge")).toHaveText("2");
    });

    test("Expenses shows the Sort alert until everything is sorted", async ({
        page,
    }) => {
        await freshInbox(page);
        const bar = page.getByRole("group", { name: "3 to sort" });
        await page.goto("/spend/budget");
        await expect(
            page.getByRole("heading", { name: "Set aside" }),
        ).toBeVisible();
        await expect(page.getByTestId("sort-alert")).toHaveCount(0);
        await page.goto("/spend/expenses");
        await expect(bar).toBeInViewport();

        await page
            .getByTestId("sort-alert")
            .getByRole("button", { name: "Sort" })
            .click();
        for (const left of [2, 1]) {
            await page.getByRole("button", { name: "Discard" }).click();
            await expect(page.getByText(`${left} to sort`)).toBeVisible();
        }
        await page.getByRole("button", { name: "Discard" }).click();
        await expect(
            page.getByText("All Sorted", { exact: true }),
        ).toBeVisible();
        await expect(page.getByTestId("sort-alert")).toHaveCount(0);
    });
});
