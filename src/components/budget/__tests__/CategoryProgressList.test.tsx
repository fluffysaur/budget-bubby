import { describe, it, expect } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { PrivacyProvider } from "../../../context/PrivacyContext";
import { CategoryProgressList } from "../CategoryProgressList";
import type { MonthlyBudgetCategoryDetail } from "../../../types/finance";

const detail = (
    id: string,
    name: string,
    allocated: number,
    spent: number,
): MonthlyBudgetCategoryDetail => ({
    id: `d-${id}`,
    monthly_budget_id: "mb",
    category_id: id,
    percentage: 10,
    allocated_amount: allocated,
    actualSpent: spent,
    remaining: allocated - spent,
    category: {
        id,
        household_id: "hh",
        name,
        group: "spendable",
        color: "#10b981",
        icon: "utensils",
        is_system: true,
    },
});

const renderList = () =>
    render(
        <PrivacyProvider>
            <CategoryProgressList
                categories={[
                    detail("food", "Food", 800, 300),
                    detail("fun", "Fun", 100, 125),
                ]}
                onCategoryClick={() => {}}
            />
        </PrivacyProvider>,
    );

describe("CategoryProgressList spend rows", () => {
    it("shows what's left, and spent out of the budget", () => {
        renderList();
        const row = screen.getByTestId("budget-row-food");
        expect(within(row).getByTestId("budget-figure")).toHaveTextContent(
            "S$500 left",
        );
        expect(within(row).getByTestId("spent-of-budget")).toHaveTextContent(
            "S$300 / spent of S$800",
        );
        expect(within(row).getByRole("progressbar")).toBeInTheDocument();
    });

    it("has a sticker instead of a colour dot", () => {
        renderList();
        const tile = within(screen.getByTestId("budget-row-food")).getByTestId(
            "category-tile",
        );
        expect(tile.querySelector("[data-sticker]")).not.toBeNull();
    });

    it("tints only the amount when overspent", () => {
        renderList();
        const row = screen.getByTestId("budget-row-fun");
        const figure = within(row).getByTestId("budget-figure");
        expect(figure).toHaveTextContent("S$25 over");
        expect(figure.className).toContain("text-(--tone-over-text)");
        expect(row.className).not.toContain("coral");
    });
});
