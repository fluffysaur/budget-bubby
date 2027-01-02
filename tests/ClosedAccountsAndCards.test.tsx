/** Closed accounts and cards leave everyday lists; what they owe stays (#512). */

import {
    act,
    fireEvent,
    render,
    renderHook,
    screen,
    waitFor,
    within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CloseAccountModal } from "../src/components/accounts/CloseAccountModal";
import { CreditCardTrackerSection } from "../src/components/accounts/CreditCardTrackerSection";
import { HouseholdProvider } from "../src/context/HouseholdContext";
import {
    useAccountsQuery,
    useCloseAccountMutation,
    useClosingSupportQuery,
    useReopenAccountMutation,
} from "../src/hooks/finance/accounts";
import { formatSGD } from "../src/lib/currency";
import { queryClient } from "../src/lib/queryClient";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AccountsPage } from "../src/pages/AccountsPage";
import { financeService } from "../src/services/financeService";
import { mockFinanceService } from "../src/services/mockFinanceService";

beforeEach(async () => {
    // A sheet closed by the last test goes back in history a moment later,
    // which could close the next test's sheet
    await new Promise((resolve) => setTimeout(resolve, 50));
    window.sessionStorage.setItem("budget_bubby_demo_pin", "true");
    mockFinanceService.resetData();
    queryClient.clear();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-28T04:00:00.000Z"));
});

afterEach(() => {
    vi.restoreAllMocks();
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

const renderAccountsPage = () =>
    render(
        <HouseholdProvider initialPerspective="household">
            <MemoryRouter>
                <AccountsPage />
            </MemoryRouter>
        </HouseholdProvider>,
    );

const openCloseSheet = async (name: string) => {
    fireEvent.click(await screen.findByRole("button", { name: /^Edit$/ }));
    fireEvent.click(screen.getByRole("button", { name: `Edit ${name}` }));
    fireEvent.click(
        await screen.findByRole("button", { name: "Close Account" }),
    );
    return screen.findByRole(
        "dialog",
        { name: "Close Account?" },
        { timeout: 5000 },
    );
};

describe("closing an account", () => {
    it("moves the money to the chosen account, then reopens at zero", async () => {
        const cash = await cashAccounts();
        const old = cash[0];
        const target = cash[cash.length - 1];
        renderAccountsPage();
        const sheet = await openCloseSheet(old.name);
        fireEvent.click(
            await within(sheet).findByRole("radio", {
                name: new RegExp(target.name),
            }),
        );
        expect(sheet).toHaveTextContent(
            `${formatSGD(target.balance)} ➜ ${formatSGD(target.balance + old.balance)}`,
        );
        fireEvent.click(within(sheet).getByRole("button", { name: "Close" }));

        fireEvent.click(
            await screen.findByRole("button", { name: /^Closed\s*1$/ }),
        );
        const row = within(screen.getByTestId("closed-section"));
        fireEvent.click(
            await row.findByRole("button", { name: new RegExp(old.name) }),
        );
        fireEvent.click(await screen.findByRole("button", { name: "Reopen" }));
        await waitFor(() =>
            expect(screen.queryByTestId("closed-section")).toBeNull(),
        );
        const after = await financeService.getAccounts("household");
        expect(after.find((a) => a.id === old.id)?.balance).toBe(0);
    });

    it("waits for a choice, with the no-move one first", async () => {
        const [old] = await cashAccounts();
        const spy = vi.spyOn(financeService, "closeAccount");
        renderAccountsPage();
        const sheet = await openCloseSheet(old.name);
        const radios = await within(sheet).findAllByRole("radio");
        expect(radios[0]).toHaveAccessibleName("Spent or already updated");
        radios.forEach((radio) => expect(radio).not.toBeChecked());
        const close = within(sheet).getByRole("button", { name: "Close" });
        expect(close).toBeDisabled();
        fireEvent.click(radios[0]);
        expect(close).toBeEnabled();
        expect(spy).not.toHaveBeenCalled();
    });

    it("can't close while the other accounts fail to load", async () => {
        const [old] = await cashAccounts();
        vi.spyOn(financeService, "getAccounts").mockRejectedValue(
            new Error("offline"),
        );
        render(
            <QueryClientProvider
                client={
                    new QueryClient({
                        defaultOptions: { queries: { retry: false } },
                    })
                }
            >
                <HouseholdProvider initialPerspective="household">
                    <CloseAccountModal account={old} onClose={() => {}} />
                </HouseholdProvider>
            </QueryClientProvider>,
        );
        expect(
            await screen.findByRole(
                "button",
                { name: "Retry" },
                { timeout: 5000 },
            ),
        ).toBeInTheDocument();
        expect(screen.queryByRole("radio")).toBeNull();
        expect(screen.getByRole("button", { name: "Close" })).toBeDisabled();
    });

    it("keeps the choice when the save fails", async () => {
        const [old] = await cashAccounts();
        const spy = vi
            .spyOn(financeService, "closeAccount")
            .mockRejectedValueOnce(new Error("offline"));
        renderAccountsPage();
        const sheet = await openCloseSheet(old.name);
        const spent = await within(sheet).findByRole("radio", {
            name: "Spent or already updated",
        });
        fireEvent.click(spent);
        fireEvent.click(within(sheet).getByRole("button", { name: "Close" }));
        expect(await within(sheet).findByRole("alert")).toHaveTextContent(
            "Nothing changed. Try again.",
        );
        expect(spent).toBeChecked();
        fireEvent.click(
            within(sheet).getByRole("button", { name: "Try Again" }),
        );
        await waitFor(() =>
            expect(spy).toHaveBeenLastCalledWith(old.id, { moveTo: null }),
        );
    });

    it("skips the list when nothing is left", async () => {
        const [old] = await cashAccounts();
        await financeService.updateAccountBalance(old.id, 0);
        renderAccountsPage();
        const sheet = await openCloseSheet(old.name);
        expect(within(sheet).queryByRole("radio")).toBeNull();
    });

    it("is offered instead of deleting", async () => {
        const [old] = await cashAccounts();
        renderAccountsPage();
        fireEvent.click(await screen.findByRole("button", { name: /^Edit$/ }));
        fireEvent.click(
            screen.getByRole("button", { name: `Edit ${old.name}` }),
        );
        fireEvent.click(await screen.findByRole("button", { name: "Delete" }));
        fireEvent.click(
            await screen.findByRole("button", { name: "Close Instead" }),
        );
        expect(
            await screen.findByRole("dialog", { name: "Close Account?" }),
        ).toBeInTheDocument();
    });

    it("is hidden until the database supports it", async () => {
        const [old] = await cashAccounts();
        vi.spyOn(financeService, "supportsClosing").mockResolvedValue(false);
        renderAccountsPage();
        fireEvent.click(await screen.findByRole("button", { name: /^Edit$/ }));
        fireEvent.click(
            screen.getByRole("button", { name: `Edit ${old.name}` }),
        );
        await screen.findByRole("button", { name: "Delete" });
        expect(
            screen.queryByRole("button", { name: "Close Account" }),
        ).toBeNull();
    });
});

describe("closed cards", () => {
    const renderCards = () =>
        render(
            <CreditCardTrackerSection members={[]} perspective="household" />,
        );

    it("keeps its tile until the last bill is paid, then folds away", async () => {
        const statements = await financeService.getCreditCardStatements();
        const unpaid = statements.find((s) => !s.is_paid)!;
        const name = unpaid.card!.name;
        renderCards();

        fireEvent.click(
            await screen.findByRole("button", { name: new RegExp(`^${name}`) }),
        );
        fireEvent.click(
            await screen.findByRole("button", { name: `Edit ${name}` }),
        );
        fireEvent.click(
            await screen.findByRole("button", { name: "Close Card" }),
        );
        const sheet = await screen.findByRole("dialog", {
            name: "Close Card?",
        });
        expect(sheet).toHaveTextContent("still to pay");
        fireEvent.click(within(sheet).getByRole("button", { name: "Close" }));

        const tile = await screen.findByTestId(
            `credit-card-card-${unpaid.card_id}`,
        );
        await waitFor(() =>
            expect(tile).toHaveTextContent("Closed, last bill due"),
        );
        // The bill is on the tile only
        expect(
            screen.queryByTestId(
                `credit-card-unpaid-${unpaid.card_id}-${unpaid.month}`,
            ),
        ).toBeNull();

        fireEvent.click(
            within(tile).getByRole("button", {
                name: `Mark ${name} statement as Paid`,
            }),
        );
        fireEvent.click(await screen.findByRole("button", { name: "Confirm" }));
        await waitFor(() =>
            expect(
                screen.queryByTestId(`credit-card-card-${unpaid.card_id}`),
            ).toBeNull(),
        );
        expect(
            screen.getByRole("button", { name: /^Closed\s*1$/ }),
        ).toBeInTheDocument();
    });
});
