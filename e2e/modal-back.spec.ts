import { test, expect, type Page } from "@playwright/test";

/** Phone/browser back with a dialog open closes the dialog, not the page. */

const BALANCES_URL = /\/accounts\/balances$/;

const title = (page: Page, name: string) =>
    page.getByRole("heading", { level: 1, name, exact: true });
const dialogTitled = (page: Page, heading: string) =>
    page
        .getByRole("dialog")
        .filter({ has: page.getByRole("heading", { name: heading }) });

const historyModalId = (page: Page) =>
    page.evaluate(
        () =>
            (window.history.state?.__bubbyModalId as string | undefined) ??
            null,
    );

/** Waits until the current history entry is (or no longer is) a dialog's. */
async function expectModalEntry(page: Page, present: boolean) {
    await expect.poll(async () => !!(await historyModalId(page))).toBe(present);
}

async function back(page: Page) {
    await page.evaluate(
        () =>
            new Promise<void>((resolve) => {
                window.addEventListener("popstate", () => resolve(), {
                    once: true,
                });
                window.history.back();
            }),
    );
}

/** What back does on a page with no dialog open: phones go up to the menu. */
async function expectLeftAccounts(page: Page, isMobile: boolean) {
    if (isMobile) {
        await expect(page).toHaveURL(/\/accounts$/);
        await expect(page.getByTestId("section-menu")).toBeVisible();
    } else {
        await expect(title(page, "Home")).toBeVisible();
    }
}

async function openAddAccount(page: Page) {
    await page.goto("/accounts/balances");
    await page
        .getByRole("button", { name: "Add Account", exact: true })
        .first()
        .click();
    const dialog = dialogTitled(page, "Add New Account");
    await expect(dialog).toBeVisible();
    await expectModalEntry(page, true);
    return dialog;
}

/** Update balance dialog, with the delete-snapshot confirm stacked on it. */
async function openStackedDialogs(page: Page) {
    await page.goto("/accounts/balances");
    await page
        .getByRole("button", { name: /^Update balance for / })
        .first()
        .click();
    const parent = dialogTitled(page, "Update Account Balance");
    await parent.getByRole("tab", { name: "History" }).click();
    await parent
        .getByRole("button", { name: /^Edit \d/ })
        .first()
        .click();
    await expectModalEntry(page, true);
    const parentEntry = await historyModalId(page);
    await parent.getByRole("button", { name: "Delete" }).click();
    const child = dialogTitled(page, "Delete Snapshot?");
    await expect(child).toBeVisible();
    await expect.poll(() => historyModalId(page)).not.toBe(parentEntry);
    return { parent, child };
}

async function openAddExpense(page: Page, isMobile: boolean) {
    if (isMobile) {
        await page
            .getByRole("navigation", { name: "Mobile Navigation" })
            .getByRole("button", { name: "Add" })
            .click();
    } else {
        await page
            .getByRole("banner")
            .getByRole("button", { name: "Add Expense" })
            .click();
    }
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expectModalEntry(page, true);
    return dialog;
}

test.describe("Back with a dialog open", () => {
    test("closes the dialog and keeps the page, then leaves it", async ({
        page,
        isMobile,
    }) => {
        const dialog = await openAddAccount(page);

        await back(page);
        await expect(dialog).toBeHidden();
        await expect(page).toHaveURL(BALANCES_URL);

        await back(page);
        await expectLeftAccounts(page, isMobile);
    });

    test("asks before discarding input and keeps the page", async ({
        page,
        isMobile,
    }) => {
        const dialog = await openAddAccount(page);
        const name = dialog.getByLabel("Account Name *");
        await name.fill("Rainy day");
        const prompt = page.getByText("Discard unsaved changes?");

        await back(page);
        await expect(prompt).toBeVisible();
        await expect(page).toHaveURL(BALANCES_URL);
        await expect(name).toHaveValue("Rainy day");

        await back(page);
        await expect(prompt).toBeHidden();
        await expect(page).toHaveURL(BALANCES_URL);
        await expect(name).toHaveValue("Rainy day");

        await back(page);
        await page.getByRole("button", { name: "Discard" }).click();
        await expect(dialog).toBeHidden();
        await expectModalEntry(page, false);
        await expect(page).toHaveURL(BALANCES_URL);

        await back(page);
        await expectLeftAccounts(page, isMobile);
    });

    test("closes stacked dialogs one at a time", async ({ page, isMobile }) => {
        const { parent, child } = await openStackedDialogs(page);

        await back(page);
        await expect(child).toBeHidden();
        await expect(parent).toBeVisible();
        await expect(page).toHaveURL(BALANCES_URL);

        await back(page);
        await expect(parent).toBeHidden();
        await expect(page).toHaveURL(BALANCES_URL);

        await back(page);
        await expectLeftAccounts(page, isMobile);
    });

    for (const how of ["close button", "Escape"]) {
        test(`closing with the ${how} stays, and back still works`, async ({
            page,
            isMobile,
        }) => {
            const dialog = await openAddAccount(page);
            if (how === "Escape") {
                await page.keyboard.press("Escape");
            } else {
                await dialog.getByRole("button", { name: "Close" }).click();
            }
            await expect(dialog).toBeHidden();
            await expectModalEntry(page, false);
            await expect(page).toHaveURL(BALANCES_URL);

            await back(page);
            await expectLeftAccounts(page, isMobile);
        });

        test(`closing a stacked dialog with the ${how} keeps the one below`, async ({
            page,
            isMobile,
        }) => {
            const { parent, child } = await openStackedDialogs(page);
            const childEntry = await historyModalId(page);
            if (how === "Escape") {
                await page.keyboard.press("Escape");
            } else {
                await child.getByRole("button", { name: "Close" }).click();
            }
            await expect(child).toBeHidden();
            await expect.poll(() => historyModalId(page)).not.toBe(childEntry);
            await expect(parent).toBeVisible();
            await expect(page).toHaveURL(BALANCES_URL);

            await back(page);
            await expect(parent).toBeHidden();
            await expect(page).toHaveURL(BALANCES_URL);

            await back(page);
            await expectLeftAccounts(page, isMobile);
        });
    }

    test("stays on Home", async ({ page, isMobile }) => {
        await page.goto("/");
        const dialog = await openAddExpense(page, isMobile);

        await back(page);
        await expect(dialog).toBeHidden();
        await expect(title(page, "Home")).toBeVisible();

        await back(page);
        await expect(title(page, "Home")).toBeVisible();
    });

    test("stays on a page opened from a section menu", async ({
        page,
        isMobile,
    }) => {
        await page.goto("/spend/budget");
        const dialog = await openAddExpense(page, isMobile);

        await back(page);
        await expect(dialog).toBeHidden();
        await expect(page).toHaveURL(/\/spend\/budget$/);

        await back(page);
        if (isMobile) {
            await expect(page).toHaveURL(/\/spend$/);
            await expect(page.getByTestId("section-menu")).toBeVisible();
        } else {
            await expect(title(page, "Home")).toBeVisible();
        }
    });
});
