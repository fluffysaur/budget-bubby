/** Linking a spend to a recurring item: the form, Spend list and deleting. */

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ExpenseFormModal } from "../src/components/expenses/ExpenseFormModal";
import { ExpenseListTable } from "../src/components/expenses/ExpenseListTable";
import { DeleteRecurringModal } from "../src/components/recurring/DeleteRecurringModal";
import { mockCategories, mockMembers } from "../src/data/mockSeedData";
import { financeService } from "../src/services/financeService";
import type { Expense, RecurringItem } from "../src/types/finance";

const me = mockMembers[0];
const category = mockCategories.find((c) => c.name === "Lifestyle")!;

const makeItem = (overrides: Partial<RecurringItem>): RecurringItem => ({
    id: "r-music",
    household_id: me.household_id,
    owner_id: "joint",
    type: "subscription",
    name: "Music Plan",
    amount: 20,
    frequency: "monthly",
    payment_month: null,
    start_date: null,
    end_date: null,
    notes: null,
    monthly_amortized_amount: 20,
    due_day: 15,
    category_id: category.id,
    ...overrides,
});

const music = makeItem({});
const yearly = makeItem({
    id: "r-cloud",
    name: "Cloud Storage",
    amount: 120,
    frequency: "annually",
    payment_month: 10,
    monthly_amortized_amount: 10,
});

const makeSpend = (overrides: Partial<Expense>): Expense => ({
    id: "e1",
    household_id: me.household_id,
    payer_id: me.id,
    category_id: category.id,
    date: "2026-10-15",
    time: "12:00",
    item: "Music Plan",
    amount: 23,
    remarks: null,
    is_shared: false,
    split_ratio: 0,
    settled: false,
    tags: [],
    goal_id: null,
    ...overrides,
});

function renderForm(
    props: Partial<React.ComponentProps<typeof ExpenseFormModal>> = {},
) {
    return render(
        <QueryClientProvider
            client={
                new QueryClient({
                    defaultOptions: { queries: { retry: false } },
                })
            }
        >
            <ExpenseFormModal
                isOpen
                onClose={vi.fn()}
                categories={mockCategories}
                members={mockMembers}
                goals={[]}
                {...props}
            />
        </QueryClientProvider>,
    );
}

const linkRow = () =>
    screen.findByRole("button", { name: "Pays for a recurring item" });

async function pick(name: RegExp) {
    fireEvent.click(await linkRow());
    const sheet = await screen.findByTestId("pays-for-sheet");
    fireEvent.click(await within(sheet).findByRole("button", { name }));
}

const save = (name: RegExp) =>
    act(async () => {
        fireEvent.click(screen.getByRole("button", { name }));
    });

describe("Pays for in the expense form", () => {
    beforeEach(() => {
        localStorage.clear();
        vi.spyOn(financeService, "supportsSpendLinks").mockResolvedValue(true);
        vi.spyOn(financeService, "getRecurringItems").mockResolvedValue([
            music,
            yearly,
        ]);
    });
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("stays hidden until the database can store links", async () => {
        vi.mocked(financeService.supportsSpendLinks).mockResolvedValue(false);
        renderForm();
        await waitFor(() =>
            expect(financeService.supportsSpendLinks).toHaveBeenCalled(),
        );
        expect(
            screen.queryByRole("button", { name: "Pays for a recurring item" }),
        ).not.toBeInTheDocument();
        expect(financeService.getRecurringItems).not.toHaveBeenCalled();
    });

    it("fills in the category and sharing, and saves the nearest due date", async () => {
        const update = vi
            .spyOn(financeService, "updateExpense")
            .mockImplementation(async (_id, u) => makeSpend(u as Expense));
        renderForm({
            expense: makeSpend({ date: "2026-10-16", category_id: null }),
        });
        await pick(/Music Plan/);

        expect(screen.getByTestId("recurring-ticket")).toHaveTextContent(
            "Music Plan",
        );
        expect(screen.getByTestId("pays-for-note")).toHaveTextContent(
            /Counts S?\$?23.* in October, not S?\$?20/,
        );
        await save(/^Save/);
        expect(update).toHaveBeenCalledWith(
            "e1",
            expect.objectContaining({
                recurring_item_id: "r-music",
                recurring_due_on: "2026-10-15",
                category_id: category.id,
                is_shared: true,
            }),
        );
    });

    it("says a yearly payment adds nothing", async () => {
        renderForm({ expense: makeSpend({ amount: 120 }) });
        await pick(/Cloud Storage/);
        expect(screen.getByTestId("pays-for-note")).toHaveTextContent(
            /Already planned at .*10.* a month, so it adds .*0/,
        );
    });

    it("unlinks with the ✕, and leaves an untouched link alone", async () => {
        const update = vi
            .spyOn(financeService, "updateExpense")
            .mockResolvedValue(makeSpend({}));
        const linked = makeSpend({
            recurring_item_id: "r-music",
            recurring_due_on: "2026-09-15",
        });
        const first = renderForm({ expense: linked });
        await screen.findByTestId("recurring-ticket");
        await save(/^Save/);
        expect(update.mock.calls[0][1]).not.toHaveProperty("recurring_item_id");
        first.unmount();

        renderForm({ expense: linked });
        fireEvent.click(
            await screen.findByRole("button", { name: "Not for Music Plan" }),
        );
        expect(await linkRow()).toBeInTheDocument();
        await save(/^Save/);
        expect(update.mock.calls[1][1]).toMatchObject({
            recurring_item_id: null,
            recurring_due_on: null,
        });
    });

    it("opens a new subscription filled in from the spend", async () => {
        renderForm({ expense: makeSpend({ item: "News Site", amount: 9 }) });
        fireEvent.click(await linkRow());
        fireEvent.click(
            await screen.findByRole("button", { name: "New Subscription" }),
        );
        expect(
            (await screen.findAllByDisplayValue("News Site")).length,
        ).toBeGreaterThan(1);
    });
});

describe("linked spends in the Spend list", () => {
    it("marks them, and leaves already planned ones out of the day total", () => {
        render(
            <ExpenseListTable
                expenses={[
                    makeSpend({ recurring_item_id: "r-music" }),
                    makeSpend({
                        id: "e2",
                        item: "Cloud Storage",
                        amount: 120,
                        recurring_item_id: "r-cloud",
                    }),
                ]}
                categories={mockCategories}
                members={mockMembers}
                goals={[]}
                recurringItems={[music, yearly]}
            />,
        );
        const marks = screen.getAllByTestId("expense-recurring-mark");
        expect(marks).toHaveLength(2);
        expect(screen.getByText("Already planned")).toBeInTheDocument();
        expect(document.body.textContent).not.toContain("143");
    });
});

describe("deleting a recurring item with payments", () => {
    const paid = makeItem({
        payments: [
            {
                expense_id: "e1",
                due_on: "2026-10-15",
                date: "2026-10-15",
                amount: 23,
            },
        ] as RecurringItem["payments"],
    });
    const handlers = () => ({
        onClose: vi.fn(),
        onEnd: vi.fn().mockResolvedValue(undefined),
        onDelete: vi.fn().mockResolvedValue(undefined),
    });

    it("offers to end it first, with deleting one tap away", async () => {
        const h = handlers();
        render(<DeleteRecurringModal item={paid} {...h} />);
        await save(/^End It$/);
        expect(h.onEnd).toHaveBeenCalledOnce();
        expect(h.onDelete).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole("button", { name: "Delete Anyway" }));
        expect(
            await screen.findByText(/Its 1 payment stays as a normal spend/),
        ).toBeInTheDocument();
        await save(/^Delete$/);
        expect(h.onDelete).toHaveBeenCalledOnce();
    });

    it("just confirms when there are no payments, or it has ended", () => {
        const first = render(
            <DeleteRecurringModal item={music} {...handlers()} />,
        );
        expect(screen.getByText("Delete Recurring?")).toBeInTheDocument();
        first.unmount();
        render(
            <DeleteRecurringModal
                item={{ ...paid, end_date: "2026-10-31" }}
                {...handlers()}
            />,
        );
        expect(screen.queryByText("End It Instead?")).not.toBeInTheDocument();
    });
});
