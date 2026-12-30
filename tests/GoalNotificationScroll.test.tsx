import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
    render,
    screen,
    fireEvent,
    waitFor,
    act,
    within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NotificationCenterPopover } from "../src/components/layout/NotificationCenterPopover";
import { GoalsPage } from "../src/pages/GoalsPage";
import { PlanPage } from "../src/pages/PlanPage";
import { HouseholdProvider } from "../src/context/HouseholdContext";
import { AuthProvider } from "../src/context/AuthContext";
import { financeService } from "../src/services/financeService";
import type { SavingsGoal } from "../src/types/finance";

const mockGoals: SavingsGoal[] = [
    {
        id: "goal-wedding-01",
        household_id: "hh-00000000-0001",
        owner_id: null,
        title: "Wedding Fund",
        target_amount: 50000,
        target_date: "2027-05-01",
        emoji: "💍",
        status: "achieved",
        created_at: "2026-01-01T00:00:00.000Z",
    },
    {
        id: "goal-reno-02",
        household_id: "hh-00000000-0001",
        owner_id: "mem-00000000-0012", // Sam's goal
        title: "Renovation Fund",
        target_amount: 80000,
        target_date: "2027-10-01",
        emoji: "🔨",
        status: "behind",
        created_at: "2026-01-01T00:00:00.000Z",
    },
];

function createTestQueryClient() {
    return new QueryClient({
        defaultOptions: {
            queries: {
                retry: false,
                gcTime: Infinity,
            },
        },
    });
}

function renderWithProviders(
    ui: React.ReactElement,
    initialEntries: string[] = ["/"],
) {
    const queryClient = createTestQueryClient();
    return render(
        <QueryClientProvider client={queryClient}>
            <MemoryRouter initialEntries={initialEntries}>
                <AuthProvider
                    initialAuthenticated={true}
                    initialMemberEmail="alex@example.com"
                >
                    <HouseholdProvider defaultPerspective="household">
                        {ui}
                    </HouseholdProvider>
                </AuthProvider>
            </MemoryRouter>
        </QueryClientProvider>,
    );
}

describe("Goal Notification Navigation and Scroll", () => {
    beforeEach(() => {
        localStorage.clear();
        sessionStorage.clear();
        vi.restoreAllMocks();
        vi.spyOn(financeService, "getGoals").mockResolvedValue(mockGoals);
        vi.spyOn(financeService, "getExpenses").mockResolvedValue([]);
        vi.spyOn(financeService, "getCategories").mockResolvedValue([]);
    });

    afterEach(() => {
        vi.clearAllMocks();
    });

    describe("NotificationCenterPopover - View Goal action", () => {
        it("triggers navigation to /plan/goals?goalId=... and calls onNavigateTab when View Goal is tapped", async () => {
            // An achieved goal generates a "Goal Reached" reminder
            vi.spyOn(financeService, "getGoals").mockResolvedValue([
                mockGoals[0],
            ]);

            const onNavigateTab = vi.fn();

            renderWithProviders(
                <NotificationCenterPopover onNavigateTab={onNavigateTab} />,
            );

            // Open notification popover
            const bellBtn = await screen.findByTestId("notification-bell-btn");
            await act(async () => {
                fireEvent.click(bellBtn);
            });

            const popover = screen.getByTestId("notification-center-popover");
            expect(popover).toBeInTheDocument();

            // Find View Goal button
            const viewGoalBtns = await screen.findAllByTestId(
                "reminder-action-view_goals",
            );
            expect(viewGoalBtns.length).toBeGreaterThanOrEqual(1);

            // Tap "View Goal"
            await act(async () => {
                fireEvent.click(viewGoalBtns[0]);
            });

            expect(onNavigateTab).toHaveBeenCalledWith(
                "/plan/goals?goalId=goal-wedding-01",
            );
        });
    });

    describe("GoalsPage - Deep-linking & Scroll-into-view", () => {
        it("scrolls to the relevant goal card and displays the highlight ring when goalId param is in URL", async () => {
            const scrollIntoViewMock = vi.fn();
            window.HTMLElement.prototype.scrollIntoView = scrollIntoViewMock;

            renderWithProviders(<GoalsPage />, ["/plan/goals?goalId=goal-reno-02"]);

            // Wait for goals to render
            await waitFor(() => {
                expect(
                    screen.getAllByText("Renovation Fund").length,
                ).toBeGreaterThan(0);
            });

            // Target card should have the highlight ring
            await waitFor(() => {
                expect(
                    screen.getByTestId("goal-card-highlight-ring"),
                ).toBeInTheDocument();
            });

            // The linked goal's sheet opens
            const sheet = await screen.findByRole("dialog", {
                name: "Renovation Fund",
            });
            expect(
                within(sheet).getByRole("button", {
                    name: "Edit Renovation Fund",
                }),
            ).toBeInTheDocument();
            expect(screen.getAllByRole("dialog")).toHaveLength(1);

            // Should have called scrollIntoView with smooth behavior
            await waitFor(() => {
                expect(scrollIntoViewMock).toHaveBeenCalledWith({
                    behavior: "smooth",
                    block: "center",
                });
            });

            // Card container has proper id and testid
            const cardEl = screen.getByTestId("goal-card-goal-reno-02");
            expect(cardEl).toHaveAttribute("id", "goal-card-goal-reno-02");

            // Wait for highlight to gracefully fade out after 3s
            await waitFor(
                () => {
                    expect(
                        screen.queryByTestId("goal-card-highlight-ring"),
                    ).not.toBeInTheDocument();
                },
                { timeout: 4000 },
            );
        });

        it("automatically switches filter tab to 'all' if the goal would be hidden by 'in_progress' filter", async () => {
            const scrollIntoViewMock = vi.fn();
            window.HTMLElement.prototype.scrollIntoView = scrollIntoViewMock;

            // Target achieved goal (Wedding Fund), but user starts on in_progress filter
            renderWithProviders(<GoalsPage />, [
                "/plan/goals?goalId=goal-wedding-01",
            ]);

            // Since Wedding Fund is achieved, GoalsPage should ensure it is displayed
            await waitFor(() => {
                expect(
                    screen.getByRole("dialog", { name: "Wedding Fund" }),
                ).toBeInTheDocument();
                expect(
                    screen.getByRole("tab", { name: /All/i }),
                ).toHaveAttribute("aria-selected", "true");
            });

            await waitFor(() => {
                expect(
                    screen.getByTestId("goal-card-highlight-ring"),
                ).toBeInTheDocument();
                expect(scrollIntoViewMock).toHaveBeenCalled();
            });
        });

        it("automatically switches perspective to 'household' if target goal belongs to another member", async () => {
            const scrollIntoViewMock = vi.fn();
            window.HTMLElement.prototype.scrollIntoView = scrollIntoViewMock;

            const queryClient = createTestQueryClient();
            render(
                <QueryClientProvider client={queryClient}>
                    <MemoryRouter
                        initialEntries={["/plan/goals?goalId=goal-reno-02"]}
                    >
                        <AuthProvider
                            initialAuthenticated={true}
                            initialMemberEmail="alex@example.com"
                        >
                            {/* Start with partner1's personal perspective, but goal-reno-02 is Sam's */}
                            <HouseholdProvider defaultPerspective="mem-00000000-0011">
                                <GoalsPage />
                            </HouseholdProvider>
                        </AuthProvider>
                    </MemoryRouter>
                </QueryClientProvider>,
            );

            // Renovation Fund should be displayed because perspective switched to household
            await waitFor(() => {
                expect(
                    screen.getAllByText("Renovation Fund").length,
                ).toBeGreaterThan(0);
            });

            await waitFor(() => {
                expect(
                    screen.getByTestId("goal-card-highlight-ring"),
                ).toBeInTheDocument();
                expect(scrollIntoViewMock).toHaveBeenCalled();
                expect(
                    screen.getByRole("dialog", { name: "Renovation Fund" }),
                ).toBeInTheDocument();
            });
        });
    });

    describe("PlanPage - Sub-tab routing with goalId param", () => {
        it("opens Goals on the linked goal", async () => {
            renderWithProviders(<PlanPage />, [
                "/plan/goals?goalId=goal-reno-02",
            ]);

            // GoalsPage should be rendered inside PlanPage
            expect(
                await screen.findByRole("dialog", { name: "Renovation Fund" }),
            ).toBeInTheDocument();
        });
    });
});
