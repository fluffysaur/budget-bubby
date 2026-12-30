import { test, expect, type Page } from "@playwright/test";
import { pickOption } from "./helpers/select";

// Mock data mode (see playwright.config.ts).
// A S$10,000.00 bonus at 20% CPF leaves S$8,000.00 net; Goals 40% = S$3,200.00.

/** Opens the current year's sheet of bonus rows. */
async function openYear(page: Page) {
    const year = String(new Date().getFullYear());
    await page.getByRole("button", { name: new RegExp(`^${year}`) }).click();
    const sheet = page.getByRole("dialog", { name: year });
    await expect(sheet).toBeVisible();
    return sheet;
}

/** The bonus form dialog, which is named only by its heading. */
const formDialog = (page: Page, name: string) =>
    page
        .getByRole("dialog")
        .filter({ has: page.getByRole("heading", { level: 2, name }) });

async function logSamBonus(page: Page) {
    await page.goto("/plan/bonus");
    await expect(page.getByText("No Bonuses")).toBeVisible();

    await page.getByRole("button", { name: "Log Bonus" }).first().click();
    const modal = page.getByRole("dialog");
    await expect(
        modal.getByRole("heading", { level: 2, name: "Log Bonus" }),
    ).toBeVisible();

    await pickOption(modal, "Recipient", "Sam");
    await modal.getByRole("button", { name: "Performance" }).click();
    await modal.getByLabel("Gross", { exact: true }).fill("10000");
    await expect(modal.getByLabel("CPF", { exact: true })).toHaveValue(
        "2,000.00",
    );
    await modal.getByRole("button", { name: "Next" }).click();

    await expect(modal.getByTestId("bonus-split-goals")).toContainText(
        "3,200.00",
    );

    const submit = modal.getByRole("button", { name: "Log Bonus" });
    await submit.scrollIntoViewIfNeeded();
    await submit.click();
    await expect(page.getByTestId("bonus-celebration")).toBeVisible();
    await expect(modal).not.toBeVisible();
}

test.describe("Bonus Log", () => {
    test("logs, shows outside caps, edits and deletes", async ({ page }) => {
        await logSamBonus(page);

        // Year-to-date net includes the bonus; its row is in the year sheet
        await expect(page.getByTestId("bonus-hero")).toContainText(
            "S$8,000.00",
        );
        const sheet = await openYear(page);
        await expect(sheet.getByTestId("bonus-row")).toHaveCount(1);
        await expect(sheet.getByTestId("bonus-row")).toContainText("Sam");

        // Budget: Income Flow shows the bonus outside caps
        await page.goto("/spend/budget");
        await page.getByRole("button", { name: "Income Flow" }).click();
        const strip = page.getByTestId("waterfall-bonus-strip");
        await expect(strip).toBeVisible();
        await expect(strip).toContainText("Outside caps");
        await expect(strip).toContainText("S$8,000.00");

        // Edit: change gross, save
        await page.goto("/plan/bonus");
        const year = await openYear(page);
        await year.getByRole("button", { name: "Edit bonus" }).click();
        const modal = formDialog(page, "Edit Bonus");
        await expect(
            modal.getByRole("heading", { level: 2, name: "Edit Bonus" }),
        ).toBeVisible();
        await modal.getByLabel("Gross", { exact: true }).fill("5000");
        await modal.getByRole("button", { name: "Next" }).click();
        await modal.getByRole("button", { name: "Save" }).click();
        await expect(modal).not.toBeVisible();

        // The year sheet stays open and follows the save
        await expect(year.getByTestId("bonus-row")).toContainText("5,000.00");

        // Delete: confirm,
        await year.getByRole("button", { name: "Delete bonus" }).click();
        const confirm = page.getByRole("dialog", { name: "Delete Bonus?" });
        await expect(confirm).toContainText("Delete Bonus?");
        await expect(confirm).not.toContainText("from goals.");
        await confirm.getByRole("button", { name: "Delete" }).click();
        await expect(page.getByText("No Bonuses")).toBeVisible();
    });

    test("has no horizontal scroll on mobile and the modal footer is reachable", async ({
        page,
        isMobile,
    }) => {
        if (!isMobile) {
            await page.setViewportSize({ width: 390, height: 844 });
        }
        await logSamBonus(page);

        const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect(overflow).toBeLessThanOrEqual(1);

        const year = await openYear(page);
        await year.getByRole("button", { name: "Edit bonus" }).click();
        const modal = formDialog(page, "Edit Bonus");
        await modal.getByRole("button", { name: "Next" }).click();
        const save = modal.getByRole("button", { name: "Save" });
        await save.scrollIntoViewIfNeeded();
        await expect(save).toBeInViewport();
    });
});
