import { test, expect, type Locator } from "@playwright/test";

/**
 * On mobile, the month picker takes a full row and the header action button
 * sits below it at full width with its label visible.
 */
async function expectStackedBelow(
    top: Locator,
    bottom: Locator,
    container: Locator,
) {
    const topBox = await top.boundingBox();
    const bottomBox = await bottom.boundingBox();
    const containerBox = await container.boundingBox();
    expect(topBox).not.toBeNull();
    expect(bottomBox).not.toBeNull();
    expect(containerBox).not.toBeNull();

    // Button starts below the picker
    expect(bottomBox!.y).toBeGreaterThanOrEqual(topBox!.y + topBox!.height - 1);
    // Both span the full row width
    expect(topBox!.width).toBeGreaterThanOrEqual(containerBox!.width - 2);
    expect(bottomBox!.width).toBeGreaterThanOrEqual(containerBox!.width - 2);
}

test.describe("Mobile header layout", () => {
    test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width: 375, height: 812 });
    });

    test("spend: month picker full width with Edit Budget below", async ({
        page,
    }) => {
        await page.goto("/spend/budget");

        const picker = page.getByTestId("spend-month-picker");
        const actions = page.getByTestId("spend-tab-actions");
        await expect(picker).toBeVisible();

        const editButton = actions.getByRole("button", { name: "Edit Budget" });
        await expect(editButton).toBeVisible();
        await expect(editButton).toHaveText(/Edit Budget/);

        await expectStackedBelow(picker, editButton, actions);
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

        // Same row, stepper first, nothing spilling out, 44px button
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
        expect(addBox.height).toBeGreaterThanOrEqual(44);
    });
});
