import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { LazyMotion, domAnimation } from "motion/react";
import { GoalCard } from "../GoalCard";
import type { SavingsGoal, Expense } from "../../../types/finance";
import type { RoadmapGoalResult } from "../../../lib/roadmap";

vi.mock("../../../hooks/useMoneyMask", () => ({
    useMoneyMask: () => (text: string) => text,
}));

const baseGoal: SavingsGoal = {
    id: "goal-1",
    household_id: "hh-1",
    title: "Tokyo Trip",
    target_amount: 5000,
    target_date: "2026-12-01",
    emoji: "🗼",
    status: "achieved",
};

const makeExpense = (id: string, amount: number): Expense => ({
    id,
    household_id: "hh-1",
    payer_id: "mem-1",
    category_id: null,
    date: "2026-11-10",
    item: `Booking ${id}`,
    amount,
    is_shared: false,
    split_ratio: 0.5,
    settled: false,
    goal_id: "goal-1",
});

const activePlan: RoadmapGoalResult = {
    goal: {
        id: "goal-1",
        title: "Tokyo Trip",
        emoji: "🗼",
        targetDate: "2026-12-01",
        targetAmount: 5000,
        spent: 3200,
        done: false,
        useCpfOa: false,
        cpfOaCap: null,
        isBuffer: false,
    },
    order: 0,
    stillNeeded: 1800,
    fundedToday: 1800,
    fromCpfOa: 0,
    progress: 1,
    monthsLeft: 1,
    claimStart: 0,
    claimEnd: 1800,
    available: 1800,
    gap: 0,
    margin: 0,
    shortPerMonth: 0,
    fillMonth: "2026-11",
    status: "funded",
};

function renderCard(ui: React.ReactElement) {
    return render(
        <LazyMotion features={domAnimation} strict>
            {ui}
        </LazyMotion>,
    );
}

/** Opens a goal's row to reach its details. */
const openGoal = (name: string) =>
    fireEvent.click(screen.getByRole("button", { name, expanded: false }));

describe("GoalCard Match Spend", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("shows Match Spend alert on a done goal when spend is above $0 and below target", async () => {
        const onMatchTargetToSpend = vi.fn().mockResolvedValue(undefined);

        renderCard(
            <GoalCard
                goal={baseGoal}
                linkedExpenses={[
                    makeExpense("exp-1", 2000),
                    makeExpense("exp-2", 1250.5),
                ]}
                onMatchTargetToSpend={onMatchTargetToSpend}
            />,
        );
        openGoal("Tokyo Trip");

        expect(screen.getByText(/^Spent/)).toBeInTheDocument();
        const button = screen.getByRole("button", { name: "Match Spend" });
        fireEvent.click(button);

        await waitFor(() => {
            expect(onMatchTargetToSpend).toHaveBeenCalledWith(baseGoal, 3250.5);
        });
    });

    it("does not show Match Spend alert when goal is active", () => {
        renderCard(
            <GoalCard
                goal={{ ...baseGoal, status: "on_track" }}
                plan={activePlan}
                linkedExpenses={[makeExpense("exp-1", 3200)]}
                onMatchTargetToSpend={vi.fn()}
            />,
        );
        openGoal("Tokyo Trip");

        expect(
            screen.queryByRole("button", { name: "Match Spend" }),
        ).not.toBeInTheDocument();
    });

    it("does not show Match Spend alert when goal spend is $0", () => {
        renderCard(
            <GoalCard
                goal={baseGoal}
                linkedExpenses={[]}
                onMatchTargetToSpend={vi.fn()}
            />,
        );
        openGoal("Tokyo Trip");

        expect(
            screen.queryByRole("button", { name: "Match Spend" }),
        ).not.toBeInTheDocument();
    });

    it("does not show Match Spend alert when goal spend meets or exceeds target", () => {
        renderCard(
            <GoalCard
                goal={baseGoal}
                linkedExpenses={[makeExpense("exp-1", 5000)]}
                onMatchTargetToSpend={vi.fn()}
            />,
        );
        openGoal("Tokyo Trip");

        expect(
            screen.queryByRole("button", { name: "Match Spend" }),
        ).not.toBeInTheDocument();

        renderCard(
            <GoalCard
                goal={{ ...baseGoal, id: "goal-2" }}
                linkedExpenses={[makeExpense("exp-2", 5500)]}
                onMatchTargetToSpend={vi.fn()}
            />,
        );
        openGoal("Tokyo Trip");

        expect(
            screen.queryByRole("button", { name: "Match Spend" }),
        ).not.toBeInTheDocument();
    });
});

describe("GoalCard Spends list", () => {
    it("opens a spend for editing when its row is tapped (Done goal)", () => {
        const onEditSpend = vi.fn();
        const exp = makeExpense("exp-1", 3200);
        renderCard(
            <GoalCard
                goal={baseGoal}
                linkedExpenses={[exp]}
                onEditSpend={onEditSpend}
            />,
        );
        openGoal("Tokyo Trip");

        fireEvent.click(
            screen.getByRole("button", { name: "Edit Booking exp-1" }),
        );
        expect(onEditSpend).toHaveBeenCalledWith(exp);
    });

    it("keeps rows read-only without an edit handler", () => {
        renderCard(
            <GoalCard
                goal={baseGoal}
                linkedExpenses={[makeExpense("exp-1", 3200)]}
            />,
        );
        openGoal("Tokyo Trip");

        expect(
            screen.queryByRole("button", { name: "Edit Booking exp-1" }),
        ).not.toBeInTheDocument();
        expect(screen.getByText("Booking exp-1")).toBeInTheDocument();
    });
});
