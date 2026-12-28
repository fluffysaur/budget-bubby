import {
    render,
    screen,
    fireEvent,
    waitFor,
    within,
} from "@testing-library/react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "../src/lib/queryClient";
import { HouseholdProvider } from "../src/context/HouseholdContext";
import { SpendPage } from "../src/pages/SpendPage";
import { mockFinanceService } from "../src/services/mockFinanceService";
import { onAppEvent } from "../src/lib/appEvents";

// Mock recharts ResponsiveContainer so chart elements render safely in jsdom
vi.mock("recharts", async (importOriginal) => {
    const original = await importOriginal<typeof import("recharts")>();
    return {
        ...original,
        ResponsiveContainer: ({ children }: any) => (
            <div
                className="recharts-responsive-container"
                style={{ width: 800, height: 400 }}
            >
                {children}
            </div>
        ),
    };
});

function renderWithProviders(ui: React.ReactElement, initialEntry = "/spend") {
    return render(
        <QueryClientProvider client={queryClient}>
            <HouseholdProvider>
                <MemoryRouter initialEntries={[initialEntry]}>
                    <Routes>
                        <Route path="/spend" element={ui} />
                    </Routes>
                </MemoryRouter>
            </HouseholdProvider>
        </QueryClientProvider>,
    );
}

describe("SpendPage Component & Sub-Tab Navigation", () => {
    beforeEach(() => {
        localStorage.clear();
    });

    it("renders Spend page header and SegmentedTabs with Expenses selected by default", async () => {
        renderWithProviders(<SpendPage />);

        expect(
            screen.getByRole("heading", { name: "Spend", level: 1 }),
        ).toBeInTheDocument();

        const expensesTab = screen.getByRole("tab", { name: /Expenses/i });
        const budgetTab = screen.getByRole("tab", { name: /Budget/i });

        expect(expensesTab).toBeInTheDocument();
        expect(budgetTab).toBeInTheDocument();
        expect(expensesTab).toHaveAttribute("aria-selected", "true");
        expect(budgetTab).toHaveAttribute("aria-selected", "false");

        // Embedded ExpensesPage content is rendered
        await waitFor(() => {
            expect(screen.getByText(/Spendable/i)).toBeInTheDocument();
            expect(
                screen.getByPlaceholderText(/Search merchant/i),
            ).toBeInTheDocument();
        });
    });

    it("switches to Budget tab and renders budget waterfall and monthly allocations", async () => {
        renderWithProviders(<SpendPage />);

        const budgetTab = screen.getByRole("tab", { name: /Budget/i });
        fireEvent.click(budgetTab);

        expect(budgetTab).toHaveAttribute("aria-selected", "true");
        expect(screen.getByRole("tab", { name: /Expenses/i })).toHaveAttribute(
            "aria-selected",
            "false",
        );

        await waitFor(() => {
            expect(
                screen.getByRole("button", { name: /income flow/i }),
            ).toBeInTheDocument();
        });

        fireEvent.click(screen.getByRole("button", { name: /income flow/i }));

        await waitFor(() => {
            expect(screen.getAllByText(/^Gross$/i)[0]).toBeInTheDocument();
            expect(screen.getAllByText(/^Take-home$/i)[0]).toBeInTheDocument();
        });
    });

    it("respects initialTab prop when set to budget", async () => {
        renderWithProviders(<SpendPage initialTab="budget" />);

        const budgetTab = screen.getByRole("tab", { name: /Budget/i });
        expect(budgetTab).toHaveAttribute("aria-selected", "true");

        await waitFor(() => {
            expect(screen.getByText(/^Income Flow$/i)).toBeInTheDocument();
        });
    });

    it("respects ?tab=budget query parameter from initial URL", async () => {
        renderWithProviders(<SpendPage />, "/spend?tab=budget");

        const budgetTab = screen.getByRole("tab", { name: /Budget/i });
        expect(budgetTab).toHaveAttribute("aria-selected", "true");

        await waitFor(() => {
            expect(screen.getByText(/^Income Flow$/i)).toBeInTheDocument();
        });
    });
});

describe("Sort alert on Spend", () => {
    beforeEach(() => {
        localStorage.clear();
        queryClient.clear();
        mockFinanceService.resetData();
    });

    it.each(["expenses", "budget"])(
        "shows the count and opens Sort on the %s tab",
        async (tab) => {
            const opened = vi.fn();
            const off = onAppEvent("inbox:open", opened);
            renderWithProviders(<SpendPage />, `/spend?tab=${tab}`);
            const alert = await screen.findByRole("group", {
                name: "3 to sort",
            });
            fireEvent.click(within(alert).getByRole("button", { name: "Sort" }));
            expect(opened).toHaveBeenCalledOnce();
            expect(
                within(alert).queryByRole("button", { name: "Dismiss" }),
            ).toBeNull();
            off();
        },
    );

    it("is hidden when there is nothing to sort", async () => {
        mockFinanceService.inbox.setItems([]);
        renderWithProviders(<SpendPage />);
        await screen.findByPlaceholderText(/Search merchant/i);
        expect(screen.queryByTestId("sort-alert")).toBeNull();
    });
});
