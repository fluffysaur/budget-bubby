import { render, screen, within } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { AllocationSheet } from "../src/components/budget/AllocationSheet";
import { CategoryProgressList } from "../src/components/budget/CategoryProgressList";
import type {
    Category,
    MonthlyBudgetCategoryDetail,
} from "../src/types/finance";

/** The figure on a category's row, e.g. "S$100.00 over". */
const figure = (id: string) =>
    within(screen.getByTestId(`budget-row-${id}`)).getByTestId("budget-figure")
        .textContent;

/** Whether a row's figure is in the over tone, i.e. needs the user. */
const isAlert = (id: string) =>
    within(screen.getByTestId(`budget-row-${id}`))
        .getByTestId("budget-figure")
        .className.includes("text-(--tone-over-text)");

/** Label → amount pairs in a category's sheet. */
function sheetDetails(
    categories: MonthlyBudgetCategoryDetail[],
    categoryId: string,
) {
    const { unmount } = render(
        <AllocationSheet
            isOpen
            onClose={() => {}}
            categoryId={categoryId}
            details={categories}
            members={[]}
            categories={[]}
            profiles={[]}
            allocations={[]}
            selectedMonth="2026-09"
            readOnly
            onOpenEditor={() => {}}
        />,
    );
    const pairs = Object.fromEntries(
        screen
            .getAllByRole("term")
            .map((dt) => [
                dt.textContent,
                dt.nextElementSibling?.textContent,
            ]),
    );
    unmount();
    return pairs;
}

describe("Buffer Overspending Auto-Absorption (Issue #141)", () => {
    const foodCategory: Category = {
        id: "cat-food",
        name: "Food",
        group: "spendable",
        color: "#F97316",
        icon: "utensils",
        is_system: true,
        household_id: "hh-01",
    };

    const transportCategory: Category = {
        id: "cat-transport",
        name: "Transport",
        group: "spendable",
        color: "#06B6D4",
        icon: "car",
        is_system: true,
        household_id: "hh-01",
    };

    const bufferCategory: Category = {
        id: "cat-buf",
        name: "Buffer",
        group: "spendable",
        color: "#8B5CF6",
        icon: "shield",
        is_system: true,
        household_id: "hh-01",
    };

    it("shows what Buffer covers and cushions deficit without alarming alert banner", () => {
        const categories: MonthlyBudgetCategoryDetail[] = [
            {
                id: "mbc-food",
                monthly_budget_id: "mb-01",
                category_id: "cat-food",
                percentage: 0.5,
                allocated_amount: 500.0,
                actualSpent: 600.0, // $100 overage
                category: foodCategory,
            },
            {
                id: "mbc-buf",
                monthly_budget_id: "mb-01",
                category_id: "cat-buf",
                percentage: 0.3,
                allocated_amount: 300.0,
                actualSpent: 50.0, // $250 available buffer
                category: bufferCategory,
            },
        ];

        render(<CategoryProgressList categories={categories} />);

        // Food keeps showing its overage, without the alert tint
        expect(figure("cat-food")).toBe("S$100.00 over");
        expect(isAlert("cat-food")).toBe(false);
        expect(sheetDetails(categories, "cat-food")).toMatchObject({
            "Covered by Buffer": "S$100.00",
            Over: "S$100.00",
        });

        // Allocated $300 - direct $50 - absorbed $100 = $150 remaining
        expect(figure("cat-buf")).toBe("S$150.00 left");
        expect(sheetDetails(categories, "cat-buf")).toMatchObject({
            Spent: "S$50.00",
            "Covering Food": "S$100.00",
            Left: "S$150.00",
        });
    });

    it("handles multiple overspent categories comfortably cushioned by Buffer", () => {
        const categories: MonthlyBudgetCategoryDetail[] = [
            {
                id: "mbc-food",
                monthly_budget_id: "mb-01",
                category_id: "cat-food",
                percentage: 0.4,
                allocated_amount: 400.0,
                actualSpent: 480.0, // $80 overage
                category: foodCategory,
            },
            {
                id: "mbc-trans",
                monthly_budget_id: "mb-01",
                category_id: "cat-transport",
                percentage: 0.2,
                allocated_amount: 200.0,
                actualSpent: 240.0, // $40 overage
                category: transportCategory,
            },
            {
                id: "mbc-buf",
                monthly_budget_id: "mb-01",
                category_id: "cat-buf",
                percentage: 0.4,
                allocated_amount: 400.0,
                actualSpent: 100.0, // $300 available
                category: bufferCategory,
            },
        ];

        render(<CategoryProgressList categories={categories} />);

        expect(isAlert("cat-food")).toBe(false);
        expect(isAlert("cat-transport")).toBe(false);
        // Buffer allocated $400 - direct $100 - absorbed $120 = $180 remaining
        expect(figure("cat-buf")).toBe("S$180.00 left");
        expect(sheetDetails(categories, "cat-buf")).toMatchObject({
            "Covering Food": "S$80.00",
            "Covering Transport": "S$40.00",
        });
    });

    it("handles partial depletion when total category overages exceed available Buffer", () => {
        const categories: MonthlyBudgetCategoryDetail[] = [
            {
                id: "mbc-food",
                monthly_budget_id: "mb-01",
                category_id: "cat-food",
                percentage: 0.5,
                allocated_amount: 500.0,
                actualSpent: 600.0, // $100 overage (2/3 of $150)
                category: foodCategory,
            },
            {
                id: "mbc-trans",
                monthly_budget_id: "mb-01",
                category_id: "cat-transport",
                percentage: 0.2,
                allocated_amount: 200.0,
                actualSpent: 250.0, // $50 overage (1/3 of $150)
                category: transportCategory,
            },
            {
                id: "mbc-buf",
                monthly_budget_id: "mb-01",
                category_id: "cat-buf",
                percentage: 0.1,
                allocated_amount: 100.0,
                actualSpent: 20.0, // $80 available buffer capacity
                category: bufferCategory,
            },
        ];

        render(<CategoryProgressList categories={categories} />);

        // Buffer is used up, so it and both categories are flagged
        expect(figure("cat-buf")).toBe("S$0.00 left");
        for (const id of ["cat-buf", "cat-food", "cat-transport"]) {
            expect(isAlert(id)).toBe(true);
        }
        expect(sheetDetails(categories, "cat-food")["Not covered"]).toBe(
            "S$46.67",
        );
        expect(sheetDetails(categories, "cat-transport")["Not covered"]).toBe(
            "S$23.33",
        );
    });

    it("shows the uncovered amount when Buffer has $0 available capacity", () => {
        const categories: MonthlyBudgetCategoryDetail[] = [
            {
                id: "mbc-food",
                monthly_budget_id: "mb-01",
                category_id: "cat-food",
                percentage: 0.5,
                allocated_amount: 500.0,
                actualSpent: 550.0, // $50 overage
                category: foodCategory,
            },
            {
                id: "mbc-buf",
                monthly_budget_id: "mb-01",
                category_id: "cat-buf",
                percentage: 0.1,
                allocated_amount: 100.0,
                actualSpent: 100.0, // 0 available buffer capacity
                category: bufferCategory,
            },
        ];

        render(<CategoryProgressList categories={categories} />);

        expect(isAlert("cat-buf")).toBe(true);
        expect(isAlert("cat-food")).toBe(true);
        const details = sheetDetails(categories, "cat-food");
        expect(details["Not covered"]).toBe("S$50.00");
        expect(details).not.toHaveProperty("Covered by Buffer");
    });

    it("lists what Buffer covers in its details", () => {
        const categories: MonthlyBudgetCategoryDetail[] = [
            {
                id: "mbc-food",
                monthly_budget_id: "mb-01",
                category_id: "cat-food",
                percentage: 0.5,
                allocated_amount: 500.0,
                actualSpent: 550.0, // $50 overage
                category: foodCategory,
            },
            {
                id: "mbc-buf",
                monthly_budget_id: "mb-01",
                category_id: "cat-buf",
                percentage: 0.2,
                allocated_amount: 200.0,
                actualSpent: 20.0, // available $180
                category: bufferCategory,
            },
        ];

        render(<CategoryProgressList categories={categories} />);

        expect(sheetDetails(categories, "cat-buf")).toEqual({
            Budget: "S$200.00",
            Spent: "S$20.00",
            "Covering Food": "S$50.00",
            Left: "S$130.00",
        });
    });
});
