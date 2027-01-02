/** The cards' data and the counts for your half of shared spends (#514). */

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
    act,
    fireEvent,
    render,
    renderHook,
    screen,
    waitFor,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ExpenseFormModal } from "../src/components/expenses/ExpenseFormModal";
import { AuthProvider } from "../src/context/AuthContext";
import { HouseholdProvider } from "../src/context/HouseholdContext";
import {
    useHalvesToSort,
    useSetSharedCategoryRuleMutation,
    useSortSharedHalfMutation,
    useSortSummary,
} from "../src/hooks/finance/sharedHalves";
import { computeRemindersFrom } from "../src/lib/reminders/engine";
import { financeService } from "../src/services/financeService";
import { mockFinanceService } from "../src/services/mockFinanceService";
import type { Expense } from "../src/types/finance";

const flag = vi.hoisted(() => ({ on: true }));
vi.mock("../src/lib/inbox/yourHalf", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../src/lib/inbox/yourHalf")>()),
    get HALVES_IN_SORT() {
        return flag.on;
    },
}));

let hobbies: string;
let fun: string;
let me: string;
let partner: string;

const addSpend = (item: string) =>
    mockFinanceService.addExpense({
        payer_id: partner,
        category_id: hobbies,
        date: "2026-02-03",
        item,
        amount: 30,
        is_shared: true,
    });

function wrapper({ children }: { children: ReactNode }) {
    return (
        <QueryClientProvider client={client}>
            <AuthProvider>
                <HouseholdProvider>{children}</HouseholdProvider>
            </AuthProvider>
        </QueryClientProvider>
    );
}
let client: QueryClient;

beforeEach(async () => {
    localStorage.clear();
    flag.on = true;
    mockFinanceService.resetData();
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { members } = await mockFinanceService.getHouseholdOverview();
    [me, partner] = members.map((m) => m.id);
    hobbies = (
        await mockFinanceService.addCategory({
            name: "Archery",
            member_id: partner,
        })
    ).id;
    fun = (await mockFinanceService.addCategory({ name: "Treats", member_id: me }))
        .id;
});
afterEach(() => vi.restoreAllMocks());

const names = (halves: Expense[]) => halves.map((e) => e.item).sort();

describe("useHalvesToSort", () => {
    it("lists my halves from any month and takes one off as it is sorted", async () => {
        const a = await addSpend("A");
        await addSpend("B");
        const { result } = renderHook(
            () => ({
                cards: useHalvesToSort(),
                sort: useSortSharedHalfMutation(),
                always: useSetSharedCategoryRuleMutation(),
            }),
            { wrapper },
        );
        await waitFor(() =>
            expect(names(result.current.cards.halves)).toEqual(["A", "B"]),
        );
        expect(result.current.cards.supported).toBe(true);

        const half = { expense_id: a.id, member_id: me };
        await act(() =>
            result.current.sort.mutateAsync({ ...half, category_id: fun }),
        );
        await waitFor(() =>
            expect(names(result.current.cards.halves)).toEqual(["B"]),
        );
        // Undo
        await act(() =>
            result.current.sort.mutateAsync({ ...half, category_id: null }),
        );
        await waitFor(() =>
            expect(names(result.current.cards.halves)).toEqual(["A", "B"]),
        );
        await act(() =>
            result.current.always.mutateAsync({
                member_id: me,
                source_category_id: hobbies,
                category_id: fun,
            }),
        );
        await waitFor(() => expect(result.current.cards.halves).toEqual([]));
    });

    it("brings back only the card that failed to save", async () => {
        const a = await addSpend("A");
        await addSpend("B");
        const { result } = renderHook(
            () => ({
                cards: useHalvesToSort(),
                sort: useSortSharedHalfMutation({ quiet: true }),
            }),
            { wrapper },
        );
        await waitFor(() =>
            expect(result.current.cards.halves).toHaveLength(2),
        );
        vi.spyOn(financeService, "sortSharedHalf").mockRejectedValue(
            new Error("no"),
        );
        await act(async () => {
            await result.current.sort
                .mutateAsync({
                    expense_id: a.id,
                    member_id: me,
                    category_id: fun,
                })
                .catch(() => {});
        });
        await waitFor(() =>
            expect(names(result.current.cards.halves)).toEqual(["A", "B"]),
        );
    });

    it("asks for nothing before the migration", async () => {
        await addSpend("A");
        const overview = await mockFinanceService.getHouseholdOverview();
        vi.spyOn(financeService, "getHouseholdOverview").mockResolvedValue({
            ...overview,
            members: overview.members.map((m) => ({
                ...m,
                shared_sort_since: undefined,
            })),
        });
        const unsorted = vi.spyOn(financeService, "getUnsortedHalves");
        const { result } = renderHook(
            () => ({ cards: useHalvesToSort(), summary: useSortSummary() }),
            { wrapper },
        );
        await waitFor(() =>
            expect(result.current.summary.data?.pendingCount).toBe(3),
        );
        expect(result.current.cards).toMatchObject({
            supported: false,
            halves: [],
        });
        expect(unsorted).not.toHaveBeenCalled();
    });
});

describe("Sort counts", () => {
    it.each([
        [true, 4],
        [false, 3],
    ])("with halves in Sort: %s, count %i", async (on, count) => {
        flag.on = on;
        await addSpend("A");
        const seen = new Set<number>();
        const { result } = renderHook(
            () => {
                const summary = useSortSummary();
                if (summary.data) seen.add(summary.data.pendingCount);
                return summary;
            },
            { wrapper },
        );
        await waitFor(() =>
            expect(result.current.data?.pendingCount).toBe(count),
        );
        // Never the captures alone first, which would read as a new arrival
        expect([...seen]).toEqual([count]);

        const reminders = await computeRemindersFrom(mockFinanceService, {
            memberId: me,
            currentHour: 23,
        });
        expect(
            reminders.find((r) => r.type === "inbox_pending")?.title,
        ).toBe(`${count} Purchases to Sort`);
    });
});

describe("the expense form", () => {
    it("doesn't send My Category back when it wasn't touched", async () => {
        const opened = await addSpend("A");
        const update = vi.spyOn(financeService, "updateExpense");
        render(
            <ExpenseFormModal
                isOpen
                onClose={vi.fn()}
                expense={opened}
                categories={await mockFinanceService.getCategories()}
                members={
                    (await mockFinanceService.getHouseholdOverview()).members
                }
                goals={[]}
            />,
            { wrapper },
        );
        // Sorted on the other phone while this form is open
        await mockFinanceService.sortSharedHalf({
            expense_id: opened.id,
            member_id: me,
            category_id: fun,
        });
        await act(async () => {
            fireEvent.click(screen.getByRole("button", { name: /save/i }));
        });
        await waitFor(() => expect(update).toHaveBeenCalled());
        expect(update.mock.calls[0][1]).not.toHaveProperty(
            "partner_category_id",
        );
        const saved = (await mockFinanceService.getExpenses()).find(
            (e) => e.id === opened.id,
        );
        expect(saved?.partner_category_id).toBe(fun);
    });
});
