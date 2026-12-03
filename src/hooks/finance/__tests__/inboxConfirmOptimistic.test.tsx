import { describe, expect, it, vi, beforeEach } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { useConfirmInboxItemMutation } from "../inbox";
import { keys } from "../../../lib/queryKeys";
import { financeService } from "../../../services/financeService";
import type {
    Expense,
    InboxItemsResult,
    InboxSummary,
} from "../../../types/finance";

vi.mock("../../../lib/inbox/inboxConfirm", () => ({
    afterInboxConfirmed: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../../../services/offlineSyncQueue", () => ({
    isOnline: () => true,
}));

function setup(confirmImpl: () => Promise<string>) {
    vi.spyOn(financeService, "confirmInboxItem").mockImplementation(confirmImpl);

    const qc = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });

    const monthKey = keys.expenses.list({ month: "2026-12" });
    const otherMonthKey = keys.expenses.list({ month: "2026-11" });
    const summaryKey = keys.inbox.summary("m1");

    qc.setQueryData<InboxItemsResult>(keys.inbox.items, {
        available: true,
        items: [
            {
                id: "inbox-1",
                household_id: "hh-1",
                member_id: "m1",
                source: "wallet",
                merchant: "Coffee Shop",
                merchant_key: "coffee shop",
                amount: 5.5,
                currency: "SGD",
                captured_at: "2026-12-03T10:00:00Z",
                status: "pending",
            },
        ],
    });
    qc.setQueryData<InboxSummary>(summaryKey, {
        available: true,
        pendingCount: 1,
        pendingTotalSgd: 5.5,
        oldestCapturedAt: "2026-12-03T10:00:00Z",
    });
    qc.setQueryData<Expense[]>(keys.expenses.every, []);
    qc.setQueryData<Expense[]>(monthKey, []);
    qc.setQueryData<Expense[]>(otherMonthKey, []);

    const wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useConfirmInboxItemMutation(), {
        wrapper,
    });

    return { qc, result, monthKey, otherMonthKey, summaryKey };
}

describe("useConfirmInboxItemMutation", () => {
    beforeEach(() => {
        vi.restoreAllMocks();
    });

    it("optimistically adds confirmed expense to matching expense caches", async () => {
        let resolveConfirm!: (id: string) => void;
        const { qc, result, monthKey, otherMonthKey, summaryKey } = setup(
            () => new Promise<string>((r) => (resolveConfirm = r)),
        );

        act(() => {
            result.current.mutate({
                item: {
                    id: "inbox-1",
                    merchant_key: "coffee shop",
                    suggested_category_id: "cat-1",
                },
                input: {
                    amount: 5.5,
                    category_id: "cat-1",
                    payer_id: "m1",
                    date: "2026-12-03",
                    item: "Coffee Shop",
                    is_shared: false,
                },
                via: "swipe",
                guessedCategoryId: "cat-1",
            });
        });

        await waitFor(() => {
            expect(qc.getQueryData<Expense[]>(keys.expenses.every)).toHaveLength(
                1,
            );
            expect(qc.getQueryData<Expense[]>(monthKey)).toHaveLength(1);
        });

        expect(qc.getQueryData<Expense[]>(otherMonthKey)).toHaveLength(0);
        expect(
            qc.getQueryData<InboxItemsResult>(keys.inbox.items)?.items,
        ).toHaveLength(0);
        expect(qc.getQueryData<InboxSummary>(summaryKey)?.pendingCount).toBe(0);

        await act(async () => resolveConfirm("exp-1"));
    });

    it("rolls back expense and inbox caches when confirmation fails", async () => {
        const { qc, result, monthKey, summaryKey } = setup(() =>
            Promise.reject(new Error("network failed")),
        );

        await act(async () => {
            await result.current
                .mutateAsync({
                    item: {
                        id: "inbox-1",
                        merchant_key: "coffee shop",
                        suggested_category_id: "cat-1",
                    },
                    input: {
                        amount: 5.5,
                        category_id: "cat-1",
                        payer_id: "m1",
                        date: "2026-12-03",
                        item: "Coffee Shop",
                        is_shared: false,
                    },
                    via: "swipe",
                    guessedCategoryId: "cat-1",
                })
                .catch(() => undefined);
        });

        expect(qc.getQueryData<Expense[]>(keys.expenses.every)).toHaveLength(0);
        expect(qc.getQueryData<Expense[]>(monthKey)).toHaveLength(0);
        expect(
            qc.getQueryData<InboxItemsResult>(keys.inbox.items)?.items,
        ).toHaveLength(1);
        expect(qc.getQueryData<InboxSummary>(summaryKey)?.pendingCount).toBe(1);
    });
});
