import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { haptics } from "../src/lib/haptics";
import { PullToRefresh } from "../src/components/ui/PullToRefresh";
import { BubbySheet } from "../src/components/bubby/BubbySheet";
import { ExpenseSuccessCelebration } from "../src/components/expenses/ExpenseSuccessCelebration";
import { DeleteExpenseModal } from "../src/components/expenses/DeleteExpenseModal";
import SettingsPage from "../src/pages/SettingsPage";
import { CategoryLimitWarningBanner } from "../src/components/budget/CategoryLimitWarningBanner";
import { HouseholdProvider } from "../src/context/HouseholdContext";
import { AuthProvider } from "../src/context/AuthContext";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { financeService } from "../src/services/financeService";
import type {
    Expense,
    MonthlyBudgetCategoryDetail,
} from "../src/types/finance";

describe("Haptic Feedback Touchpoints Integration", () => {
    beforeEach(() => {
        localStorage.clear();
        vi.restoreAllMocks();
    });

    it("triggers haptics.lightTap when PullToRefresh is pulled beyond threshold", async () => {
        const lightTapSpy = vi.spyOn(haptics, "lightTap");
        const onRefresh = vi.fn().mockResolvedValue(undefined);

        const { container } = render(
            <PullToRefresh onRefresh={onRefresh} threshold={64}>
                <div>Content</div>
            </PullToRefresh>,
        );

        const main = container.querySelector("main") as HTMLElement;

        // Simulate touch pull past threshold
        fireEvent.touchStart(main, { touches: [{ clientY: 100 }] });
        fireEvent.touchMove(main, { touches: [{ clientY: 260 }] });
        await act(async () => {
            fireEvent.touchEnd(main);
        });

        expect(lightTapSpy).toHaveBeenCalledTimes(1);
        expect(onRefresh).toHaveBeenCalledTimes(1);
    });

    it("triggers haptics.celebrate when the 1-tap No Spend check-in is submitted", async () => {
        localStorage.setItem(
            "bb_onboarding_v1",
            JSON.stringify({ seen: true, hatched: true }),
        );
        const celebrateSpy = vi.spyOn(haptics, "celebrate");
        vi.spyOn(financeService, "getDailyCheckins").mockResolvedValue([]);
        vi.spyOn(financeService, "getExpenses").mockResolvedValue([]);
        vi.spyOn(financeService, "getAllAccountSnapshots").mockResolvedValue(
            [],
        );
        vi.spyOn(financeService, "getCreditCardStatements").mockResolvedValue(
            [],
        );
        vi.spyOn(financeService, "getGoals").mockResolvedValue([]);
        vi.spyOn(financeService, "recordDailyCheckin").mockResolvedValue({
            id: "chk-1",
            household_id: "hh-1",
            member_id: "mem-1",
            checkin_date: "2026-10-29",
            type: "no_spend",
            created_at: new Date().toISOString(),
        });

        render(
            <HouseholdProvider>
                <BubbySheet isOpen onClose={vi.fn()} />
            </HouseholdProvider>,
        );

        const checkinBtn = await screen.findByTestId("no-spend-checkin-btn");
        await act(async () => {
            fireEvent.click(checkinBtn);
        });

        expect(celebrateSpy).toHaveBeenCalledTimes(1);
    });

    it("triggers haptics.success when an expense celebration occurs", async () => {
        const successSpy = vi.spyOn(haptics, "success");
        const mockExpense: Expense = {
            id: "exp-1",
            household_id: "hh-1",
            amount: 15.5,
            item: "Laksa lunch",
            date: "2026-10-29",
            category_id: "cat-dining",
            payer_id: "mem-1",
            is_shared: true,
            split_ratio: 0.5,
            settled: false,
            created_at: new Date().toISOString(),
        };

        render(<ExpenseSuccessCelebration expense={mockExpense} />);

        expect(successSpy).toHaveBeenCalledTimes(1);
    });

    it("triggers haptics.destructive when confirming expense deletion", async () => {
        const destructiveSpy = vi.spyOn(haptics, "destructive");
        const mockExpense: Expense = {
            id: "exp-del-1",
            household_id: "hh-1",
            amount: 45,
            item: "Wrong entry",
            date: "2026-10-29",
            category_id: "cat-dining",
            payer_id: "mem-1",
            is_shared: true,
            split_ratio: 0.5,
            settled: false,
            created_at: new Date().toISOString(),
        };
        vi.spyOn(financeService, "deleteExpense").mockResolvedValue(undefined);

        render(
            <DeleteExpenseModal
                isOpen={true}
                onClose={vi.fn()}
                expense={mockExpense}
                onDeleted={vi.fn()}
            />,
        );

        const confirmDeleteBtn = screen.getByRole("button", {
            name: /confirm delete/i,
        });
        await act(async () => {
            fireEvent.click(confirmDeleteBtn);
        });

        expect(destructiveSpy).toHaveBeenCalledTimes(1);
    });

    it("triggers haptics.warning at 80% and stays calm without haptics.alert at 100%", async () => {
        const warningSpy = vi.spyOn(haptics, "warning");
        const alertSpy = vi.spyOn(haptics, "alert");

        const mockCategory: MonthlyBudgetCategoryDetail = {
            id: "mbc-1",
            monthly_budget_id: "mb-1",
            category_id: "cat-groceries",
            allocated_amount: 500,
            percentage: 20,
            actualSpent: 380, // 76%
            category: {
                id: "cat-groceries",
                name: "Groceries",
                household_id: "hh-1",
                is_system: false,
                icon: "shopping-cart",
                color: "#ffd166",
            },
        };

        render(
            <HouseholdProvider>
                <CategoryLimitWarningBanner categories={[mockCategory]} />
            </HouseholdProvider>,
        );

        // 1. Expense that crosses 80% (380 + 30 = 410 -> 82%)
        await act(async () => {
            window.dispatchEvent(
                new CustomEvent("expenseAdded", {
                    detail: {
                        id: "exp-w1",
                        category_id: "cat-groceries",
                        amount: 30,
                    },
                }),
            );
        });
        expect(warningSpy).toHaveBeenCalledTimes(1);

        // Update category state to reflect 410 spent
        mockCategory.actualSpent = 410;

        // 2. Expense that crosses 100% (410 + 100 = 510 -> 102%)
        await act(async () => {
            window.dispatchEvent(
                new CustomEvent("expenseAdded", {
                    detail: {
                        id: "exp-a1",
                        category_id: "cat-groceries",
                        amount: 100,
                    },
                }),
            );
        });
        expect(alertSpy).not.toHaveBeenCalled();
    });

    it("allows toggling and testing haptics on the General settings page", async () => {
        Object.defineProperty(window.navigator, "vibrate", {
            value: vi.fn().mockReturnValue(true),
            configurable: true,
            writable: true,
        });
        const celebrateSpy = vi.spyOn(haptics, "celebrate");
        const updateSpy = vi.spyOn(
            financeService,
            "updateNotificationPreferences",
        );

        render(
            <QueryClientProvider
                client={
                    new QueryClient({
                        defaultOptions: { queries: { retry: false } },
                    })
                }
            >
                <MemoryRouter initialEntries={["/settings/general"]}>
                    <AuthProvider
                        initialAuthenticated={true}
                        initialMemberEmail="alex@example.com"
                    >
                        <HouseholdProvider>
                            <Routes>
                                <Route
                                    path="/settings/*"
                                    element={<SettingsPage />}
                                />
                            </Routes>
                        </HouseholdProvider>
                    </AuthProvider>
                </MemoryRouter>
            </QueryClientProvider>,
        );

        // Vibrate test button exists
        const testVibrateBtn = await screen.findByRole("button", {
            name: /vibrate/i,
        });
        fireEvent.click(testVibrateBtn);
        expect(celebrateSpy).toHaveBeenCalledTimes(1);

        // Haptic toggle switch
        const hapticToggle = screen.getByTestId("toggle-haptics-enabled");
        expect(hapticToggle).toHaveAttribute("aria-checked", "true");

        await act(async () => {
            fireEvent.click(hapticToggle);
        });

        expect(updateSpy).toHaveBeenCalledWith(
            expect.any(String),
            expect.objectContaining({ haptics_enabled: false }),
        );
    });
});
