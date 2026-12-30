import { test, expect, type Locator } from "@playwright/test";

/**
 * Slide count once it has stopped changing (data loads in after first paint).
 * Slides on their way out still count, so it must match the counter too.
 */
async function settledSlideCount(region: Locator): Promise<number> {
    let previous = -1;
    await expect
        .poll(
            async () => {
                const current = await region.getByRole("group").count();
                const counter = region.getByTestId("home-alerts-count");
                const total = (await counter.count())
                    ? Number((await counter.innerText()).split("/").pop())
                    : current;
                const stable =
                    current > 0 && current === previous && current === total;
                previous = current;
                return stable;
            },
            { timeout: 20_000, intervals: [300] },
        )
        .toBe(true);
    return previous;
}

// Demo data seeds overdue card bills, so Home shows several alerts.
test.describe("Home alerts carousel", () => {
    for (const width of [375, 390]) {
        test(`slides fit without horizontal page scroll at ${width}px`, async ({
            page,
            isMobile,
        }) => {
            test.skip(!isMobile, "Mobile-only carousel layout");
            await page.setViewportSize({ width, height: 800 });
            await page.goto("/");

            const region = page.getByRole("region", { name: "Alerts" });
            await expect(region).toBeVisible({ timeout: 20_000 });
            await expect(region).toHaveAttribute(
                "aria-roledescription",
                "carousel",
            );

            const slides = region.getByRole("group");
            const count = await settledSlideCount(region);
            expect(count).toBeGreaterThan(1);

            // Same height, inside the viewport, with next card peeking in from the right edge
            const first = await slides.first().boundingBox();
            const second = await slides.nth(1).boundingBox();
            const last = await slides.last().boundingBox();
            expect(first).not.toBeNull();
            expect(second).not.toBeNull();
            expect(last).not.toBeNull();
            expect(first!.x).toBeGreaterThanOrEqual(0);
            expect(first!.x + first!.width).toBeLessThanOrEqual(width);
            expect(second!.x).toBeLessThan(width);
            expect(Math.abs(first!.height - last!.height)).toBeLessThan(1);

            const noHScroll = await page.evaluate(
                () =>
                    document.documentElement.scrollWidth <=
                    document.documentElement.clientWidth,
            );
            expect(noHScroll).toBe(true);
        });
    }

    test("chevrons move between slides and dismiss removes one", async ({
        page,
        isMobile,
    }) => {
        test.skip(!isMobile, "Mobile-only carousel interaction");
        await page.setViewportSize({ width: 390, height: 800 });
        await page.goto("/");

        const region = page.getByRole("region", { name: "Alerts" });
        await expect(region).toBeVisible({ timeout: 20_000 });
        const count = await settledSlideCount(region);
        await expect(page.getByTestId("home-alerts-count")).toHaveText(
            `1/${count}`,
        );

        await region.getByRole("button", { name: "Next alert" }).click();
        await expect(page.getByTestId("home-alerts-count")).toHaveText(
            `2/${count}`,
        );

        await region
            .getByRole("group")
            .nth(1)
            .getByRole("button", { name: "Dismiss" })
            .click();
        await expect(region.getByRole("group")).toHaveCount(count - 1);

        // Stays dismissed after a reload
        await page.reload();
        await expect(page.getByRole("region", { name: "Alerts" })).toBeVisible({
            timeout: 20_000,
        });
        await expect(
            page.getByRole("region", { name: "Alerts" }).getByRole("group"),
        ).toHaveCount(count - 1);
    });
    test("desktop shows two slides inside the column", async ({
        page,
        isMobile,
    }) => {
        test.skip(isMobile, "Desktop-only carousel layout");
        await page.setViewportSize({ width: 1280, height: 800 });
        await page.goto("/");

        const region = page.getByRole("region", { name: "Alerts" });
        await expect(region).toBeVisible({ timeout: 20_000 });
        const count = await settledSlideCount(region);
        test.skip(count < 2, "needs two or more demo alerts");

        const slides = region.getByRole("group");
        const heading = await region
            .getByRole("heading", { name: "Alerts" })
            .boundingBox();
        const first = await slides.nth(0).boundingBox();
        const second = await slides.nth(1).boundingBox();
        expect(first && second && heading).toBeTruthy();
        // Both sit in one row, flush with the column's left edge
        expect(Math.abs(first!.y - second!.y)).toBeLessThan(2);
        expect(second!.x).toBeLessThan(first!.x + first!.width + 24);
        expect(Math.abs(first!.x - heading!.x)).toBeLessThan(16);

        const counter = page.getByTestId("home-alerts-count");
        if (count === 2) {
            await expect(counter).toHaveCount(0);
        } else {
            await expect(counter).toHaveText(`1-2/${count}`);
        }
    });

    test("goes back to the first alert on return, with a new cap alert in front", async ({
        page,
        isMobile,
    }) => {
        test.skip(!isMobile, "Mobile-only carousel interaction");
        await page.setViewportSize({ width: 390, height: 800 });
        await page.clock.install({
            time: new Date("2026-10-28T12:00:00+08:00"),
        });
        await page.goto("/");
        await page
            .getByRole("button", { name: "Select Financial Perspective" })
            .click();
        await page.getByRole("option", { name: /Alex/i }).click();
        const region = page.getByRole("region", { name: "Alerts" });
        await expect(region).toBeVisible({ timeout: 20_000 });
        const count = await settledSlideCount(region);
        expect(count).toBeGreaterThan(1);
        const before = await region
            .getByRole("group")
            .first()
            .getAttribute("data-testid");

        await region.getByRole("button", { name: "Next alert" }).click();
        const counter = page.getByTestId("home-alerts-count");
        await expect(counter).toHaveText(`2/${count}`);

        // A big spend lands while the app is away, then it returns once the
        // month's spends are stale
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
        await expect(counter).toHaveText(`1/${count + 1}`);
        const front = region.getByRole("group").first();
        await expect(front).toHaveAttribute("data-testid", /^home-alert-cap:/);
        expect(await front.getAttribute("data-testid")).not.toBe(before);
        await expect(front).toBeInViewport({ ratio: 1 });
    });

    test("goes back to the first alert on return, with a new cap alert in front in the Combined view", async ({
        page,
        isMobile,
    }) => {
        test.skip(!isMobile, "Mobile-only carousel interaction");
        await page.setViewportSize({ width: 390, height: 800 });
        await page.clock.install({
            time: new Date("2026-10-28T12:00:00+08:00"),
        });
        await page.goto("/");
        const region = page.getByRole("region", { name: "Alerts" });
        await expect(region).toBeVisible({ timeout: 20_000 });
        const count = await settledSlideCount(region);
        expect(count).toBeGreaterThan(1);
        const before = await region
            .getByRole("group")
            .first()
            .getAttribute("data-testid");

        await region.getByRole("button", { name: "Next alert" }).click();
        const counter = page.getByTestId("home-alerts-count");
        await expect(counter).toHaveText(`2/${count}`);

        // A big spend lands while the app is away, then it returns once the
        // month's spends are stale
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
        await expect(counter).toHaveText(`1/${count + 1}`);
        const front = region.getByRole("group").first();
        await expect(front).toHaveAttribute("data-testid", /^home-alert-cap:/);
        expect(await front.getAttribute("data-testid")).not.toBe(before);
        await expect(front).toBeInViewport({ ratio: 1 });
    });
});
