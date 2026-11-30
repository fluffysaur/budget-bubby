import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { ExpenseFilterBar } from "../ExpenseFilterBar";
import type {
    Category,
    ExpenseFilter,
    HouseholdMember,
} from "../../../types/finance";

const CATEGORIES: Category[] = [
    {
        id: "cat-1",
        household_id: "hh-1",
        name: "Food",
        color: "#FBBF24",
        icon: "Utensils",
        is_system: false,
    },
    {
        id: "cat-2",
        household_id: "hh-1",
        name: "Transport",
        color: "#60A5FA",
        icon: "Bus",
        is_system: false,
    },
];

describe("ExpenseFilterBar category filter count and chips", () => {
    it("shows no category chips or active filter count badge when filter is empty", () => {
        render(
            <ExpenseFilterBar
                filter={{}}
                onFilterChange={vi.fn()}
                categories={CATEGORIES}
                members={[]}
            />,
        );

        const toggleButton = screen.getByRole("button", {
            name: "Toggle filters",
        });
        expect(within(toggleButton).queryByText("1")).not.toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: "Remove filter Food" }),
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: "Remove filter Transport" }),
        ).not.toBeInTheDocument();
    });

    it("updates filter count badge and chips when categories are added and removed", () => {
        const onFilterChange = vi.fn();
        const initialFilter: ExpenseFilter = { categoryIds: ["cat-1"] };

        const { rerender } = render(
            <ExpenseFilterBar
                filter={initialFilter}
                onFilterChange={onFilterChange}
                categories={CATEGORIES}
                members={[]}
            />,
        );

        const toggleButton = screen.getByRole("button", {
            name: "Toggle filters",
        });
        expect(within(toggleButton).getByText("1")).toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: "Remove filter Food" }),
        ).toBeInTheDocument();

        // Adding a second category renders both chips while keeping count at 1
        rerender(
            <ExpenseFilterBar
                filter={{ categoryIds: ["cat-1", "cat-2"] }}
                onFilterChange={onFilterChange}
                categories={CATEGORIES}
                members={[]}
            />,
        );

        expect(within(toggleButton).getByText("1")).toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: "Remove filter Food" }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: "Remove filter Transport" }),
        ).toBeInTheDocument();

        // Removing the first category chip calls onFilterChange with the remaining id
        fireEvent.click(
            screen.getByRole("button", { name: "Remove filter Food" }),
        );
        expect(onFilterChange).toHaveBeenCalledWith({
            categoryIds: ["cat-2"],
            categoryId: undefined,
        });

        rerender(
            <ExpenseFilterBar
                filter={{ categoryIds: ["cat-2"] }}
                onFilterChange={onFilterChange}
                categories={CATEGORIES}
                members={[]}
            />,
        );

        expect(within(toggleButton).getByText("1")).toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: "Remove filter Food" }),
        ).not.toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: "Remove filter Transport" }),
        ).toBeInTheDocument();

        // Removing the last remaining category chip clears categoryIds and badge
        fireEvent.click(
            screen.getByRole("button", { name: "Remove filter Transport" }),
        );
        expect(onFilterChange).toHaveBeenCalledWith({
            categoryIds: undefined,
            categoryId: undefined,
        });

        rerender(
            <ExpenseFilterBar
                filter={{ categoryIds: undefined, categoryId: undefined }}
                onFilterChange={onFilterChange}
                categories={CATEGORIES}
                members={[]}
            />,
        );

        expect(within(toggleButton).queryByText("1")).not.toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: "Remove filter Transport" }),
        ).not.toBeInTheDocument();
    });
});

const MEMBERS: HouseholdMember[] = [
    {
        id: "mem-1",
        household_id: "hh-1",
        user_id: "u-1",
        display_name: "Alex",
        role: "owner",
        created_at: "2026-01-01T00:00:00Z",
    },
    {
        id: "mem-2",
        household_id: "hh-1",
        user_id: "u-2",
        display_name: "Sam",
        role: "member",
        created_at: "2026-01-01T00:00:00Z",
    },
];

describe("ExpenseFilterBar hidePayerFilter (individual view)", () => {
    it("shows payer dropdown, chip, and badge in combined view", () => {
        render(
            <ExpenseFilterBar
                filter={{ payerId: "mem-1" }}
                onFilterChange={vi.fn()}
                categories={CATEGORIES}
                members={MEMBERS}
            />,
        );

        expect(screen.getByLabelText("Payer")).toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: "Remove filter Alex" }),
        ).toBeInTheDocument();
        const toggleButton = screen.getByRole("button", {
            name: "Toggle filters",
        });
        expect(within(toggleButton).getByText("1")).toBeInTheDocument();
    });

    it("hides payer dropdown, chip, badge, and payer sort option when hidePayerFilter is true", () => {
        const onFilterChange = vi.fn();
        const { rerender } = render(
            <ExpenseFilterBar
                filter={{ payerId: "mem-1" }}
                onFilterChange={onFilterChange}
                categories={CATEGORIES}
                members={MEMBERS}
                hidePayerFilter
            />,
        );

        expect(screen.queryByLabelText("Payer")).not.toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: "Remove filter Alex" }),
        ).not.toBeInTheDocument();
        const toggleButton = screen.getByRole("button", {
            name: "Toggle filters",
        });
        expect(within(toggleButton).queryByText("1")).not.toBeInTheDocument();
        expect(
            screen.queryByRole("button", {
                name: "Clear all filters and sort",
            }),
        ).not.toBeInTheDocument();

        // Payer sort option is omitted
        const sortControls = screen.getAllByRole("combobox", {
            name: "Sort ledger",
        });
        fireEvent.click(sortControls[0]);
        expect(
            screen.queryByRole("option", { name: "Payer" }),
        ).not.toBeInTheDocument();

        // Clear all preserves locked payerId when another filter is active
        rerender(
            <ExpenseFilterBar
                filter={{ payerId: "mem-1", categoryIds: ["cat-1"] }}
                onFilterChange={onFilterChange}
                categories={CATEGORIES}
                members={MEMBERS}
                hidePayerFilter
            />,
        );
        fireEvent.click(
            screen.getByRole("button", { name: "Clear all filters and sort" }),
        );
        expect(onFilterChange).toHaveBeenCalledWith(
            expect.objectContaining({ payerId: "mem-1" }),
        );
    });
});
