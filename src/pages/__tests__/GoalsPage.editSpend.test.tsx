import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { LazyMotion, domAnimation } from "motion/react";
import { GoalsPage } from "../GoalsPage";
import type { SavingsGoal, Expense } from "../../types/finance";
import type { RoadmapGoalResult } from "../../lib/roadmap";
import { onAppEvent } from "../../lib/appEvents";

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
        mutateAsync: vi.fn(),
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
    ExpenseFormModal: (props: {
        isOpen: boolean;
        expense?: Expense | null;
        onClose: () => void;
        onDelete?: (e: Expense) => void;
        onExpenseUpdated?: (e: Expense) => void;
    }) => {
        const { expense, onClose, onDelete, onExpenseUpdated } = props;
        if (!props.isOpen || !expense) return null;
        const save = (goalId: string | null) => {
            onExpenseUpdated?.({ ...expense, goal_id: goalId });
            onClose();
        };
        return (
            <div data-testid="edit-spend-form">
                <span>Editing {expense.item}</span>
                <button
                    type="button"
                    onClick={() => save(expense.goal_id ?? null)}
                >
                    Save same
                </button>
                <button type="button" onClick={() => save("goal-2")}>
                    Save to goal 2
                </button>
                <button type="button" onClick={() => save(null)}>
                    Save to budget
                </button>
                <button type="button" onClick={() => onDelete?.(expense)}>
                    Delete
                </button>
            </div>
        );
    },
}));

vi.mock("../../components/expenses/DeleteExpenseModal", () => ({
    DeleteExpenseModal: (props: {
        expense: Expense | null;
        onDeleted?: (id: string) => void;
    }) =>
        props.expense ? (
            <button
                type="button"
                onClick={() => props.onDeleted?.(props.expense!.id)}
            >
                Confirm delete {props.expense.item}
            </button>
        ) : null,
}));

const makeGoal = (overrides: Partial<SavingsGoal> = {}): SavingsGoal => ({
    id: "goal-1",
    household_id: "hh-1",
    title: "Tokyo Trip",
    target_amount: 5000,
    target_date: "2026-12-01",
    emoji: "🗼",
    status: "achieved",
    ...overrides,
});

const makeExpense = (id: string, goalId: string): Expense => ({
    id,
    household_id: "hh-1",
    payer_id: "mem-1",
    category_id: null,
    date: "2026-11-10",
    item: `Booking ${id}`,
    amount: 1200,
    is_shared: false,
    split_ratio: 0.5,
    settled: false,
    goal_id: goalId,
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

describe("GoalsPage edit goal spends", () => {
    let notices: { title: string; subtitle?: string }[] = [];
    let offNotice: () => void = () => {};

    beforeEach(() => {
        vi.clearAllMocks();
        notices = [];
        offNotice = onAppEvent("app:notice", (d) => notices.push(d));
        mockGoals = [
            makeGoal(),
            makeGoal({ id: "goal-2", title: "Bali Trip", status: "on_track" }),
        ];
        mockExpenses = [makeExpense("e-1", "goal-1")];
        mockByGoalId = new Map();
    });

    afterEach(() => offNotice());

    const openDoneGoal = () => {
        fireEvent.click(screen.getByRole("tab", { name: /Done/ }));
        fireEvent.click(screen.getByRole("button", { name: "Tokyo Trip" }));
    };

    it("opens a Done goal's spend in the edit form", () => {
        renderPage();
        openDoneGoal();

        fireEvent.click(
            screen.getByRole("button", { name: "Edit Booking e-1" }),
        );

        expect(screen.getByTestId("edit-spend-form")).toHaveTextContent(
            "Editing Booking e-1",
        );
    });

    it("shows no toast when the spend stays on its goal", () => {
        renderPage();
        openDoneGoal();
        fireEvent.click(
            screen.getByRole("button", { name: "Edit Booking e-1" }),
        );
        fireEvent.click(screen.getByRole("button", { name: "Save same" }));

        expect(notices).toEqual([]);
        expect(screen.queryByTestId("edit-spend-form")).not.toBeInTheDocument();
    });

    it("toasts the new goal when a spend moves to another goal", () => {
        renderPage();
        openDoneGoal();
        fireEvent.click(
            screen.getByRole("button", { name: "Edit Booking e-1" }),
        );
        fireEvent.click(screen.getByRole("button", { name: "Save to goal 2" }));

        expect(notices).toEqual([
            { title: "Moved to Bali Trip", subtitle: "Booking e-1" },
        ]);
    });

    it("toasts budget when a spend moves off the goal", () => {
        renderPage();
        openDoneGoal();
        fireEvent.click(
            screen.getByRole("button", { name: "Edit Booking e-1" }),
        );
        fireEvent.click(screen.getByRole("button", { name: "Save to budget" }));

        expect(notices).toEqual([
            { title: "Moved to budget", subtitle: "Booking e-1" },
        ]);
    });

    it("deletes a spend through the delete confirmation", () => {
        renderPage();
        openDoneGoal();
        fireEvent.click(
            screen.getByRole("button", { name: "Edit Booking e-1" }),
        );
        fireEvent.click(screen.getByRole("button", { name: "Delete" }));
        fireEvent.click(
            screen.getByRole("button", { name: "Confirm delete Booking e-1" }),
        );

        expect(screen.queryByTestId("edit-spend-form")).not.toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: /Confirm delete/ }),
        ).not.toBeInTheDocument();
    });
});
