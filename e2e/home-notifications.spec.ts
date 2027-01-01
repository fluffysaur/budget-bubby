import { test, expect, type Page } from "@playwright/test";

// Demo data on this date: captures to sort, one near budget, last month's surplus
const NOW = new Date("2026-10-28T12:00:00+08:00");

const slot = (page: Page) => page.getByTestId("home-notification");
const list = (page: Page) =>
    page.getByRole("dialog", { name: "Notifications" });

async function openBell(page: Page) {
    await page.getByTestId("notification-bell-btn").click();
    await expect(
        list(page).getByRole("heading", { name: "Needs you" }),
    ).toBeVisible();
}

test.describe("Home notifications", () => {
    test("Home shows the first one, and the rest are behind the link and the bell", async ({
        page,
    }) => {
        await page.setViewportSize({ width: 360, height: 800 });
        await page.clock.setFixedTime(NOW);
        await page.goto("/");

        await expect(slot(page)).toContainText("3 to sort");
        const link = slot(page).getByRole("button", {
            name: /^\d+ more notifications$/,
        });
        // Not innerText: WebKit reads it as empty while the slot slides open
        const more = parseInt((await link.textContent()) ?? "", 10);
        const badge = page.getByTestId("notification-badge-count");
        await expect(badge).toHaveText(String(more + 1));

        await link.click();
        await expect(
            list(page).getByTestId(/^notification-(?!center|new)/),
        ).toHaveCount(more + 1);
        // To sort leads the list as well, and can't be dismissed
        const first = list(page)
            .getByTestId(/^notification-(?!center|new)/)
            .first();
        await expect(first).toContainText("3 to sort");
        await expect(
            first.getByRole("button", { name: /^Dismiss/ }),
        ).toHaveCount(0);

        // Seen now, and back closes the list
        await page.goBack();
        await expect(list(page)).toBeHidden();
        await expect(badge).toHaveCount(0);
        expect(
            await page
                .locator("main")
                .evaluate((el) => el.scrollWidth - el.clientWidth),
        ).toBeLessThanOrEqual(0);
    });

    test("a dismissed notification stays away after a reload", async ({
        page,
    }) => {
        await page.clock.setFixedTime(NOW);
        await page.goto("/");
        await expect(slot(page)).toBeVisible();
        await openBell(page);
        const dismiss = list(page).getByRole("button", {
            name: "Dismiss Month-End Surplus",
        });
        await dismiss.click();
        await expect(dismiss).toHaveCount(0);

        await page.reload();
        await expect(slot(page)).toBeVisible();
        await openBell(page);
        await expect(dismiss).toHaveCount(0);
    });

    test("an overdue bill opens its payment from the bell", async ({
        page,
    }) => {
        await page.clock.setFixedTime(new Date("2026-10-25T12:00:00+08:00"));
        await page.goto("/");
        await expect(slot(page)).toBeVisible();
        await openBell(page);
        // A week late, still listed
        await list(page).getByRole("button", { name: /^Pay:/ }).first().click();
        await expect(
            page.getByRole("heading", { name: "Mark Paid" }),
        ).toBeVisible();
    });

    test("an overspend made elsewhere shows up when the app comes back", async ({
        page,
    }) => {
        await page.clock.install({ time: NOW });
        await page.goto("/");
        await expect(slot(page)).toBeVisible({ timeout: 20_000 });

        await page.evaluate(async () => {
            const svc = (
                window as unknown as {
                    __bbMockFinanceService: {
                        getHouseholdOverview: () => Promise<{
                            members: { id: string }[];
                        }>;
                        getCategories: () => Promise<
                            { id: string; name: string }[]
                        >;
                        addExpense: (input: unknown) => Promise<unknown>;
                    };
                }
            ).__bbMockFinanceService;
            const [{ members }, categories] = await Promise.all([
                svc.getHouseholdOverview(),
                svc.getCategories(),
            ]);
            await svc.addExpense({
                payer_id: members[0].id,
                category_id: categories.find((c) => c.name === "Food")!.id,
                date: "2026-10-28",
                amount: 9000,
                item: "Demo Feast",
                is_shared: false,
            });
        });
        await page.clock.fastForward("06:00");
        await page.evaluate(() =>
            document.dispatchEvent(
                new Event("visibilitychange", { bubbles: true }),
            ),
        );
        await openBell(page);
        // Right behind To sort
        await expect(
            list(page)
                .getByTestId(/^notification-(?!center|new)/)
                .nth(1),
        ).toContainText(/Food.*over budget/);
    });
});
