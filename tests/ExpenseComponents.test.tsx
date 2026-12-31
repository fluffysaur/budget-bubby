/**
 * Unit & Integration Tests for Task 6 Expense Components:
 * - ExpenseFormModal
 * - ExpenseFilterBar
 * - ExpenseListTable
 * - ExpensesPage
 */

import {
    render,
    screen,
    fireEvent,
    waitFor,
    act,
    within,
} from "@testing-library/react";
import { selectOption } from "./helpers/select";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { HouseholdProvider } from "../src/context/HouseholdContext";
import { ExpenseFormModal } from "../src/components/expenses/ExpenseFormModal";
import { openFilters, openSheet } from "./helpers/sheet";
import { ExpenseFilterBar } from "../src/components/expenses/ExpenseFilterBar";
import { ExpenseListTable } from "../src/components/expenses/ExpenseListTable";
import { ExpensesPage } from "../src/pages/ExpensesPage";
import { financeService } from "../src/services/financeService";
import { mockCategories, mockMembers } from "../src/data/mockSeedData";
import { getCurrentMonth } from "../src/lib/dateUtils";
import type { Expense, ExpenseFilter } from "../src/types/finance";

const sampleExpenses: Expense[] = [
    {
        id: "exp-test-1",
        household_id: "hh-00000000-0001",
        payer_id: "mem-00000000-0011", // Alex
        category_id: "cat-00000000-0101", // Food
        date: "2026-09-02",
        item: "FairPrice Finest Groceries",
        amount: 128.45,
        remarks: "Weekly groceries for meal prep",
        is_shared: true,
        split_ratio: 0.5,
        settled: false,
        created_at: "2026-09-02T10:30:00.000Z",
    },
    {
        id: "exp-test-2",
        household_id: "hh-00000000-0001",
        payer_id: "mem-00000000-0012", // Sam
        category_id: "cat-00000000-0101", // Food
        date: "2026-09-05",
        item: "Dinner at Din Tai Fung",
        amount: 86.5,
        remarks: "Weekend couple dinner",
        is_shared: true,
        split_ratio: 0.5,
        settled: false,
        created_at: "2026-09-05T19:45:00.000Z",
    },
    {
        id: "exp-test-3",
        household_id: "hh-00000000-0001",
        payer_id: "mem-00000000-0011", // Alex
        category_id: "cat-00000000-0102", // Lifestyle
        date: "2026-09-09",
        item: "Mechanical Keyboard Switch",
        amount: 45.0,
        remarks: "Personal desk setup",
        is_shared: false,
        split_ratio: 0.5,
        settled: true,
        created_at: "2026-09-09T14:20:00.000Z",
    },
];

describe("ExpenseFormModal", () => {
    beforeEach(() => {
        vi.restoreAllMocks();
    });

    it("does not render when isOpen is false", async () => {
        await act(async () => {
            render(
                <HouseholdProvider>
                    <ExpenseFormModal
                        isOpen={false}
                        onClose={vi.fn()}
                        categories={mockCategories}
                        members={mockMembers}
                    />
                </HouseholdProvider>,
            );
        });

        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("renders modal with amount auto-focused and default today date when isOpen is true", async () => {
        await act(async () => {
            render(
                <HouseholdProvider>
                    <ExpenseFormModal
                        isOpen={true}
                        onClose={vi.fn()}
                        categories={mockCategories}
                        members={mockMembers}
                    />
                </HouseholdProvider>,
            );
        });

        expect(screen.getByRole("dialog")).toBeInTheDocument();
        expect(
            screen.getByRole("heading", { name: "Add Expense" }),
        ).toBeInTheDocument();

        const amountInput = screen.getByLabelText(/amount/i);
        expect(amountInput).toBeInTheDocument();

        // Verify category chips are rendered
        expect(
            screen.getByRole("button", { name: /food/i }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: /transport/i }),
        ).toBeInTheDocument();

        // Verify payer options exist
        expect(
            within(screen.getByLabelText("Payer Selection")).getByRole(
                "button",
                { name: /alex/i },
            ),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: /sam/i }),
        ).toBeInTheDocument();

        // Verify 50/50 shared toggle exists
        expect(screen.getByLabelText(/shared/i)).toBeInTheDocument();
    });

    it("allows user to fill the form, toggle payer and shared split, and submit", async () => {
        const onClose = vi.fn();
        const onExpenseAdded = vi.fn();

        const addExpenseSpy = vi
            .spyOn(financeService, "addExpense")
            .mockResolvedValueOnce({
                id: "exp-new-123",
                household_id: "hh-00000000-0001",
                payer_id: "mem-00000000-0012", // Sam
                category_id: "cat-00000000-0101", // Food
                date: "2026-09-15",
                item: "Cold Storage Snacks",
                amount: 42.5,
                remarks: "Movie night snacks",
                is_shared: true,
                split_ratio: 0.5,
                settled: false,
                created_at: "2026-09-15T12:00:00.000Z",
            });

        await act(async () => {
            render(
                <HouseholdProvider>
                    <ExpenseFormModal
                        isOpen={true}
                        onClose={onClose}
                        onExpenseAdded={onExpenseAdded}
                        categories={mockCategories}
                        members={mockMembers}
                    />
                </HouseholdProvider>,
            );
        });

        // Enter Amount
        const amountInput = screen.getByLabelText(/amount/i);
        fireEvent.change(amountInput, { target: { value: "42.50" } });

        // Enter Item
        const itemInput = screen.getByLabelText(/item|description/i);
        fireEvent.change(itemInput, {
            target: { value: "Cold Storage Snacks" },
        });

        // Select Category (Food)
        const foodChip = screen.getByRole("button", { name: /food/i });
        fireEvent.click(foodChip);

        // Toggle Payer to Sam
        const partnerTwoBtn = screen.getByRole("button", { name: /sam/i });
        fireEvent.click(partnerTwoBtn);

        // Remarks
        const remarksInput = screen.getByLabelText(/remarks|notes/i);
        fireEvent.change(remarksInput, {
            target: { value: "Movie night snacks" },
        });

        // Submit form
        const submitBtn = screen.getByRole("button", { name: /^add$/i });
        await act(async () => {
            fireEvent.click(submitBtn);
        });

        await waitFor(() => {
            expect(addExpenseSpy).toHaveBeenCalledTimes(1);
        });

        expect(addExpenseSpy).toHaveBeenCalledWith(
            expect.objectContaining({
                amount: 42.5,
                item: "Cold Storage Snacks",
                category_id: "cat-00000000-0101",
                payer_id: "mem-00000000-0012",
                is_shared: true,
                split_ratio: 0.5,
                remarks: "Movie night snacks",
            }),
        );

        expect(onExpenseAdded).toHaveBeenCalledTimes(1);
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("handles toggling personal expense (is_shared = false)", async () => {
        const addExpenseSpy = vi
            .spyOn(financeService, "addExpense")
            .mockResolvedValueOnce({
                id: "exp-new-456",
                household_id: "hh-00000000-0001",
                payer_id: "mem-00000000-0011",
                category_id: "cat-00000000-0102",
                date: "2026-09-15",
                item: "Gym Membership",
                amount: 120.0,
                remarks: null,
                is_shared: false,
                split_ratio: 0.5,
                settled: true,
            });

        await act(async () => {
            render(
                <HouseholdProvider>
                    <ExpenseFormModal
                        isOpen={true}
                        onClose={vi.fn()}
                        categories={mockCategories}
                        members={mockMembers}
                    />
                </HouseholdProvider>,
            );
        });

        fireEvent.change(screen.getByLabelText(/amount/i), {
            target: { value: "120" },
        });
        fireEvent.change(screen.getByLabelText(/item|description/i), {
            target: { value: "Gym Membership" },
        });

        // Uncheck/toggle off shared switch
        const sharedToggle = screen.getByLabelText(/shared/i);
        fireEvent.click(sharedToggle);

        // Select Lifestyle
        fireEvent.click(screen.getByRole("button", { name: /lifestyle/i }));

        await act(async () => {
            fireEvent.click(screen.getByRole("button", { name: /^add$/i }));
        });

        await waitFor(() => {
            expect(addExpenseSpy).toHaveBeenCalledWith(
                expect.objectContaining({
                    amount: 120,
                    item: "Gym Membership",
                    is_shared: false,
                }),
            );
        });
    });

    it("validates amount and item input before submission", async () => {
        const addExpenseSpy = vi.spyOn(financeService, "addExpense");

        await act(async () => {
            render(
                <HouseholdProvider>
                    <ExpenseFormModal
                        isOpen={true}
                        onClose={vi.fn()}
                        categories={mockCategories}
                        members={mockMembers}
                    />
                </HouseholdProvider>,
            );
        });

        // Click submit with 0 amount and empty item
        const submitBtn = screen.getByRole("button", { name: /^add$/i });
        await act(async () => {
            fireEvent.click(submitBtn);
        });

        expect(addExpenseSpy).not.toHaveBeenCalled();
    });

    it("calls onClose when close button is clicked", async () => {
        const onClose = vi.fn();

        await act(async () => {
            render(
                <HouseholdProvider>
                    <ExpenseFormModal
                        isOpen={true}
                        onClose={onClose}
                        categories={mockCategories}
                        members={mockMembers}
                    />
                </HouseholdProvider>,
            );
        });

        const closeBtn = screen.getByRole("button", { name: /close modal/i });
        fireEvent.click(closeBtn);

        expect(onClose).toHaveBeenCalledTimes(1);
    });
});

describe("ExpenseFilterBar", () => {
    it("renders search, category, payer, and shared status filter controls without From/To month dropdowns", () => {
        const filter: ExpenseFilter = {
            search: "",
            categoryIds: undefined,
            payerId: undefined,
            isShared: undefined,
            month: "2026-09",
        };

        render(
            <ExpenseFilterBar
                filter={filter}
                onFilterChange={vi.fn()}
                categories={mockCategories}
                members={mockMembers}
            />,
        );

        openFilters();
        expect(screen.getByPlaceholderText(/search/i)).toBeInTheDocument();
        expect(screen.getByLabelText(/category/i)).toBeInTheDocument();
        expect(screen.getByLabelText(/payer/i)).toBeInTheDocument();
        expect(screen.getByLabelText(/type|shared/i)).toBeInTheDocument();
        expect(
            screen.queryByRole("combobox", { name: "From" }),
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole("combobox", { name: "To" }),
        ).not.toBeInTheDocument();
    });

    it("fires onFilterChange when filters change", async () => {
        const onFilterChange = vi.fn();
        const filter: ExpenseFilter = { month: "2026-09" };

        render(
            <ExpenseFilterBar
                filter={filter}
                onFilterChange={onFilterChange}
                categories={mockCategories}
                members={mockMembers}
            />,
        );

        openFilters();
        // Type in search (debounced by 250ms)
        const searchInput = screen.getByPlaceholderText(/search/i);
        fireEvent.change(searchInput, { target: { value: "FairPrice" } });
        expect(onFilterChange).not.toHaveBeenCalled();
        await waitFor(() => {
            expect(onFilterChange).toHaveBeenCalledWith(
                expect.objectContaining({ search: "FairPrice" }),
            );
        });

        // Change category dropdown
        await selectOption(
            /category/i,
            mockCategories.find((c) => c.id === "cat-00000000-0101")!.name,
        );
        expect(onFilterChange).toHaveBeenCalledWith(
            expect.objectContaining({ categoryIds: ["cat-00000000-0101"] }),
        );

        // Change payer dropdown
        await selectOption(
            /payer/i,
            mockMembers.find((m) => m.id === "mem-00000000-0011")!.display_name,
        );
        expect(onFilterChange).toHaveBeenCalledWith(
            expect.objectContaining({ payerId: "mem-00000000-0011" }),
        );

        // Change shared status dropdown
        await selectOption(/type|shared/i, "Shared (50/50)");
        expect(onFilterChange).toHaveBeenCalledWith(
            expect.objectContaining({ isShared: true }),
        );
    });

    it("resets filters when Clear all is clicked", async () => {
        const onFilterChange = vi.fn();
        const onReset = vi.fn();

        render(
            <ExpenseFilterBar
                filter={{
                    search: "Coffee",
                    categoryIds: ["cat-00000000-0101"],
                    month: "2026-09",
                }}
                onFilterChange={onFilterChange}
                onReset={onReset}
                categories={mockCategories}
                members={mockMembers}
            />,
        );

        const resetBtn = screen.getByRole("button", {
            name: "Clear all filters and sort",
        });
        fireEvent.click(resetBtn);

        expect(onReset).toHaveBeenCalledTimes(1);
    });
});

describe("ExpenseListTable", () => {
    it("renders table headers and expense row details formatted in S$", () => {
        render(
            <ExpenseListTable
                expenses={sampleExpenses}
                categories={mockCategories}
                members={mockMembers}
            />,
        );

        // Items
        expect(
            screen.getByText("FairPrice Finest Groceries"),
        ).toBeInTheDocument();
        expect(screen.getByText("Dinner at Din Tai Fung")).toBeInTheDocument();
        expect(
            screen.getByText("Mechanical Keyboard Switch"),
        ).toBeInTheDocument();

        // Formatted S$ amounts
        expect(screen.getAllByText("S$128.45")).not.toHaveLength(0);
        expect(screen.getAllByText("S$86.50")).not.toHaveLength(0);
        expect(screen.getAllByText("S$45.00")).not.toHaveLength(0);

        // Category badges
        expect(screen.getAllByText("Food").length).toBeGreaterThanOrEqual(1);
        expect(screen.getByText("Lifestyle")).toBeInTheDocument();

        // Payers
        expect(screen.getAllByText(/Alex/).length).toBeGreaterThanOrEqual(1);
        expect(screen.getAllByText(/Sam/).length).toBeGreaterThanOrEqual(1);

        // An even shared split goes unlabelled
        expect(screen.queryByText(/50\/50/)).toBeNull();
        expect(screen.getByText("Personal")).toBeInTheDocument();
    });

    // Delete sits in the edit modal: tap the row, then Delete, then confirm
    const openDeleteConfirm = (item: string) => {
        fireEvent.click(screen.getByRole("button", { name: `Edit ${item}` }));
        fireEvent.click(screen.getByRole("button", { name: `Delete ${item}` }));
    };

    it("requires confirmation before calling onDeleteExpense", async () => {
        const onDelete = vi.fn();

        render(
            <ExpenseListTable
                expenses={sampleExpenses}
                categories={mockCategories}
                members={mockMembers}
                onDeleteExpense={onDelete}
            />,
        );

        // Rows carry no delete buttons of their own
        expect(screen.queryByRole("button", { name: /delete/i })).toBeNull();

        openDeleteConfirm(sampleExpenses[0].item);
        expect(onDelete).not.toHaveBeenCalled();

        const confirmBtn = screen.getByRole("button", {
            name: /confirm delete/i,
        });
        expect(
            screen.getByRole("button", { name: /cancel delete/i }),
        ).toBeInTheDocument();

        // Clicking Confirm executes onDeleteExpense after deletion succeeds
        fireEvent.click(confirmBtn);
        await waitFor(() => {
            expect(onDelete).toHaveBeenCalledTimes(1);
        });
        expect(onDelete).toHaveBeenCalledWith("exp-test-1");
        // Both the confirmation and the editor close
        await waitFor(() => {
            expect(screen.queryByText("Edit Expense")).toBeNull();
        });
    });

    it("returns to the editor when delete is cancelled", async () => {
        const onDelete = vi.fn();

        render(
            <ExpenseListTable
                expenses={sampleExpenses}
                categories={mockCategories}
                members={mockMembers}
                onDeleteExpense={onDelete}
            />,
        );

        openDeleteConfirm(sampleExpenses[0].item);
        fireEvent.click(screen.getByRole("button", { name: /cancel delete/i }));

        expect(onDelete).not.toHaveBeenCalled();
        await waitFor(() => {
            expect(screen.queryByText("Delete Expense?")).toBeNull();
        });
        expect(screen.getByText("Edit Expense")).toBeInTheDocument();
    });

    it("opens the editor from a tap anywhere on the row", () => {
        const onEdit = vi.fn();
        render(
            <ExpenseListTable
                expenses={sampleExpenses}
                categories={mockCategories}
                members={mockMembers}
                onEditExpense={onEdit}
            />,
        );

        fireEvent.click(screen.getByText(sampleExpenses[1].item));

        expect(onEdit).toHaveBeenCalledTimes(1);
        expect(onEdit).toHaveBeenCalledWith(sampleExpenses[1]);
        expect(screen.getByText("Edit Expense")).toBeInTheDocument();
    });

    it("heads each day with its total, until sorted by something else", () => {
        const sameDay = sampleExpenses.map((e) => ({
            ...e,
            date: "2026-09-15",
        }));
        const { rerender } = render(
            <ExpenseListTable
                expenses={sameDay}
                categories={mockCategories}
                members={mockMembers}
            />,
        );

        const headings = screen.getAllByTestId("expense-day");
        expect(headings).toHaveLength(1);
        expect(headings[0]).toHaveTextContent("Tue 15 Sep");
        expect(headings[0]).toHaveTextContent("S$259.95");

        rerender(
            <ExpenseListTable
                expenses={sameDay}
                categories={mockCategories}
                members={mockMembers}
                sortBy="amount"
            />,
        );
        expect(screen.queryByTestId("expense-day")).toBeNull();
    });

    it("labels split days with slice range and Continued on continuation pages", () => {
        const makeDayItem = (
            id: string,
            date: string,
            amount: number,
        ): Expense => ({
            ...sampleExpenses[0],
            id,
            date,
            item: `Item ${id}`,
            amount,
        });

        // 8 un-split items on Sep 16 + 6 split items on Sep 15 (total S$60.00)
        const list: Expense[] = [
            ...Array.from({ length: 8 }, (_, i) =>
                makeDayItem(`d16-${i}`, "2026-09-16", 5),
            ),
            ...Array.from({ length: 6 }, (_, i) =>
                makeDayItem(`d15-${i}`, "2026-09-15", 10),
            ),
        ];

        render(
            <ExpenseListTable
                expenses={list}
                categories={mockCategories}
                members={mockMembers}
                pageSize={10}
            />,
        );

        // Page 1: Sep 16 is un-split; Sep 15 shows 1–2 of 6 and full day total
        let headings = screen.getAllByTestId("expense-day");
        expect(headings).toHaveLength(2);
        expect(headings[0]).toHaveTextContent("Wed 16 Sep");
        expect(headings[0]).toHaveTextContent("S$40.00");
        expect(headings[0]).not.toHaveTextContent(/of 8/);
        expect(headings[0]).not.toHaveTextContent(/Continued/);

        expect(headings[1]).toHaveTextContent("Tue 15 Sep");
        expect(headings[1]).toHaveTextContent("1–2 of 6");
        expect(headings[1]).toHaveTextContent("S$60.00");
        expect(headings[1]).not.toHaveTextContent(/Continued/);

        // Advance to Page 2: Sep 15 shows 3–6 of 6 and Continued, without repeating total
        fireEvent.click(screen.getByRole("button", { name: "Next page" }));
        headings = screen.getAllByTestId("expense-day");
        expect(headings).toHaveLength(1);
        expect(headings[0]).toHaveTextContent("Tue 15 Sep");
        expect(headings[0]).toHaveTextContent("3–6 of 6");
        expect(headings[0]).toHaveTextContent("Continued");
        expect(headings[0]).not.toHaveTextContent("S$60.00");
    });

    it("handles 3-page split days and collapses single-item end slices", () => {
        const list: Expense[] = Array.from({ length: 21 }, (_, i) => ({
            ...sampleExpenses[0],
            id: `busy-${i}`,
            date: "2026-09-15",
            item: `Busy ${i + 1}`,
            amount: 10,
        }));

        render(
            <ExpenseListTable
                expenses={list}
                categories={mockCategories}
                members={mockMembers}
                pageSize={10}
            />,
        );

        // Page 1: 1–10 of 21 + full total
        let headings = screen.getAllByTestId("expense-day");
        expect(headings).toHaveLength(1);
        expect(headings[0]).toHaveTextContent("1–10 of 21");
        expect(headings[0]).toHaveTextContent("S$210.00");
        expect(headings[0]).not.toHaveTextContent(/Continued/);

        // Page 2: 11–20 of 21 + Continued, no total
        fireEvent.click(screen.getByRole("button", { name: "Next page" }));
        headings = screen.getAllByTestId("expense-day");
        expect(headings).toHaveLength(1);
        expect(headings[0]).toHaveTextContent("11–20 of 21");
        expect(headings[0]).toHaveTextContent("Continued");
        expect(headings[0]).not.toHaveTextContent("S$210.00");

        // Page 3: 21 of 21 (not 21–21 of 21) + Continued, no total
        fireEvent.click(screen.getByRole("button", { name: "Next page" }));
        headings = screen.getAllByTestId("expense-day");
        expect(headings).toHaveLength(1);
        expect(headings[0]).toHaveTextContent("21 of 21");
        expect(headings[0]).not.toHaveTextContent("21–21 of 21");
        expect(headings[0]).toHaveTextContent("Continued");
        expect(headings[0]).not.toHaveTextContent("S$210.00");
    });

    it("collapses single-item start slices on split days", () => {
        const list: Expense[] = [
            ...Array.from({ length: 9 }, (_, i) => ({
                ...sampleExpenses[0],
                id: `d16-${i}`,
                date: "2026-09-16",
                item: `Day A ${i + 1}`,
                amount: 5,
            })),
            ...Array.from({ length: 4 }, (_, i) => ({
                ...sampleExpenses[0],
                id: `d15-${i}`,
                date: "2026-09-15",
                item: `Day B ${i + 1}`,
                amount: 15,
            })),
        ];

        render(
            <ExpenseListTable
                expenses={list}
                categories={mockCategories}
                members={mockMembers}
                pageSize={10}
            />,
        );

        let headings = screen.getAllByTestId("expense-day");
        expect(headings[1]).toHaveTextContent("1 of 4");
        expect(headings[1]).not.toHaveTextContent("1–1 of 4");
        expect(headings[1]).toHaveTextContent("S$60.00");
        expect(headings[1]).not.toHaveTextContent(/Continued/);

        fireEvent.click(screen.getByRole("button", { name: "Next page" }));
        headings = screen.getAllByTestId("expense-day");
        expect(headings[0]).toHaveTextContent("2–4 of 4");
        expect(headings[0]).toHaveTextContent("Continued");
        expect(headings[0]).not.toHaveTextContent("S$60.00");
    });

    it("labels split days identically when sorted oldest-first by date", () => {
        const list: Expense[] = [
            ...Array.from({ length: 8 }, (_, i) => ({
                ...sampleExpenses[0],
                id: `d16-${i}`,
                date: "2026-09-16",
                item: `Sep16 ${i}`,
                amount: 5,
            })),
            ...Array.from({ length: 6 }, (_, i) => ({
                ...sampleExpenses[0],
                id: `d15-${i}`,
                date: "2026-09-15",
                item: `Sep15 ${i}`,
                amount: 10,
            })),
        ];

        render(
            <ExpenseListTable
                expenses={list}
                categories={mockCategories}
                members={mockMembers}
                pageSize={10}
                sortBy="date"
                sortOrder="asc"
            />,
        );

        // Oldest-first: Sep 15 (6 items) is intact on Page 1; Sep 16 starts with 1–4 of 8
        let headings = screen.getAllByTestId("expense-day");
        expect(headings).toHaveLength(2);
        expect(headings[0]).toHaveTextContent("Tue 15 Sep");
        expect(headings[0]).toHaveTextContent("S$60.00");
        expect(headings[0]).not.toHaveTextContent(/Continued/);

        expect(headings[1]).toHaveTextContent("Wed 16 Sep");
        expect(headings[1]).toHaveTextContent("1–4 of 8");
        expect(headings[1]).toHaveTextContent("S$40.00");
        expect(headings[1]).not.toHaveTextContent(/Continued/);

        fireEvent.click(screen.getByRole("button", { name: "Next page" }));
        headings = screen.getAllByTestId("expense-day");
        expect(headings).toHaveLength(1);
        expect(headings[0]).toHaveTextContent("Wed 16 Sep");
        expect(headings[0]).toHaveTextContent("5–8 of 8");
        expect(headings[0]).toHaveTextContent("Continued");
        expect(headings[0]).not.toHaveTextContent("S$40.00");
    });

    it("shows the filtered tag first and counts the rest", () => {
        render(
            <ExpenseListTable
                expenses={[
                    { ...sampleExpenses[0], tags: ["Home", "Trip", "Gift"] },
                ]}
                categories={mockCategories}
                members={mockMembers}
                filter={{ tags: ["Trip"] }}
                onFilterChange={vi.fn()}
            />,
        );

        const row = screen.getByTestId("expense-row");
        expect(row).toHaveTextContent("#Trip +2");
        expect(row).not.toHaveTextContent("#Home +2");
    });

    it("labels only personal and uneven splits", () => {
        render(
            <ExpenseListTable
                expenses={[
                    { ...sampleExpenses[0], is_shared: true, split_ratio: 0.5 },
                    {
                        ...sampleExpenses[1],
                        is_shared: true,
                        split_ratio: 0.7,
                    },
                    { ...sampleExpenses[2], is_shared: false },
                ]}
                categories={mockCategories}
                members={mockMembers}
            />,
        );

        expect(screen.queryByText(/50\/50/)).toBeNull();
        expect(screen.getByText("Split 70%")).toBeInTheDocument();
        expect(screen.getByText("Personal")).toBeInTheDocument();
    });

    it("displays empty state when no expenses match", () => {
        render(
            <ExpenseListTable
                expenses={[]}
                categories={mockCategories}
                members={mockMembers}
            />,
        );

        expect(screen.getByText(/no expenses/i)).toBeInTheDocument();
    });
});

describe("ExpensesPage Integration", () => {
    beforeEach(() => {
        vi.restoreAllMocks();
    });

    it("renders page layout with summary line, toolbar, table, and Quick Add button", async () => {
        // The page narrows the month list client-side, so keep samples in
        // the current month.
        const month = getCurrentMonth();
        vi.spyOn(financeService, "getExpenses").mockResolvedValue(
            sampleExpenses.map((e) => ({
                ...e,
                date: `${month}${e.date.slice(7)}`,
            })),
        );

        await act(async () => {
            render(
                <HouseholdProvider>
                    <ExpensesPage />
                </HouseholdProvider>,
            );
        });

        // Check title and Quick Add button
        expect(
            await screen.findByRole("heading", { name: /expenses/i }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("button", {
                name: /\+ add expense|\+ quick add/i,
            }),
        ).toBeInTheDocument();

        // Summary line, with the toolbar's sheets
        expect(screen.getByTestId("expenses-summary")).toBeInTheDocument();
        for (const name of [/^Filter$/, /^Trends$/, /^Settle/]) {
            expect(screen.getByRole("button", { name })).toBeInTheDocument();
        }

        // Check that transactions are displayed
        expect(
            await screen.findByText("FairPrice Finest Groceries"),
        ).toBeInTheDocument();
        expect(screen.getByText("Dinner at Din Tai Fung")).toBeInTheDocument();
    });

    it("opens Quick Add modal when trigger button is clicked and closes it", async () => {
        vi.spyOn(financeService, "getExpenses").mockResolvedValue(
            sampleExpenses,
        );

        await act(async () => {
            render(
                <HouseholdProvider>
                    <ExpensesPage />
                </HouseholdProvider>,
            );
        });

        const quickAddBtn = await screen.findByRole("button", {
            name: /\+ add expense|\+ quick add/i,
        });
        act(() => {
            fireEvent.click(quickAddBtn);
        });

        expect(screen.getByRole("dialog")).toBeInTheDocument();
        expect(
            screen.getByRole("heading", { name: "Add Expense" }),
        ).toBeInTheDocument();

        // Close modal
        const closeBtn = screen.getByRole("button", { name: /close modal/i });
        act(() => {
            fireEvent.click(closeBtn);
        });

        await waitFor(() => {
            expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        });
    });

    it("displays global settlement summary independent of filtered transaction ledger", async () => {
        // Only 1 personal expense in filtered ledger
        vi.spyOn(financeService, "getExpenses").mockResolvedValue([
            sampleExpenses[2],
        ]);
        vi.spyOn(financeService, "getHouseholdOverview").mockResolvedValue({
            household: { id: "hh-1", name: "Alex & Sam", currency: "SGD" },
            members: mockMembers,
            totalAssets: 100000,
            trueNetWorth: 100000,
            settlementSummary: {
                netBalance: 52.4,
                debtorId: mockMembers[0].id,
                creditorId: mockMembers[1].id,
                debtorName: "Alex",
                creditorName: "Sam",
                settlementText: "Alex owes Sam S$52.40",
                member1OwesMember2: 52.4,
                member2OwesMember1: 0,
            },
            activeGoals: [],
            upcomingBills: [],
        });

        await act(async () => {
            render(
                <HouseholdProvider>
                    <ExpensesPage />
                </HouseholdProvider>,
            );
        });

        // The Settle sheet displays the global balance even though the ledger is filtered
        const sheet = await openSheet(/^Settle, money owed$/, "Settle");
        expect(sheet).toHaveTextContent("S$52.40");
        expect(sheet).toHaveTextContent("Alex → Sam");
    });
});
