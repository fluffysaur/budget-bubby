import { test, expect, type Page } from "@playwright/test";

/** The net worth figure and the line of its past months. */
async function netWorth(page: Page) {
    const header = page.getByTestId("net-worth-header");
    await expect(header.locator("svg path").first()).toBeVisible();
    return {
        text: await header.innerText(),
        history: await header
            .locator("svg path")
            .evaluateAll((paths) => paths.map((p) => p.getAttribute("d"))),
    };
}

async function openEditAccount(page: Page, name: string) {
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await page
        .getByRole("button", { name: `Edit ${name}`, exact: true })
        .click();
}

test.describe("Closing accounts and cards", () => {
    test("closes an account, keeping past net worth, then reopens it", async ({
        page,
    }) => {
        await page.goto("/accounts/balances");
        const trigger = page
            .getByRole("button", { name: /^Update balance for / })
            .first();
        const name = (await trigger.getAttribute("aria-label"))!.replace(
            "Update balance for ",
            "",
        );
        const before = await netWorth(page);

        await openEditAccount(page, name);
        await page.getByRole("button", { name: "Close Account" }).click();
        const sheet = page.getByRole("dialog", { name: "Close Account?" });
        // Nothing is picked until the user says where the money went
        const close = sheet.getByRole("button", { name: "Close", exact: true });
        await expect(close).toBeDisabled();
        await expect(sheet.getByRole("radio").first()).toHaveAccessibleName(
            "Spent or already updated",
        );
        await sheet.locator("label", { hasText: "S$" }).first().click();
        await expect(sheet).toContainText("➜");
        await close.click();
        await expect(sheet).toBeHidden();
        await page.getByRole("button", { name: "Done", exact: true }).click();

        const row = page.getByRole("button", {
            name: `Update balance for ${name}`,
            exact: true,
        });
        await expect(row).toHaveCount(0);
        await expect
            .poll(async () => (await netWorth(page)).text)
            .toBe(before.text);
        expect((await netWorth(page)).history).toEqual(before.history);

        await page.getByRole("button", { name: /^Closed\s*1$/ }).click();
        await page
            .getByTestId("closed-section")
            .getByRole("button", { name: new RegExp(name) })
            .click();
        await page.getByRole("button", { name: "Reopen" }).click();
        await expect(row).toHaveCount(1);
        await expect(page.getByTestId("closed-section")).toHaveCount(0);
    });

    test("keeps a closed card until its bill is paid", async ({ page }) => {
        await page.goto("/accounts/cards");
        const tile = page
            .getByTestId(/^credit-card-card-/)
            .filter({ has: page.getByRole("button", { name: /as Paid$/ }) })
            .first();
        const id = (await tile.getAttribute("data-testid"))!;
        const card = page.getByTestId(id);
        const payLabel = await card
            .getByRole("button", { name: /as Paid$/ })
            .getAttribute("aria-label");
        const name = payLabel!.replace(/^Mark (.*) statement as Paid$/, "$1");

        await card.getByRole("button").first().click();
        await page
            .getByRole("button", { name: `Edit ${name}`, exact: true })
            .click();
        await page.getByRole("button", { name: "Close Card" }).click();
        const sheet = page.getByRole("dialog", { name: "Close Card?" });
        await expect(sheet).toContainText("still to pay");
        await sheet.getByRole("button", { name: "Close", exact: true }).click();
        await expect(sheet).toBeHidden();
        await expect(card).toContainText("Closed, last bill due");

        // Its one unpaid bill is on the tile, not under Older Unpaid too
        await expect(
            page.getByRole("button", {
                name: new RegExp(`^Mark ${name} .+ statement as Paid$`),
            }),
        ).toHaveCount(0);
        await card.getByRole("button", { name: /as Paid$/ }).click();
        await page
            .getByRole("button", { name: "Confirm", exact: true })
            .click();

        await expect(card).toHaveCount(0);
        await page.getByRole("button", { name: /^Closed\s*1$/ }).click();
        await expect(page.getByTestId("closed-section")).toContainText(name);
    });
});
