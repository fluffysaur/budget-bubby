import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LazyMotion, domAnimation } from "motion/react";
import { InboxSheet } from "../InboxSheet";
import { financeService } from "../../../services/financeService";
import { keys } from "../../../lib/queryKeys";
import * as loggedInMemberModule from "../../../hooks/useLoggedInMember";
import * as settingsModule from "../../../hooks/useSettings";
import * as dateUtils from "../../../lib/dateUtils";
import type { InboxItemsResult } from "../../../types/finance";

function renderSheet(isOpen: boolean, qc: QueryClient) {
    return render(
        <LazyMotion features={domAnimation}>
            <QueryClientProvider client={qc}>
                <MemoryRouter>
                    <InboxSheet isOpen={isOpen} onClose={vi.fn()} />
                </MemoryRouter>
            </QueryClientProvider>
        </LazyMotion>,
    );
}

describe("InboxSheet scoped expense queries", () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        vi.spyOn(dateUtils, "getTodayDateString").mockReturnValue("2026-11-15");
        vi.spyOn(loggedInMemberModule, "useLoggedInMember").mockReturnValue({
            me: {
                id: "m1",
                household_id: "hh-1",
                display_name: "Alex",
                role: "owner",
            },
            members: [
                {
                    id: "m1",
                    household_id: "hh-1",
                    display_name: "Alex",
                    role: "owner",
                },
            ],
        });
        vi.spyOn(settingsModule, "useSettings").mockReturnValue({
            openSettings: vi.fn(),
        });
        vi.spyOn(financeService, "getCategories").mockResolvedValue([]);
        vi.spyOn(financeService, "getMerchantRules").mockResolvedValue([]);
        vi.spyOn(financeService, "getGoals").mockResolvedValue([]);
        vi.spyOn(financeService, "listCaptureTokens").mockResolvedValue({
            available: true,
            tokens: [],
        });
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("does not fetch expenses while closed and fetches only a bounded window when opened", async () => {
        const inboxResult: InboxItemsResult = {
            available: true,
            items: [
                {
                    id: "inbox-old",
                    household_id: "hh-1",
                    member_id: "m1",
                    source: "wallet",
                    merchant: "Old Cafe",
                    merchant_key: "old cafe",
                    amount: 12,
                    currency: "SGD",
                    captured_at: "2026-06-01T00:30:00+08:00",
                    status: "pending",
                },
            ],
        };
        vi.spyOn(financeService, "getInboxItems").mockResolvedValue(
            inboxResult,
        );
        const getExpensesSpy = vi
            .spyOn(financeService, "getExpenses")
            .mockResolvedValue([]);

        const qc = new QueryClient({
            defaultOptions: { queries: { retry: false } },
        });

        const { rerender } = renderSheet(false, qc);

        await waitFor(() => {
            expect(qc.getQueryData(keys.inbox.items)).toEqual(inboxResult);
        });
        expect(getExpensesSpy).not.toHaveBeenCalled();

        rerender(
            <LazyMotion features={domAnimation}>
                <QueryClientProvider client={qc}>
                    <MemoryRouter>
                        <InboxSheet isOpen={true} onClose={vi.fn()} />
                    </MemoryRouter>
                </QueryClientProvider>
            </LazyMotion>,
        );

        await waitFor(() => {
            expect(getExpensesSpy).toHaveBeenCalled();
        });

        // Must never fetch unbounded full history; extends back to 2026-05 for ±1 day around 2026-06-01
        expect(getExpensesSpy).not.toHaveBeenCalledWith();
        expect(getExpensesSpy).not.toHaveBeenCalledWith(undefined);
        expect(getExpensesSpy).toHaveBeenCalledWith({
            startMonth: "2026-05",
            endMonth: "2026-11",
        });
        expect(qc.getQueryState(keys.expenses.every)).toBeUndefined();
    });
});
