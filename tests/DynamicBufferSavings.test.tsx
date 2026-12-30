/**
 * Dynamic Buffer + Excess Savings:
 * - Savings sits with the set-aside categories when logging an expense
 * - Category guessing never lands on Savings
 * - The savings card shows base, excess and total
 */

import {
    render,
    screen,
    act,
    fireEvent,
    waitFor,
} from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { ExpenseFormModal } from "../src/components/expenses/ExpenseFormModal";
import { SavingsBreakdownCard } from "../src/components/budget/SavingsBreakdownCard";
import { HouseholdProvider } from "../src/context/HouseholdContext";
import { guessCategoryId } from "../src/lib/categoryGuess";
import { mockCategories, mockMembers } from "../src/data/mockSeedData";

vi.mock("../src/lib/soundEffects", () => ({
    playChaChingSound: vi.fn(),
    playBudgetWarningSound: vi.fn(),
    playBudgetExceededSound: vi.fn(),
    playSuccessSound: vi.fn(),
    initAudioUnlock: vi.fn(),
}));

describe("logging to Savings", () => {
    it("offers Savings under Set aside, never preselected", async () => {
        await act(async () => {
            render(
                <HouseholdProvider initialPerspective="mem-00000000-0011">
                    <ExpenseFormModal
                        isOpen
                        onClose={vi.fn()}
                        categories={mockCategories}
                        members={mockMembers}
                        goals={[]}
                    />
                </HouseholdProvider>,
            );
        });

        const picker = screen.getByLabelText("Category Selection");
        expect(picker).toHaveTextContent("Buffer");
        expect(picker).not.toHaveTextContent("Savings");

        screen.getByRole("button", { name: "Set aside (3)" }).click();
        await act(async () => {});
        expect(picker).toHaveTextContent("Savings");
        expect(picker).toHaveTextContent("Tithing");
        expect(
            screen.getByRole("button", { name: "Spend only" }),
        ).toBeInTheDocument();
    });

    it("leaves the category blank rather than default to Savings", async () => {
        const savings = mockCategories.find((c) => c.name === "Savings")!;
        await act(async () => {
            render(
                <HouseholdProvider initialPerspective="mem-00000000-0011">
                    <ExpenseFormModal
                        isOpen
                        onClose={vi.fn()}
                        categories={[savings]}
                        members={mockMembers}
                        goals={[]}
                    />
                </HouseholdProvider>,
            );
        });
        expect(screen.getByLabelText("Category Selection")).toHaveTextContent(
            "Savings",
        );
        expect(screen.getByRole("button", { name: /Savings/ })).toHaveAttribute(
            "aria-pressed",
            "false",
        );
    });

    it.each([
        ["kept when a tile sets Personal", { is_shared: false }, "shared"],
        ["updated by a normal entry", undefined, "personal"],
    ])("last split is %s", async (_, split, expected) => {
        localStorage.setItem("budget_bubby_last_split_v1", "shared");
        const values = {
            item: "Savings",
            amount: 20,
            category_id: mockCategories.find((c) => c.name === "Savings")!.id,
            ...split,
        };
        const onExpenseAdded = vi.fn();
        await act(async () => {
            render(
                <HouseholdProvider initialPerspective="mem-00000000-0011">
                    <ExpenseFormModal
                        isOpen
                        onClose={vi.fn()}
                        initialValues={values}
                        onExpenseAdded={onExpenseAdded}
                        categories={mockCategories}
                        members={mockMembers}
                        goals={[]}
                    />
                </HouseholdProvider>,
            );
        });
        fireEvent.click(screen.getByRole("button", { name: /^Personal/ }));
        fireEvent.click(screen.getByRole("button", { name: "Add" }));
        await waitFor(() => expect(onExpenseAdded).toHaveBeenCalled());
        expect(localStorage.getItem("budget_bubby_last_split_v1")).toBe(
            expected,
        );
    });

    it("never guesses Savings from text", () => {
        const savings = mockCategories.find((c) => c.name === "Savings")!;
        expect(
            guessCategoryId("monthly savings top up", mockCategories),
        ).not.toBe(savings.id);
    });
});

describe("SavingsBreakdownCard", () => {
    it("shows base and positive excess", () => {
        render(
            <SavingsBreakdownCard
                baseSavings={500}
                spendableAllocated={2000}
                spendableSpent={1500}
            />,
        );
        expect(screen.getByTestId("savings-breakdown")).toHaveTextContent(
            /Base\s*S\$500.*Excess\s*\+S\$500/,
        );
        expect(screen.getByText("On Track")).toBeInTheDocument();
    });

    it("shows negative excess when spending exceeds the cap", () => {
        render(
            <SavingsBreakdownCard
                baseSavings={500}
                spendableAllocated={2000}
                spendableSpent={2300}
            />,
        );
        expect(screen.getByTestId("savings-breakdown")).toHaveTextContent(
            /Excess\s*-S\$300/,
        );
        expect(screen.getByText("Below Base")).toBeInTheDocument();
    });
});
