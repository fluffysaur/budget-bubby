import {
    render,
    screen,
    fireEvent,
    waitFor,
    within,
    configure,
} from "@testing-library/react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { App, AppShell } from "../src/App";
import { HouseholdProvider } from "../src/context/HouseholdContext";
import { MemoryRouter } from "react-router-dom";

// The first render of a route also loads its lazy page chunk, which can outlast
// the 1s default of waitFor/findBy* on a busy machine.
configure({ asyncUtilTimeout: 10000 });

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

describe("App Integration & Routing", () => {
    beforeEach(() => {
        localStorage.clear();
        localStorage.setItem(
            "bb_onboarding_v1",
            JSON.stringify({ seen: true, hatched: true }),
        );
        // No update news over the page
        localStorage.setItem("bb_whats_new_v1", "999.0.0");
    });

    it("renders header, sidebar, and default Dashboard page", async () => {
        render(<App initialEntries={["/"]} />);

        // Header perspective dropdown defaults to Combined
        expect(
            screen.getByRole("button", { name: /Select Financial Perspective/i }),
        ).toHaveTextContent("Combined");

        // Desktop sidebar navigation
        const sidebarNav = screen.getByRole("navigation", { name: "Sidebar" });
        expect(sidebarNav).toBeInTheDocument();
        expect(
            within(sidebarNav).getByRole("button", { name: /Home/i }),
        ).toBeInTheDocument();
        expect(
            within(sidebarNav).getByRole("button", { name: /Spend/i }),
        ).toBeInTheDocument();
        expect(
            within(sidebarNav).getByRole("button", { name: /Accounts/i }),
        ).toBeInTheDocument();
        expect(
            within(sidebarNav).getByRole("button", { name: /Plan/i }),
        ).toBeInTheDocument();

        // Default Dashboard page renders Net Worth card
        await waitFor(
            () => {
                expect(
                    screen.getByRole("region", { name: "Left to Spend" }),
                ).toBeInTheDocument();
            },
            { timeout: 15000 },
        );
    }, 30000);

    it("navigates to /spend and defaults to expenses ledger", async () => {
        render(<App initialEntries={["/spend"]} />);

        await waitFor(() => {
            const main = screen.getByRole("main");
            expect(
                within(main).getByTestId("expenses-summary"),
            ).toBeInTheDocument();
            expect(
                within(main).getByRole("tab", { name: /Expenses/i }),
            ).toHaveAttribute("aria-selected", "true");
            expect(
                within(main).getByRole("tab", { name: /Budget/i }),
            ).toHaveAttribute("aria-selected", "false");
        });
    });

    it("redirects /spend?tab=budget and activates budget sub-tab", async () => {
        render(<App initialEntries={["/spend?tab=budget"]} />);

        await waitFor(() => {
            const main = screen.getByRole("main");
            expect(
                within(main).getByText(/^Income Flow$/i),
            ).toBeInTheDocument();
            expect(
                within(main).getByRole("tab", { name: /Budget/i }),
            ).toHaveAttribute("aria-selected", "true");
        });
    });

    it("navigates to /budget and renders budget waterfall and monthly allocations", async () => {
        render(<App initialEntries={["/budget"]} />);

        await waitFor(() => {
            expect(screen.getByText(/^Income Flow$/i)).toBeInTheDocument();
        });
    });

    it("navigates to /expenses and renders expenses ledger and summary line", async () => {
        render(<App initialEntries={["/expenses"]} />);

        await waitFor(() => {
            const main = screen.getByRole("main");
            expect(
                within(main).getByTestId("expenses-summary"),
            ).toBeInTheDocument();
            expect(
                within(main).getByRole("button", { name: "Filter" }),
            ).toBeInTheDocument();
        });
    });

    it.each<[string, (main: HTMLElement) => void]>([
        [
            "/accounts",
            (main) => {
                expect(
                    within(main).getByRole("heading", { name: /^Accounts$/i }),
                ).toBeInTheDocument();
            },
        ],
        [
            "/goals",
            (main) => {
                expect(
                    within(main).getByTestId("roadmap-summary"),
                ).toBeInTheDocument();
                expect(
                    within(main).getByRole("tab", { name: /Active/i }),
                ).toHaveAttribute("aria-selected", "true");
            },
        ],
        [
            // Loans has no page yet, so old links open Plan
            "/loans",
            (main) => {
                expect(
                    within(main).getByRole("tab", { name: /Goals/i }),
                ).toHaveAttribute("aria-selected", "true");
            },
        ],
        [
            "/recurring",
            (main) => {
                expect(
                    within(main).getByText(/All Recurring/i),
                ).toBeInTheDocument();
            },
        ],
    ])("navigates to %s", async (route, expectPage) => {
        render(<App initialEntries={[route]} />);

        await waitFor(() => expectPage(screen.getByRole("main")));
    });

    it("switches financial perspective from the header dropdown", async () => {
        render(<App initialEntries={["/"]} />);

        const trigger = screen.getByRole("button", {
            name: /Select Financial Perspective/i,
        });
        fireEvent.click(trigger);
        fireEvent.click(screen.getByRole("option", { name: /Alex/i }));

        await waitFor(() => {
            expect(trigger).toHaveTextContent("Alex");
        });

        fireEvent.click(trigger);
        fireEvent.click(screen.getByRole("option", { name: /Combined/i }));

        await waitFor(() => {
            expect(trigger).toHaveTextContent("Combined");
        });
    });

    it("/fast-log opens the Add Expense sheet over Home", async () => {
        render(<App initialEntries={["/fast-log"]} />);
        await waitFor(() => {
            expect(
                screen.getByRole("heading", { name: "Add Expense" }),
            ).toBeInTheDocument();
        });
        expect(
            await screen.findByRole("heading", {
                level: 1,
                name: "Home",
                hidden: true,
            }),
        ).toBeInTheDocument();
    });

    it("clicking mobile Quick Add FAB opens the Add Expense modal", async () => {
        render(<App initialEntries={["/"]} />);

        // Mobile FAB button
        const mobileNav = screen.getByRole("navigation", {
            name: /Mobile Navigation/i,
        });
        const fabButton = within(mobileNav).getByRole("button", {
            name: "Add",
        });
        expect(fabButton).toBeInTheDocument();

        fireEvent.click(fabButton);

        await waitFor(() => {
            expect(screen.getByRole("dialog")).toBeInTheDocument();
            expect(
                screen.getByRole("heading", { name: "Add Expense" }),
            ).toBeInTheDocument();
        });

        // Close modal
        const closeBtn = screen.getByRole("button", { name: /Close modal/i });
        fireEvent.click(closeBtn);

        await waitFor(() => {
            expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        });
    });

    it("clicking sidebar items navigates to the respective page", async () => {
        render(<App initialEntries={["/"]} />);

        const sidebarNav = screen.getByRole("navigation", { name: "Sidebar" });

        // Click Spend in sidebar
        const spendBtn = within(sidebarNav).getByRole("button", {
            name: /Spend/i,
        });
        fireEvent.click(spendBtn);

        await waitFor(() => {
            const main = screen.getByRole("main");
            expect(
                within(main).getByTestId("expenses-summary"),
            ).toBeInTheDocument();
        });

        // Switch to Budget sub-tab
        const budgetTab = screen.getByRole("tab", { name: /Budget/i });
        fireEvent.click(budgetTab);

        await waitFor(() => {
            const main = screen.getByRole("main");
            expect(
                within(main).getByText(/^Income Flow$/i),
            ).toBeInTheDocument();
        });
    });

    it("does not open Quick Add modal when pressing 'c' or 'C'", async () => {
        render(<App initialEntries={["/"]} />);
        await screen.findByRole("heading", { level: 1, name: /^Home$/i });

        fireEvent.keyDown(window, { key: "c" });
        fireEvent.keyDown(window, { key: "C" });
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("renders correctly with AppShell inside MemoryRouter", async () => {
        render(
            <MemoryRouter initialEntries={["/budget"]}>
                <HouseholdProvider>
                    <AppShell />
                </HouseholdProvider>
            </MemoryRouter>,
        );

        await waitFor(() => {
            const main = screen.getByRole("main");
            expect(
                within(main).getByText(/^Income Flow$/i),
            ).toBeInTheDocument();
        });
    });
});
