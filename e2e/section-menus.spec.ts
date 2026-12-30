import { test, expect, type Page } from "@playwright/test";

/** Phone menus for Spend, Accounts and Plan; desktop keeps the tabs. */

const SECTIONS = [
    { tab: "Spend", path: "/spend", rows: ["Expenses", "Budget"] },
    {
        tab: "Accounts",
        path: "/accounts",
        rows: ["Balances", "Credit Cards", "Miles"],
    },
    {
        tab: "Plan",
        path: "/plan",
        rows: ["Goals", "Piggy", "Recurring", "Bonus"],
    },
];

const menu = (page: Page) => page.getByTestId("section-menu");
const row = (page: Page, name: string) =>
    menu(page).getByRole("link", { name: new RegExp(`^${name}`) });
const title = (page: Page, name: string) =>
    page.getByRole("heading", { level: 1, name, exact: true });
const bottomTab = (page: Page, name: string) =>
    page
        .getByRole("navigation", { name: "Mobile Navigation" })
        .getByRole("button", { name: new RegExp(`^${name}`) });

test.describe("Section menus on phones", () => {
    test.beforeEach(async ({ page, isMobile }) => {
        test.skip(!isMobile, "Phone-only section menu tests");
        await page.setViewportSize({ width: 360, height: 800 });
    });

    for (const { tab, path, rows } of SECTIONS) {
        test(`${tab}: every row fits, opens its page and comes back`, async ({
            page,
        }) => {
            await page.goto("/");
            await bottomTab(page, tab).click();
            await expect(menu(page)).toBeVisible();
            await expect(menu(page).getByRole("link")).toHaveCount(rows.length);

            for (const name of rows) {
                const box = (await row(page, name).boundingBox())!;
                expect(box.height).toBeGreaterThanOrEqual(44);
                expect(box.x + box.width).toBeLessThanOrEqual(360);

                await row(page, name).click();
                await expect(title(page, name)).toBeVisible();
                await expect(menu(page)).toBeHidden();
                const back = page.getByRole("button", {
                    name: `Back to ${tab}`,
                });
                const backBox = (await back.boundingBox())!;
                expect(Math.round(backBox.width)).toBeGreaterThanOrEqual(44);
                expect(Math.round(backBox.height)).toBeGreaterThanOrEqual(44);
                await back.click();
                await expect(menu(page)).toBeVisible();
                await expect(page).toHaveURL(new RegExp(`${path}$`));
            }
        });
    }

    test("phone back goes page, menu, Home", async ({ page }) => {
        await page.goto("/");
        await bottomTab(page, "Accounts").click();
        await row(page, "Miles").click();
        await expect(title(page, "Miles")).toBeVisible();

        await page.goBack();
        await expect(menu(page)).toBeVisible();
        await page.goBack();
        await expect(title(page, "Home")).toBeVisible();
        await page.goBack();
        await expect(title(page, "Home")).toBeVisible();
    });

    test("phone back works after switching pages and sections", async ({
        page,
    }) => {
        await page.goto("/");
        await bottomTab(page, "Spend").click();
        await row(page, "Budget").click();
        await expect(title(page, "Budget")).toBeVisible();
        await page.goBack();
        await row(page, "Expenses").click();
        await expect(title(page, "Expenses")).toBeVisible();
        await bottomTab(page, "Plan").click();
        await row(page, "Recurring").click();
        await expect(title(page, "Recurring")).toBeVisible();

        await page.goBack();
        await expect(title(page, "Plan")).toBeVisible();
        await page.goBack();
        await expect(title(page, "Home")).toBeVisible();
    });

    test("direct links skip the menu, then back opens it", async ({ page }) => {
        await page.goto("/plan/goals");
        await expect(title(page, "Goals")).toBeVisible();
        await page.goBack();
        await expect(menu(page)).toBeVisible();
        await expect(title(page, "Plan")).toBeVisible();
    });

    test("tapping the open tab again returns to its menu", async ({ page }) => {
        await page.goto("/spend/budget");
        await expect(title(page, "Budget")).toBeVisible();
        await bottomTab(page, "Spend").click();
        await expect(menu(page)).toBeVisible();
        await expect(page.getByTestId("sort-alert")).toHaveCount(0);
    });

    test("figures match the pages they open", async ({ page }) => {
        const figure = async (name: string) => {
            const rowFigure = row(page, name).getByTestId("row-figure");
            await expect(rowFigure).toContainText(/\d/);
            const text = await rowFigure.innerText();
            return text.match(/-?S\$[\d,.]+|[\d,]+/)![0];
        };
        const main = page.locator("main");
        const checks: [string, string, string, (f: string) => string][] = [
            ["Spend", "Expenses", "Expenses", (f) => `${f} spent`],
            ["Accounts", "Balances", "Balances", (f) => f],
            ["Accounts", "Credit Cards", "Credit Cards", (f) => f],
            ["Accounts", "Miles", "Miles", (f) => f],
            ["Plan", "Recurring", "Recurring", (f) => f],
        ];
        // Dates when the demo data has spends, and unpaid card statements
        const pin = (day: string) =>
            page.clock.setFixedTime(new Date(`${day}T12:00:00+08:00`));
        for (const [tab, name, heading, expected] of checks) {
            await pin(tab === "Accounts" ? "2026-11-20" : "2026-10-28");
            await page.goto(`/${tab.toLowerCase()}`);
            const value = await figure(name);
            expect(value).not.toBe("S$0.00");
            await row(page, name).click();
            await expect(title(page, heading)).toBeVisible();
            await expect(main).toContainText(expected(value));
        }

        await pin("2026-10-28");
        await page.goto("/spend");
        const menuLeft = page.getByTestId("spend-left");
        await expect(menuLeft).toContainText(/S\$[1-9]/);
        const left = (await menuLeft.innerText()).match(/S\$[\d,.]+/)![0];
        // What's left is the same number on the menu, Budget and Expenses
        await page.goto("/spend/budget");
        await expect(page.getByTestId("budget-left-amount")).toHaveText(left);
        await page.goto("/spend/expenses");
        await page.getByRole("button", { name: "Trends" }).click();
        await expect(
            page.getByRole("dialog", { name: "Trends" }),
        ).toContainText(left);
    });
});

test("desktop keeps the tabs, with a URL per Accounts tab", async ({
    page,
    isMobile,
}) => {
    test.skip(isMobile, "Desktop-only tab tests");
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/accounts");
    await expect(menu(page)).toBeHidden();
    await page.getByRole("tab", { name: "Credit Cards" }).click();
    await expect(page).toHaveURL(/\/accounts\/cards$/);
    await page.reload();
    await expect(
        page.getByRole("tab", { name: "Credit Cards" }),
    ).toHaveAttribute("aria-selected", "true");
});

test("old links redirect and keep their other params", async ({ page }) => {
    const moved: [string, RegExp][] = [
        ["/budget", /\/spend\/budget$/],
        ["/piggy", /\/plan\/piggy$/],
        ["/recurring", /\/plan\/recurring$/],
        ["/loans", /\/plan$/],
        ["/accounts?tab=miles", /\/accounts\/miles$/],
        ["/plan?tab=goals&goalId=nope", /\/plan\/goals(\?goalId=nope)?$/],
    ];
    for (const [from, to] of moved) {
        await page.goto(from);
        await expect(page).toHaveURL(to);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    }

    // The capture shortcut's prefilled Add Expense
    await page.goto("/expenses?action=new&amount=12.50&merchant=Grab");
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(
        page.getByRole("dialog").locator("input[value='Grab']"),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/spend\/expenses$/);
});

test("phone back from an old link opens the menu, then Home", async ({
    page,
    isMobile,
}) => {
    test.skip(!isMobile, "Phone-only section menu tests");
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/goals");
    await expect(page).toHaveURL(/\/plan\/goals$/);
    await expect(title(page, "Goals")).toBeVisible();
    await page.goBack();
    await expect(menu(page)).toBeVisible();
    await page.goBack();
    await expect(title(page, "Home")).toBeVisible();
});

test("desktop keeps filters and scroll between Expenses and Budget", async ({
    page,
    isMobile,
}) => {
    test.skip(isMobile, "Desktop-only tab tests");
    await page.setViewportSize({ width: 1280, height: 800 });
    // A month with enough demo spends to scroll
    await page.clock.setFixedTime(new Date("2026-10-28T12:00:00+08:00"));
    await page.goto("/spend");
    const filter = page.getByRole("button", { name: /^Filter/ });
    await filter.click();
    const sheet = page.getByRole("dialog", { name: "Filter" });
    await sheet.getByPlaceholder(/Search merchant/i).fill("a");
    await sheet.getByRole("button", { name: "Done" }).click();
    await expect(sheet).toBeHidden();
    await expect(filter).toHaveAccessibleName("Filter, 1 on");
    const main = page.locator("main");
    // Real mouse clicks, as Playwright's click() may scroll the page itself
    const switchTo = async (name: string, url: RegExp) => {
        const tab = page.getByRole("tab", { name });
        const box = (await tab.boundingBox())!;
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        await expect(page).toHaveURL(url);
    };
    // Until the list has loaded, the page is too short to scroll. While it
    // settles, the browser also shifts scrollTop to keep the content in place,
    // so wait until 60 has held since the last check.
    await expect
        .poll(
            () =>
                main.evaluate((el) => {
                    const held = el.scrollTop;
                    el.scrollTop = 60;
                    return held;
                }),
            { intervals: [500] },
        )
        .toBe(60);
    await switchTo("Budget", /\/spend\/budget$/);
    await switchTo("Expenses", /\/spend\/expenses$/);
    await expect(filter).toHaveAccessibleName("Filter, 1 on");
    expect(await main.evaluate((el) => el.scrollTop)).toBe(60);
});

test("desktop switches back on a quick second tab click", async ({
    page,
    isMobile,
}) => {
    test.skip(isMobile, "Desktop-only tab tests");
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/spend");
    const centre = async (name: string) => {
        const box = (await page.getByRole("tab", { name }).boundingBox())!;
        return [box.x + box.width / 2, box.y + box.height / 2] as const;
    };
    const expenses = await centre("Expenses");
    const budget = await centre("Budget");
    // Held briefly like a real click: the pressed tab then sits under the
    // highlight, which is still sliding off it after a switch
    const press = { delay: 50 };
    for (let round = 0; round < 5; round++) {
        await page.mouse.click(...budget, press);
        await expect(page).toHaveURL(/\/spend\/budget$/);
        await page.mouse.click(...expenses, press);
        await expect(page).toHaveURL(/\/spend\/expenses$/);
        // Let the highlight settle before the next round
        await page.waitForTimeout(600);
    }
});
