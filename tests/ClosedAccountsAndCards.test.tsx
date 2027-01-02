/** Closed accounts and cards leave everyday lists; what they owe stays (#512). */

import { act, render, renderHook, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CreditCardTrackerSection } from "../src/components/accounts/CreditCardTrackerSection";
import { HouseholdProvider } from "../src/context/HouseholdContext";
import {
    useAccountsQuery,
    useCloseAccountMutation,
    useClosingSupportQuery,
    useReopenAccountMutation,
} from "../src/hooks/finance/accounts";
import { queryClient } from "../src/lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { AccountsPage } from "../src/pages/AccountsPage";
import { financeService } from "../src/services/financeService";
import { mockFinanceService } from "../src/services/mockFinanceService";

beforeEach(() => {
    window.sessionStorage.setItem("budget_bubby_demo_pin", "true");
    mockFinanceService.resetData();
    queryClient.clear();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-28T04:00:00.000Z"));
});

afterEach(() => {
    vi.useRealTimers();
});

const cashAccounts = async () =>
    (await financeService.getAccounts("household")).filter(
        (a) => a.type === "Cash",
    );

describe("closed accounts", () => {
    it("leave the list while net worth stays the same", async () => {
        const [old, target] = await cashAccounts();
        const renderPage = () =>
            render(
                <HouseholdProvider initialPerspective="household">
                    <MemoryRouter>
                        <AccountsPage />
                    </MemoryRouter>
                </HouseholdProvider>,
            );
        const updateButton = { name: `Update balance for ${old.name}` };

        const first = renderPage();
        await screen.findAllByRole("button", updateButton);
        const header = (await screen.findByTestId("net-worth-header"))
            .textContent;
        first.unmount();

        await financeService.closeAccount(old.id, { moveTo: target.id });
        queryClient.clear();
        renderPage();
        await screen.findAllByRole("button", {
            name: `Update balance for ${target.name}`,
        });
        expect(screen.queryByRole("button", updateButton)).toBeNull();
        await waitFor(() =>
            expect(screen.getByTestId("net-worth-header").textContent).toBe(
                header,
            ),
        );
    });

    it("can be closed and reopened through the hooks", async () => {
        const [old, target] = await cashAccounts();
        const { result } = renderHook(
            () => ({
                support: useClosingSupportQuery(),
                accounts: useAccountsQuery("household"),
                close: useCloseAccountMutation(),
                reopen: useReopenAccountMutation(),
            }),
            {
                wrapper: ({ children }) => (
                    <QueryClientProvider client={queryClient}>
                        {children}
                    </QueryClientProvider>
                ),
            },
        );
        await waitFor(() => expect(result.current.support.data).toBe(true));
        const inCache = () =>
            result.current.accounts.data?.find((a) => a.id === old.id);

        await act(() =>
            result.current.close.mutateAsync({
                id: old.id,
                moveTo: target.id,
            }),
        );
        await waitFor(() => expect(inCache()?.closed_at).toBe("2026-10-28"));
        await act(() => result.current.reopen.mutateAsync(old.id));
        await waitFor(() => expect(inCache()?.closed_at).toBeNull());
        expect(inCache()?.balance).toBe(0);
    });
});

describe("closed cards", () => {
    it("leave the list but keep their unpaid bill payable", async () => {
        const statements = await financeService.getCreditCardStatements();
        const unpaid = statements.find((s) => !s.is_paid)!;
        await financeService.closeCreditCard(unpaid.card_id);

        render(
            <CreditCardTrackerSection members={[]} perspective="household" />,
        );
        const bill = await screen.findByTestId(
            `credit-card-unpaid-${unpaid.card_id}-${unpaid.month}`,
        );
        expect(bill).toHaveTextContent(unpaid.card!.name);
        expect(
            screen.getByRole("button", {
                name: new RegExp(`Mark ${unpaid.card!.name} .* as Paid`),
            }),
        ).toBeEnabled();
        expect(screen.getByTestId("credit-card-list")).not.toHaveTextContent(
            unpaid.card!.name,
        );
    });
});
