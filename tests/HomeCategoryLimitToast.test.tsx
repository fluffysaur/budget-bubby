/**
 * Home mounts the category-limit toast once, so a logged expense that crosses
 * the warning threshold plays the sound and shows the toast on Home, even
 * when the alerts carousel has no slide yet (category still under 80%).
 */

import { render, screen, waitFor, act } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { LazyMotion, domAnimation } from "motion/react";
import { HouseholdProvider } from "../src/context/HouseholdContext";
import { AuthProvider } from "../src/context/AuthContext";
import { DashboardPage } from "../src/pages/DashboardPage";
import { queryClient } from "../src/lib/queryClient";
import { financeService } from "../src/services/financeService";
import * as soundEffects from "../src/lib/soundEffects";
import type { Expense, MonthlyBudgetDetail } from "../src/types/finance";

vi.mock("../src/lib/soundEffects", () => ({
    playBudgetWarningSound: vi.fn(),
    playBudgetExceededSound: vi.fn(),
    playChaChingSound: vi.fn(),
    initAudioUnlock: vi.fn(),
}));

const budget: MonthlyBudgetDetail = {
    budget: {
        id: "mb-toast-test",
        household_id: "hh-00000000-0001",
        owner_id: "mem-00000000-0011",
        month: "2026-11",
        gross_salary: 6000,
        bonus: 0,
        cpf_deduction: 1200,
        taxes_deduction: 0,
        insurance_deduction: 0,
        after_deductions: 4800,
        is_locked: false,
    },
    categories: [
        {
            id: "mbc-1",
            monthly_budget_id: "mb-toast-test",
            category_id: "cat-00000000-0101",
            percentage: 0.2,
            allocated_amount: 800,
            actualSpent: 600, // 75%
            remaining: 200,
            category: {
                id: "cat-00000000-0101",
                household_id: "hh-00000000-0001",
                name: "Food",
                group: "spendable",
                color: "#10b981",
                icon: "utensils",
                is_system: true,
            },
        },
    ],
    disposablePool: 4800,
    totalSpent: 600,
    totalRemaining: 4200,
    spendableAllocated: 800,
    spendableSpent: 600,
    spendableRemaining: 200,
};

describe("Home category limit toast", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        localStorage.clear();
        sessionStorage.clear();
        queryClient.clear();
        queryClient.setDefaultOptions({ queries: { retry: false } });
    });

    it("plays the warning sound and shows the toast once when an expense crosses 80%, with no carousel slides", async () => {
        const getBudget = vi
            .spyOn(financeService, "getMonthlyBudget")
            .mockResolvedValue(budget);

        render(
            <LazyMotion features={domAnimation} strict>
                <AuthProvider initialAuthenticated>
                    <HouseholdProvider>
                        <MemoryRouter>
                            <DashboardPage />
                        </MemoryRouter>
                    </HouseholdProvider>
                </AuthProvider>
            </LazyMotion>,
        );

        await waitFor(() => {
            expect(screen.getByTestId("left-to-spend-amount")).toBeVisible();
        });
        await waitFor(() => expect(getBudget).toHaveBeenCalled());
        // Let the resolved budget flow into the page and the hook's ref.
        await act(async () => {
            await new Promise((resolve) => setTimeout(resolve, 50));
        });
        // Under 80% there is no cap slide yet; the toast still fires.
        expect(screen.queryByTestId(/^home-alert-cap:/)).toBeNull();
        act(() => {
            const expense: Expense = {
                id: "exp-home-01",
                household_id: "hh-00000000-0001",
                payer_id: "mem-00000000-0011",
                category_id: "cat-00000000-0101",
                date: "2026-11-10",
                item: "Supermarket Run",
                amount: 100,
                is_shared: false,
                split_ratio: 0.5,
                settled: false,
            };
            window.dispatchEvent(
                new CustomEvent("expenseAdded", { detail: expense }),
            );
        });

        expect(soundEffects.playBudgetWarningSound).toHaveBeenCalledTimes(1);
        expect(screen.getByText(/Food at \d+%/i)).toBeInTheDocument();
        expect(screen.getAllByText(/Food at \d+%/i)).toHaveLength(1);
    });
});
