/**
 * Comprehensive Unit & Integration Tests for Task 10:
 * Savings Goals & Milestone Tracker
 * - GoalCard (row) and GoalSheet (detail)
 * - AddEditGoalModal
 * - GoalsPage
 */

import {
    render,
    screen,
    fireEvent,
    waitFor,
    within,
} from "@testing-library/react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { HouseholdProvider } from "../src/context/HouseholdContext";
import { GoalCard } from "../src/components/goals/GoalCard";
import {
    GoalSheet,
    type GoalSheetProps,
} from "../src/components/goals/GoalSheet";
import { AddEditGoalModal } from "../src/components/goals/AddEditGoalModal";
import { GoalsPage } from "../src/pages/GoalsPage";
import { financeService } from "../src/services/financeService";
import { formatSGD } from "../src/lib/currency";
import type { Expense, SavingsGoal } from "../src/types/finance";
import { makePlan } from "./helpers/roadmapFixtures";
import { closeSheet, openSheet } from "./helpers/sheet";

const WEDDING_CARD = "goal-card-goal-wedding-01";
const HDB_CARD = "goal-card-goal-hdb-02";
const RENO_CARD = "goal-card-goal-reno-03";

function renderGoalsPage() {
    return render(
        <MemoryRouter>
            <HouseholdProvider>
                <GoalsPage />
            </HouseholdProvider>
        </MemoryRouter>,
    );
}

const sampleAchievedGoal: SavingsGoal = {
    id: "goal-wedding-01",
    household_id: "hh-01",
    owner_id: null,
    title: "Wedding Fund",
    target_amount: 55000.0,
    target_date: "2027-05-01",
    emoji: "💍",
    status: "achieved",
    created_at: "2026-01-01T00:00:00.000Z",
};

const sampleOnTrackGoal: SavingsGoal = {
    id: "goal-hdb-02",
    household_id: "hh-01",
    owner_id: null,
    title: "HDB Down Payment",
    target_amount: 190000.0,
    target_date: "2027-07-01",
    emoji: "🏠",
    status: "on_track",
    created_at: "2026-01-01T00:00:00.000Z",
};

const sampleBehindGoal: SavingsGoal = {
    id: "goal-reno-03",
    household_id: "hh-01",
    owner_id: null,
    title: "Renovation Fund",
    target_amount: 90000.0,
    target_date: "2027-09-01",
    emoji: "🔨",
    status: "on_track",
    created_at: "2026-01-01T00:00:00.000Z",
};

/** Opens a goal's row to reach its sheet. */
const openGoal = (name: string) =>
    fireEvent.click(screen.getByRole("button", { name }));

/** A goal's sheet, already open. */
const sheet = (props: Omit<GoalSheetProps, "isOpen" | "onClose">) => (
    <GoalSheet isOpen onClose={() => {}} {...props} />
);

describe("GoalCard Component", () => {
    const hdbPlan = makePlan(
        {
            stillNeeded: 190000,
            fundedToday: 100000,
            progress: 100000 / 190000,
            monthsLeft: 8,
            fillMonth: "2027-05",
        },
        { id: sampleOnTrackGoal.id, title: "HDB Down Payment" },
    );
    const renoPlan = makePlan(
        {
            status: "short",
            stillNeeded: 90000,
            fundedToday: 10000,
            progress: 10000 / 90000,
            shortPerMonth: 919.2,
            monthsLeft: 10,
        },
        { id: sampleBehindGoal.id, title: "Renovation Fund" },
    );

    const figure = () => screen.getByTestId("goal-figure");
    const spend = (amount: number): Expense => ({
        id: "exp-goal-1",
        household_id: "hh-1",
        payer_id: "user-1",
        category_id: null,
        date: "2026-10-15",
        item: "Renovation deposit",
        amount,
        is_shared: true,
        split_ratio: 0.5,
        settled: false,
        goal_id: sampleOnTrackGoal.id,
    });

    it("shows only the emoji, title and one figure on the row", () => {
        const onOpen = vi.fn();
        render(
            <GoalCard
                goal={sampleOnTrackGoal}
                plan={hdbPlan}
                onOpen={onOpen}
            />,
        );

        expect(screen.getByText("🏠")).toBeInTheDocument();
        expect(figure()).toHaveTextContent("S$90,000.00 left to fill");
        expect(screen.queryByText(/2027/)).not.toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: /spend from/i }),
        ).not.toBeInTheDocument();

        openGoal("HDB Down Payment");
        expect(onOpen).toHaveBeenCalledWith(sampleOnTrackGoal);
    });

    it("holds the breakdown in the goal's sheet", () => {
        render(sheet({ goal: sampleOnTrackGoal, plan: hdbPlan }));

        const dialog = screen.getByRole("dialog", { name: "HDB Down Payment" });
        const inSheet = within(dialog);
        expect(inSheet.getByText("Target Amount")).toBeInTheDocument();
        expect(inSheet.getByText("Covered Today")).toBeInTheDocument();
        expect(inSheet.getByText(formatSGD(100000))).toBeInTheDocument();
        expect(inSheet.getByText("Goal Spend")).toBeInTheDocument();
        expect(inSheet.getByText("Pace")).toBeInTheDocument();
        expect(inSheet.getByText("Fills May 2027")).toBeInTheDocument();
    });

    it("shows the date without a countdown", () => {
        render(sheet({ goal: sampleOnTrackGoal, plan: hdbPlan }));
        expect(screen.getByText("July 2027")).toBeInTheDocument();
        expect(screen.queryByText(/left$/)).not.toBeInTheDocument();
        expect(screen.queryByText("•")).not.toBeInTheDocument();
    });

    it("switches to left to spend once filled, and drains the ring", () => {
        render(
            <GoalCard
                goal={sampleOnTrackGoal}
                plan={makePlan({
                    status: "funded",
                    stillNeeded: 47500,
                    fundedToday: 47500,
                    progress: 1,
                })}
                linkedExpenses={[spend(142500)]}
            />,
        );
        expect(figure()).toHaveTextContent("S$47,500.00 left to spend");
        expect(screen.getByRole("progressbar")).toHaveAttribute(
            "aria-valuenow",
            "25",
        );
    });

    it("shows what a goal went over by", () => {
        render(
            <GoalCard
                goal={sampleOnTrackGoal}
                plan={makePlan({
                    status: "funded",
                    stillNeeded: 0,
                    fundedToday: 0,
                    progress: 1,
                })}
                linkedExpenses={[spend(190120)]}
            />,
        );
        expect(figure()).toHaveTextContent("S$120.00 over");
    });

    it("scales the figure to the member's share", () => {
        render(
            <GoalCard
                goal={sampleOnTrackGoal}
                plan={makePlan({
                    status: "funded",
                    stillNeeded: 113000,
                    fundedToday: 113000,
                    progress: 1,
                })}
                share={{ pct: 60, householdTarget: 190000, spent: 1000 }}
                linkedExpenses={[spend(2000)]}
            />,
        );
        // 60% of 190,000 is 114,000, less the member's own 1,000
        expect(figure()).toHaveTextContent("S$113,000.00 left to spend");
    });

    it("shows a filling goal's progress on the ring", () => {
        render(<GoalCard goal={sampleOnTrackGoal} plan={hdbPlan} />);

        // 100,000 / 190,000 = 52.6% -> 53%
        const ring = screen.getByRole("progressbar");
        expect(ring).toHaveAttribute("aria-valuenow", "53");
        expect(ring).toHaveAccessibleName("HDB Down Payment, left to fill");
    });

    it("shows what a done goal spent, or its target if nothing was", () => {
        const { rerender } = render(
            <GoalCard
                goal={sampleAchievedGoal}
                linkedExpenses={[spend(54000)]}
            />,
        );
        expect(figure()).toHaveTextContent("S$54,000.00 spent");
        expect(screen.getByRole("progressbar")).toHaveAttribute(
            "aria-valuenow",
            "100",
        );

        rerender(<GoalCard goal={sampleAchievedGoal} />);
        expect(figure()).toHaveTextContent("S$55,000 target");
    });

    it("shows a badge only when the goal needs attention", () => {
        const { rerender } = render(<GoalCard goal={sampleAchievedGoal} />);
        const noBadge = () => {
            for (const label of ["Done", "Covered", "On Track", "Short"])
                expect(screen.queryByText(label)).not.toBeInTheDocument();
        };
        noBadge();
        rerender(
            <GoalCard
                goal={sampleOnTrackGoal}
                plan={makePlan({ status: "funded" })}
            />,
        );
        noBadge();
        rerender(<GoalCard goal={sampleOnTrackGoal} plan={hdbPlan} />);
        noBadge();

        rerender(<GoalCard goal={sampleBehindGoal} plan={renoPlan} />);
        expect(screen.getByText("Short")).toBeInTheDocument();
        rerender(
            <GoalCard
                goal={sampleBehindGoal}
                plan={makePlan({ status: "overdue", monthsLeft: 0 })}
            />,
        );
        expect(screen.getByText("Paid for?")).toBeInTheDocument();
    });

    it("shows the monthly shortfall in whole dollars in the Pace row", () => {
        render(sheet({ goal: sampleBehindGoal, plan: renoPlan }));

        expect(screen.getByText("Short S$920/mo")).toBeInTheDocument();
    });

    it("prompts to mark an overdue goal done", () => {
        const onMarkDone = vi.fn();
        render(
            sheet({
                goal: sampleBehindGoal,
                plan: makePlan({ status: "overdue", monthsLeft: 0 }),
                onMarkDone,
            }),
        );

        expect(
            screen.getByText(/Paid for\? Mark it done\./),
        ).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Mark Done" }));
        expect(onMarkDone).toHaveBeenCalledWith(sampleBehindGoal);
    });

    it("rings the row when highlighted", () => {
        const card = (isHighlighted: boolean) => (
            <GoalCard
                goal={sampleOnTrackGoal}
                plan={hdbPlan}
                isHighlighted={isHighlighted}
            />
        );
        const { rerender } = render(card(false));
        expect(screen.queryByTestId("goal-card-highlight-ring")).toBeNull();
        rerender(card(true));
        expect(
            screen.getByTestId("goal-card-highlight-ring"),
        ).toBeInTheDocument();
    });

    it("fires onEdit, onSpendFromGoal and onMarkDone callbacks", () => {
        const onEdit = vi.fn();
        const onSpend = vi.fn();
        const onMarkDone = vi.fn();

        render(
            sheet({
                goal: sampleOnTrackGoal,
                plan: hdbPlan,
                onEdit,
                onSpendFromGoal: onSpend,
                onMarkDone,
            }),
        );

        fireEvent.click(
            screen.getByRole("button", { name: /edit hdb down payment/i }),
        );
        expect(onEdit).toHaveBeenCalledWith(sampleOnTrackGoal);

        fireEvent.click(
            screen.getByRole("button", {
                name: "+ Spend from HDB Down Payment",
            }),
        );
        expect(onSpend).toHaveBeenCalledWith(sampleOnTrackGoal);

        fireEvent.click(
            screen.getByRole("button", {
                name: "Mark HDB Down Payment done",
            }),
        );
        expect(onMarkDone).toHaveBeenCalledWith(sampleOnTrackGoal);
        expect(
            screen.queryByRole("button", { name: /deposit/i }),
        ).not.toBeInTheDocument();
    });

    it("offers Reopen instead of Done for a done goal", () => {
        const onReopen = vi.fn();
        render(sheet({ goal: sampleAchievedGoal, onReopen }));

        expect(
            screen.queryByRole("button", { name: /Mark Wedding Fund done/ }),
        ).not.toBeInTheDocument();
        fireEvent.click(
            screen.getByRole("button", { name: "Reopen Wedding Fund" }),
        );
        expect(onReopen).toHaveBeenCalledWith(sampleAchievedGoal);
    });
});

describe("AddEditGoalModal Component", () => {
    it("does not render when isOpen is false", () => {
        render(<AddEditGoalModal isOpen={false} onClose={() => {}} />);
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("renders in create mode with an emoji picker and no tags", () => {
        render(<AddEditGoalModal isOpen={true} onClose={() => {}} />);

        expect(screen.getByRole("dialog")).toBeInTheDocument();
        expect(
            screen.getByRole("heading", { name: /New Savings Goal/i }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: /Goal emoji/ }),
        ).toHaveTextContent("🎯");
        expect(screen.queryByLabelText("Add tag")).toBeNull();
        expect(
            screen.queryByRole("group", { name: "Suggested tags" }),
        ).toBeNull();
    });

    it("creates a buffer sized from average spending", async () => {
        const addGoalSpy = vi
            .spyOn(financeService, "addGoal")
            .mockResolvedValueOnce({ ...sampleOnTrackGoal, id: "g-buf" });
        render(
            <AddEditGoalModal
                isOpen={true}
                onClose={() => {}}
                averageMonthlySpend={2500}
            />,
        );

        fireEvent.click(screen.getByRole("radio", { name: /Buffer/ }));
        expect(screen.getByLabelText(/Goal Title/i)).toHaveValue("Buffer");
        expect(screen.getByLabelText(/^Target \*/i)).toHaveValue("15,000");
        expect(screen.queryByRole("button", { name: /Goal emoji/ })).toBeNull();
        expect(screen.queryByText("Use CPF OA")).toBeNull();

        fireEvent.change(screen.getByLabelText(/Months of spending/i), {
            target: { value: "3" },
        });
        expect(screen.getByLabelText(/^Target \*/i)).toHaveValue("7,500");
        fireEvent.click(screen.getByRole("button", { name: /Create/i }));

        await waitFor(() =>
            expect(addGoalSpy).toHaveBeenCalledWith(
                expect.objectContaining({
                    goal_type: "buffer",
                    buffer_months: 3,
                    target_amount: 7500,
                    use_cpf_oa: false,
                }),
            ),
        );
        addGoalSpy.mockRestore();
    });

    it("hides the buffer type once the household has one", () => {
        render(
            <AddEditGoalModal isOpen={true} onClose={() => {}} hasBufferGoal />,
        );
        expect(
            screen.queryByRole("radiogroup", { name: "Goal type" }),
        ).toBeNull();
    });

    it("refreshes a buffer target from today's average", () => {
        render(
            <AddEditGoalModal
                isOpen={true}
                onClose={() => {}}
                averageMonthlySpend={3000}
                goal={{
                    ...sampleOnTrackGoal,
                    title: "Buffer",
                    goal_type: "buffer",
                    buffer_months: 4,
                    target_amount: 8000,
                }}
            />,
        );
        const target = screen.getByLabelText(/^Target \*/i);
        expect(target).toHaveValue("8,000");
        fireEvent.click(screen.getByRole("button", { name: /Refresh target/ }));
        expect(target).toHaveValue("12,000");
    });

    it("validates required fields before submitting", async () => {
        render(<AddEditGoalModal isOpen={true} onClose={() => {}} />);

        const submitBtn = screen.getByRole("button", { name: /Create/i });
        fireEvent.click(submitBtn);

        // Shows validation error
        await waitFor(() => {
            expect(screen.getByText(/Add a title/i)).toBeInTheDocument();
        });
    });

    it("submits new goal with valid data via financeService.addGoal", async () => {
        const addGoalSpy = vi
            .spyOn(financeService, "addGoal")
            .mockResolvedValueOnce({
                ...sampleOnTrackGoal,
                id: "new-goal-123",
            });
        const onCloseMock = vi.fn();
        const onGoalSavedMock = vi.fn();

        render(
            <AddEditGoalModal
                isOpen={true}
                onClose={onCloseMock}
                onGoalSaved={onGoalSavedMock}
            />,
        );

        // Fill form
        fireEvent.click(screen.getByRole("button", { name: /Goal emoji/ }));
        fireEvent.click(screen.getByRole("button", { name: "Baby" }));
        fireEvent.change(screen.getByLabelText(/Goal Title/i), {
            target: { value: "Baby Fund" },
        });
        fireEvent.change(screen.getByLabelText(/^Target \*/i), {
            target: { value: "30000" },
        });
        expect(screen.queryByLabelText(/Saved/i)).toBeNull();
        fireEvent.change(screen.getByLabelText(/Target Date/i), {
            target: { value: "2028-12-31" },
        });
        expect(screen.queryByLabelText(/Monthly/i)).toBeNull();

        // Submit
        fireEvent.click(screen.getByRole("button", { name: /Create/i }));

        await waitFor(() => {
            expect(addGoalSpy).toHaveBeenCalledTimes(1);
            expect(addGoalSpy).toHaveBeenCalledWith(
                expect.objectContaining({
                    emoji: "👶",
                    title: "Baby Fund",
                    target_amount: 30000,
                    goal_type: "standard",
                }),
            );
            expect(onGoalSavedMock).toHaveBeenCalledTimes(1);
            expect(onCloseMock).toHaveBeenCalledTimes(1);
        });
        // Goal tags are retired: nothing writes them.
        expect(addGoalSpy.mock.calls[0][0]).not.toHaveProperty("tags");

        addGoalSpy.mockRestore();
    });

    it("renders in edit mode and updates goal via financeService.updateGoal", async () => {
        const updateGoalSpy = vi
            .spyOn(financeService, "updateGoal")
            .mockResolvedValueOnce({
                ...sampleOnTrackGoal,
                target_amount: 200000,
            });
        const onCloseMock = vi.fn();
        const onGoalSavedMock = vi.fn();

        render(
            <AddEditGoalModal
                isOpen={true}
                goal={sampleOnTrackGoal}
                onClose={onCloseMock}
                onGoalSaved={onGoalSavedMock}
            />,
        );

        expect(
            screen.getByRole("heading", { name: /Edit Savings Goal/i }),
        ).toBeInTheDocument();

        // Verify prefilled values
        const titleInput = screen.getByLabelText(
            /Goal Title/i,
        ) as HTMLInputElement;
        expect(titleInput.value).toBe("HDB Down Payment");

        // Update target amount
        fireEvent.change(screen.getByLabelText(/^Target \*/i), {
            target: { value: "200000" },
        });

        // Submit update
        fireEvent.click(screen.getByRole("button", { name: /Save/i }));

        await waitFor(() => {
            expect(updateGoalSpy).toHaveBeenCalledWith(
                sampleOnTrackGoal.id,
                expect.objectContaining({
                    target_amount: 200000,
                }),
            );
            expect(onGoalSavedMock).toHaveBeenCalledTimes(1);
            expect(onCloseMock).toHaveBeenCalledTimes(1);
        });

        updateGoalSpy.mockRestore();
    });

    it("saves CPF OA funding with an optional cap", async () => {
        const updateGoalSpy = vi
            .spyOn(financeService, "updateGoal")
            .mockResolvedValue(sampleOnTrackGoal);

        render(
            <AddEditGoalModal
                isOpen={true}
                goal={sampleOnTrackGoal}
                onClose={() => {}}
            />,
        );

        const toggle = screen.getByRole("switch", { name: "Use CPF OA" });
        expect(toggle).toHaveAttribute("aria-checked", "false");
        expect(screen.queryByLabelText("Up to")).toBeNull();

        fireEvent.click(toggle);
        expect(
            screen.getByRole("link", { name: "Check CPF limits" }),
        ).toHaveAttribute("rel", "noopener noreferrer");
        fireEvent.change(screen.getByLabelText("Up to"), {
            target: { value: "50000.46" },
        });
        fireEvent.click(screen.getByRole("button", { name: /Save/i }));

        await waitFor(() => {
            expect(updateGoalSpy).toHaveBeenCalledWith(
                sampleOnTrackGoal.id,
                expect.objectContaining({
                    use_cpf_oa: true,
                    cpf_oa_cap: 50000.46,
                }),
            );
        });

        updateGoalSpy.mockRestore();
    });

    it("closes on escape key or cancel button", () => {
        const onCloseMock = vi.fn();
        render(<AddEditGoalModal isOpen={true} onClose={onCloseMock} />);

        fireEvent.click(screen.getByRole("button", { name: /Cancel/i }));
        expect(onCloseMock).toHaveBeenCalledTimes(1);

        fireEvent.keyDown(window, { key: "Escape" });
        expect(onCloseMock).toHaveBeenCalledTimes(2);
    });
});

describe("GoalsPage Integration", () => {
    const mockGoals: SavingsGoal[] = [
        sampleAchievedGoal,
        sampleOnTrackGoal,
        sampleBehindGoal,
    ];

    beforeEach(() => {
        vi.spyOn(financeService, "getGoals").mockResolvedValue(mockGoals);
    });

    it("leads with the total saved, a roadmap verdict and goal rows", async () => {
        renderGoalsPage();

        // Waits on every query the total counts, which is slow on a busy machine
        const hero = await screen.findByTestId(
            "goals-hero",
            {},
            { timeout: 5000 },
        );
        expect(hero).toHaveTextContent("Saved of S$280,000");
        expect(
            within(hero).getByRole("progressbar", { name: "Goals saved" }),
        ).toBeInTheDocument();
        expect(
            screen.getByTestId("roadmap-summary-verdict"),
        ).toHaveTextContent(/On track|Short/);
        expect(
            screen.getByTestId(`goal-card-${sampleOnTrackGoal.id}`),
        ).toBeInTheDocument();
        expect(screen.queryByTestId("roadmap-card")).not.toBeInTheDocument();
        expect(
            screen.queryByTestId("projection-card"),
        ).not.toBeInTheDocument();
        expect(screen.queryByText("Monthly Pace")).not.toBeInTheDocument();
    });

    it("opens the full roadmap and the projection in their own sheets", async () => {
        renderGoalsPage();

        const roadmap = await openSheet(/^Roadmap/, "Roadmap");
        expect(
            within(roadmap).getByTestId("roadmap-verdict"),
        ).toBeInTheDocument();
        expect(
            within(roadmap).getByRole("list", { name: "Goals by date" }),
        ).toBeInTheDocument();
        await closeSheet("Roadmap");

        const projection = await openSheet("Projection", "Projection");
        expect(
            within(projection).getByTestId("projection-card"),
        ).toBeInTheDocument();
    });

    it("filters goals using Active, Done and All tabs with Active as default", async () => {
        renderGoalsPage();

        await waitFor(() => {
            expect(screen.getByTestId(HDB_CARD)).toBeInTheDocument();
        });

        const filterNav = screen.getByRole("navigation", {
            name: "Goals status filter",
        });
        const tabs = within(filterNav).getAllByRole("tab");
        expect(
            tabs.map((t) => t.textContent?.replace(/\d+$/, "").trim()),
        ).toEqual(["Active", "Done", "All"]);

        const activeTab = within(filterNav).getByRole("tab", {
            name: /Active/i,
        });
        const doneTab = within(filterNav).getByRole("tab", { name: /Done/i });
        const allTab = within(filterNav).getByRole("tab", { name: /All/i });

        // Active is selected by default: Wedding (achieved) is hidden; HDB and Reno visible
        expect(activeTab).toHaveAttribute("aria-selected", "true");
        expect(screen.queryByTestId(WEDDING_CARD)).not.toBeInTheDocument();
        expect(screen.getByTestId(HDB_CARD)).toBeInTheDocument();
        expect(screen.getByTestId(RENO_CARD)).toBeInTheDocument();

        // Click "Done" tab
        fireEvent.click(doneTab);
        expect(doneTab).toHaveAttribute("aria-selected", "true");
        expect(screen.getByTestId(WEDDING_CARD)).toBeInTheDocument();
        expect(screen.queryByTestId(HDB_CARD)).not.toBeInTheDocument();
        expect(screen.queryByTestId(RENO_CARD)).not.toBeInTheDocument();

        // Click "All" tab
        fireEvent.click(allTab);
        expect(allTab).toHaveAttribute("aria-selected", "true");
        expect(screen.getByTestId(WEDDING_CARD)).toBeInTheDocument();
        expect(screen.getByTestId(HDB_CARD)).toBeInTheDocument();
        expect(screen.getByTestId(RENO_CARD)).toBeInTheDocument();

        // Click "Active" tab
        fireEvent.click(activeTab);
        expect(activeTab).toHaveAttribute("aria-selected", "true");
        expect(screen.queryByTestId(WEDDING_CARD)).not.toBeInTheDocument();
        expect(screen.getByTestId(HDB_CARD)).toBeInTheDocument();
        expect(screen.getByTestId(RENO_CARD)).toBeInTheDocument();
    });

    it('opens AddEditGoalModal when "+ New Goal" button is clicked and refreshes upon creation', async () => {
        const addSpy = vi
            .spyOn(financeService, "addGoal")
            .mockResolvedValueOnce({
                id: "new-honeymoon",
                household_id: "hh-01",
                owner_id: null,
                title: "Japan Trip",
                target_amount: 8000,
                target_date: "2027-11-01",
                emoji: "✈️",
                status: "on_track",
            });

        const getGoalsSpy = vi.spyOn(financeService, "getGoals");

        render(
            <MemoryRouter>
                <HouseholdProvider>
                    <GoalsPage />
                </HouseholdProvider>
            </MemoryRouter>,
        );

        await waitFor(() => {
            expect(screen.getByTestId(HDB_CARD)).toBeInTheDocument();
        });

        // Click "+ New Goal"
        fireEvent.click(screen.getByRole("button", { name: /\+ New Goal/i }));

        // Modal opens
        expect(
            screen.getByRole("heading", { name: /New Savings Goal/i }),
        ).toBeInTheDocument();

        // Fill and submit
        fireEvent.change(screen.getByLabelText(/Goal Title/i), {
            target: { value: "Japan Trip" },
        });
        fireEvent.change(screen.getByLabelText(/^Target \*/i), {
            target: { value: "8000" },
        });
        fireEvent.change(screen.getByLabelText(/Target Date/i), {
            target: { value: "2027-11-01" },
        });
        fireEvent.click(screen.getByRole("button", { name: /Create/i }));

        await waitFor(() => {
            expect(addSpy).toHaveBeenCalled();
            // Should have re-fetched goals
            expect(getGoalsSpy).toHaveBeenCalledTimes(2);
        });

        addSpy.mockRestore();
    });

    it("marks a goal done after confirmation", async () => {
        const updateSpy = vi
            .spyOn(financeService, "updateGoal")
            .mockResolvedValueOnce({
                ...sampleOnTrackGoal,
                status: "achieved",
            });
        renderGoalsPage();

        await waitFor(() => {
            expect(screen.getByTestId(HDB_CARD)).toBeInTheDocument();
        });
        openGoal("HDB Down Payment");
        fireEvent.click(
            screen.getByRole("button", {
                name: "Mark HDB Down Payment done",
            }),
        );

        expect(await screen.findByText("Mark Done?")).toBeInTheDocument();
        expect(updateSpy).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole("button", { name: "Mark Done" }));

        await waitFor(() => {
            expect(updateSpy).toHaveBeenCalledWith(sampleOnTrackGoal.id, {
                status: "achieved",
            });
        });
    });

    it("reopens a done goal as on_track", async () => {
        const updateSpy = vi
            .spyOn(financeService, "updateGoal")
            .mockResolvedValueOnce({
                ...sampleAchievedGoal,
                status: "on_track",
            });
        renderGoalsPage();

        await waitFor(() => {
            expect(screen.getByTestId(HDB_CARD)).toBeInTheDocument();
        });
        fireEvent.click(screen.getByRole("tab", { name: /Done/i }));
        await waitFor(() => {
            expect(screen.getByTestId(WEDDING_CARD)).toBeInTheDocument();
        });
        openGoal("Wedding Fund");
        fireEvent.click(
            screen.getByRole("button", { name: "Reopen Wedding Fund" }),
        );

        await waitFor(() => {
            expect(updateSpy).toHaveBeenCalledWith(sampleAchievedGoal.id, {
                status: "on_track",
            });
        });
    });

    it("renders empty state when no goals exist", async () => {
        vi.spyOn(financeService, "getGoals").mockResolvedValueOnce([]);

        render(
            <MemoryRouter>
                <HouseholdProvider>
                    <GoalsPage />
                </HouseholdProvider>
            </MemoryRouter>,
        );

        await waitFor(() => {
            expect(screen.getAllByText(/No Goals/i).length).toBeGreaterThan(0);
        });

        expect(
            screen.getByText("Add a goal to start tracking savings progress."),
        ).toBeInTheDocument();
        expect(
            screen.getAllByRole("button", { name: /Add Goal/i }).length,
        ).toBeGreaterThan(0);
    });

    it("renders view-specific empty state on Active tab when only achieved goals exist", async () => {
        vi.spyOn(financeService, "getGoals").mockResolvedValueOnce([
            sampleAchievedGoal,
        ]);

        renderGoalsPage();

        await waitFor(() => {
            expect(
                screen.getByText("No goals found in this view."),
            ).toBeInTheDocument();
        });
        expect(
            screen.queryByText(
                "Add a goal to start tracking savings progress.",
            ),
        ).not.toBeInTheDocument();
    });

    it("renders goals sorted by target_date with earliest first", async () => {
        vi.spyOn(financeService, "getGoals").mockResolvedValueOnce([
            sampleBehindGoal, // 2027-09-01
            sampleAchievedGoal, // 2027-05-01
            sampleOnTrackGoal, // 2027-07-01
        ]);

        renderGoalsPage();

        await waitFor(() => {
            expect(screen.getByTestId(HDB_CARD)).toBeInTheDocument();
        });

        const activeCards = screen.getAllByTestId(/^goal-card-goal-/);
        expect(activeCards.map((el) => el.getAttribute("data-testid"))).toEqual(
            [HDB_CARD, RENO_CARD],
        );

        fireEvent.click(screen.getByRole("tab", { name: /All/i }));
        await waitFor(() => {
            expect(screen.getByTestId(WEDDING_CARD)).toBeInTheDocument();
        });

        const allCards = screen.getAllByTestId(/^goal-card-goal-/);
        expect(allCards.map((el) => el.getAttribute("data-testid"))).toEqual([
            WEDDING_CARD,
            HDB_CARD,
            RENO_CARD,
        ]);
    });
});
