import { test, expect } from "@playwright/test";

test.describe("Miles Tab, Redemption Estimator & Miles Goals", () => {
    test.beforeEach(async ({ page }) => {
        await page.clock.setFixedTime(new Date("2026-11-30T12:00:00+08:00"));
        await page.goto("/accounts/miles");
    });

    test("supports airline conversion math, estimator and goals", async ({
        page,
    }) => {
        // Seeded goals, hero, and expiry alert are visible
        // The card shows the first goal by date; the rest are in its sheet
        await expect(
            page.getByRole("button", { name: /^Goals, Bali Weekend/ }),
        ).toBeVisible();
        await expect(page.getByText("Tokyo Business for 2")).toBeHidden();
        await expect(page.getByTestId("miles-hero-figure")).toHaveText(
            "117,500",
        );
        await expect(page.getByText("Updated 1d ago")).toBeVisible();
        await expect(page.getByText(/2,500 UNI\$ expire 15 Jan/)).toBeVisible();

        // Airline sheet for KrisFlyer, from the hero's airline list
        await page
            .getByTestId("miles-hero")
            .getByRole("button", { name: "All airlines" })
            .click();
        const airlines = page.getByRole("dialog", { name: "All Airlines" });
        await airlines
            .getByRole("button", { name: /^KrisFlyer, 117,500 miles/ })
            .click();
        const sheet = page.getByTestId("miles-airline-sheet");
        await expect(sheet).toBeVisible();
        await expect(sheet.getByText("Miles Pools")).toBeVisible();
        await expect(
            sheet.getByTestId("miles-sheet-pool-mp-00000000-0004"),
        ).toBeHidden();

        // Flight Estimates default to 2 pax in Household view
        const estimator = sheet.getByTestId("miles-redemption-estimator");
        await expect(estimator).toBeVisible();
        await estimator.getByRole("button", { name: "1 Passenger" }).click();
        await estimator.getByRole("button", { name: "2 Passengers" }).click();
        await estimator.getByRole("button", { name: /Show all/ }).click();
        await expect(
            page.getByTestId("redemption-tier-kf-sea-econ").getByText("54,000"),
        ).toBeVisible();

        // Set Goal shortcut from estimator closes the sheet and opens the goal modal
        await page
            .getByTestId("redemption-tier-kf-sea-econ")
            .getByRole("button", { name: "Set Goal" })
            .click();
        await expect(sheet).toBeHidden();
        await expect(airlines).toBeHidden();
        const goalDialog = page.getByRole("dialog");
        await expect(goalDialog).toBeVisible();
        await expect(goalDialog.getByLabel("Goal Title")).toHaveValue(
            "Southeast Asia Economy for 2",
        );
        await goalDialog.getByRole("button", { name: "Create Goal" }).click();
        await expect(goalDialog).toBeHidden();
        // The new goal joins the others behind the top goal's card
        await page.getByRole("button", { name: /^Goals, / }).click();
        const goalsSheet = page.getByRole("dialog", { name: "Goals" });
        await expect(
            goalsSheet.getByText("Southeast Asia Economy for 2"),
        ).toBeVisible();

        // Back from the goal form returns to the sheet, then to the page
        await goalsSheet.getByRole("button", { name: "Add Goal" }).click();
        const addGoalDialog = page.getByRole("dialog").filter({
            has: page.getByRole("button", { name: "Create Goal" }),
        });
        await expect(addGoalDialog).toBeVisible();
        await page.goBack();
        await expect(addGoalDialog).toBeHidden();
        await expect(goalsSheet).toBeVisible();
        await page.goBack();
        await expect(goalsSheet).toBeHidden();
        await expect(page).toHaveURL(/\/accounts\/miles$/);
    });

    test("adds, transfers, edits and updates pools", async ({ page }) => {
        // Pools split into airlines and points, stalest first
        await expect(
            page
                .getByTestId("miles-pool-list-airline")
                .getByText("KrisFlyer")
                .first(),
        ).toBeVisible();
        const poolList = page.getByTestId("miles-pool-list-bank_points");
        await expect(poolList).toBeVisible();
        await expect(poolList.getByText("HeyMax Max Miles")).toBeVisible();
        await expect(poolList.getByText("UOB UNI$")).toBeVisible();

        // Add a new OCBC$ pool (preset-first modal)
        await page
            .getByTestId("miles-hero")
            .getByRole("button", { name: "Add Pool", exact: true })
            .click();
        const addPoolDialog = page.getByRole("dialog");
        await addPoolDialog.getByLabel("Search").fill("OCBC");
        await addPoolDialog.getByRole("button", { name: /OCBC\$/ }).click();
        await addPoolDialog
            .getByLabel("Balance", { exact: true })
            .fill("52000");
        await addPoolDialog.getByRole("button", { name: "Add Pool" }).click();
        await expect(addPoolDialog).toBeHidden();
        await expect(poolList.getByText("52,000")).toBeVisible();

        // Transfer from the Citi Miles sheet (10,000 pts -> 10,000 KF)
        await page.getByRole("button", { name: /^Citi Miles/ }).click();
        const citiSheet = page.getByRole("dialog", { name: "Citi Miles" });
        await citiSheet.getByRole("button", { name: "Transfer" }).click();
        const transferDialog = page
            .getByRole("dialog")
            .filter({ hasText: "Log Transfer" });
        await expect(transferDialog).toBeVisible();
        await transferDialog
            .getByRole("button", { name: "Confirm Transfer" })
            .click();
        await expect(transferDialog).toBeHidden();
        // The sheet underneath follows the new balance
        await expect(
            citiSheet.getByText("14,000", { exact: true }),
        ).toBeVisible();
        await citiSheet
            .getByRole("button", { name: "Close Citi Miles" })
            .click();
        await expect(citiSheet).toBeHidden();

        // Citi Miles balance drops from 24,000 to 14,000; Alex KrisFlyer rises to 52,500
        await expect(
            page
                .getByTestId("miles-pool-row-mp-00000000-0002")
                .getByText("14,000", { exact: true }),
        ).toBeVisible();
        await expect(
            page
                .getByTestId("miles-pool-row-mp-00000000-0001")
                .getByText("52,500", { exact: true }),
        ).toBeVisible();

        // Edit from the pool sheet
        await page.getByRole("button", { name: /^HeyMax Max Miles/ }).click();
        await page
            .getByRole("button", { name: "Edit HeyMax Max Miles" })
            .click();
        const editDialog = page
            .getByRole("dialog")
            .filter({ hasText: "Edit Pool" });
        await expect(editDialog).toBeVisible();
        await editDialog.getByRole("button", { name: "Close modal" }).click();
        await expect(editDialog).toBeHidden();
        await page
            .getByRole("button", { name: "Close HeyMax Max Miles" })
            .click();

        // Hero Update Balances: partner pools start collapsed
        await page
            .getByTestId("miles-hero")
            .getByRole("button", { name: /Update Balances/ })
            .click();
        const bulkDialog = page.getByRole("dialog");
        await expect(bulkDialog.getByLabel("Citi Miles balance")).toBeVisible();
        await expect(
            bulkDialog.getByLabel("HSBC Reward Points balance"),
        ).toBeHidden();
        await bulkDialog.getByRole("button", { name: /Pools/ }).click();
        await expect(
            bulkDialog.getByLabel("HSBC Reward Points balance"),
        ).toBeVisible();
        await bulkDialog.getByLabel("Citi Miles balance").fill("15000");
        await expect(bulkDialog.getByText("+1,000")).toBeVisible();
        await bulkDialog.getByRole("button", { name: "Save Balances" }).click();
        await expect(bulkDialog).toBeHidden();
        await expect(
            page
                .getByTestId("miles-pool-row-mp-00000000-0002")
                .getByText("15,000", { exact: true }),
        ).toBeVisible();
        await expect(page.getByText("Updated today")).toBeVisible();

        // The pool sheet's update opens the form focused on that pool
        await page.getByRole("button", { name: /^Citi Miles/ }).click();
        await citiSheet.getByRole("button", { name: "Update Balance" }).click();
        await expect(page.getByLabel("Citi Miles balance")).toBeFocused();
        await page.getByRole("button", { name: "Close modal" }).click();
        await citiSheet
            .getByRole("button", { name: "Close Citi Miles" })
            .click();
        await expect(citiSheet).toBeHidden();
    });

    test("deletes a pool and follows the perspective", async ({ page }) => {
        // Delete from the pool sheet, with confirmation
        await page.getByRole("button", { name: /^UOB UNI\$/ }).click();
        await page.getByRole("button", { name: "Delete UOB UNI$" }).click();
        await page
            .getByRole("dialog")
            .filter({ has: page.getByRole("button", { name: /Delete/ }) })
            .getByRole("button", { name: /Delete/ })
            .last()
            .click();
        await expect(
            page.getByTestId("miles-pool-row-mp-00000000-0003"),
        ).toBeHidden();

        // Perspective switcher: Alex hides Sam's pools, keeps Household goal
        await expect(
            page
                .getByTestId("miles-pool-list-bank_points")
                .getByText("HSBC Reward Points"),
        ).toBeVisible();
        await page
            .getByRole("button", { name: "Select Financial Perspective" })
            .click();
        await page.getByRole("option", { name: /Alex/i }).click();
        await expect(page.getByText("HSBC Reward Points")).toBeHidden();
        await page.getByRole("button", { name: /^Goals, / }).click();
        await expect(page.getByText("Tokyo Business for 2")).toBeVisible();
    });
});
