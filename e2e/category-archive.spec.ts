import { expect, test, type Page } from "@playwright/test";
import { pickOption } from "./helpers/select";

/** Archiving a category keeps past months and can be undone (#513). */

const LIFESTYLE = "cat-00000000-0102";

const budgetRow = (page: Page, name: string) =>
    page
        .locator("[data-testid^='budget-row-']")
        .filter({ has: page.getByRole("button", { name, exact: true }) });

const editor = (page: Page) => page.getByTestId("allocation-list");

async function openEditor(page: Page) {
    await page
        .getByRole("button", { name: /Edit Budget/ })
        .first()
        .click();
    await expect(editor(page)).toBeVisible();
}

async function openMenu(page: Page, name: string) {
    const row = editor(page)
        .locator("[data-testid^='alloc-row-']")
        .filter({ hasText: name });
    await row.locator("[data-testid^='alloc-open-']").click();
    await row.getByRole("button", { name: "Category actions" }).click();
}

const closeEditor = async (page: Page) => {
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(editor(page)).toBeHidden();
};

test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(new Date("2026-10-28T12:00:00+08:00"));
});

test("archives a category, keeps the past month and restores it at 0%", async ({
    page,
    isMobile,
}) => {
    await page.goto("/spend/budget");
    await expect(budgetRow(page, "Lifestyle")).toBeVisible();

    await page.getByRole("button", { name: "Previous month" }).first().click();
    await expect(budgetRow(page, "Lifestyle")).toBeVisible();
    const pastRow = await budgetRow(page, "Lifestyle").innerText();
    await page.getByRole("button", { name: "Next month" }).first().click();

    await openEditor(page);
    await openMenu(page, "Lifestyle");
    await page.getByRole("menuitem", { name: "Archive" }).click();

    const sheet = page.getByTestId("archive-category-sheet");
    const confirm = sheet.getByRole("button", {
        name: "Archive",
        exact: true,
    });
    await expect(sheet.getByTestId("archive-changes")).toContainText("Buffer");
    await expect(sheet).toContainText(/Move \d+ recurring items? to/);
    await expect(sheet).toContainText("Sam keeps using it.");
    await expect(confirm).toBeDisabled();
    await pickOption(sheet, "New category", "Food");
    await confirm.click();
    await expect(sheet).toBeHidden();

    await expect(page.getByTestId(`alloc-row-${LIFESTYLE}`)).toHaveCount(0);
    await expect(
        page.getByRole("button", { name: /^Archived\s*1$/ }),
    ).toBeVisible();
    await closeEditor(page);

    // Gone from the pickers
    await page.goto("/spend/expenses");
    if (isMobile) {
        await page
            .getByRole("navigation", { name: "Mobile Navigation" })
            .getByRole("button", { name: "Add" })
            .click();
    } else {
        await page
            .getByRole("button", { name: /Add Expense/i })
            .first()
            .click();
    }
    const picker = page.getByRole("dialog").getByLabel("Category Selection");
    await expect(picker.getByRole("button", { name: /Food/ })).toBeVisible();
    await expect(picker.getByRole("button", { name: /Lifestyle/ })).toHaveCount(
        0,
    );

    await page.goto("/spend/budget");
    await page.getByRole("button", { name: "Previous month" }).first().click();
    await expect
        .poll(() => budgetRow(page, "Lifestyle").innerText())
        .toBe(pastRow);
    await page.getByRole("button", { name: "Next month" }).first().click();

    await openEditor(page);
    await page.getByRole("button", { name: /^Archived\s*1$/ }).click();
    await page.getByRole("button", { name: "Restore Lifestyle" }).click();
    await expect(page.getByTestId(`alloc-row-${LIFESTYLE}`)).toContainText(
        "0%",
    );
    await expect(page.getByTestId("archived-categories")).toHaveCount(0);
});

test("a category nobody used offers Delete", async ({ page }) => {
    await page.goto("/spend/budget");
    await openEditor(page);
    await page.getByRole("button", { name: "Add category" }).click();
    await page.getByLabel("Category Name").fill("Pottery Supplies");
    await page.getByRole("button", { name: "Create Category" }).click();

    await openMenu(page, "Pottery Supplies");
    await expect(page.getByRole("menuitem", { name: "Delete" })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Archive" })).toHaveCount(
        0,
    );
});
