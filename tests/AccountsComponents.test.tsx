/**
 * Unit & Integration Tests for Task 8: Accounts, Balances & Net Worth Growth Center
 * - AccountCard
 * - AccountGroupList
 * - UpdateBalanceModal
 * - NetWorthChart
 * - AccountsPage
 */

import {
    render,
    screen,
    fireEvent,
    waitFor,
    act,
    within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { getSelectTrigger } from "./helpers/select";
import { closeSheet, openSheet } from "./helpers/sheet";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { HouseholdProvider } from "../src/context/HouseholdContext";
import { AccountCard } from "../src/components/accounts/AccountCard";
import { AccountGroupList } from "../src/components/accounts/AccountGroupList";
import { UpdateBalanceModal } from "../src/components/accounts/UpdateBalanceModal";
import { AddAccountModal } from "../src/components/accounts/AddAccountModal";
import { EditAccountModal } from "../src/components/accounts/EditAccountModal";
import { DeleteAccountModal } from "../src/components/accounts/DeleteAccountModal";
import {
    NetWorthChart,
    type NetWorthDataPoint,
} from "../src/components/accounts/NetWorthChart";
import { AccountsPage } from "../src/pages/AccountsPage";
import { financeService } from "../src/services/financeService";
import { formatSGD } from "../src/lib/currency";
import type { Account } from "../src/types/finance";

// Mock ResizeObserver for jsdom environment
class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
}
globalThis.ResizeObserver = ResizeObserverMock as any;

// Mock ResponsiveContainer for Recharts so children render inside jsdom
vi.mock("recharts", async (importOriginal) => {
    const original = await importOriginal<typeof import("recharts")>();
    return {
        ...original,
        ResponsiveContainer: ({ children }: any) => (
            <div
                className="recharts-responsive-container"
                style={{ width: 800, height: 400 }}
            >
                {children}
            </div>
        ),
    };
});

const sampleAccounts: Account[] = [
    {
        id: "acc-1",
        household_id: "hh-1",
        owner_id: "mem-1",
        name: "UOB Lady's Savings",
        type: "Cash",
        balance: 10000.0,
        currency: "SGD",
        institution: "UOB",
        is_joint: false,
        notes: "Emergency fund stash",
        updated_at: "2026-09-15T00:00:00.000Z",
    },
    {
        id: "acc-2",
        household_id: "hh-1",
        owner_id: "mem-1",
        name: "SGX CDP Equities",
        type: "Investment",
        balance: 24000.0,
        currency: "SGD",
        institution: "SGX CDP",
        is_joint: false,
        updated_at: "2026-09-15T00:00:00.000Z",
    },
    {
        id: "acc-3",
        household_id: "hh-1",
        owner_id: "mem-1",
        name: "CPF Ordinary Account",
        type: "CPF",
        balance: 50000.0,
        currency: "SGD",
        institution: "CPF",
        is_joint: false,
        updated_at: "2026-09-15T00:00:00.000Z",
    },
    {
        id: "acc-4",
        household_id: "hh-1",
        owner_id: "mem-2",
        name: "Joint House Savings",
        type: "Cash",
        balance: 16000.0,
        currency: "SGD",
        institution: "OCBC",
        is_joint: true,
        notes: "For condo reno",
        updated_at: "2026-09-15T00:00:00.000Z",
    },
];

describe("AccountCard", () => {
    it("renders account name, institution logo, type badge, formatted balance, and updated timestamp", () => {
        const acc = sampleAccounts[0];
        render(<AccountCard account={acc} />);

        expect(screen.getByText("UOB Lady's Savings")).toBeInTheDocument();
        expect(screen.getByRole("img", { name: "UOB" })).toHaveAttribute(
            "src",
            expect.stringContaining("logos/uob.png"),
        );
        expect(screen.getByText("Cash")).toBeInTheDocument();
        expect(screen.getByText(formatSGD(10000.0))).toBeInTheDocument();
        expect(screen.getByText("Emergency fund stash")).toBeInTheDocument();
        // Verify "Update Balance" button exists
        expect(
            screen.getByRole("button", { name: /update balance/i }),
        ).toBeInTheDocument();
    });

    it("displays Joint badge when is_joint is true, and does not show when false", () => {
        const jointAcc = sampleAccounts[3]; // is_joint: true
        const nonJointAcc = sampleAccounts[0]; // is_joint: false

        const { rerender } = render(<AccountCard account={jointAcc} />);
        expect(screen.getByText("Joint")).toBeInTheDocument();

        rerender(<AccountCard account={nonJointAcc} />);
        expect(screen.queryByText("Joint")).not.toBeInTheDocument();
    });

    it("triggers onUpdateBalance callback with account when button is clicked", () => {
        const acc = sampleAccounts[0];
        const onUpdateBalance = vi.fn();
        render(<AccountCard account={acc} onUpdateBalance={onUpdateBalance} />);

        const updateBtn = screen.getByRole("button", {
            name: /update balance/i,
        });
        fireEvent.click(updateBtn);

        expect(onUpdateBalance).toHaveBeenCalledTimes(1);
        expect(onUpdateBalance).toHaveBeenCalledWith(acc);
    });
});

describe("AccountGroupList", () => {
    it("groups accounts into Cash and Investments & CPF, each with its total", () => {
        // Cash = 10,000 + 16,000; Investments & CPF = 24,000 + 50,000
        render(<AccountGroupList accounts={sampleAccounts} />);

        expect(
            screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent),
        ).toEqual(["Cash", "Investments & CPF"]);
        expect(screen.getByText(formatSGD(26000))).toBeInTheDocument();
        expect(screen.getByText(formatSGD(74000))).toBeInTheDocument();

        expect(screen.getByText("UOB Lady's Savings")).toBeInTheDocument();
        expect(screen.getByText("SGX CDP Equities")).toBeInTheDocument();
        expect(screen.getByText("CPF Ordinary Account")).toBeInTheDocument();
        expect(screen.getByText("Joint House Savings")).toBeInTheDocument();
    });

    it("adds an Other section only when such accounts exist", () => {
        render(
            <AccountGroupList
                accounts={[
                    ...sampleAccounts,
                    {
                        ...sampleAccounts[0],
                        id: "acc-5",
                        name: "Gold",
                        type: "Other",
                    },
                ]}
            />,
        );
        expect(
            screen.getByRole("heading", { level: 2, name: "Other" }),
        ).toBeInTheDocument();
    });

    it.each(["OA", "SA", "MA"] as const)(
        "marks a CPF row as %s whatever it is called",
        (kind) => {
            render(
                <AccountGroupList
                    accounts={[
                        {
                            ...sampleAccounts[2],
                            name: "Retirement pot",
                            cpf_kind: kind,
                        },
                    ]}
                />,
            );
            expect(screen.getByText(kind)).toBeInTheDocument();
        },
    );

    it("renders friendly empty state when accounts array is empty", () => {
        render(<AccountGroupList accounts={[]} />);
        expect(screen.getByText(/no accounts/i)).toBeInTheDocument();
    });
});

const openBalanceRow = (account: { id: string }) =>
    fireEvent.click(
        within(screen.getByTestId(`balance-row-${account.id}`)).getByRole(
            "button",
        ),
    );

describe("UpdateBalanceModal", () => {
    it("does not render when isOpen is false or account is null", () => {
        const { rerender } = render(
            <UpdateBalanceModal
                isOpen={false}
                account={sampleAccounts[0]}
                onClose={vi.fn()}
            />,
        );
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

        rerender(
            <UpdateBalanceModal
                isOpen={true}
                account={null}
                onClose={vi.fn()}
            />,
        );
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("pre-populates with current balance, date, and optional notes", () => {
        render(
            <UpdateBalanceModal
                isOpen={true}
                account={sampleAccounts[0]}
                onClose={vi.fn()}
            />,
        );

        expect(screen.getByRole("dialog")).toBeInTheDocument();
        expect(screen.getByText(/update account balance/i)).toBeInTheDocument();
        expect(screen.getByText(/UOB Lady's Savings/i)).toBeInTheDocument();

        // Input fields
        const balanceInput = screen.getByLabelText(
            /balance/i,
            { selector: "input" },
        ) as HTMLInputElement;
        expect(balanceInput).toBeInTheDocument();
        expect(balanceInput.value).toBe("10,000.00");

        const dateInput = screen.getByLabelText(
            /snapshot date/i,
        ) as HTMLInputElement;
        expect(dateInput).toBeInTheDocument();
        expect(dateInput.value).toBeTruthy(); // Should have date format YYYY-MM-DD

        const notesInput = screen.getByLabelText(
            /notes|remarks/i,
        ) as HTMLInputElement;
        expect(notesInput).toBeInTheDocument();
        expect(notesInput.value).toBe("Emergency fund stash");
    });

    it("treats a cleared balance as unchanged in Update Balances, but saves a typed 0", async () => {
        const bulkSpy = vi
            .spyOn(financeService, "bulkUpdateAccountBalances")
            .mockResolvedValueOnce([]);
        const [first] = sampleAccounts;
        render(
            <UpdateBalanceModal
                isOpen={true}
                accounts={sampleAccounts}
                onClose={vi.fn()}
            />,
        );
        openBalanceRow(first);
        const balance = screen.getByLabelText(`Balance for ${first.name}`);
        const save = screen.getByRole("button", { name: /^save/i });

        fireEvent.change(balance, { target: { value: "" } });
        expect(balance).toHaveValue("");
        expect(save).toBeDisabled();
        expect(balance.closest("li")).toHaveTextContent("Was");

        fireEvent.change(balance, { target: { value: "0" } });
        fireEvent.click(save);
        await waitFor(() => expect(bulkSpy).toHaveBeenCalled());
        expect(bulkSpy.mock.calls[0][0]).toEqual([
            expect.objectContaining({ accountId: first.id, balance: 0 }),
        ]);
    });

    it("calls financeService.updateAccountBalance and triggers onBalanceUpdated on submit", async () => {
        const onBalanceUpdated = vi.fn();
        const onClose = vi.fn();
        const updateSpy = vi
            .spyOn(financeService, "updateAccountBalance")
            .mockResolvedValueOnce({
                ...sampleAccounts[0],
                balance: 12500.5,
                notes: "Bonus credited",
            });

        render(
            <UpdateBalanceModal
                isOpen={true}
                account={sampleAccounts[0]}
                onClose={onClose}
                onBalanceUpdated={onBalanceUpdated}
            />,
        );

        const balanceInput = screen.getByLabelText(/balance/i, { selector: "input" });
        fireEvent.change(balanceInput, { target: { value: "12500.50" } });

        const notesInput = screen.getByLabelText(/notes|remarks/i);
        fireEvent.change(notesInput, { target: { value: "Bonus credited" } });

        const saveBtn = screen.getByRole("button", {
            name: /save balance|update balance/i,
        });
        fireEvent.click(saveBtn);

        await waitFor(() => {
            expect(updateSpy).toHaveBeenCalledWith(
                sampleAccounts[0].id,
                12500.5,
                "Bonus credited",
                expect.any(String),
            );
        });

        expect(onBalanceUpdated).toHaveBeenCalledTimes(1);
        expect(onClose).toHaveBeenCalledTimes(1);
    });
});

describe("NetWorthChart", () => {
    it("renders Recharts chart with progression data points", () => {
        const testData: NetWorthDataPoint[] = [
            { date: "2026-05", netWorth: 50000 },
            { date: "2026-06", netWorth: 62000 },
            { date: "2026-07", netWorth: 74000 },
            { date: "2026-08", netWorth: 91000 },
            { date: "2026-09", netWorth: 94200 },
        ];

        render(<NetWorthChart data={testData} />);

        expect(
            screen.getByRole("heading", { name: /^net worth$/i }),
        ).toBeInTheDocument();
        // Verify calculation tooltip trigger exists
        expect(
            screen.getByRole("button", { name: /net worth formula/i }),
        ).toBeInTheDocument();
        // Single Net Worth legend pill, no loan/liability series
        expect(screen.getAllByText(/^net worth$/i).length).toBeGreaterThan(0);
        expect(screen.queryByText(/liabilities/i)).not.toBeInTheDocument();
        expect(screen.getByText("S$94,200.00")).toBeInTheDocument();
    });

    it("calculates Net Worth as the total of account balances when generating from accounts", () => {
        // Total of account balances: 100,000 SGD.
        render(<NetWorthChart accounts={sampleAccounts} />);
        expect(
            screen.getByRole("heading", { name: /^net worth$/i }),
        ).toBeInTheDocument();
        expect(screen.getByText("S$100,000.00")).toBeInTheDocument();
    });
});

describe("AccountsPage", () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        vi.spyOn(financeService, "getAccounts").mockResolvedValue(
            sampleAccounts,
        );
    });

    const renderPage = () =>
        render(
            <HouseholdProvider>
                <MemoryRouter>
                    <AccountsPage />
                </MemoryRouter>
            </HouseholdProvider>,
        );

    it("leads with net worth as account balances minus unpaid card statements", async () => {
        // 100,000 - unpaid seed statements (842.50 + 350.20) = 98,807.30
        renderPage();

        const header = await screen.findByTestId("net-worth-header");
        expect(header).toHaveTextContent(formatSGD(98807.3));
        expect(header).toHaveTextContent(
            `after ${formatSGD(1192.7)} card debt`,
        );
        expect(screen.queryByText(/liabilities/i)).not.toBeInTheDocument();
        expect(screen.getByText("UOB Lady's Savings")).toBeInTheDocument();
        expect(screen.getByText("SGX CDP Equities")).toBeInTheDocument();
        // The chart and its filter are a tap away
        expect(
            screen.queryByRole("group", { name: "Filter by account type" }),
        ).not.toBeInTheDocument();
    });

    it("filters the sheet's figure and breakdown, not the page", async () => {
        renderPage();
        const sheet = await openSheet("Net worth history", "Net Worth");
        const figure = () => within(sheet).getByTestId("net-worth-figure");
        const breakdown = () =>
            within(sheet).getByTestId("net-worth-breakdown");

        expect(figure()).toHaveTextContent(formatSGD(98807.3));
        expect(figure()).toHaveTextContent(`${formatSGD(1192.7)} card debt`);
        // Share of assets: Cash 26,000, Investments 24,000, CPF 50,000
        expect(breakdown()).toHaveTextContent("26.0%");
        expect(breakdown()).toHaveTextContent("24.0%");
        expect(breakdown()).toHaveTextContent("50.0%");

        fireEvent.click(within(sheet).getByRole("button", { name: "CPF" }));
        expect(figure()).toHaveTextContent(formatSGD(50000));
        expect(figure()).toHaveTextContent("1 account");
        expect(figure()).not.toHaveTextContent("card debt");

        await closeSheet("Net Worth");
        expect(screen.getByTestId("net-worth-header")).toHaveTextContent(
            formatSGD(98807.3),
        );
        expect(screen.getByText("UOB Lady's Savings")).toBeInTheDocument();
    });

    it("allows opening UpdateBalanceModal and updates account list when balance is saved", async () => {
        await act(async () => {
            render(
                <HouseholdProvider>
                    <MemoryRouter>
                        <AccountsPage />
                    </MemoryRouter>
                </HouseholdProvider>,
            );
        });

        await waitFor(() => {
            expect(screen.getByText("UOB Lady's Savings")).toBeInTheDocument();
        });

        const updateButtons = screen.getAllByRole("button", {
            name: /update balance/i,
        });
        expect(updateButtons.length).toBeGreaterThan(0);

        // Click update on first account
        fireEvent.click(updateButtons[0]);

        // Modal dialog should appear
        expect(screen.getByRole("dialog")).toBeInTheDocument();
        expect(screen.getAllByText(/Update Balances/i).length).toBeGreaterThan(
            0,
        );
    });

    it("updates accounts when switching perspective", async () => {
        const partnerOneAccounts = sampleAccounts.filter(
            (a) => a.owner_id === "mem-1",
        );
        const getAccountsSpy = vi
            .spyOn(financeService, "getAccounts")
            .mockImplementation(async (perspective) => {
                if (perspective === "mem-00000000-0011")
                    return partnerOneAccounts;
                return sampleAccounts;
            });

        const { rerender } = render(
            <HouseholdProvider initialPerspective="household">
                <MemoryRouter>
                    <AccountsPage />
                </MemoryRouter>
            </HouseholdProvider>,
        );

        await waitFor(() => {
            expect(screen.getByText("Joint House Savings")).toBeInTheDocument();
        });

        await act(async () => {
            rerender(
                <HouseholdProvider initialPerspective="mem-00000000-0011">
                    <MemoryRouter>
                        <AccountsPage />
                    </MemoryRouter>
                </HouseholdProvider>,
            );
        });

        await waitFor(() => {
            expect(getAccountsSpy).toHaveBeenCalledWith("mem-00000000-0011");
        });
    });

    describe("AddAccountModal", () => {
        it("has no preset UI and offers Cash, Investment and Other types", () => {
            render(
                <AddAccountModal
                    isOpen={true}
                    onClose={vi.fn()}
                    members={[
                        {
                            id: "mem-1",
                            household_id: "hh-1",
                            display_name: "Alex",
                            role: "owner",
                        },
                    ]}
                />,
            );

            expect(screen.getByRole("dialog")).toBeInTheDocument();
            expect(screen.getByText(/Add New Account/i)).toBeInTheDocument();
            expect(screen.queryByText(/quick preset/i)).not.toBeInTheDocument();
            expect(screen.queryByText("DBS Multiplier")).not.toBeInTheDocument();
            expect(
                screen.queryByLabelText(/more presets/i),
            ).not.toBeInTheDocument();

            const tabs = screen
                .getAllByRole("tab")
                .map((t) => t.textContent);
            expect(tabs).toEqual(["Cash", "Investment", "Other"]);
        });

        it("displays the 0-accounts welcome banner when isInitialSetup is true", () => {
            render(
                <AddAccountModal
                    isOpen={true}
                    onClose={vi.fn()}
                    isInitialSetup={true}
                    members={[
                        {
                            id: "mem-1",
                            household_id: "hh-1",
                            display_name: "Alex",
                            role: "owner",
                        },
                    ]}
                />,
            );

            expect(
                screen.getByText(/No accounts found yet/i),
            ).toBeInTheDocument();
        });

        it("shows no owner selected when the current member is unknown", () => {
            render(
                <AddAccountModal
                    isOpen={true}
                    onClose={vi.fn()}
                    members={[
                        {
                            id: "mem-1",
                            household_id: "hh-1",
                            display_name: "Alex",
                            role: "owner",
                        },
                    ]}
                />,
            );
            expect(getSelectTrigger(/owner/i)).toHaveTextContent(
                "Choose owner",
            );
        });

        it("submits and invokes financeService.createAccount with form data", async () => {
            const onAccountCreated = vi.fn();
            const onClose = vi.fn();
            const createSpy = vi
                .spyOn(financeService, "createAccount")
                .mockResolvedValueOnce({
                    id: "acc-new-1",
                    household_id: "hh-1",
                    owner_id: "mem-1",
                    name: "DBS Multiplier",
                    institution: "DBS",
                    type: "Cash",
                    balance: 5000,
                    currency: "SGD",
                    is_joint: false,
                });

            render(
                <AddAccountModal
                    isOpen={true}
                    onClose={onClose}
                    onAccountCreated={onAccountCreated}
                    members={[
                        {
                            id: "mem-1",
                            household_id: "hh-1",
                            display_name: "Alex",
                            email: "alex@example.com",
                            role: "owner",
                        },
                    ]}
                />,
            );

            fireEvent.change(screen.getByLabelText(/account name/i), {
                target: { value: "DBS Multiplier" },
            });
            fireEvent.click(
                screen.getByRole("button", { name: /more details/i }),
            );
            fireEvent.change(screen.getByLabelText(/bank/i), {
                target: { value: "DBS" },
            });
            fireEvent.change(screen.getByLabelText(/balance/i, { selector: "input" }), {
                target: { value: "5000" },
            });
            fireEvent.click(screen.getByRole("radio", { name: "New account" }));

            fireEvent.click(
                screen.getByRole("button", { name: /create account/i }),
            );

            await waitFor(() => {
                expect(createSpy).toHaveBeenCalledWith(
                    expect.objectContaining({
                        name: "DBS Multiplier",
                        institution: "DBS",
                        balance: 5000,
                        type: "Cash",
                        owner_id: "mem-1",
                        is_new_account: true,
                    }),
                );
            });

            expect(onAccountCreated).toHaveBeenCalled();
            expect(onClose).toHaveBeenCalled();
        });

        it("asks where a non-zero balance is from before saving", async () => {
            const createSpy = vi.spyOn(financeService, "createAccount");
            render(
                <AddAccountModal
                    isOpen={true}
                    onClose={vi.fn()}
                    members={[
                        {
                            id: "mem-1",
                            household_id: "hh-1",
                            display_name: "Alex",
                            role: "owner",
                        },
                    ]}
                />,
            );
            fireEvent.change(screen.getByLabelText(/account name/i), {
                target: { value: "Savings" },
            });
            fireEvent.change(screen.getByLabelText(/balance/i, { selector: "input" }), {
                target: { value: "0" },
            });
            expect(screen.queryByTestId("account-origin")).toBeNull();

            fireEvent.change(screen.getByLabelText(/balance/i, { selector: "input" }), {
                target: { value: "800" },
            });
            expect(
                screen.getByRole("radio", { name: "Existing account" }),
            ).toHaveAttribute("aria-checked", "false");
            fireEvent.click(
                screen.getByRole("button", { name: /create account/i }),
            );
            expect(
                await screen.findByText(/choose where this money is from/i),
            ).toBeInTheDocument();
            expect(createSpy).not.toHaveBeenCalled();
        });

        it("doesn't ask during initial setup", () => {
            render(
                <AddAccountModal
                    isOpen={true}
                    isInitialSetup={true}
                    onClose={vi.fn()}
                    members={[
                        {
                            id: "mem-1",
                            household_id: "hh-1",
                            display_name: "Alex",
                            role: "owner",
                        },
                    ]}
                />,
            );
            fireEvent.change(screen.getByLabelText(/balance/i, { selector: "input" }), {
                target: { value: "800" },
            });
            expect(screen.queryByTestId("account-origin")).toBeNull();
        });
    });

    describe("EditAccountModal", () => {
        it("pre-populates existing account fields and updates via financeService.updateAccount", async () => {
            const onAccountUpdated = vi.fn();
            const onClose = vi.fn();
            const updateSpy = vi
                .spyOn(financeService, "updateAccount")
                .mockResolvedValueOnce({
                    ...sampleAccounts[0],
                    name: "UOB Lady's High Yield",
                });

            render(
                <EditAccountModal
                    isOpen={true}
                    account={sampleAccounts[0]}
                    onClose={onClose}
                    onAccountUpdated={onAccountUpdated}
                    members={[
                        {
                            id: "mem-1",
                            household_id: "hh-1",
                            display_name: "Alex",
                            role: "owner",
                        },
                    ]}
                />,
            );

            const nameInput = screen.getByLabelText(
                /account name/i,
            ) as HTMLInputElement;
            expect(nameInput.value).toBe("UOB Lady's Savings");

            fireEvent.change(nameInput, {
                target: { value: "UOB Lady's High Yield" },
            });
            fireEvent.click(
                screen.getByRole("button", { name: /save changes/i }),
            );

            await waitFor(() => {
                expect(updateSpy).toHaveBeenCalledWith(
                    sampleAccounts[0].id,
                    expect.objectContaining({
                        name: "UOB Lady's High Yield",
                    }),
                );
            });

            expect(onAccountUpdated).toHaveBeenCalled();
            expect(onClose).toHaveBeenCalled();
            expect(updateSpy.mock.calls[0][1]).not.toHaveProperty(
                "is_new_account",
            );
        });

        it("lets a legacy account be marked as a new account", async () => {
            const updateSpy = vi
                .spyOn(financeService, "updateAccount")
                .mockResolvedValueOnce(sampleAccounts[0]);
            render(
                <EditAccountModal
                    isOpen={true}
                    account={sampleAccounts[0]}
                    onClose={vi.fn()}
                    members={[
                        {
                            id: "mem-1",
                            household_id: "hh-1",
                            display_name: "Alex",
                            role: "owner",
                        },
                    ]}
                />,
            );
            expect(
                screen.getByRole("radio", { name: "Existing account" }),
            ).toHaveAttribute("aria-checked", "true");
            fireEvent.click(screen.getByRole("radio", { name: "New account" }));
            fireEvent.click(
                screen.getByRole("button", { name: /save changes/i }),
            );
            await waitFor(() => {
                expect(updateSpy).toHaveBeenCalledWith(
                    sampleAccounts[0].id,
                    expect.objectContaining({ is_new_account: true }),
                );
            });
        });
    });

    describe("EditAccountModal delete action", () => {
        it("hands the account to onDelete from the footer Delete button", () => {
            const onDelete = vi.fn();
            render(
                <EditAccountModal
                    isOpen={true}
                    account={sampleAccounts[0]}
                    onClose={vi.fn()}
                    onDelete={onDelete}
                    members={[]}
                />,
            );
            fireEvent.click(screen.getByRole("button", { name: "Delete" }));
            expect(onDelete).toHaveBeenCalledWith(sampleAccounts[0]);
        });
    });

    describe("DeleteAccountModal", () => {
        it("warns about snapshot deletion and deletes account on confirmation", async () => {
            const onAccountDeleted = vi.fn();
            const onClose = vi.fn();
            const deleteSpy = vi
                .spyOn(financeService, "deleteAccount")
                .mockResolvedValueOnce();

            render(
                <DeleteAccountModal
                    isOpen={true}
                    account={sampleAccounts[0]}
                    onClose={onClose}
                    onAccountDeleted={onAccountDeleted}
                />,
            );

            expect(screen.getByText(/Delete Account\?/i)).toBeInTheDocument();
            expect(
                screen.getByText("Past net worth will change"),
            ).toBeInTheDocument();
            expect(
                screen.getByText(/removes its whole history/i),
            ).toBeInTheDocument();

            fireEvent.click(screen.getByRole("button", { name: /^delete$/i }));

            await waitFor(() => {
                expect(deleteSpy).toHaveBeenCalledWith(sampleAccounts[0].id);
            });

            expect(onAccountDeleted).toHaveBeenCalledWith(sampleAccounts[0].id);
            expect(onClose).toHaveBeenCalled();
        });
    });

    describe("Multi-Account UpdateBalanceModal", () => {
        it("allows searching accounts and saving modified balances in batch without checkboxes", async () => {
            const onBalancesUpdated = vi.fn();
            const onClose = vi.fn();
            const bulkSpy = vi
                .spyOn(financeService, "bulkUpdateAccountBalances")
                .mockResolvedValueOnce(sampleAccounts);

            render(
                <UpdateBalanceModal
                    isOpen={true}
                    accounts={sampleAccounts}
                    onClose={onClose}
                    onBalancesUpdated={onBalancesUpdated}
                />,
            );

            expect(screen.getByRole("dialog")).toBeInTheDocument();
            expect(screen.getByText(/Update Balances/i)).toBeInTheDocument();

            await waitFor(() => {
                expect(
                    screen.getByPlaceholderText(/search accounts/i),
                ).toBeInTheDocument();
            });

            // Filter by search
            const searchInput = screen.getByPlaceholderText(/search accounts/i);
            fireEvent.change(searchInput, { target: { value: "Lady" } });
            expect(screen.getByText("UOB Lady's Savings")).toBeInTheDocument();

            // Tapping the row opens it, ready to type
            expect(screen.queryByPlaceholderText("0.00")).toBeNull();
            openBalanceRow(sampleAccounts[0]);
            const balanceInput = screen.getByPlaceholderText("0.00");
            expect(balanceInput).toHaveFocus();
            fireEvent.change(balanceInput, { target: { value: "15000" } });

            expect(
                screen.getByRole("button", { name: /^save 1$/i }),
            ).toBeEnabled();

            fireEvent.click(screen.getByRole("button", { name: /^save 1$/i }));

            await waitFor(() => {
                expect(bulkSpy).toHaveBeenCalledWith(
                    [
                        expect.objectContaining({
                            accountId: sampleAccounts[0].id,
                            balance: 15000,
                        }),
                    ],
                    expect.any(String),
                );
            });

            expect(onBalancesUpdated).toHaveBeenCalled();
            expect(onClose).toHaveBeenCalled();
        });

        it("shows Save when nothing changed, Save 2 after two edits, and a delta per edited row", () => {
            render(
                <UpdateBalanceModal
                    isOpen={true}
                    accounts={sampleAccounts}
                    onClose={vi.fn()}
                />,
            );

            const saveBtn = screen.getByRole("button", { name: /^save$/i });
            expect(saveBtn).toBeDisabled();
            expect(screen.queryByText(/no changes to save/i)).toBeNull();
            expect(screen.queryByText(/changed/i)).toBeNull();

            const [first, second] = sampleAccounts;
            openBalanceRow(first);
            const input = screen.getByLabelText(`Balance for ${first.name}`);
            fireEvent.change(input, {
                target: { value: String(first.balance + 100) },
            });
            // Enter, or Next on the keypad, moves to the following row
            fireEvent.keyDown(input, { key: "Enter" });
            const nextInput = screen.getByLabelText(
                `Balance for ${second.name}`,
            );
            expect(nextInput).toHaveFocus();
            expect(screen.getAllByPlaceholderText("0.00")).toHaveLength(1);
            fireEvent.change(nextInput, {
                target: { value: String(second.balance + 50) },
            });

            expect(
                screen.getByRole("button", { name: /^save 2$/i }),
            ).toBeEnabled();
            expect(screen.getByText("S$100.00")).toBeInTheDocument();
            expect(screen.getByText("S$50.00")).toBeInTheDocument();
        });
    });
});
