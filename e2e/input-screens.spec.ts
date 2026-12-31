import { test, expect, type Page } from "@playwright/test";

/** Tap-to-open lists, our own keypad on phones, and typing on desktop. */

const dock = (page: Page) => page.getByTestId("keypad-dock");
const press = async (page: Page, keys: string[]) => {
    for (const name of keys) {
        await dock(page).getByRole("button", { name, exact: true }).tap();
    }
};
const balanceRow = (page: Page, n: number) =>
    page.getByTestId(/^balance-row-/).nth(n);

async function openBalances(page: Page) {
    await page.goto("/accounts/balances");
    await page.getByRole("button", { name: "Update Balances" }).click();
    await expect(balanceRow(page, 0)).toBeVisible();
}

async function openBudget(page: Page) {
    await page.goto("/spend/budget");
    await page
        .getByRole("button", { name: /Edit Budget/ })
        .first()
        .click();
    await expect(page.getByTestId("allocation-list")).toBeVisible();
}

test.describe("On a phone", () => {
    test.beforeEach(({ isMobile }) => {
        test.skip(!isMobile, "Touch only");
    });

    test("Update Balances opens calm; Next moves down the list", async ({
        page,
    }) => {
        await openBalances(page);
        await expect(page.getByRole("textbox", { name: /^Balance/ })).toHaveCount(
            0,
        );
        await expect(dock(page)).toHaveCount(0);

        await balanceRow(page, 1).getByRole("button").tap();
        await press(page, ["4", "2", "00", "00"]);
        await expect(balanceRow(page, 1).getByRole("textbox")).toHaveValue(
            "4,200.00",
        );
        await press(page, ["Next"]);
        await expect(balanceRow(page, 2).getByRole("textbox")).toBeFocused();

        // Tapping another row moves there with the keypad still up
        await balanceRow(page, 0).getByRole("button").tap();
        await expect(balanceRow(page, 0).getByRole("textbox")).toBeFocused();
        await expect(dock(page)).toBeVisible();

        // Closing the row puts the keypad away and brings Save back
        await balanceRow(page, 0).getByRole("button").first().tap();
        await expect(dock(page)).toHaveCount(0);
        await expect(
            page.getByRole("button", { name: "Save 1" }),
        ).toBeInViewport();
    });

    test("the open field stays above the keypad", async ({ page }) => {
        await openBalances(page);
        const row = page.getByTestId(/^balance-row-/).last();
        await row.scrollIntoViewIfNeeded();
        await row.getByRole("button").tap();
        await expect(dock(page)).toBeVisible();
        await expect
            .poll(async () => {
                const field = await row.getByRole("textbox").boundingBox();
                const keys = await dock(page).boundingBox();
                return field && keys
                    ? Math.round(keys.y - (field.y + field.height))
                    : -1;
            })
            .toBeGreaterThanOrEqual(0);
    });

    test("Bulk Add opens with nothing focused", async ({ page }) => {
        await page.goto("/spend/expenses");
        await page
            .getByRole("button", { name: /Bulk Add/ })
            .first()
            .tap();
        await expect(page.getByText("Tap to start")).toBeVisible();
        await expect(dock(page)).toHaveCount(0);
        await page.getByRole("button", { name: "Edit row 1" }).tap();
        await press(page, ["6", "8", "0", "Done"]);
        await expect(
            page.getByRole("textbox", { name: "Amount for row 1" }),
        ).toHaveValue("6.80");
    });

    test("Edit Budget: slider first, keypad for the exact amount", async ({
        page,
    }) => {
        await openBudget(page);
        await expect(page.getByRole("slider")).toHaveCount(0);
        const row = page.getByTestId(/^alloc-row-/).first();
        await row.getByRole("button").tap();
        await expect(row.getByRole("slider")).toBeVisible();
        await expect(dock(page)).toHaveCount(0);

        await row.getByRole("button", { name: /^Decrease/ }).tap();
        await expect(row.getByRole("slider")).toHaveAttribute(
            "aria-valuetext",
            /^\d*[05]%$/,
        );
        await row.getByRole("textbox").tap();
        await press(page, ["3", "0", "0", "Done"]);
        await expect(row.getByRole("textbox")).toHaveValue("300");
        await expect(dock(page)).toHaveCount(0);
    });
});

test.describe("On desktop", () => {
    test.beforeEach(({ isMobile }) => {
        test.skip(isMobile, "Mouse and keyboard only");
    });

    test("typing and Enter work without the keypad", async ({ page }) => {
        await openBalances(page);
        await balanceRow(page, 0).getByRole("button").click();
        await page.keyboard.type("123456");
        await expect(balanceRow(page, 0).getByRole("textbox")).toHaveValue(
            "1,234.56",
        );
        await page.keyboard.press("Enter");
        await expect(balanceRow(page, 1).getByRole("textbox")).toBeFocused();
        await expect(dock(page)).toHaveCount(0);
    });

    test("dragging the budget slider snaps to 5%", async ({ page }) => {
        await openBudget(page);
        const row = page.getByTestId(/^alloc-row-/).first();
        await row.getByRole("button").click();
        const slider = row.getByRole("slider");
        const box = (await slider.boundingBox())!;
        const y = box.y + box.height / 2;
        await page.mouse.move(box.x + box.width * 0.1, y);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width * 0.34, y, { steps: 6 });
        await page.mouse.up();
        // 34% along a bar that ends at 60% is 20.4%
        await expect(slider).toHaveAttribute("aria-valuetext", "20%");
        await slider.focus();
        await page.keyboard.press("ArrowRight");
        await expect(slider).toHaveAttribute("aria-valuetext", "25%");
    });
});
