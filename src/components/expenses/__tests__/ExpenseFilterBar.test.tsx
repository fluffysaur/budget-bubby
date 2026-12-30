import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { ExpenseFilterBar } from "../ExpenseFilterBar";
import { openFilters } from "../../../../tests/helpers/sheet";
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
            name: /^Filter/,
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
            name: /^Filter/,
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

        expect(
            screen.getByRole("button", { name: "Remove filter Alex" }),
        ).toBeInTheDocument();
        const toggleButton = screen.getByRole("button", {
            name: /^Filter/,
        });
        expect(within(toggleButton).getByText("1")).toBeInTheDocument();
        openFilters();
        expect(screen.getByLabelText("Payer")).toBeInTheDocument();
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

        expect(
            screen.queryByRole("button", { name: "Remove filter Alex" }),
        ).not.toBeInTheDocument();
        const toggleButton = screen.getByRole("button", {
            name: /^Filter/,
        });
        expect(within(toggleButton).queryByText("1")).not.toBeInTheDocument();
        expect(
            screen.queryByRole("button", {
                name: "Clear all filters and sort",
            }),
        ).not.toBeInTheDocument();

        // The payer filter and sort option are omitted
        openFilters();
        expect(screen.queryByLabelText("Payer")).not.toBeInTheDocument();
        const sortControls = screen.getAllByRole("combobox", {
            name: "Sort",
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

describe("ExpenseFilterBar tags MultiSelect and month range", () => {
    const TAG_AGGREGATES = [
        {
            tag: "Japan",
            totalAmount: 1240,
            transactionCount: 5,
            lastUsed: "2026-11-10",
            categories: [],
        },
        {
            tag: "Korea",
            totalAmount: 820,
            transactionCount: 3,
            lastUsed: "2026-10-15",
            categories: [],
        },
    ];

    it("shows tag totals in the Tags MultiSelect and allows multi-tag selection & removal", () => {
        const onFilterChange = vi.fn();
        const { rerender } = render(
            <ExpenseFilterBar
                filter={{}}
                onFilterChange={onFilterChange}
                categories={CATEGORIES}
                members={[]}
                tagAggregates={TAG_AGGREGATES}
            />,
        );

        openFilters();
        const tagsSelect = screen.getByRole("combobox", { name: "Tags" });
        fireEvent.click(tagsSelect);

        expect(screen.getByText("#Japan")).toBeInTheDocument();
        expect(screen.getByText("S$1,240.00")).toBeInTheDocument();
        expect(screen.getByText("#Korea")).toBeInTheDocument();
        expect(screen.getByText("S$820.00")).toBeInTheDocument();

        fireEvent.click(screen.getByText("#Japan"));
        expect(onFilterChange).toHaveBeenCalledWith(
            expect.objectContaining({ tags: ["Japan"], tag: undefined }),
        );

        rerender(
            <ExpenseFilterBar
                filter={{ tags: ["Japan", "Korea"] }}
                onFilterChange={onFilterChange}
                categories={CATEGORIES}
                members={[]}
                tagAggregates={TAG_AGGREGATES}
            />,
        );

        expect(
            screen.getByRole("button", { name: "Remove filter #Japan" }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: "Remove filter #Korea" }),
        ).toBeInTheDocument();

        fireEvent.click(
            screen.getByRole("button", { name: "Remove filter #Japan" }),
        );
        expect(onFilterChange).toHaveBeenCalledWith(
            expect.objectContaining({ tags: ["Korea"], tag: undefined }),
        );
    });

    it("does not render From/To month selectors inside the filter bar", () => {
        render(
            <ExpenseFilterBar
                filter={{ startMonth: "2026-09", endMonth: "2026-09" }}
                onFilterChange={vi.fn()}
                categories={CATEGORIES}
                members={[]}
            />,
        );

        openFilters();
        expect(
            screen.queryByRole("combobox", { name: "From" }),
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole("combobox", { name: "To" }),
        ).not.toBeInTheDocument();
    });
});
