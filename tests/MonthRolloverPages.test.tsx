/**
 * Page-level month rollover: pages that default to the current month must
 * follow the calendar into the next month, unless the user pinned a month.
 */

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HouseholdProvider } from "../src/context/HouseholdContext";
import { BudgetPage } from "../src/pages/BudgetPage";
import { openFilters } from "./helpers/sheet";
import { ExpensesPage } from "../src/pages/ExpensesPage";
import { CreditCardTrackerSection } from "../src/components/accounts/CreditCardTrackerSection";
import { mockFinanceService } from "../src/services/mockFinanceService";

// 2026-10-31 22:00 in Singapore (UTC+8)
const LATE_OCT_SGT = new Date("2026-10-31T14:00:00.000Z");
// 2026-11-01 09:00 in Singapore (UTC+8)
const EARLY_NOV_SGT = new Date("2026-11-01T01:00:00.000Z");

function rollOverToNovember() {
    vi.setSystemTime(EARLY_NOV_SGT);
    act(() => {
        document.dispatchEvent(new Event("visibilitychange"));
    });
}

function renderWithProviders(ui: React.ReactElement) {
    const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    return render(
        <QueryClientProvider client={queryClient}>
            <HouseholdProvider>{ui}</HouseholdProvider>
        </QueryClientProvider>,
    );
}

beforeEach(() => {
    localStorage.clear();
    mockFinanceService.resetData();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(LATE_OCT_SGT);
});

afterEach(() => {
    vi.useRealTimers();
});

describe("BudgetPage month rollover", () => {
    it("follows the current month into the new month", async () => {
        renderWithProviders(<BudgetPage />);
        expect(
            screen.getAllByRole("button", {
                name: /Choose month: October 2026/i,
            }).length,
        ).toBeGreaterThan(0);

        rollOverToNovember();

        await waitFor(() => {
            expect(
                screen.getAllByRole("button", {
                    name: /Choose month: November 2026/i,
                }).length,
            ).toBeGreaterThan(0);
        });
    });

    it("keeps a month the user picked", async () => {
        renderWithProviders(<BudgetPage />);
        fireEvent.click(
            screen.getAllByRole("button", { name: "Previous month" })[0],
        );
        expect(
            screen.getAllByRole("button", {
                name: /Choose month: September 2026/i,
            }).length,
        ).toBeGreaterThan(0);

        rollOverToNovember();

        expect(
            screen.getAllByRole("button", {
                name: /Choose month: September 2026/i,
            }).length,
        ).toBeGreaterThan(0);
        expect(
            screen.queryByRole("button", {
                name: /Choose month: November 2026/i,
            }),
        ).not.toBeInTheDocument();
    });
});

describe("ExpensesPage month rollover", () => {
    async function renderExpensesPage() {
        const view = renderWithProviders(<ExpensesPage />);
        await waitFor(() => {
            expect(
                screen.getByRole("button", {
                    name: /Choose month: October 2026/i,
                }),
            ).toBeInTheDocument();
        });
        return view;
    }

    it("moves the month filter to the new month", async () => {
        await renderExpensesPage();
        expect(
            screen.getByRole("button", { name: /Choose month: October 2026/i }),
        ).toBeInTheDocument();

        rollOverToNovember();

        await waitFor(() => {
            expect(
                screen.getByRole("button", {
                    name: /Choose month: November 2026/i,
                }),
            ).toBeInTheDocument();
        });
    });

    it("keeps a month the user filtered to", async () => {
        await renderExpensesPage();
        fireEvent.click(screen.getByRole("button", { name: "Previous month" }));
        await waitFor(() => {
            expect(
                screen.getByRole("button", {
                    name: /Choose month: September 2026/i,
                }),
            ).toBeInTheDocument();
        });

        rollOverToNovember();

        await waitFor(() => {
            expect(
                screen.getByRole("button", {
                    name: /Choose month: September 2026/i,
                }),
            ).toBeInTheDocument();
        });
    });

    it("resets the filter to the new current month", async () => {
        await renderExpensesPage();
        fireEvent.click(screen.getByRole("button", { name: "Previous month" }));
        await waitFor(() => {
            expect(
                screen.getByRole("button", {
                    name: /Choose month: September 2026/i,
                }),
            ).toBeInTheDocument();
        });

        rollOverToNovember();
        openFilters();
        fireEvent.change(screen.getByPlaceholderText(/search/i), {
            target: { value: "coffee" },
        });
        fireEvent.click(
            await screen.findByRole("button", {
                name: "Clear all filters and sort",
            }),
        );

        await waitFor(() => {
            expect(
                screen.getByRole("button", {
                    name: /Choose month: November 2026/i,
                }),
            ).toBeInTheDocument();
        });
    });
});

describe("CreditCardTrackerSection month default", () => {
    it("defaults to Current and steps into the real current month", async () => {
        vi.setSystemTime(new Date("2027-03-15T04:00:00.000Z"));
        render(
            <CreditCardTrackerSection members={[]} perspective="household" />,
        );
        expect(screen.getByText("Current")).toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: "Next Month" }),
        ).toBeDisabled();

        fireEvent.click(screen.getByRole("button", { name: "Previous Month" }));
        expect(screen.getByText("March 2027")).toBeInTheDocument();
    });

    it("follows the current month across rollover when returning from history", async () => {
        render(
            <CreditCardTrackerSection members={[]} perspective="household" />,
        );
        fireEvent.click(screen.getByRole("button", { name: "Previous Month" }));
        expect(screen.getByText("October 2026")).toBeInTheDocument();

        rollOverToNovember();
        fireEvent.click(screen.getByRole("button", { name: "Next Month" }));

        await waitFor(() => {
            expect(screen.getByText("Current")).toBeInTheDocument();
        });
    });

    it("keeps a month the user stepped to", async () => {
        render(
            <CreditCardTrackerSection members={[]} perspective="household" />,
        );
        const prev = screen.getByRole("button", { name: "Previous Month" });
        fireEvent.click(prev);
        fireEvent.click(prev);
        expect(screen.getByText("September 2026")).toBeInTheDocument();

        rollOverToNovember();

        expect(screen.getByText("September 2026")).toBeInTheDocument();
    });
});
