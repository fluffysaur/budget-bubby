import { describe, it, expect, vi, beforeEach } from "vitest";
import {
    render,
    screen,
    fireEvent,
    within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { HouseholdProvider } from "../src/context/HouseholdContext";
import { AppHeader } from "../src/components/layout/AppHeader";
import { MobileBottomNav } from "../src/components/layout/MobileBottomNav";
import { ExpenseListTable } from "../src/components/expenses/ExpenseListTable";
import { RecurringPage } from "../src/pages/RecurringPage";
import { BudgetEditorModal } from "../src/components/budget/BudgetEditorModal";
import { AddEditCreditCardModal } from "../src/components/accounts/AddEditCreditCardModal";
import {
    mockCategories,
    mockMembers,
    mockBaseProfiles,
    mockBaseAllocations,
} from "../src/data/mockSeedData";
import type { Expense } from "../src/types/finance";

const sampleExpenses: Expense[] = Array.from({ length: 25 }, (_, i) => ({
    id: `exp-a11y-${i + 1}`,
    household_id: "hh-00000000-0001",
    payer_id:
        i % 2 === 0
            ? mockMembers[0].id
            : (mockMembers[1]?.id ?? mockMembers[0].id),
    category_id: mockCategories[i % mockCategories.length].id,
    date: `2026-09-${String(25 - i).padStart(2, "0")}`,
    item: `Expense ${i + 1}`,
    amount: 10 + i * 5,
    remarks: null,
    is_shared: true,
    split_ratio: 0.5,
    settled: false,
    created_at: `2026-09-${String(25 - i).padStart(2, "0")}T10:00:00.000Z`,
}));

describe("Accessibility & Keyboard Controls (#418)", () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        window.localStorage.clear();
    });

    describe("AppHeader perspective dropdown ARIA & keyboard support", () => {
        it("separates action buttons from role=listbox and keeps only options inside listbox", () => {
            render(
                <MemoryRouter>
                    <HouseholdProvider>
                        <AppHeader />
                    </HouseholdProvider>
                </MemoryRouter>,
            );

            const trigger = screen.getByRole("button", {
                name: /select financial perspective/i,
            });
            fireEvent.click(trigger);

            const listbox = screen.getByRole("listbox", {
                name: /perspectives/i,
            });
            const options = within(listbox).getAllByRole("option");
            expect(options.length).toBeGreaterThanOrEqual(1);

            // Action buttons must NOT be inside role="listbox"
            expect(
                within(listbox).queryByTestId("mobile-settings-btn"),
            ).not.toBeInTheDocument();
            expect(
                within(listbox).queryByTestId("mobile-privacy-btn"),
            ).not.toBeInTheDocument();
            expect(
                within(listbox).queryByTestId("mobile-refresh-btn"),
            ).not.toBeInTheDocument();

            // Action buttons live in a separate group
            const toolsGroup = screen.getByRole("group", {
                name: /settings & tools/i,
            });
            expect(
                within(toolsGroup).getByTestId("mobile-settings-btn"),
            ).toBeInTheDocument();
            expect(
                within(toolsGroup).getByTestId("mobile-refresh-btn"),
            ).toBeInTheDocument();
        });

        it("dismisses dropdown on Escape and restores focus to trigger", () => {
            render(
                <MemoryRouter>
                    <HouseholdProvider>
                        <AppHeader />
                    </HouseholdProvider>
                </MemoryRouter>,
            );

            const trigger = screen.getByRole("button", {
                name: /select financial perspective/i,
            });
            trigger.focus();
            fireEvent.click(trigger);

            expect(
                screen.getByRole("listbox", { name: /perspectives/i }),
            ).toBeInTheDocument();
            expect(trigger).toHaveAttribute("aria-expanded", "true");

            fireEvent.keyDown(document, { key: "Escape" });

            expect(
                screen.queryByRole("listbox", { name: /perspectives/i }),
            ).not.toBeInTheDocument();
            expect(trigger).toHaveAttribute("aria-expanded", "false");
            expect(document.activeElement).toBe(trigger);
        });

        it("supports ArrowDown/ArrowUp/Home/End keyboard navigation", () => {
            render(
                <MemoryRouter>
                    <HouseholdProvider>
                        <AppHeader />
                    </HouseholdProvider>
                </MemoryRouter>,
            );

            const trigger = screen.getByRole("button", {
                name: /select financial perspective/i,
            });
            trigger.focus();

            // ArrowDown opens and focuses selected option ("Combined")
            fireEvent.keyDown(trigger, { key: "ArrowDown" });
            const listbox = screen.getByRole("listbox", {
                name: /perspectives/i,
            });
            const options = within(listbox).getAllByRole("option");
            expect(document.activeElement).toBe(options[0]);

            // ArrowDown moves to next option
            fireEvent.keyDown(options[0], { key: "ArrowDown" });
            expect(document.activeElement).toBe(options[1]);

            // ArrowUp moves back to first option
            fireEvent.keyDown(options[1], { key: "ArrowUp" });
            expect(document.activeElement).toBe(options[0]);

            // End moves to last item in dropdown; Home moves back to first
            fireEvent.keyDown(options[0], { key: "End" });
            expect(document.activeElement).not.toBe(options[0]);
            fireEvent.keyDown(document.activeElement as Element, {
                key: "Home",
            });
            expect(document.activeElement).toBe(options[0]);
        });
    });

    describe("MobileBottomNav active state & Home label consistency", () => {
        it("labels Home consistently and sets aria-current='page' on the active route", () => {
            const { rerender } = render(
                <MobileBottomNav activeTab="dashboard" />,
            );

            const homeBtn = screen.getByRole("button", { name: "Home" });
            expect(homeBtn).toHaveTextContent("Home");
            expect(homeBtn).toHaveAttribute("aria-current", "page");
            expect(
                screen.getByRole("button", { name: "Spend" }),
            ).not.toHaveAttribute("aria-current");
            expect(
                screen.getByRole("button", { name: "Add" }),
            ).not.toHaveAttribute("aria-current");

            rerender(<MobileBottomNav activeTab="expenses" />);
            expect(homeBtn).not.toHaveAttribute("aria-current");
            expect(
                screen.getByRole("button", { name: "Spend" }),
            ).toHaveAttribute("aria-current", "page");

            rerender(<MobileBottomNav activeTab="accounts" />);
            expect(
                screen.getByRole("button", { name: "Accounts" }),
            ).toHaveAttribute("aria-current", "page");

            rerender(<MobileBottomNav activeTab="recurring" />);
            expect(
                screen.getByRole("button", { name: "Plan" }),
            ).toHaveAttribute("aria-current", "page");
        });
    });

    describe("ExpenseListTable keyboard sort headers & pagination ARIA", () => {
        it("renders <button> inside columnheaders with aria-sort and cycles sort state", () => {
            render(
                <ExpenseListTable
                    expenses={sampleExpenses}
                    categories={mockCategories}
                    members={mockMembers}
                />,
            );

            const categoryCol = screen.getByRole("columnheader", {
                name: /^category$/i,
            });
            const payerCol = screen.getByRole("columnheader", {
                name: /^payer$/i,
            });
            const amountCol = screen.getByRole("columnheader", {
                name: /^amount$/i,
            });

            expect(categoryCol).toHaveAttribute("aria-sort", "none");
            expect(payerCol).toHaveAttribute("aria-sort", "none");
            expect(amountCol).toHaveAttribute("aria-sort", "none");

            const amountBtn = within(amountCol).getByRole("button", {
                name: /amount/i,
            });
            fireEvent.click(amountBtn);
            expect(amountCol).toHaveAttribute("aria-sort", "descending");
            expect(categoryCol).toHaveAttribute("aria-sort", "none");

            fireEvent.click(amountBtn);
            expect(amountCol).toHaveAttribute("aria-sort", "ascending");

            const categoryBtn = within(categoryCol).getByRole("button", {
                name: /category/i,
            });
            fireEvent.click(categoryBtn);
            expect(categoryCol).toHaveAttribute("aria-sort", "ascending");
            expect(amountCol).toHaveAttribute("aria-sort", "none");
        });

        it("sets aria-label and aria-current='page' on pagination buttons", () => {
            render(
                <ExpenseListTable
                    expenses={sampleExpenses}
                    categories={mockCategories}
                    members={mockMembers}
                    pageSize={10}
                />,
            );

            const page1Btn = screen.getByRole("button", { name: "Page 1" });
            const page2Btn = screen.getByRole("button", { name: "Page 2" });
            const page3Btn = screen.getByRole("button", { name: "Page 3" });

            expect(page1Btn).toHaveAttribute("aria-current", "page");
            expect(page2Btn).not.toHaveAttribute("aria-current");
            expect(page3Btn).not.toHaveAttribute("aria-current");

            fireEvent.click(page2Btn);
            expect(page2Btn).toHaveAttribute("aria-current", "page");
            expect(page1Btn).not.toHaveAttribute("aria-current");
        });
    });

    describe("Icon-only buttons and pickers have aria-label & aria-pressed", () => {
        it("RecurringPage has no Refresh button and keeps Add Recurring in both modes", async () => {
            const { rerender } = render(
                <HouseholdProvider initialPerspective="household">
                    <RecurringPage />
                </HouseholdProvider>,
            );

            await screen.findByTestId("recurring-hero");
            expect(
                screen.queryByRole("button", { name: "Refresh" }),
            ).not.toBeInTheDocument();

            rerender(
                <HouseholdProvider initialPerspective="household">
                    <RecurringPage embedded />
                </HouseholdProvider>,
            );

            expect(
                screen.queryByRole("button", { name: "Refresh" }),
            ).not.toBeInTheDocument();
            expect(
                screen.getByRole("button", { name: "Add Recurring" }),
            ).toBeInTheDocument();
        });

        it("BudgetEditorModal color and icon pickers expose aria-label and aria-pressed", () => {
            const profile = mockBaseProfiles[0];
            const allocations = mockBaseAllocations.filter(
                (a) => a.profile_id === profile.id,
            );

            render(
                <BudgetEditorModal
                    isOpen
                    onClose={vi.fn()}
                    profile={profile}
                    allocations={allocations}
                    categories={mockCategories}
                    members={mockMembers}
                />,
            );

            fireEvent.click(
                screen.getByRole("button", { name: "Add category" }),
            );

            const firstColor = screen.getByRole("button", {
                name: /colour #f59e0b/i,
            });
            const secondColor = screen.getByRole("button", {
                name: /colour #ec4899/i,
            });
            expect(firstColor).toHaveAttribute("aria-pressed", "true");
            expect(secondColor).toHaveAttribute("aria-pressed", "false");

            fireEvent.click(secondColor);
            expect(secondColor).toHaveAttribute("aria-pressed", "true");
            expect(firstColor).toHaveAttribute("aria-pressed", "false");

            const foodIcon = screen.getByRole("button", { name: "Food" });
            const transportIcon = screen.getByRole("button", {
                name: "Transport",
            });
            expect(foodIcon).toHaveAttribute("aria-pressed", "false");
            fireEvent.click(transportIcon);
            expect(transportIcon).toHaveAttribute("aria-pressed", "true");
        });

        it("AddEditCreditCardModal color buttons expose aria-label and aria-pressed", () => {
            render(
                <AddEditCreditCardModal
                    isOpen
                    onClose={vi.fn()}
                    members={mockMembers}
                />,
            );

            const skyBlue = screen.getByRole("button", { name: "Sky Blue" });
            const emeraldGreen = screen.getByRole("button", {
                name: "Emerald Green",
            });
            expect(skyBlue).toHaveAttribute("aria-pressed", "true");
            expect(emeraldGreen).toHaveAttribute("aria-pressed", "false");

            fireEvent.click(emeraldGreen);
            expect(emeraldGreen).toHaveAttribute("aria-pressed", "true");
            expect(skyBlue).toHaveAttribute("aria-pressed", "false");
        });
    });
});
