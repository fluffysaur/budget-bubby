import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { selectOption, toggleOptions } from "./helpers/select";
import { closeSheet, openFilters } from "./helpers/sheet";
import { describe, it, expect, vi } from "vitest";
import { ExpenseFilterBar } from "../src/components/expenses/ExpenseFilterBar";
import { ExpenseListTable } from "../src/components/expenses/ExpenseListTable";
import { mockCategories, mockMembers } from "../src/data/mockSeedData";
import type { ExpenseFilter } from "../src/types/finance";

describe("Mobile-Friendly Filter, Search & Sort in Ledger", () => {
    it("counts the filters in use, and keeps search and sort in the sheet", () => {
        const filter: ExpenseFilter = {
            search: "Bowl",
            categoryIds: [mockCategories[0].id],
            payerId: undefined,
            isShared: true,
            tag: "lunch-trip",
        };

        render(
            <ExpenseFilterBar
                filter={filter}
                onFilterChange={vi.fn()}
                categories={mockCategories}
                members={mockMembers}
            />,
        );

        // Filter button with count badge (Bowl, Category, Shared, Tag = 4)
        expect(
            screen.getByRole("button", { name: "Filter, 4 on" }),
        ).toHaveTextContent("4");
        expect(screen.queryByPlaceholderText(/search/i)).toBeNull();

        openFilters();
        const searchInput = screen.getByPlaceholderText(/search/i);
        expect(searchInput).toHaveValue("Bowl");

        // Sort dropdown
        const sortSelects = screen.getAllByRole("combobox", {
            name: "Sort",
        });
        expect(sortSelects.length).toBeGreaterThanOrEqual(1);
    });

    it("opens the filters in a sheet, shows the match count and closes with Done", async () => {
        render(
            <ExpenseFilterBar
                filter={{ search: "" }}
                onFilterChange={vi.fn()}
                categories={mockCategories}
                members={mockMembers}
                resultCount={12}
            />,
        );

        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        const sheet = openFilters();
        expect(sheet).toHaveTextContent("12 expenses");

        fireEvent.click(screen.getByRole("button", { name: "Done" }));
        await waitFor(() =>
            expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
        );

        openFilters();
        await closeSheet("Filter");
    });

    it("shows the page's own buttons beside Filter", () => {
        render(
            <ExpenseFilterBar
                filter={{}}
                onFilterChange={vi.fn()}
                actions={<button type="button">Trends</button>}
            />,
        );
        expect(
            screen.getByRole("button", { name: "Trends" }),
        ).toBeInTheDocument();
    });

    it("allows clearing search text via the search dismiss button", () => {
        const onFilterChange = vi.fn();
        const filter: ExpenseFilter = { search: "Salad" };

        render(
            <ExpenseFilterBar
                filter={filter}
                onFilterChange={onFilterChange}
                categories={mockCategories}
                members={mockMembers}
            />,
        );

        openFilters();
        const dismissBtn = screen.getByRole("button", {
            name: /dismiss search/i,
        });
        fireEvent.click(dismissBtn);

        expect(onFilterChange).toHaveBeenCalledWith(
            expect.objectContaining({ search: "" }),
        );
    });

    it("displays active filter chips and allows removing an individual chip", () => {
        const onFilterChange = vi.fn();
        const filter: ExpenseFilter = {
            search: "Salad",
            categoryIds: [mockCategories[0].id],
            tag: "travel",
        };

        render(
            <ExpenseFilterBar
                filter={filter}
                onFilterChange={onFilterChange}
                categories={mockCategories}
                members={mockMembers}
            />,
        );

        // Should display chips
        expect(screen.getByText('"Salad"')).toBeInTheDocument();
        expect(screen.getByText(mockCategories[0].name)).toBeInTheDocument();
        expect(screen.getByText("#travel")).toBeInTheDocument();

        // Remove tag chip
        const removeTagBtn = screen.getByRole("button", {
            name: /remove filter #travel/i,
        });
        fireEvent.click(removeTagBtn);

        expect(onFilterChange).toHaveBeenCalledWith(
            expect.objectContaining({ tag: undefined }),
        );
    });

    it("updates sort field and order when sort dropdown changes", async () => {
        const onSortChange = vi.fn();
        const filter: ExpenseFilter = {};

        render(
            <ExpenseFilterBar
                filter={filter}
                onFilterChange={vi.fn()}
                categories={mockCategories}
                members={mockMembers}
                onSortChange={onSortChange}
            />,
        );

        openFilters();
        const sortSelects = screen.getAllByRole("combobox", {
            name: "Sort",
        });
        await selectOption(sortSelects[0], /Lowest/);

        expect(onSortChange).toHaveBeenCalledWith("amount", "asc");
    });

    it("keeps the toolbar above the list when results are empty", () => {
        const onResetFilters = vi.fn();
        const filter: ExpenseFilter = { search: "NonExistent" };

        render(
            <ExpenseListTable
                expenses={[]}
                categories={mockCategories}
                members={mockMembers}
                filter={filter}
                onFilterChange={vi.fn()}
                onResetFilters={onResetFilters}
            />,
        );

        expect(
            screen.getByRole("button", { name: "Filter, 1 on" }),
        ).toBeInTheDocument();
        expect(screen.getByText(/no expenses/i)).toBeInTheDocument();

        // Clear all (toolbar) and Reset Filters (empty state) trigger onResetFilters
        fireEvent.click(
            screen.getByRole("button", { name: "Clear all filters and sort" }),
        );

        expect(onResetFilters).toHaveBeenCalledTimes(1);
    });

    it("shows one chip per category and removes only the clicked one", () => {
        const onFilterChange = vi.fn();
        const [first, second] = mockCategories;
        render(
            <ExpenseFilterBar
                filter={{ categoryIds: [first.id, second.id] }}
                onFilterChange={onFilterChange}
                categories={mockCategories}
                members={mockMembers}
            />,
        );

        fireEvent.click(
            screen.getByRole("button", {
                name: new RegExp(`remove filter ${first.name}`, "i"),
            }),
        );
        expect(onFilterChange).toHaveBeenCalledWith(
            expect.objectContaining({ categoryIds: [second.id] }),
        );
    });

    it("reads a legacy single categoryId into the trigger and count", () => {
        render(
            <ExpenseFilterBar
                filter={{ categoryId: mockCategories[0].id }}
                onFilterChange={vi.fn()}
                categories={mockCategories}
                members={mockMembers}
            />,
        );
        expect(
            screen.getByRole("button", { name: "Filter, 1 on" }),
        ).toBeInTheDocument();
        openFilters();
        expect(
            screen.getByRole("combobox", { name: "Category" }),
        ).toHaveTextContent(mockCategories[0].name);
    });

    it("emits categoryIds when ticking categories", async () => {
        const onFilterChange = vi.fn();
        const [first, second] = mockCategories;
        render(
            <ExpenseFilterBar
                filter={{}}
                onFilterChange={onFilterChange}
                categories={mockCategories}
                members={mockMembers}
            />,
        );
        openFilters();
        await toggleOptions("Category", [first.name, second.name]);
        expect(onFilterChange).toHaveBeenCalledWith(
            expect.objectContaining({ categoryIds: [first.id] }),
        );
        expect(onFilterChange).toHaveBeenCalledWith(
            expect.objectContaining({ categoryIds: [second.id] }),
        );
    });

    it("hides Clear all by default and shows it after typing a search", () => {
        const { rerender } = render(
            <ExpenseFilterBar
                filter={{}}
                onFilterChange={vi.fn()}
                categories={mockCategories}
                members={mockMembers}
            />,
        );
        expect(
            screen.queryByRole("button", {
                name: "Clear all filters and sort",
            }),
        ).not.toBeInTheDocument();

        openFilters();
        fireEvent.change(screen.getByPlaceholderText(/search/i), {
            target: { value: "Coffee" },
        });
        expect(
            screen.getByRole("button", { name: "Clear all filters and sort" }),
        ).toBeInTheDocument();
        rerender(<div />);
    });

    it("shows Clear all for a non-default sort and resets sort, filters and search", async () => {
        const onFilterChange = vi.fn();
        const onResetFilters = vi.fn();
        render(
            <ExpenseListTable
                expenses={[]}
                categories={mockCategories}
                members={mockMembers}
                filter={{}}
                onFilterChange={onFilterChange}
                onResetFilters={onResetFilters}
            />,
        );
        expect(
            screen.queryByRole("button", {
                name: "Clear all filters and sort",
            }),
        ).not.toBeInTheDocument();

        openFilters();
        const sortSelects = screen.getAllByRole("combobox", {
            name: "Sort",
        });
        await selectOption(sortSelects[0], /Lowest/);
        fireEvent.click(
            screen.getByRole("button", { name: "Clear all filters and sort" }),
        );

        expect(onResetFilters).toHaveBeenCalledTimes(1);
        // Sort is back to default, so the button disappears again
        expect(
            screen.queryByRole("button", {
                name: "Clear all filters and sort",
            }),
        ).not.toBeInTheDocument();
    });

    it("shows a sort chip for a non-default sort and its × restores the default", async () => {
        render(
            <ExpenseListTable
                expenses={[]}
                categories={mockCategories}
                members={mockMembers}
                filter={{}}
                onFilterChange={vi.fn()}
            />,
        );
        expect(
            screen.queryByRole("button", { name: /Remove filter Sort/ }),
        ).not.toBeInTheDocument();

        openFilters();
        const sortSelects = screen.getAllByRole("combobox", {
            name: "Sort",
        });
        await selectOption(sortSelects[0], /Lowest/);
        expect(screen.getByText("Sort: Lowest")).toBeInTheDocument();

        fireEvent.click(
            screen.getByRole("button", { name: "Remove filter Sort: Lowest" }),
        );
        expect(screen.queryByText("Sort: Lowest")).not.toBeInTheDocument();
    });
});
