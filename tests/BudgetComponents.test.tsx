/**
 * Unit & Component Tests for Task 7:
 * - MonthPicker
 * - BudgetWaterfall
 * - CategoryProgressList
 * - BudgetEditorModal
 * - BudgetPage
 */

import {
    render,
    screen,
    fireEvent,
    waitFor,
    within,
    act,
} from "@testing-library/react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { HouseholdProvider } from "../src/context/HouseholdContext";
import { MonthPicker } from "../src/components/budget/MonthPicker";
import { BudgetWaterfall } from "../src/components/budget/BudgetWaterfall";
import { CategoryProgressList } from "../src/components/budget/CategoryProgressList";
import { BudgetEditorModal } from "../src/components/budget/BudgetEditorModal";
import { BudgetPage } from "../src/pages/BudgetPage";
import { financeService } from "../src/services/financeService";
import {
    mockCategories,
    mockBaseProfiles,
    mockBaseAllocations,
} from "../src/data/mockSeedData";
import { getCurrentMonth } from "../src/lib/dateUtils";
import * as supabaseClientModule from "../src/services/supabaseClient";
import type {
    MonthlyBudget,
    MonthlyBudgetCategoryDetail,
} from "../src/types/finance";

const sampleBudget: MonthlyBudget = {
    id: "mb-test-01",
    household_id: "hh-00000000-0001",
    owner_id: "mem-00000000-0011",
    month: "2026-09",
    gross_salary: 6000.0,
    bonus: 0.0,
    cpf_deduction: 1200.0,
    taxes_deduction: 91.67,
    insurance_deduction: 400.0,
    after_deductions: 4308.33,
    notes: "September test budget",
    is_locked: false,
};

const sampleCategories: MonthlyBudgetCategoryDetail[] = [
    {
        id: "mbc-test-01",
        monthly_budget_id: "mb-test-01",
        category_id: "cat-00000000-0101",
        percentage: 0.15,
        allocated_amount: 646.25,
        actualSpent: 300.0, // 46.4% -> <= 80% (Green)
        remaining: 346.25,
        category: mockCategories.find((c) => c.id === "cat-00000000-0101"),
    },
    {
        id: "mbc-test-02",
        monthly_budget_id: "mb-test-01",
        category_id: "cat-00000000-0102",
        percentage: 0.15,
        allocated_amount: 646.25,
        actualSpent: 580.0, // 89.7% -> 81-100% (Amber)
        remaining: 66.25,
        category: mockCategories.find((c) => c.id === "cat-00000000-0102"),
    },
    {
        id: "mbc-test-03",
        monthly_budget_id: "mb-test-01",
        category_id: "cat-00000000-0103",
        percentage: 0.05,
        allocated_amount: 215.42,
        actualSpent: 260.0, // 120.7% -> > 100% (Red, Over-budget)
        remaining: -44.58,
        category: mockCategories.find((c) => c.id === "cat-00000000-0103"),
    },
];

describe("MonthPicker", () => {
    it("renders selected month in human-readable format", () => {
        const onChange = vi.fn();
        render(
            <MonthPicker selectedMonth="2026-09" onChangeMonth={onChange} />,
        );

        expect(screen.getByText(/september 2026/i)).toBeInTheDocument();
    });

    it("calls onChangeMonth with previous month when clicking previous button", () => {
        const onChange = vi.fn();
        render(
            <MonthPicker selectedMonth="2026-09" onChangeMonth={onChange} />,
        );

        const prevButton = screen.getByRole("button", {
            name: /previous month/i,
        });
        fireEvent.click(prevButton);

        expect(onChange).toHaveBeenCalledWith("2026-08");
    });

    it("calls onChangeMonth with next month when clicking next button", () => {
        const onChange = vi.fn();
        render(
            <MonthPicker selectedMonth="2026-09" onChangeMonth={onChange} />,
        );

        const nextButton = screen.getByRole("button", { name: /next month/i });
        fireEvent.click(nextButton);

        expect(onChange).toHaveBeenCalledWith("2026-10");
    });

    it("keeps outer toolbar clean without redundant current month button", () => {
        const onChange = vi.fn();
        render(
            <MonthPicker selectedMonth="2024-01" onChangeMonth={onChange} />,
        );

        // Outer toolbar has prev, month pill, and next buttons only
        expect(
            screen.queryByRole("button", { name: /jump to current month/i }),
        ).not.toBeInTheDocument();
        expect(screen.queryByText(/current month/i)).not.toBeInTheDocument();
    });

    it("renders with border-2 and shadow-cute-sm tokens", () => {
        const onChange = vi.fn();
        const { container } = render(
            <MonthPicker selectedMonth="2026-09" onChangeMonth={onChange} />,
        );

        const rootDiv = container.firstChild as HTMLElement;
        expect(rootDiv).toHaveClass("border-2");
        expect(rootDiv).toHaveClass("border-(--border-ink)");
        expect(rootDiv).toHaveClass("shadow-cute-sm");
    });

    it("opens month selector popover when tapping the month display pill", () => {
        const onChange = vi.fn();
        render(
            <MonthPicker selectedMonth="2026-09" onChangeMonth={onChange} />,
        );

        const triggerButton = screen.getByRole("button", {
            name: /choose month/i,
        });
        expect(triggerButton).toBeInTheDocument();

        fireEvent.click(triggerButton);

        // Popover contains year display and month options
        expect(screen.getByText("2026")).toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: /select sep 2026/i }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: /select jan 2026/i }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: /select dec 2026/i }),
        ).toBeInTheDocument();
    });

    it("navigates years and selects a month from the popover", () => {
        const onChange = vi.fn();
        render(
            <MonthPicker selectedMonth="2026-09" onChangeMonth={onChange} />,
        );

        // Open popover
        fireEvent.click(screen.getByRole("button", { name: /choose month/i }));

        // Click next year
        const nextYearBtn = screen.getByRole("button", { name: /next year/i });
        fireEvent.click(nextYearBtn);

        expect(screen.getByText("2027")).toBeInTheDocument();

        // Select March 2027
        const marBtn = screen.getByRole("button", { name: /select mar 2027/i });
        fireEvent.click(marBtn);

        expect(onChange).toHaveBeenCalledWith("2027-03");
        // Popover should close
        expect(
            screen.queryByRole("button", { name: /select mar 2027/i }),
        ).not.toBeInTheDocument();
    });

    it("jumps to current month from inside the popover", () => {
        const onChange = vi.fn();
        render(
            <MonthPicker selectedMonth="2024-01" onChangeMonth={onChange} />,
        );

        // Open popover
        fireEvent.click(screen.getByRole("button", { name: /choose month/i }));

        const jumpInPopover = screen.getByRole("button", {
            name: /jump to current month from picker/i,
        });
        fireEvent.click(jumpInPopover);

        expect(onChange).toHaveBeenCalledWith(getCurrentMonth());
        expect(
            screen.queryByRole("button", {
                name: /jump to current month from picker/i,
            }),
        ).not.toBeInTheDocument();
    });

    it("closes popover when close button is clicked", () => {
        const onChange = vi.fn();
        render(
            <MonthPicker selectedMonth="2026-09" onChangeMonth={onChange} />,
        );

        // Open popover
        fireEvent.click(screen.getByRole("button", { name: /choose month/i }));
        expect(
            screen.getByRole("button", { name: /close month picker/i }),
        ).toBeInTheDocument();

        // Close
        fireEvent.click(
            screen.getByRole("button", { name: /close month picker/i }),
        );
        expect(
            screen.queryByRole("button", { name: /close month picker/i }),
        ).not.toBeInTheDocument();
    });
});

describe("BudgetWaterfall", () => {
    it("renders gross salary, CPF deduction (20%), fixed deductions, and disposable pool in SGD", () => {
        render(
            <BudgetWaterfall
                budget={sampleBudget}
                categories={sampleCategories}
            />,
        );

        // Gross Salary S$6,000.00
        expect(screen.getAllByText("S$6,000.00").length).toBeGreaterThanOrEqual(
            1,
        );

        // CPF Deduction S$1,200.00
        expect(screen.getByText(/1,200\.00/)).toBeInTheDocument();

        // Fixed Deductions (Taxes S$91.67, Insurance S$400.00)
        expect(screen.getAllByText(/91\.67/).length).toBeGreaterThanOrEqual(1);
        expect(screen.getAllByText(/400\.00/).length).toBeGreaterThanOrEqual(1);

        // After Deductions Disposable Pool S$4,308.33
        expect(screen.getByText("S$4,308.33")).toBeInTheDocument();
    });

    it("renders bonus outside caps without changing take-home or allocations", () => {
        const budgetWithBonus: MonthlyBudget = {
            ...sampleBudget,
            bonus: 1500.0,
        };
        const onViewBonus = vi.fn();

        render(
            <BudgetWaterfall
                budget={budgetWithBonus}
                categories={sampleCategories}
                bonusSummary={{
                    gross: 1500,
                    cpf: 300,
                    net: 1200,
                    count: 1,
                    source: "events",
                }}
                onViewBonus={onViewBonus}
            />,
        );

        // Gross includes the bonus; take-home stays the salary pool
        expect(screen.getByText(/1,500\.00/)).toBeInTheDocument();
        expect(screen.getByText("S$7,500.00")).toBeInTheDocument();
        expect(screen.getByText("S$4,308.33")).toBeInTheDocument();
        expect(screen.getByText("Bonus CPF")).toBeInTheDocument();

        const strip = screen.getByTestId("waterfall-bonus-strip");
        expect(strip).toHaveTextContent("Outside caps");
        expect(strip).toHaveTextContent("S$1,200.00 net");

        // Category caps are unchanged by the bonus
        expect(screen.getAllByText(/S\$646\.25/).length).toBeGreaterThanOrEqual(
            1,
        );

        fireEvent.click(screen.getByRole("button", { name: /view/i }));
        expect(onViewBonus).toHaveBeenCalled();
    });

    it("hides the bonus strip when there is no bonus", () => {
        render(
            <BudgetWaterfall
                budget={sampleBudget}
                categories={sampleCategories}
            />,
        );
        expect(
            screen.queryByTestId("waterfall-bonus-strip"),
        ).not.toBeInTheDocument();
    });

    it("renders category allocations breakdown matching the disposable pool", () => {
        render(
            <BudgetWaterfall
                budget={sampleBudget}
                categories={sampleCategories}
            />,
        );

        expect(screen.getByText(/food/i)).toBeInTheDocument();
        expect(screen.getByText(/lifestyle/i)).toBeInTheDocument();
        expect(screen.getByText(/transport/i)).toBeInTheDocument();
        expect(screen.getAllByText(/S\$646\.25/).length).toBeGreaterThanOrEqual(
            1,
        );
    });

    it("triggers onEditProfile callback when edit button is clicked", () => {
        const onEdit = vi.fn();
        render(
            <BudgetWaterfall
                budget={sampleBudget}
                categories={sampleCategories}
                onEditProfile={onEdit}
            />,
        );

        const editBtn = screen.getByRole("button", {
            name: /edit base profile|edit profile|edit budget/i,
        });
        fireEvent.click(editBtn);

        expect(onEdit).toHaveBeenCalled();
    });

    it("renders rows in order: Gross, CPF, Deductions, Take-home, Allocations", () => {
        render(
            <BudgetWaterfall
                budget={sampleBudget}
                categories={sampleCategories}
            />,
        );

        const labels = [
            "Gross",
            "CPF",
            "Deductions",
            "Take-home",
            "Allocations",
        ].map((l) => screen.getByText(new RegExp(`^${l}$`)));
        for (let i = 0; i < labels.length - 1; i++) {
            expect(
                labels[i].compareDocumentPosition(labels[i + 1]) &
                    Node.DOCUMENT_POSITION_FOLLOWING,
            ).toBeTruthy();
        }
    });

    it("has no outer card wrapper", () => {
        const { container } = render(
            <BudgetWaterfall
                budget={sampleBudget}
                categories={sampleCategories}
            />,
        );
        const root = container.firstChild as HTMLElement;
        expect(root.className).not.toContain("border-2");
        expect(root.className).not.toContain("shadow-cute");
    });

    it("shows an empty state with a CTA that opens the editor", () => {
        const onEdit = vi.fn();
        render(<BudgetWaterfall budget={null} onEditProfile={onEdit} />);
        expect(screen.getByText("No Budget")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: /set up budget/i }));
        expect(onEdit).toHaveBeenCalled();
    });

    it("omits the empty-state CTA without a handler", () => {
        render(<BudgetWaterfall budget={null} />);
        expect(screen.queryByRole("button")).not.toBeInTheDocument();
    });
});

describe("CategoryProgressList", () => {
    it("renders category meters with amount left and meter progress", () => {
        render(<CategoryProgressList categories={sampleCategories} />);

        // Food category check
        expect(screen.getByText("Food")).toBeInTheDocument();
        expect(screen.getByText("S$346.25")).toBeInTheDocument();
        expect(screen.getAllByText(/left/i).length).toBeGreaterThanOrEqual(1);
    });

    it("applies green status for spend <= 80%", () => {
        render(<CategoryProgressList categories={[sampleCategories[0]]} />);

        // Food is 46.4% spent (<=80%): shows amount left and no Over badge
        expect(screen.getByText(/left/i)).toBeInTheDocument();
        expect(screen.queryByText("Over")).not.toBeInTheDocument();
        const meter = screen.getByRole("progressbar");
        expect(meter.firstElementChild?.className).toContain("bg-(--tone-ok)");
    });

    it("applies amber status for spend between 81% and 100%", () => {
        render(<CategoryProgressList categories={[sampleCategories[1]]} />);

        // Lifestyle is 89.7% spent (81-100%): shows amount left with near tone and no Over badge
        expect(screen.getByText(/left/i)).toBeInTheDocument();
        expect(screen.queryByText("Over")).not.toBeInTheDocument();
        const meter = screen.getByRole("progressbar");
        expect(meter.firstElementChild?.className).toContain(
            "bg-(--tone-near)",
        );
    });

    it("applies red status without a warning icon when spend > 100%", () => {
        render(<CategoryProgressList categories={[sampleCategories[2]]} />);

        // Transport is 120.7% spent (>100%): coral amount and bar, no icon
        expect(
            screen.queryByRole("button", { name: "Over budget" }),
        ).not.toBeInTheDocument();
        expect(screen.getAllByText(/over/i).length).toBeGreaterThan(0);
        const meter = screen.getByRole("progressbar");
        expect(meter.firstElementChild?.className).toContain(
            "bg-(--tone-over)",
        );
    });

    it("renders empty state message when no categories are provided", () => {
        render(<CategoryProgressList categories={[]} />);
        expect(screen.getByText(/no categories/i)).toBeInTheDocument();
    });
});

describe("BudgetEditorModal", () => {
    const profile = mockBaseProfiles[0];
    const allocations = mockBaseAllocations.filter(
        (a) => a.profile_id === profile.id,
    );

    beforeEach(() => {
        window.localStorage.removeItem("bb.allocationUnit");
    });

    const selectUnit = (name: "%" | "S$") =>
        fireEvent.click(screen.getByRole("tab", { name }));

    it("does not render when isOpen is false", () => {
        render(
            <BudgetEditorModal
                isOpen={false}
                onClose={vi.fn()}
                profile={profile}
                allocations={allocations}
                categories={mockCategories}
            />,
        );

        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("renders inputs for gross salary, CPF rate, and category percentage allocations", () => {
        render(
            <BudgetEditorModal
                isOpen={true}
                onClose={vi.fn()}
                profile={profile}
                allocations={allocations}
                categories={mockCategories}
            />,
        );

        expect(screen.getByRole("dialog")).toBeInTheDocument();
        expect(screen.getByLabelText(/gross salary/i)).toBeInTheDocument();
        expect(screen.getByLabelText(/cpf.*rate/i)).toBeInTheDocument();
        expect(screen.getByText(/total:\s*100%/i)).toBeInTheDocument();
    });

    it("validates that category percentages must sum to 100%", async () => {
        render(
            <BudgetEditorModal
                isOpen={true}
                onClose={vi.fn()}
                profile={profile}
                allocations={allocations}
                categories={mockCategories}
            />,
        );

        // Buffer absorbs the remainder, so only over-allocating the other
        // categories past 100% can make the total invalid.
        const foodInput = screen.getByLabelText(/food/i);
        fireEvent.change(foodInput, { target: { value: "100" } });

        expect(screen.queryByText(/total:\s*100%/i)).not.toBeInTheDocument();

        const saveBtn = screen.getByRole("button", {
            name: /save profile|save budget|save changes|^save$/i,
        });
        // Should be disabled or error indicated
        expect(saveBtn).toBeDisabled();
    });

    it("treats Buffer as the dynamic remainder when other allocations change", () => {
        render(
            <BudgetEditorModal
                isOpen={true}
                onClose={vi.fn()}
                profile={profile}
                allocations={allocations}
                categories={mockCategories}
            />,
        );

        // Buffer is a read-only remainder row: no input, no slider
        expect(screen.queryByLabelText(/buffer/i)).not.toBeInTheDocument();
        const readBuffer = () =>
            parseFloat(
                screen.getByTestId("buffer-value").textContent ?? "NaN",
            );
        const before = readBuffer();

        // Raise Food by 5 points: Buffer gives up exactly 5 and the total holds
        const foodInput = screen.getByLabelText(/food/i) as HTMLInputElement;
        const foodBefore = parseFloat(foodInput.value);
        fireEvent.change(foodInput, {
            target: { value: String(foodBefore + 5) },
        });

        expect(readBuffer()).toBeCloseTo(before - 5, 1);
        expect(screen.getByText(/total:\s*100%/i)).toBeInTheDocument();
    });

    it("updates base profile and allocations when form is valid and submitted", async () => {
        const onClose = vi.fn();
        const onSaveSuccess = vi.fn();
        const updateSpy = vi
            .spyOn(financeService, "updateBaseProfile")
            .mockResolvedValueOnce();

        render(
            <BudgetEditorModal
                isOpen={true}
                onClose={onClose}
                onSaveSuccess={onSaveSuccess}
                profile={profile}
                allocations={allocations}
                categories={mockCategories}
            />,
        );

        const salaryInput = screen.getByLabelText(/gross salary/i);
        fireEvent.change(salaryInput, { target: { value: "6500" } });

        const saveBtn = screen.getByRole("button", {
            name: /save profile|save budget|save changes|^save$/i,
        });
        expect(saveBtn).not.toBeDisabled();

        fireEvent.click(saveBtn);

        await waitFor(() => {
            expect(updateSpy).toHaveBeenCalledWith(
                expect.objectContaining({
                    gross_salary: 6500,
                }),
                expect.any(Array),
            );
            expect(onSaveSuccess).toHaveBeenCalled();
            expect(onClose).toHaveBeenCalled();
        });
    });

    it("preserves form edits and does not reset state when categories or allocations props re-render while open", async () => {
        const { rerender } = render(
            <BudgetEditorModal
                isOpen={true}
                onClose={vi.fn()}
                profile={profile}
                allocations={allocations}
                categories={mockCategories}
            />,
        );

        const salaryInput = screen.getByLabelText(/gross salary/i);
        fireEvent.change(salaryInput, { target: { value: "8888" } });
        expect((salaryInput as HTMLInputElement).value).toBe("8888");

        // Rerender with new array references (e.g. from parent re-render or query re-fetch)
        rerender(
            <BudgetEditorModal
                isOpen={true}
                onClose={vi.fn()}
                profile={{ ...profile }}
                allocations={[...allocations]}
                categories={[...mockCategories]}
            />,
        );

        // Form value must remain intact
        expect((salaryInput as HTMLInputElement).value).toBe("8888");
    });

    it("allows erasing category percentage input to empty string and entering decimals", () => {
        render(
            <BudgetEditorModal
                isOpen={true}
                onClose={vi.fn()}
                profile={profile}
                allocations={allocations}
                categories={mockCategories}
            />,
        );

        const foodInput = screen.getByLabelText(/food/i);

        // Erase completely to empty string
        fireEvent.change(foodInput, { target: { value: "" } });
        expect((foodInput as HTMLInputElement).value).toBe("");

        // Enter a decimal percentage
        fireEvent.change(foodInput, { target: { value: "15.5" } });
        expect((foodInput as HTMLInputElement).value).toBe("15.5");
    });

    it("renders sticky total % in footer next to reset button", () => {
        render(
            <BudgetEditorModal
                isOpen={true}
                onClose={vi.fn()}
                profile={profile}
                allocations={allocations}
                categories={mockCategories}
            />,
        );

        const totalBadge = screen.getByText(/total:\s*100%/i);
        expect(totalBadge).toBeInTheDocument();
        const resetBtn = screen.getByRole("button", { name: /^reset$/i });
        expect(resetBtn).toBeInTheDocument();
    });

    it("renders mobile-friendly footer with shortened 'Save' button and clean status row", () => {
        render(
            <BudgetEditorModal
                isOpen={true}
                onClose={vi.fn()}
                profile={profile}
                allocations={allocations}
                categories={mockCategories}
            />,
        );

        // Submit button is "Save" per 1-3 words house style
        const saveBtn = screen.getByRole("button", { name: /^save$/i });
        expect(saveBtn).toBeInTheDocument();
        expect(saveBtn).not.toBeDisabled();
        expect(
            screen.queryByRole("button", { name: /save budget/i }),
        ).not.toBeInTheDocument();

        // Cancel and Save buttons expand to equal width on mobile
        expect(saveBtn).toHaveClass("flex-1");
        const cancelBtn = screen.getByRole("button", { name: /^cancel$/i });
        expect(cancelBtn).toHaveClass("flex-1");
    });

    it('converts smart dollar input "$300" in percentage field to percentage and auto-locks category', () => {
        render(
            <BudgetEditorModal
                isOpen={true}
                onClose={vi.fn()}
                profile={profile}
                allocations={allocations}
                categories={mockCategories}
            />,
        );

        // Food category percentage input
        const foodAllocInput = screen.getByLabelText(
            /food/i,
        ) as HTMLInputElement;
        const foodCat = mockCategories.find(
            (c) => c.name.toLowerCase() === "food",
        )!;
        const lockBtn = screen.getByTestId(`lock-${foodCat.id}`);

        // Enter "$300" in the percentage field
        fireEvent.change(foodAllocInput, { target: { value: "$300" } });

        // With gross 6000, 20% CPF -> 4800 disposable: 300 / 4800 = 6.25%
        expect(foodAllocInput.value).toBe("$300");
        // On blur, formats to allocation percent
        fireEvent.blur(foodAllocInput);
        expect(foodAllocInput.value).toBe("6.25");

        // Category should be automatically locked
        expect(lockBtn).toHaveAttribute(
            "title",
            expect.stringMatching(/unlock/i),
        );
    });

    it("converts value in editable S$/mo input to percentage and auto-locks category", () => {
        render(
            <BudgetEditorModal
                isOpen={true}
                onClose={vi.fn()}
                profile={profile}
                allocations={allocations}
                categories={mockCategories}
            />,
        );

        const foodCat = mockCategories.find(
            (c) => c.name.toLowerCase() === "food",
        )!;
        const lockBtn = screen.getByTestId(`lock-${foodCat.id}`);

        // Only one input per row: switch to S$ to edit dollars
        selectUnit("S$");
        const foodDollarInput = screen.getByTestId(
            `cat-dollar-input-${foodCat.id}`,
        ) as HTMLInputElement;

        // Change dollar input to 480 (480 / 4800 = 10%)
        fireEvent.change(foodDollarInput, { target: { value: "480" } });

        selectUnit("%");
        const foodAllocInput = screen.getByLabelText(
            /food/i,
        ) as HTMLInputElement;
        expect(foodAllocInput.value).toBe("10");
        expect(lockBtn).toHaveAttribute(
            "title",
            expect.stringMatching(/unlock/i),
        );
    });

    it("displays read-only monthly taxes and insurance cards with Manage in Recurring button", () => {
        const onManageRecurring = vi.fn();
        render(
            <BudgetEditorModal
                isOpen={true}
                onClose={vi.fn()}
                profile={profile}
                allocations={allocations}
                categories={mockCategories}
                initialTaxes={150}
                initialInsurance={350}
                onManageRecurring={onManageRecurring}
            />,
        );

        expect(screen.getByTestId("readonly-monthly-taxes")).toHaveTextContent(
            /150\.00/,
        );
        expect(
            screen.getByTestId("readonly-monthly-insurance"),
        ).toHaveTextContent(/350\.00/);

        const manageBtn = screen.getByTestId("manage-recurring-link");
        expect(manageBtn).toHaveTextContent(/manage in recurring/i);
        expect(manageBtn).toBeInTheDocument();
        fireEvent.click(manageBtn);
        expect(onManageRecurring).toHaveBeenCalled();
    });

    it("auto-balances unlocked categories to 100% while keeping dollar-locked category fixed", () => {
        render(
            <BudgetEditorModal
                isOpen={true}
                onClose={vi.fn()}
                profile={profile}
                allocations={allocations}
                categories={mockCategories}
            />,
        );

        const foodCat = mockCategories.find(
            (c) => c.name.toLowerCase() === "food",
        )!;
        selectUnit("S$");
        const foodDollarInput = screen.getByTestId(
            `cat-dollar-input-${foodCat.id}`,
        ) as HTMLInputElement;

        // Set Food to $480 (10%) which auto-locks it
        fireEvent.change(foodDollarInput, { target: { value: "480" } });
        selectUnit("%");
        const foodAllocInput = screen.getByLabelText(
            /food/i,
        ) as HTMLInputElement;
        expect(foodAllocInput.value).toBe("10");

        // Click Auto-Balance
        const autoBalanceBtn = screen.getByRole("button", {
            name: /auto-balance/i,
        });
        fireEvent.click(autoBalanceBtn);

        // Food remains 10% because it was locked
        expect(foodAllocInput.value).toBe("10");

        // Total should now be 100%
        expect(screen.getByText(/total:\s*100%/i)).toBeInTheDocument();
    });
});

describe("BudgetPage", () => {
    beforeEach(() => {
        vi.restoreAllMocks();
    });

    it("renders budget page with month navigation, waterfall, and category meters", async () => {
        await act(async () => {
            render(
                <HouseholdProvider initialPerspective="mem-00000000-0011">
                    <BudgetPage />
                </HouseholdProvider>,
            );
        });

        await waitFor(() => {
            expect(
                screen.getByRole("heading", { name: /^budget$/i }),
            ).toBeInTheDocument();
            expect(
                screen.getByRole("button", { name: /income flow/i }),
            ).toBeInTheDocument();
        });

        fireEvent.click(screen.getByRole("button", { name: /income flow/i }));

        await waitFor(() => {
            expect(
                screen.getAllByText(/^gross$|gross salary/i).length,
            ).toBeGreaterThan(0);
            expect(
                screen.getAllByText(/^take-home$|after deductions/i).length,
            ).toBeGreaterThan(0);
        });
    });

    it("renders in member and household perspectives without a perspective badge", async () => {
        const { rerender } = render(
            <HouseholdProvider initialPerspective="mem-00000000-0011">
                <BudgetPage />
            </HouseholdProvider>,
        );

        await waitFor(() => {
            expect(screen.getByText(/^Income Flow$/i)).toBeInTheDocument();
        });
        // Perspective is shown only in the header, not as a badge on the page
        expect(screen.queryByText(/^Alex$/)).not.toBeInTheDocument();

        rerender(
            <HouseholdProvider initialPerspective="household">
                <BudgetPage />
            </HouseholdProvider>,
        );

        await waitFor(() => {
            expect(screen.getByText(/^Income Flow$/i)).toBeInTheDocument();
        });
        expect(
            screen.queryByText(/^Combined Household$/),
        ).not.toBeInTheDocument();
    });

    it("opens BudgetEditorModal when clicking edit profile button", async () => {
        await act(async () => {
            render(
                <HouseholdProvider initialPerspective="mem-00000000-0011">
                    <BudgetPage />
                </HouseholdProvider>,
            );
        });

        await waitFor(() => {
            expect(
                screen.getAllByRole("button", {
                    name: /edit base profile|edit profile|edit budget/i,
                }).length,
            ).toBeGreaterThan(0);
        });

        const editBtn = screen.getAllByRole("button", {
            name: /edit base profile|edit profile|edit budget/i,
        })[0];
        fireEvent.click(editBtn);

        expect(screen.getByRole("dialog")).toBeInTheDocument();
    });

    it('does not send "hh-00000000-0001" to updateBaseProfile when saving a new member profile', async () => {
        vi.spyOn(supabaseClientModule, "isSupabaseConfigured").mockReturnValue(
            true,
        );
        const updateSpy = vi
            .spyOn(financeService, "updateBaseProfile")
            .mockResolvedValueOnce();
        vi.spyOn(financeService, "getBaseProfiles").mockResolvedValue([]);
        vi.spyOn(financeService, "getBaseAllocations").mockResolvedValue([]);
        vi.spyOn(financeService, "getCategories").mockResolvedValue(
            mockCategories,
        );
        vi.spyOn(financeService, "getMonthlyBudget").mockResolvedValue({
            budget: sampleBudget,
            categories: sampleCategories,
            disposablePool: 4308.33,
            totalSpent: 1000,
            totalRemaining: 3308.33,
        });
        vi.spyOn(financeService, "getHouseholdOverview").mockResolvedValue({
            household: {
                id: "00000000-0000-0000-0000-000000000001",
                name: "Alex & Sam",
                currency: "SGD",
            },
            members: [
                {
                    id: "00000000-0000-0000-0000-000000000011",
                    household_id: "00000000-0000-0000-0000-000000000001",
                    display_name: "Alex",
                    role: "owner",
                    avatar_url: "👨",
                },
            ],
            totalAssets: 10000,
            trueNetWorth: 10000,
            settlementSummary: {
                netBalance: 0,
                settlementText: "All settled up",
                debtorName: "",
                creditorName: "",
                debtorId: "",
                creditorId: "",
                member1OwesMember2: 0,
                member2OwesMember1: 0,
            },
            activeGoals: [],
            upcomingBills: [],
        });

        await act(async () => {
            render(
                <HouseholdProvider initialPerspective="mem-00000000-0011">
                    <BudgetPage />
                </HouseholdProvider>,
            );
        });

        await waitFor(() => {
            expect(
                screen.getAllByRole("button", {
                    name: /edit base profile|edit profile|edit budget/i,
                }).length,
            ).toBeGreaterThan(0);
        });

        const editBtn = screen.getAllByRole("button", {
            name: /edit base profile|edit profile|edit budget/i,
        })[0];
        fireEvent.click(editBtn);

        expect(screen.getByRole("dialog")).toBeInTheDocument();

        const saveBtn = screen.getByRole("button", {
            name: /save profile|save budget|save changes|^save$/i,
        });
        expect(saveBtn).not.toBeDisabled();

        await act(async () => {
            fireEvent.click(saveBtn);
        });

        await waitFor(() => {
            expect(updateSpy).toHaveBeenCalled();
        });

        const [savedProfile] = updateSpy.mock.calls[0];
        expect(savedProfile.household_id).not.toBe("hh-00000000-0001");
    });

    it("unifies the top Left hero card and CategoriesHeader around spendable totals", async () => {
        vi.spyOn(supabaseClientModule, "isSupabaseConfigured").mockReturnValue(
            true,
        );
        vi.spyOn(financeService, "getBaseProfiles").mockResolvedValue([]);
        vi.spyOn(financeService, "getBaseAllocations").mockResolvedValue([]);
        vi.spyOn(financeService, "getCategories").mockResolvedValue(
            mockCategories,
        );
        // sampleCategories are all spendable:
        // allocated = 646.25 + 646.25 + 215.42 = 1507.92
        // spent = 300 + 580 + 260 = 1140
        // remaining = 367.92
        // Meanwhile disposablePool = 4308.33, totalRemaining = 3168.33 (includes non-spendable allocations)
        vi.spyOn(financeService, "getMonthlyBudget").mockResolvedValue({
            budget: sampleBudget,
            categories: sampleCategories,
            disposablePool: 4308.33,
            totalSpent: 1140,
            totalRemaining: 3168.33,
            spendableAllocated: 1507.92,
            spendableSpent: 1140,
            spendableRemaining: 367.92,
        });
        vi.spyOn(financeService, "getHouseholdOverview").mockResolvedValue({
            household: {
                id: "00000000-0000-0000-0000-000000000001",
                name: "Alex & Sam",
                currency: "SGD",
            },
            members: [
                {
                    id: "00000000-0000-0000-0000-000000000011",
                    household_id: "00000000-0000-0000-0000-000000000001",
                    display_name: "Alex",
                    role: "owner",
                    avatar_url: "👨",
                },
            ],
            totalAssets: 10000,
            trueNetWorth: 10000,
            settlementSummary: {
                netBalance: 0,
                settlementText: "All settled up",
                debtorName: "",
                creditorName: "",
                debtorId: "",
                creditorId: "",
                member1OwesMember2: 0,
                member2OwesMember1: 0,
            },
            activeGoals: [],
            upcomingBills: [],
        });

        await act(async () => {
            render(
                <HouseholdProvider initialPerspective="mem-00000000-0011">
                    <BudgetPage />
                </HouseholdProvider>,
            );
        });

        await waitFor(() => {
            expect(
                screen.getByText(
                    (_content, node) =>
                        node?.tagName === "P" &&
                        node?.textContent?.replace(/\s+/g, " ").trim() ===
                            "S$1,140.00 / S$1,507.92",
                ),
            ).toBeInTheDocument();
        });

        // Hero card must show spendable remaining (S$367.92), not totalRemaining (~S$3,168)
        expect(screen.getByText("S$367.92")).toBeInTheDocument();
        expect(screen.queryByText(/^S\$3,16\d\.\d\d$/)).not.toBeInTheDocument();

        // The hero meter is the only spendable meter (1140 / 1507.92 = 76%)
        const heroBar = screen.getByRole("progressbar", {
            name: "Monthly budget spent",
        });
        expect(heroBar).toHaveAttribute("aria-valuenow", "76");
        expect(
            screen.queryByRole("progressbar", { name: "Categories spent" }),
        ).not.toBeInTheDocument();
    });
});

describe("MonthPicker on phones", () => {
    const originalMatchMedia = window.matchMedia;

    beforeEach(() => {
        window.matchMedia = ((query: string) => ({
            matches: query.includes("max-width: 639px"),
            media: query,
            onchange: null,
            addEventListener: () => {},
            removeEventListener: () => {},
            addListener: () => {},
            removeListener: () => {},
            dispatchEvent: () => false,
        })) as typeof window.matchMedia;
        return () => {
            window.matchMedia = originalMatchMedia;
        };
    });

    it("opens a bottom sheet with big month cells and a This month button", async () => {
        const onChange = vi.fn();
        render(
            <MonthPicker selectedMonth="2026-09" onChangeMonth={onChange} />,
        );

        fireEvent.click(
            screen.getByRole("button", { name: /choose month: september 2026/i }),
        );

        const sheet = await screen.findByRole("dialog", {
            name: "Choose month",
        });
        expect(
            within(sheet).getByRole("button", { name: /jump to current month/i }),
        ).toHaveTextContent("This month");

        const nov = within(sheet).getByRole("button", {
            name: "Select Nov 2026",
        });
        expect(nov.className).toContain("h-12");
        // A real tap starts with mousedown; it must not dismiss the sheet first
        fireEvent.mouseDown(nov);
        fireEvent.click(nov);
        expect(onChange).toHaveBeenCalledWith("2026-11");
    });
});
