import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { LazyMotion, domAnimation } from "motion/react";
import { GoalsPage } from "../GoalsPage";
import type { SavingsGoal, Expense } from "../../types/finance";
import type { RoadmapGoalResult } from "../../lib/roadmap";

const mutateAsync = vi.fn();

let mockGoals: SavingsGoal[] = [];
let mockExpenses: Expense[] = [];
let mockByGoalId = new Map<string, RoadmapGoalResult>();

vi.mock("../../context/HouseholdContext", () => ({
    useHousehold: () => ({
        perspective: "household",
        setPerspective: vi.fn(),
        activeMember: { id: "mem-1", display_name: "Alex" },
        overview: { household: { id: "hh-1" }, members: [] },
        members: [],
    }),
}));

vi.mock("../../hooks/finance/goals", () => ({
    useGoalsQuery: () => ({
        data: mockGoals,
        isLoading: false,
        isError: false,
        error: null,
        refetch: vi.fn(),
    }),
    useUpdateGoalMutation: () => ({
        mutate: vi.fn(),
        mutateAsync,
    }),
}));

vi.mock("../../hooks/finance/expenses", () => ({
    useExpensesQuery: () => ({ data: mockExpenses }),
}));

vi.mock("../../hooks/finance/categories", () => ({
    useCategoriesQuery: () => ({ data: [] }),
}));

vi.mock("../../hooks/finance/budget", () => ({
    useRecurringItemsQuery: () => ({ data: [] }),
}));

vi.mock("../../hooks/finance/shared", () => ({
    useInvalidateFinance: () => ({
        invalidateGoals: vi.fn(),
        invalidateExpenses: vi.fn(),
        invalidateBudget: vi.fn(),
    }),
}));

vi.mock("../../hooks/useRoadmap", () => ({
    useRoadmap: () => ({
        byGoalId: mockByGoalId,
        baseline: { averageMonthlySpend: 3000 },
    }),
}));

vi.mock("../../lib/delight/feedback", () => ({
    feedback: {
        milestone: vi.fn(),
        routine: vi.fn(),
    },
}));

vi.mock("../../components/roadmap/RoadmapCard", () => ({
    RoadmapCard: () => <div data-testid="roadmap-card" />,
}));

vi.mock("../../components/roadmap/ProjectionCard", () => ({
    ProjectionCard: () => <div data-testid="projection-card" />,
}));

vi.mock("../../components/goals/AddEditGoalModal", () => ({
    AddEditGoalModal: () => null,
}));

vi.mock("../../components/expenses/ExpenseFormModal", () => ({
    ExpenseFormModal: () => null,
}));

const makeGoal = (overrides: Partial<SavingsGoal> = {}): SavingsGoal => ({
    id: "goal-1",
    household_id: "hh-1",
    title: "Tokyo Trip",
    target_amount: 5000,
    target_date: "2026-12-01",
    emoji: "🗼",
    status: "on_track",
    ...overrides,
});

const makeExpense = (
    id: string,
    goalId: string,
    amount: number,
): Expense => ({
    id,
    household_id: "hh-1",
    payer_id: "mem-1",
    category_id: null,
    date: "2026-11-10",
    item: `Expense ${id}`,
    amount,
    is_shared: false,
    split_ratio: 0.5,
    settled: false,
    goal_id: goalId,
});

const makePlan = (goal: SavingsGoal, spent: number): RoadmapGoalResult => ({
    goal: {
        id: goal.id,
        title: goal.title,
        emoji: goal.emoji,
        targetDate: goal.target_date,
        targetAmount: goal.target_amount,
        spent,
        done: false,
        useCpfOa: false,
        cpfOaCap: null,
        isBuffer: false,
    },
    order: 0,
    stillNeeded: Math.max(0, goal.target_amount - spent),
    fundedToday: Math.max(0, goal.target_amount - spent),
    fromCpfOa: 0,
    progress: 1,
    monthsLeft: 1,
    claimStart: 0,
    claimEnd: Math.max(0, goal.target_amount - spent),
    available: Math.max(0, goal.target_amount - spent),
    gap: 0,
    margin: 0,
    shortPerMonth: 0,
    fillMonth: "2026-11",
    status: "funded",
});

function renderPage() {
    return render(
        <LazyMotion features={domAnimation} strict>
            <MemoryRouter>
                <GoalsPage />
            </MemoryRouter>
        </LazyMotion>,
    );
}

describe("GoalsPage Mark Done & Match Spend", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mutateAsync.mockResolvedValue({});
        mockGoals = [];
        mockExpenses = [];
        mockByGoalId = new Map();
    });

    it("renders unchecked Match Spend checkbox in Mark Done modal and only sets status when left unchecked", async () => {
        const goal = makeGoal();
        mockGoals = [goal];
        mockExpenses = [makeExpense("e-1", goal.id, 3200)];
        mockByGoalId.set(goal.id, makePlan(goal, 3200));

        renderPage();

        fireEvent.click(screen.getByRole("button", { name: goal.title }));
        fireEvent.click(
            screen.getByRole("button", { name: `Mark ${goal.title} done` }),
        );

        const checkbox = screen.getByRole("checkbox", {
            name: /Match target to actual spend/i,
        });
        expect(checkbox).not.toBeChecked();

        fireEvent.click(screen.getByRole("button", { name: "Mark Done" }));

        await waitFor(() => {
            expect(mutateAsync).toHaveBeenCalledWith({
                id: goal.id,
                updates: { status: "achieved" },
            });
        });
    });

    it("updates both status and target_amount when Match Spend checkbox is checked", async () => {
        const goal = makeGoal();
        mockGoals = [goal];
        mockExpenses = [
            makeExpense("e-1", goal.id, 2000),
            makeExpense("e-2", goal.id, 1250.5),
        ];
        mockByGoalId.set(goal.id, makePlan(goal, 3250.5));

        renderPage();

        fireEvent.click(screen.getByRole("button", { name: goal.title }));
        fireEvent.click(
            screen.getByRole("button", { name: `Mark ${goal.title} done` }),
        );

        const checkbox = screen.getByRole("checkbox", {
            name: /Match target to actual spend/i,
        });
        fireEvent.click(checkbox);
        expect(checkbox).toBeChecked();

        fireEvent.click(screen.getByRole("button", { name: "Mark Done" }));

        await waitFor(() => {
            expect(mutateAsync).toHaveBeenCalledWith({
                id: goal.id,
                updates: { status: "achieved", target_amount: 3250.5 },
            });
        });
    });

    it("does not show Match Spend checkbox when goal spend is $0 or >= target", () => {
        const zeroGoal = makeGoal({ id: "g-zero", title: "Zero Spend" });
        const fullGoal = makeGoal({ id: "g-full", title: "Full Spend" });
        mockGoals = [zeroGoal, fullGoal];
        mockExpenses = [makeExpense("e-full", fullGoal.id, 5000)];
        mockByGoalId.set(zeroGoal.id, makePlan(zeroGoal, 0));
        mockByGoalId.set(fullGoal.id, makePlan(fullGoal, 5000));

        renderPage();

        fireEvent.click(screen.getByRole("button", { name: zeroGoal.title }));
        fireEvent.click(
            screen.getByRole("button", {
                name: `Mark ${zeroGoal.title} done`,
            }),
        );
        expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

        fireEvent.click(screen.getByRole("button", { name: fullGoal.title }));
        fireEvent.click(
            screen.getByRole("button", {
                name: `Mark ${fullGoal.title} done`,
            }),
        );
        expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    });

    it("updates target_amount when clicking Match Spend on an already-done goal card", async () => {
        const doneGoal = makeGoal({ status: "achieved" });
        mockGoals = [doneGoal];
        mockExpenses = [makeExpense("e-1", doneGoal.id, 4100)];

        renderPage();

        fireEvent.click(screen.getByRole("tab", { name: /Done/i }));

        fireEvent.click(screen.getByRole("button", { name: doneGoal.title }));
        const matchBtn = screen.getByRole("button", { name: "Match Spend" });
        fireEvent.click(matchBtn);

        await waitFor(() => {
            expect(mutateAsync).toHaveBeenCalledWith({
                id: doneGoal.id,
                updates: { target_amount: 4100 },
            });
        });
    });
});
