import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { LazyMotion, domAnimation } from "motion/react";
import { GoalsPage } from "../GoalsPage";
import type { SavingsGoal } from "../../types/finance";

const mutateAsync = vi.fn();

let mockGoals: SavingsGoal[] = [];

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
    useExpensesQuery: () => ({ data: [] }),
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
        byGoalId: new Map(),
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

const achievedGoal: SavingsGoal = {
    id: "goal-done-1",
    household_id: "hh-1",
    title: "Tokyo Trip",
    target_amount: 5000,
    target_date: "2026-12-01",
    emoji: "🗼",
    status: "achieved",
};

function renderPage() {
    return render(
        <LazyMotion features={domAnimation} strict>
            <MemoryRouter>
                <GoalsPage />
            </MemoryRouter>
        </LazyMotion>,
    );
}

describe("GoalsPage handleReopen error handling", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockGoals = [achievedGoal];
    });

    it("surfaces a visible error alert when reopening a goal fails and clears it on dismiss or retry", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        mutateAsync.mockRejectedValueOnce(
            new Error("Network error reopening goal"),
        );

        renderPage();

        // Switch to the Done tab to see the achieved goal
        fireEvent.click(screen.getByRole("tab", { name: /Done/i }));

        fireEvent.click(
            screen.getByRole("button", { name: achievedGoal.title }),
        );
        const reopenBtn = screen.getByRole("button", {
            name: `Reopen ${achievedGoal.title}`,
        });
        fireEvent.click(reopenBtn);

        await waitFor(() => {
            expect(mutateAsync).toHaveBeenCalledWith({
                id: achievedGoal.id,
                updates: { status: "on_track" },
            });
        });

        await waitFor(() => {
            const alert = screen.getByRole("alert");
            expect(alert).toHaveTextContent("Couldn't reopen goal");
            expect(alert).toHaveTextContent("Network error reopening goal");
        });

        // Dismiss alert
        fireEvent.click(screen.getByRole("button", { name: "Dismiss alert" }));
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();

        // Fail again with non-Error rejection to verify fallback message
        mutateAsync.mockRejectedValueOnce("unknown");
        fireEvent.click(reopenBtn);

        await waitFor(() => {
            expect(screen.getByRole("alert")).toHaveTextContent(
                "Failed to reopen goal. Please try again.",
            );
        });

        // Successful retry clears the alert
        mutateAsync.mockResolvedValueOnce({
            ...achievedGoal,
            status: "on_track",
        });
        fireEvent.click(reopenBtn);

        await waitFor(() => {
            expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        });
    });
});
