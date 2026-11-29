/**
 * Add Expense keeps what the user typed while household data settles.
 * Members and categories can arrive (or refetch with new identities) after
 * the modal opens; that must not wipe the draft (#311).
 */

import {
    render,
    screen,
    fireEvent,
    act,
    waitFor,
} from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { ExpenseFormModal } from "../src/components/expenses/ExpenseFormModal";
import { HouseholdProvider } from "../src/context/HouseholdContext";
import { mockCategories, mockMembers } from "../src/data/mockSeedData";
import type { Category, HouseholdMember } from "../src/types/finance";

vi.mock("../src/lib/soundEffects", () => ({
    playChaChingSound: vi.fn(),
    playBudgetWarningSound: vi.fn(),
    playBudgetExceededSound: vi.fn(),
    playSuccessSound: vi.fn(),
    initAudioUnlock: vi.fn(),
}));

function modal(categories: Category[], members: HouseholdMember[]) {
    return (
        <HouseholdProvider initialPerspective="mem-00000000-0011">
            <ExpenseFormModal
                isOpen
                onClose={vi.fn()}
                categories={categories}
                members={members}
                goals={[]}
            />
        </HouseholdProvider>
    );
}

describe("Add Expense draft persistence", () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        localStorage.clear();
    });

    it("keeps the typed draft when categories and members refetch with new identities", async () => {
        let view!: ReturnType<typeof render>;
        await act(async () => {
            view = render(modal(mockCategories, mockMembers));
        });

        fireEvent.change(screen.getByLabelText("Amount in SGD"), {
            target: { value: "12.00" },
        });
        fireEvent.change(screen.getByLabelText("Description"), {
            target: { value: "Online Toast Set" },
        });

        await act(async () => {
            view.rerender(
                modal(
                    mockCategories.map((c) => ({ ...c })),
                    mockMembers.map((m) => ({ ...m })),
                ),
            );
        });

        expect(screen.getByLabelText("Description")).toHaveValue(
            "Online Toast Set",
        );
        fireEvent.click(screen.getByRole("button", { name: /^Add$/i }));
        await waitFor(() =>
            expect(
                screen.queryByText(/Please enter a valid expense amount/i),
            ).not.toBeInTheDocument(),
        );
        expect(
            screen.queryByText(/Please enter a description/i),
        ).not.toBeInTheDocument();
    });

    it("still picks a default category when categories arrive after opening", async () => {
        let view!: ReturnType<typeof render>;
        await act(async () => {
            view = render(modal([], mockMembers));
        });
        fireEvent.change(screen.getByLabelText("Description"), {
            target: { value: "Kopi" },
        });

        await act(async () => {
            view.rerender(modal(mockCategories, mockMembers));
        });

        expect(screen.getByLabelText("Description")).toHaveValue("Kopi");
        await waitFor(() =>
            expect(
                screen
                    .getByLabelText("Category Selection")
                    .querySelector('[aria-pressed="true"]'),
            ).not.toBeNull(),
        );
    });
});
