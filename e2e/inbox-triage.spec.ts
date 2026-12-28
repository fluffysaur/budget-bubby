import { test, expect, type Page } from "@playwright/test";

// Demo mode seeds three pending items: Grab Food, Ntuc Fairprice, Starbucks.

async function freshInbox(page: Page) {
    await page.goto("/");
    await page.evaluate(() =>
        localStorage.removeItem("budget_bubby_mock_inbox_v1"),
    );
    await page.goto("/inbox");
    const card = page.getByTestId("inbox-card");
    await expect(card).toBeVisible();
    return card;
}

async function drag(page: Page, dx: number) {
    const box = await page.getByTestId("inbox-card").boundingBox();
    if (!box) throw new Error("No inbox card");
    // Start near the top, over the merchant name: the card ignores drags that start on its buttons
    const y = box.y + 28;
    const x = box.x + box.width / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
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
        await page.getByRole("button", { name: "Undo" }).click();
        await expect(page.getByText("2 to sort")).toBeVisible();

        await page.getByRole("button", { name: "Discard" }).click();
        await page.getByRole("button", { name: "Discard" }).click();
        await expect(page.getByText("No Captures")).toBeVisible();
    });

    test("Home card and Spend badge follow the count", async ({ page }) => {
        await freshInbox(page);
        await page.goto("/");
        const homeCard = page.getByTestId("home-alert-inbox");
        await expect(homeCard).toContainText("3");
        await expect(homeCard).toContainText("to sort");
        await expect(page.getByTestId("spend-inbox-badge")).toHaveText("3");

        await homeCard.getByRole("button", { name: "Sort Now" }).click();
        await page.getByRole("button", { name: "Confirm" }).click();
        await expect(page.getByText("2 to sort")).toBeVisible();

        await page.goto("/");
        await expect(page.getByTestId("spend-inbox-badge")).toHaveText("2");
    });

    test("Spend shows the Sort alert on both tabs until everything is sorted", async ({
        page,
    }) => {
        await freshInbox(page);
        for (const tab of ["expenses", "budget"]) {
            await page.goto(`/spend?tab=${tab}`);
            await expect(
                page.getByRole("group", { name: "3 to sort" }),
            ).toBeInViewport();
        }

        await page
            .getByTestId("sort-alert")
            .getByRole("button", { name: "Sort" })
            .click();
        for (const left of [2, 1]) {
            await page.getByRole("button", { name: "Discard" }).click();
            await expect(page.getByText(`${left} to sort`)).toBeVisible();
        }
        await page.getByRole("button", { name: "Discard" }).click();
        await expect(page.getByText("No Captures")).toBeVisible();
        await expect(page.getByTestId("sort-alert")).toHaveCount(0);
    });
});
