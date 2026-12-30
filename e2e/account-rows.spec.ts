import { test, expect, type Page } from "@playwright/test";

const cashNames = (page: Page) =>
    page
        .locator("section")
        .filter({
            has: page.getByRole("heading", { level: 2, name: "Cash" }),
        })
        .getByTestId("account-row")
        .evaluateAll((rows) =>
            rows.map(
                (row) =>
                    row
                        .querySelector('[aria-label^="Move "]')
                        ?.getAttribute("aria-label")
                        ?.replace(/^Move | up$/g, "") ?? "",
            ),
        );

/** The Cash order in the demo data store: what a reload will show. */
const savedCashNames = (page: Page) =>
    page.evaluate(() => {
        const dataset = JSON.parse(
            localStorage.getItem("budget_buddy_mock_dataset_v2") ??
                '{"accounts":[]}',
        ) as {
            accounts: { type: string; name: string; sort_order: number }[];
        };
        return dataset.accounts
            .filter((account) => account.type === "Cash")
            .sort((a, b) => a.sort_order - b.sort_order)
            .map((account) => account.name);
    });

test.describe("Account rows", () => {
    test.describe("on a phone", () => {
        // Phone emulation: no desktop scrollbar eating 15px of a 360px screen
        test.use({ isMobile: true, hasTouch: true });

        test("runs the trend under the name and amount at 360px", async ({
            page,
        }) => {
            await page.setViewportSize({ width: 360, height: 780 });
            await page.goto("/accounts/balances");
            const rows = page.getByTestId("account-row");
            await expect(rows.first()).toBeVisible();
            await expect(
                rows.first().getByRole("img", { name: /balance trend/i }),
            ).toBeVisible();

            const layout = await rows.evaluateAll((elements) =>
                elements.map((row) => {
                    const [, name, spark, amount] = Array.from(
                        row.children,
                    ).map((cell) => cell.getBoundingClientRect());
                    return {
                        name: name.width,
                        sparkX: spark.x,
                        sparkWidth: spark.width,
                        // Clear space between the text and the trend below it
                        sparkGap:
                            spark.top - Math.max(name.bottom, amount.bottom),
                        amountRight: amount.right,
                        overflow: row.scrollWidth - row.clientWidth,
                    };
                }),
            );
            for (const row of layout) {
                expect(row.name).toBeGreaterThanOrEqual(150);
                expect(row.sparkWidth).toBeGreaterThanOrEqual(240);
                expect(row.sparkGap).toBeGreaterThanOrEqual(0);
                expect(row.sparkX).toBeCloseTo(layout[0].sparkX, 0);
                expect(row.amountRight).toBeCloseTo(layout[0].amountRight, 0);
                expect(row.overflow).toBeLessThanOrEqual(0);
            }
            expect(
                await page.evaluate(
                    () =>
                        document.documentElement.scrollWidth -
                        document.documentElement.clientWidth,
                ),
            ).toBeLessThanOrEqual(0);
        });
    });

    test("puts the trend between the name and amount on a wide screen", async ({
        page,
    }) => {
        await page.setViewportSize({ width: 1280, height: 800 });
        await page.goto("/accounts/balances");
        const row = page.getByTestId("account-row").first();
        await expect(row).toBeVisible();
        const [name, spark, amount] = await row.evaluate((el) =>
            Array.from(el.children)
                .slice(1)
                .map((cell) => {
                    const { left, right } = cell.getBoundingClientRect();
                    return { left, right };
                }),
        );
        expect(spark.left).toBeGreaterThanOrEqual(name.right);
        expect(amount.left).toBeGreaterThanOrEqual(spark.right);
    });

    test("reorders with the keyboard and keeps the order", async ({ page }) => {
        await page.goto("/accounts/balances");
        await page.getByRole("button", { name: "Edit", exact: true }).click();
        const before = await cashNames(page);
        expect(before.length).toBeGreaterThan(1);

        const down = page.getByRole("button", {
            name: `Move ${before[0]} down`,
        });
        await down.focus();
        await expect(down).toBeInViewport();
        await page.keyboard.press("Enter");

        const expected = [before[1], before[0], ...before.slice(2)];
        await expect.poll(() => cashNames(page)).toEqual(expected);
        await expect(down).toBeFocused();
        await expect(
            page.getByText(
                `${before[0]} moved to position 2 of ${before.length}`,
            ),
        ).toBeAttached();

        // The save finishes after the screen updates; reload only once stored
        await expect.poll(() => savedCashNames(page)).toEqual(expected);
        await page.reload();
        await page.getByRole("button", { name: "Edit", exact: true }).click();
        await expect.poll(() => cashNames(page)).toEqual(expected);
    });

    test("reorders by dragging the handle", async ({ page }) => {
        await page.goto("/accounts/balances");
        await page.getByRole("button", { name: "Edit", exact: true }).click();
        const before = await cashNames(page);
        const handles = page.getByTestId("account-drag-handle");
        await handles.first().scrollIntoViewIfNeeded();
        const from = (await handles.first().boundingBox())!;
        const to = (await handles.nth(1).boundingBox())!;

        await page.mouse.move(
            from.x + from.width / 2,
            from.y + from.height / 2,
        );
        await page.mouse.down();
        // Drag updates are processed per animation frame, so on a slow runner
        // keep nudging until the rows swap, and only then let go.
        const expected = [before[1], before[0], ...before.slice(2)];
        let nudge = 0;
        await expect
            .poll(async () => {
                nudge = (nudge + 1) % 2;
                await page.mouse.move(
                    from.x + from.width / 2,
                    to.y + to.height + nudge,
                    { steps: 5 },
                );
                return cashNames(page);
            })
            .toEqual(expected);
        await page.mouse.up();

        // The save finishes after the screen updates; reload only once stored
        await expect.poll(() => savedCashNames(page)).toEqual(expected);
        await page.reload();
        await page.getByRole("button", { name: "Edit", exact: true }).click();
        await expect.poll(() => cashNames(page)).toEqual(expected);
    });

    test("tapping a cut-off name shows it in full", async ({
        page,
        isMobile,
    }) => {
        await page.setViewportSize({ width: 320, height: 780 });
        await page.goto("/accounts/balances");
        await expect(page.getByTestId("account-row").first()).toBeVisible();
        // The demo names all fit
        const longName = "Demo Bank Joint Household Savings Account";
        await page.evaluate(async (name) => {
            const { loadInitialData, STORAGE_KEY } = (
                window as unknown as {
                    __bbMockStore: {
                        loadInitialData: () => {
                            accounts: { name: string }[];
                        };
                        STORAGE_KEY: string;
                    };
                }
            ).__bbMockStore;
            const data = loadInitialData();
            data.accounts[0].name = name;
            localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
        }, longName);
        await page.reload();
        const info = page
            .getByRole("button", { name: /^show full name:/i })
            .first();
        if (isMobile) await info.tap();
        else await info.click();

        await expect(page.getByRole("tooltip")).toHaveText(longName);
        await expect(page.getByRole("dialog")).toHaveCount(0);
    });

    test("tapping a row opens Update Balance and header gear switches to Edit Account", async ({
        page,
    }) => {
        await page.setViewportSize({ width: 360, height: 800 });
        await page.goto("/accounts/balances");

        const firstRow = page.getByTestId("account-row").first();
        await firstRow.scrollIntoViewIfNeeded();
        await expect(firstRow).toBeVisible();
        // Tap the sparkline area of the row (not just the balance)
        const box = (await firstRow.boundingBox())!;
        await page.mouse.click(box.x + box.width * 0.6, box.y + box.height / 2);

        const dialog = page.getByRole("dialog");
        await expect(dialog).toBeVisible();
        await expect(
            dialog.getByRole("heading", { name: "Update Account Balance" }),
        ).toBeVisible();

        await dialog.getByRole("button", { name: "Account settings" }).click();
        await expect(
            page.getByRole("heading", { name: "Edit Account" }),
        ).toBeVisible();
    });
});

test.describe("Net worth sheet", () => {
    test.use({ isMobile: true, hasTouch: true });

    test("opens from the header at 360px and Back closes it", async ({
        page,
    }) => {
        await page.setViewportSize({ width: 360, height: 780 });
        await page.goto("/accounts/balances");
        await page
            .getByRole("button", { name: "Net worth history" })
            .click();

        const sheet = page.getByRole("dialog", { name: "Net Worth" });
        await expect(sheet.getByTestId("net-worth-figure")).toBeVisible();
        await expect(sheet.locator(".recharts-area")).toBeVisible();
        await sheet.getByRole("button", { name: "Cash", exact: true }).click();
        await expect(
            sheet.getByTestId("net-worth-breakdown"),
        ).not.toContainText("CPF");
        expect(
            await sheet.evaluate(
                (el) =>
                    Math.max(
                        ...Array.from(el.querySelectorAll("*"), (node) =>
                            node.getBoundingClientRect().right,
                        ),
                    ) - window.innerWidth,
            ),
        ).toBeLessThanOrEqual(0);

        await page.goBack();
        await expect(sheet).toBeHidden();
        await expect(page).toHaveURL(/\/accounts\/balances$/);
    });

    test("Update Balances stacks on the empty chart, Back closes one at a time", async ({
        page,
    }) => {
        await page.setViewportSize({ width: 360, height: 780 });
        await page.goto("/accounts/balances");
        await expect(page.getByTestId("account-row").first()).toBeVisible();
        // No history for any real account, so the chart offers Update
        // Balances. The mock reseeds 18 or fewer snapshots, hence 19 strays.
        await page.evaluate(async () => {
            const { loadInitialData, STORAGE_KEY } = (
                window as unknown as {
                    __bbMockStore: {
                        loadInitialData: () => {
                            accounts: { name: string }[];
                        };
                        STORAGE_KEY: string;
                    };
                }
            ).__bbMockStore;
            const accountSnapshots = Array.from({ length: 19 }, (_, i) => ({
                id: `stray-${i}`,
                account_id: "stray",
                household_id: "stray",
                balance: 0,
                snapshot_date: "2020-01-01",
            }));
            localStorage.setItem(
                STORAGE_KEY,
                JSON.stringify({ ...loadInitialData(), accountSnapshots }),
            );
        });
        await page.reload();

        await page.getByRole("button", { name: "Net worth history" }).click();
        const sheet = page.getByRole("dialog", { name: "Net Worth" });
        await sheet.getByRole("button", { name: "Update Balances" }).click();

        const search = page.getByPlaceholder(/search accounts/i);
        await expect(search).toBeVisible();
        // On top, not behind the sheet
        await search.click();

        await page.goBack();
        await expect(search).toBeHidden();
        await expect(sheet).toBeVisible();
        await page.goBack();
        await expect(sheet).toBeHidden();
        await expect(page).toHaveURL(/\/accounts\/balances$/);
    });
});
