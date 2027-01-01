import {
    render,
    screen,
    waitFor,
    fireEvent,
    within,
} from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { openSheet } from "./helpers/sheet";
import { ExpensesPage } from "../src/pages/ExpensesPage";
import { HouseholdProvider } from "../src/context/HouseholdContext";
import { queryClient } from "../src/lib/queryClient";
import { financeService } from "../src/services/financeService";
import { ExpenseFormModal } from "../src/components/expenses/ExpenseFormModal";
import * as supabaseClientModule from "../src/services/supabaseClient";
import {
    MONTH_NAMES_SHORT,
    addMonths,
    getCurrentMonth,
} from "../src/lib/dateUtils";
import { NotificationCenterPopover } from "../src/components/layout/NotificationCenterPopover";
import { NotificationHost } from "../src/components/notifications/NotificationHost";

function renderWithProviders(ui: React.ReactElement) {
    return render(<HouseholdProvider>{ui}</HouseholdProvider>);
}

describe("ExpensesPage pacing and summary", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        localStorage.clear();
        queryClient.clear();
        queryClient.setDefaultOptions({
            queries: {
                retry: false,
            },
        });
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("keeps the summary to one line with Filter, Trends and Settle beside it", async () => {
        renderWithProviders(<ExpensesPage />);

        expect(await screen.findByTestId("expenses-summary")).toHaveTextContent(
            /spent, \d+ expenses?$/,
        );
        for (const name of [/^Filter$/, /^Trends$/, /^Settle/]) {
            expect(screen.getByRole("button", { name })).toBeInTheDocument();
        }
    });

    it("shows the daily pace in the Trends sheet", async () => {
        renderWithProviders(<ExpensesPage />);

        const sheet = await openSheet("Trends", "Trends");
        expect(
            await within(sheet).findByText("Left per day"),
        ).toBeInTheDocument();
        expect(within(sheet).getByText("Left to Spend")).toBeInTheDocument();
    });

    it("shows danger Alert with Retry button when getExpenses fails while keeping cached data", async () => {
        let shouldFail = true;
        vi.spyOn(financeService, "getExpenses").mockImplementation((filter) => {
            if (filter && shouldFail) {
                return Promise.reject(new Error("Database timeout"));
            }
            return Promise.resolve([]);
        });

        renderWithProviders(<ExpensesPage />);

        await waitFor(() => {
            expect(
                screen.getByText(/Couldn't load expenses/i),
            ).toBeInTheDocument();
            expect(screen.getByText(/Database timeout/i)).toBeInTheDocument();
        });

        shouldFail = false;
        const retryBtn = screen.getByRole("button", { name: /^Retry$/i });
        fireEvent.click(retryBtn);

        await waitFor(() => {
            expect(
                screen.queryByText(/Couldn't load expenses/i),
            ).not.toBeInTheDocument();
        });
    });

    it("banks last month's surplus from the bell", async () => {
        // Last month: stored budget row (Food cap 1500) and one logged spend of 1000
        const lastMonth = addMonths(getCurrentMonth(), -1);
        vi.spyOn(financeService, "getMonthlyBudgetHistory").mockImplementation(
            async (months) =>
                months.includes(lastMonth)
                    ? [
                          {
                              budget: {
                                  id: "mb-last",
                                  household_id: "hh-00000000-0001",
                                  owner_id: "mem-00000000-0011",
                                  month: lastMonth,
                                  gross_salary: 6000,
                                  bonus: 0,
                                  cpf_deduction: 1200,
                                  taxes_deduction: 0,
                                  insurance_deduction: 0,
                                  after_deductions: 4800,
                                  is_locked: true,
                              },
                              categories: [
                                  {
                                      id: "mbc-last-food",
                                      monthly_budget_id: "mb-last",
                                      category_id: "cat-00000000-0101",
                                      percentage: 0.3125,
                                      allocated_amount: 1500,
                                  },
                              ],
                          },
                      ]
                    : [],
        );
        vi.spyOn(financeService, "getRecurringItems").mockResolvedValue([]);
        vi.spyOn(financeService, "getExpenses").mockResolvedValue([
            {
                id: "exp-last-month",
                household_id: "hh-00000000-0001",
                payer_id: "mem-00000000-0011",
                category_id: "cat-00000000-0101",
                date: `${lastMonth}-10`,
                item: "Groceries",
                amount: 1000,
                is_shared: false,
                split_ratio: 0.5,
                settled: false,
            },
        ]);

        renderWithProviders(
            <MemoryRouter>
                <NotificationCenterPopover />
                <NotificationHost onOpenPath={() => {}} />
            </MemoryRouter>,
        );
        await screen.findByTestId("notification-badge-count");
        fireEvent.click(screen.getByTestId("notification-bell-btn"));

        const row = await screen.findByTestId(/^notification-surplus-/);
        expect(row).toHaveTextContent("Month-End Surplus");
        expect(row).toHaveTextContent(
            `from ${MONTH_NAMES_SHORT[Number(lastMonth.slice(5)) - 1]}`,
        );
        fireEvent.click(within(row).getByRole("button", { name: /^Bank:/ }));

        expect(await screen.findByText(/Reserve S\$/i)).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Bank Surplus" }));

        fireEvent.click(screen.getByTestId("notification-bell-btn"));
        await screen.findByRole("heading", { name: "Notifications" });
        await waitFor(() =>
            expect(
                screen.queryByTestId(/^notification-surplus-/),
            ).not.toBeInTheDocument(),
        );
        expect(localStorage.getItem("budget_bubby_dismissed_sweep")).toBe(
            lastMonth,
        );
    });

    it("hides member picker in ExpenseFormModal in Supabase mode until real members load", () => {
        vi.spyOn(supabaseClientModule, "isSupabaseConfigured").mockReturnValue(
            true,
        );

        render(
            <ExpenseFormModal
                isOpen={true}
                onClose={() => {}}
                members={[]}
                categories={[]}
            />,
        );

        expect(
            screen.queryByLabelText("Payer Selection"),
        ).not.toBeInTheDocument();
    });
});
