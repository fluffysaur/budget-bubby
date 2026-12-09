/**
 * Spending from a goal pre-fills sharing from the goal:
 * individual goal = not shared, owner pays; household goal = shared with the
 * partner's goal share as the split.
 */

import {
    render,
    screen,
    fireEvent,
    act,
    waitFor,
} from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { ExpenseFormModal } from "../src/components/expenses/ExpenseFormModal";
import { financeService } from "../src/services/financeService";
import { mockCategories, mockMembers } from "../src/data/mockSeedData";
import type { Expense, SavingsGoal } from "../src/types/finance";

vi.mock("../src/lib/soundEffects", () => ({
    playChaChingSound: vi.fn(),
    playBudgetWarningSound: vi.fn(),
    playBudgetExceededSound: vi.fn(),
    playSuccessSound: vi.fn(),
    initAudioUnlock: vi.fn(),
}));

const [alex, sam] = mockMembers;

function makeGoal(overrides: Partial<SavingsGoal>): SavingsGoal {
    return {
        id: "g",
        household_id: "hh-1",
        title: "Goal",
        target_amount: 1000,
        target_date: "2027-12-01",
        emoji: "🎯",
        status: "on_track",
        ...overrides,
    };
}

const householdGoal = makeGoal({
    id: "g-hh",
    title: "Renovation",
    owner_id: null,
    member_splits: { [alex.id]: 60, [sam.id]: 40 },
});
const samGoal = makeGoal({ id: "g-sam", title: "Pottery", owner_id: sam.id });

async function submitFrom(goal: SavingsGoal) {
    const addSpy = vi.spyOn(financeService, "addExpense").mockImplementation(
        async (input) =>
            ({
                id: "new",
                household_id: "hh",
                settled: false,
                ...input,
            }) as Expense,
    );
    render(
        <ExpenseFormModal
            isOpen
            onClose={vi.fn()}
            categories={mockCategories}
            members={mockMembers}
            goals={[householdGoal, samGoal]}
            initialGoalId={goal.id}
            defaultPayerId={alex.id}
        />,
    );
    fireEvent.change(screen.getByPlaceholderText("0.00"), {
        target: { value: "20.00" },
    });
    fireEvent.change(screen.getByLabelText("Description"), {
        target: { value: "Thing" },
    });
    await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: /^Add$/ }));
    });
    await waitFor(() => expect(addSpy).toHaveBeenCalled());
    return addSpy.mock.calls[0][0];
}

describe("Expense form from a goal", () => {
    beforeEach(() => {
        localStorage.clear();
    });
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("shares a household goal using the partner's share", async () => {
        const input = await submitFrom(householdGoal);
        expect(input.goal_id).toBe("g-hh");
        expect(input.is_shared).toBe(true);
        expect(input.payer_id).toBe(alex.id);
        expect(input.split_ratio).toBeCloseTo(0.4);
    });

    it("keeps an individual goal personal, paid by its owner", async () => {
        const input = await submitFrom(samGoal);
        expect(input.goal_id).toBe("g-sam");
        expect(input.is_shared).toBe(false);
        expect(input.payer_id).toBe(sam.id);
    });
});
