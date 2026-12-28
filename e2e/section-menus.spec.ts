import { test, expect, type Page } from "@playwright/test";

/** Phone menus for Spend, Accounts and Plan; desktop keeps the tabs. */

const SECTIONS = [
    { tab: "Spend", path: "/spend", rows: ["Expenses", "Budget"] },
    {
        tab: "Accounts",
        path: "/accounts",
        rows: ["Accounts", "Credit Cards", "Miles"],
    },
    {
        tab: "Plan",
        path: "/plan",
        rows: ["Goals", "Piggy", "Recurring", "Bonus", "Loans"],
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
    test.beforeEach(async ({ page }) => {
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

                if (name === "Loans") {
                    // Not built yet: shown, but opens nothing
                    await expect(row(page, name)).toBeDisabled();
                    await row(page, name).click({ force: true });
                    await expect(page).toHaveURL(new RegExp(`${path}$`));
                    continue;
                }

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
        await page.goto("/goals");
        await expect(title(page, "Goals")).toBeVisible();
        await page.goBack();
        await expect(menu(page)).toBeVisible();
        await expect(title(page, "Plan")).toBeVisible();
    });

    test("tapping the open tab again returns to its menu", async ({ page }) => {
        await page.goto("/spend?tab=budget");
        await expect(title(page, "Budget")).toBeVisible();
        await bottomTab(page, "Spend").click();
        await expect(menu(page)).toBeVisible();
        await expect(page.getByTestId("sort-alert")).toBeVisible();
    });

    test("figures match the pages they open", async ({ page }) => {
        const figure = async (name: string) => {
            await expect(row(page, name)).toContainText(/\d/);
            const text = await row(page, name).innerText();
            return text.match(/-?S\$[\d,.]+|[\d,]+/)![0];
        };
        const main = page.locator("main");
        const checks: [string, string, string, (f: string) => string][] = [
            ["Spend", "Expenses", "Expenses", (f) => `${f} spent`],
            ["Accounts", "Accounts", "Accounts", (f) => f],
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
        const left = await figure("Budget");
        await page.goto("/expenses");
        // Spendable on Expenses is the same number as Budget's amount left
        await expect(main).toContainText(left);
    });
});

test("desktop keeps the tabs, with a URL per Accounts tab", async ({
    page,
}) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/accounts");
    await expect(menu(page)).toBeHidden();
    await page.getByRole("tab", { name: "Credit Cards" }).click();
    await expect(page).toHaveURL(/\/accounts\?tab=credit_cards$/);
    await page.reload();
    await expect(
        page.getByRole("tab", { name: "Credit Cards" }),
    ).toHaveAttribute("aria-selected", "true");
});
