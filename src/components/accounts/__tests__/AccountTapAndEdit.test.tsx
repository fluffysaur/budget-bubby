import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AccountCard } from "../AccountCard";
import { AccountRow } from "../AccountRow";
import { UpdateBalanceModal } from "../UpdateBalanceModal";
import type { Account } from "../../../types/finance";

const STALE_ACCOUNT: Account = {
    id: "acc-1",
    household_id: "hh-1",
    owner_id: "mem-1",
    name: "DBS Multiplier",
    type: "Cash",
    institution: "DBS",
    balance: 12500,
    currency: "SGD",
    is_joint: false,
    updated_at: "2020-01-01T00:00:00.000Z",
    sort_order: 0,
};

function renderWithQuery(ui: React.ReactElement) {
    const queryClient = new QueryClient({
        defaultOptions: {
            queries: { retry: false },
        },
    });
    return render(
        <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>,
    );
}

describe("AccountCard", () => {
    it("opens Update Balance on tap, shows chevron, and keeps stale tooltip separate", () => {
        const onUpdateBalance = vi.fn();
        const { container } = render(
            <AccountCard
                account={STALE_ACCOUNT}
                onUpdateBalance={onUpdateBalance}
            />,
        );

        const updateBtn = screen.getByRole("button", {
            name: `Update balance for ${STALE_ACCOUNT.name}`,
        });
        expect(container.querySelector("svg.lucide-chevron-right")).not.toBeNull();
        expect(container.querySelector("svg.lucide-pencil")).toBeNull();

        fireEvent.click(updateBtn);
        expect(onUpdateBalance).toHaveBeenCalledTimes(1);
        expect(onUpdateBalance).toHaveBeenCalledWith(STALE_ACCOUNT);

        // Stale tooltip button keeps its own tap and does not trigger onUpdateBalance
        onUpdateBalance.mockClear();
        const staleBtn = screen.getByRole("button", {
            name: `Stale balance for ${STALE_ACCOUNT.name}`,
        });
        fireEvent.click(staleBtn);
        expect(onUpdateBalance).not.toHaveBeenCalled();
    });

    it("in editing mode hides update button/chevron and keeps gear button", () => {
        const onUpdateBalance = vi.fn();
        const onEditAccount = vi.fn();
        const { container } = render(
            <AccountCard
                account={STALE_ACCOUNT}
                editing
                onUpdateBalance={onUpdateBalance}
                onEditAccount={onEditAccount}
            />,
        );

        expect(
            screen.queryByRole("button", {
                name: `Update balance for ${STALE_ACCOUNT.name}`,
            }),
        ).toBeNull();
        expect(container.querySelector("svg.lucide-chevron-right")).toBeNull();

        const editBtn = screen.getByRole("button", {
            name: `Edit ${STALE_ACCOUNT.name}`,
        });
        fireEvent.click(editBtn);
        expect(onEditAccount).toHaveBeenCalledWith(STALE_ACCOUNT);
        expect(onUpdateBalance).not.toHaveBeenCalled();
    });
});

describe("AccountRow", () => {
    it("opens Update Balance on tap, shows chevron, and keeps stale dot tooltip separate", () => {
        const onUpdateBalance = vi.fn();
        const { container } = render(
            <AccountRow
                account={STALE_ACCOUNT}
                changeMode="amount"
                amountSize="regular"
                editing={false}
                onUpdateBalance={onUpdateBalance}
            />,
        );

        const updateBtn = screen.getByRole("button", {
            name: `Update balance for ${STALE_ACCOUNT.name}`,
        });
        expect(container.querySelector("svg.lucide-chevron-right")).not.toBeNull();
        expect(container.querySelector("svg.lucide-pencil")).toBeNull();

        fireEvent.click(updateBtn);
        expect(onUpdateBalance).toHaveBeenCalledTimes(1);
        expect(onUpdateBalance).toHaveBeenCalledWith(STALE_ACCOUNT);

        onUpdateBalance.mockClear();
        const staleBtn = screen.getByRole("button", {
            name: `Stale balance for ${STALE_ACCOUNT.name}`,
        });
        fireEvent.click(staleBtn);
        expect(onUpdateBalance).not.toHaveBeenCalled();
    });

    it("in editing mode hides update button/chevron and keeps gear button", () => {
        const onUpdateBalance = vi.fn();
        const onEditAccount = vi.fn();
        const { container } = render(
            <AccountRow
                account={STALE_ACCOUNT}
                changeMode="amount"
                amountSize="regular"
                editing
                onUpdateBalance={onUpdateBalance}
                onEditAccount={onEditAccount}
            />,
        );

        expect(
            screen.queryByRole("button", {
                name: `Update balance for ${STALE_ACCOUNT.name}`,
            }),
        ).toBeNull();
        expect(container.querySelector("svg.lucide-chevron-right")).toBeNull();

        const editBtn = screen.getByRole("button", {
            name: `Edit ${STALE_ACCOUNT.name}`,
        });
        fireEvent.click(editBtn);
        expect(onEditAccount).toHaveBeenCalledWith(STALE_ACCOUNT);
        expect(onUpdateBalance).not.toHaveBeenCalled();
    });
});

describe("UpdateBalanceModal header Edit button", () => {
    it("switches directly to Edit Account when clean in single-account mode", () => {
        const onClose = vi.fn();
        const onEditAccount = vi.fn();

        renderWithQuery(
            <UpdateBalanceModal
                isOpen
                account={STALE_ACCOUNT}
                onClose={onClose}
                onEditAccount={onEditAccount}
            />,
        );

        const editBtn = screen.getByRole("button", {
            name: "Account settings",
        });
        fireEvent.click(editBtn);

        expect(onEditAccount).toHaveBeenCalledTimes(1);
        expect(onEditAccount).toHaveBeenCalledWith(STALE_ACCOUNT);
        expect(onClose).not.toHaveBeenCalled();
    });

    it("prompts discard confirm when dirty, stays on Keep editing, and switches on Discard changes", () => {
        const onClose = vi.fn();
        const onEditAccount = vi.fn();

        renderWithQuery(
            <UpdateBalanceModal
                isOpen
                account={STALE_ACCOUNT}
                onClose={onClose}
                onEditAccount={onEditAccount}
            />,
        );

        const balanceInput = screen.getByLabelText("Balance");
        fireEvent.change(balanceInput, { target: { value: "15000" } });

        const editBtn = screen.getByRole("button", {
            name: "Account settings",
        });
        fireEvent.click(editBtn);

        expect(screen.getByText("Discard unsaved changes?")).toBeInTheDocument();
        expect(onEditAccount).not.toHaveBeenCalled();

        // Keep editing cancels the switch
        fireEvent.click(screen.getByRole("button", { name: "Keep editing" }));
        expect(
            screen.queryByText("Discard unsaved changes?"),
        ).not.toBeInTheDocument();
        expect(onEditAccount).not.toHaveBeenCalled();

        // Closing normally with X after Keep editing should NOT switch to Edit
        // (verified by clicking Edit again and discarding)
        fireEvent.click(editBtn);
        expect(screen.getByText("Discard unsaved changes?")).toBeInTheDocument();
        fireEvent.click(
            screen.getByRole("button", { name: "Discard changes" }),
        );

        expect(onEditAccount).toHaveBeenCalledTimes(1);
        expect(onEditAccount).toHaveBeenCalledWith(STALE_ACCOUNT);
        expect(onClose).not.toHaveBeenCalled();
    });

    it("does not render header Edit button in multi-account mode", () => {
        renderWithQuery(
            <UpdateBalanceModal
                isOpen
                accounts={[STALE_ACCOUNT]}
                onClose={vi.fn()}
                onEditAccount={vi.fn()}
            />,
        );

        expect(
            screen.queryByRole("button", {
                name: "Account settings",
            }),
        ).toBeNull();
    });
});
