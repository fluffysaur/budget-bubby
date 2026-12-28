import { test, expect, type Page } from "@playwright/test";

const SHOT_DIR = process.env.SHOT_DIR;

async function shot(page: Page, name: string) {
    if (SHOT_DIR) await page.screenshot({ path: `${SHOT_DIR}/${name}.png` });
}

async function openFirstAccount(page: Page) {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto("/accounts/balances");
    const trigger = page
        .getByRole("button", { name: /^Update balance for / })
        .first();
    const label = (await trigger.getAttribute("aria-label")) ?? "";
    await trigger.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    return { dialog, name: label.replace("Update balance for ", "") };
}

test.describe("Snapshot history", () => {
    test.use({ isMobile: true, hasTouch: true });

    test("edits the newest snapshot and moves the live balance", async ({
        page,
    }) => {
        const { dialog } = await openFirstAccount(page);
        await dialog.getByRole("tab", { name: "History" }).click();
        await expect(dialog.getByText("Live")).toBeVisible();
        await shot(page, "history");

        await dialog
            .getByRole("button", { name: /^Edit / })
            .first()
            .click();
        await shot(page, "history-edit");
        const balance = dialog.getByLabel("Snapshot balance", {
            exact: true,
        });
        await balance.fill("12345.67");
        await dialog.getByRole("button", { name: "Save", exact: true }).click();

        await expect(dialog.getByLabel("Snapshot balance", {
            exact: true,
        })).toHaveCount(0);
        await expect(dialog.locator("li").first()).toContainText("12,345.67");

        // The live balance on the Accounts page follows the newest snapshot.
        await dialog
            .getByRole("button", { name: "Close", exact: true })
            .click();
        await expect(dialog).toBeHidden();
        await expect(
            page.getByTestId("account-row").filter({ hasText: "12,345.67" }),
        ).toHaveCount(1);
    });

    test("a past date saves to history only", async ({ page }) => {
        const { dialog } = await openFirstAccount(page);
        await dialog.getByLabel("Snapshot Date").fill("2020-01-15");
        await expect(
            dialog.getByText(/Past date\. Saves to history only/),
        ).toBeVisible();
        await expect(
            dialog.getByRole("button", { name: "Save to History" }),
        ).toBeVisible();
        await shot(page, "update-past-date");
    });
});
