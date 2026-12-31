import { test, expect, type Locator } from "@playwright/test";

/** Height that answers a tap: small buttons are drawn 40px, with 2px more each side. */
const tapHeight = (button: Locator) =>
    button.evaluate((el) => {
        const box = el.getBoundingClientRect();
        const x = box.x + box.width / 2;
        const hits = (y: number) => el.contains(document.elementFromPoint(x, y));
        let top = box.y + box.height / 2;
        let bottom = top;
        while (hits(top - 0.5)) top -= 0.5;
        while (hits(bottom + 0.5)) bottom += 0.5;
        return Math.round(bottom - top);
    });

test.describe("Mobile header layout", () => {
    test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width: 375, height: 812 });
    });

    test("budget: month pill beside the figure, Edit clear below it", async ({
        page,
    }) => {
        await page.goto("/spend/budget");

        const picker = page.getByTestId("spend-month-picker");
        const edit = page
            .getByTestId("budget-hero")
            .getByRole("button", { name: "Edit Budget" });
        await expect(picker).toBeVisible();
        await expect(edit).toBeVisible();

        const pickerBox = (await picker.boundingBox())!;
        const editBox = (await edit.boundingBox())!;
        expect(pickerBox.x).toBeGreaterThan(375 / 2);
        expect(pickerBox.x + pickerBox.width).toBeLessThanOrEqual(375);
        // The pill is drawn 4px inside its 44px tap area
        expect(editBox.y).toBeGreaterThanOrEqual(
            pickerBox.y + pickerBox.height - 4,
        );
        const figureBox = (await page
            .getByTestId("budget-left-amount")
            .boundingBox())!;
        expect(figureBox.x + figureBox.width).toBeLessThanOrEqual(pickerBox.x);
        expect(await tapHeight(edit)).toBeGreaterThanOrEqual(44);
    });

    test("expenses: actions share one row that scrolls sideways", async ({
        page,
    }) => {
        await page.goto("/spend/expenses");

        const filter = page.getByRole("button", { name: /^Filter/ });
        const bulk = page.getByRole("button", { name: "+ Bulk Add" });
        await expect(bulk).toBeVisible();
        // Read together: the page is still settling under the two buttons
        const row = await filter.evaluate((el) => {
            const bulkAdd = el.parentElement!.querySelector(
                '[aria-label="+ Bulk Add"]',
            )!;
            const [a, b] = [el, bulkAdd].map((n) => n.getBoundingClientRect());
            return { offset: Math.abs(a.y - b.y), height: b.height };
        });
        expect(row.offset).toBeLessThanOrEqual(2);
        expect(Math.round(row.height)).toBeGreaterThanOrEqual(44);
        const widths = await page
            .locator("main")
            .evaluate((el) => [el.scrollWidth, el.clientWidth]);
        expect(widths[0]).toBeLessThanOrEqual(widths[1]);
    });

    test("credit cards: month stepper and Add Card share one row", async ({
        page,
    }) => {
        await page.goto("/accounts/cards");

        const actions = page.getByTestId("credit-card-header-actions");
        await expect(actions).toBeVisible();

        const addButton = actions.getByRole("button", {
            name: "Add Credit Card",
        });
        await expect(addButton).toBeVisible();
        await expect(addButton).toHaveText(/Add Card/);

        const stepper = actions
            .getByRole("button", { name: "Previous Month" })
            .locator("..");
        const stepperBox = (await stepper.boundingBox())!;
        const addBox = (await addButton.boundingBox())!;
        const containerBox = (await actions.boundingBox())!;

        // Same row, stepper first, nothing spilling out, 44px to tap
        expect(addBox.x).toBeGreaterThanOrEqual(
            stepperBox.x + stepperBox.width - 1,
        );
        expect(
            Math.abs(
                addBox.y +
                    addBox.height / 2 -
                    (stepperBox.y + stepperBox.height / 2),
            ),
        ).toBeLessThanOrEqual(2);
        expect(addBox.x + addBox.width).toBeLessThanOrEqual(
            containerBox.x + containerBox.width + 1,
        );
        expect(await tapHeight(addButton)).toBeGreaterThanOrEqual(44);
    });
});
