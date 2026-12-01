import { test, expect } from "@playwright/test";

test.describe("Budget Bubbies App Smoke Test", () => {
    test("should load homepage and display title, header, and dashboard", async ({
        page,
    }) => {
        await page.goto("/");

        // Page Title
        await expect(page).toHaveTitle(/Budget Bubbies/i);

        // Header perspective switcher (dropdown at every viewport)
        const perspectiveSwitcher = page.getByRole("button", {
            name: "Select Financial Perspective",
        });
        await expect(perspectiveSwitcher).toBeVisible();
        await expect(perspectiveSwitcher).toContainText(/Combined/i);

        await perspectiveSwitcher.click();
        await expect(
            page.getByRole("option", { name: /Combined/i }),
        ).toBeVisible();
        await expect(
            page.getByRole("option", { name: /Alex/i }),
        ).toBeVisible();
        await expect(
            page.getByRole("option", { name: /Sam/i }),
        ).toBeVisible();
        await perspectiveSwitcher.click();

        // Home heading
        await expect(
            page.getByRole("heading", { level: 1, name: /^Home$/i }),
        ).toBeVisible();
    });
});
