import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { HouseholdProvider } from "../src/context/HouseholdContext";
import { mockCategories } from "../src/data/mockSeedData";
import { expensesPath } from "../src/lib/sectionPaths";
import { DashboardPage } from "../src/pages/DashboardPage";
import { mockFinanceService } from "../src/services/mockFinanceService";

describe("Category detail on Home", () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date("2026-10-28T12:00:00+08:00"));
        localStorage.clear();
        localStorage.setItem(
            "bb_onboarding_v1",
            JSON.stringify({ seen: true, hatched: true }),
        );
        mockFinanceService.resetData();
    });

    afterEach(() => {
        vi.useRealTimers();
        mockFinanceService.resetData();
    });

    async function openFood(ui: ReactElement) {
        render(ui);
        fireEvent.click(
            await screen.findByRole(
                "button",
                { name: /^Food/ },
                { timeout: 5000 },
            ),
        );
        return screen.findByTestId("category-detail");
    }

    it("shows spent, budget and what's left per day", async () => {
        const sheet = await openFood(
            <HouseholdProvider>
                <DashboardPage />
            </HouseholdProvider>,
        );
        for (const text of ["Spent", "Budget", "Left per day"]) {
            expect(sheet).toHaveTextContent(text);
        }
        expect(
            within(sheet).getByRole("progressbar", { name: "Food progress" }),
        ).toBeInTheDocument();
    });

    // e2e/home-category.spec.ts covers landing on the filtered list
    it("See Spends asks for Expenses, this month and category", async () => {
        const onNavigateTab = vi.fn();
        await openFood(
            <HouseholdProvider>
                <DashboardPage onNavigateTab={onNavigateTab} />
            </HouseholdProvider>,
        );
        fireEvent.click(screen.getByRole("button", { name: "See Spends" }));
        const food = mockCategories.find((c) => c.name === "Food")!;
        expect(onNavigateTab).toHaveBeenCalledWith(
            expensesPath({ categoryId: food.id, month: "2026-10" }),
        );
    });
});
