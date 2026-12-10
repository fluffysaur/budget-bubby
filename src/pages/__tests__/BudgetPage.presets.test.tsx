import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { LazyMotion, domAnimation } from "motion/react";
import { BudgetPage } from "../BudgetPage";
import { financeService } from "../../services/financeService";

const invalidateCategories = vi.fn();

vi.mock("../../context/HouseholdContext", () => ({
    useHousehold: () => ({
        perspective: "household",
        activeMember: { id: "mem-1", household_id: "hh-1", display_name: "Alex" },
        currentMember: { id: "mem-1", household_id: "hh-1", display_name: "Alex" },
        members: [{ id: "mem-1", household_id: "hh-1", display_name: "Alex" }],
        overview: { household: { id: "hh-1" }, members: [] },
        isMockMode: false,
    }),
}));

vi.mock("../../hooks/finance/shared", () => ({
    useInvalidateFinance: () => ({
        invalidateBudget: vi.fn(),
        invalidateCategories,
    }),
}));

vi.mock("../../hooks/finance/categories", () => ({
    useCategoriesQuery: () => ({ data: [] }),
}));

vi.mock("../../hooks/finance/budget", () => ({
    useBaseProfilesQuery: () => ({ data: [] }),
    useBaseAllocationsQuery: () => ({ data: [] }),
    useRecurringItemsQuery: () => ({ data: [] }),
    useBudgetDetailQuery: () => ({
        data: {
            budget: {
                id: "mb-1",
                household_id: "hh-1",
                owner_id: "mem-1",
                month: "2026-11",
                gross_salary: 5000,
                bonus: 0,
                cpf_deduction: 1000,
                taxes_deduction: 0,
                insurance_deduction: 0,
                after_deductions: 4000,
                is_locked: false,
            },
            disposablePool: 4000,
            totalSpent: 0,
            totalRemaining: 4000,
            spendableAllocated: 0,
            spendableSpent: 0,
            spendableRemaining: 0,
            categories: [],
        },
        isLoading: false,
        isPlaceholderData: false,
        isError: false,
        error: null,
        refetch: vi.fn(),
    }),
}));

vi.mock("../../hooks/finance/cards", () => ({
    useDailyCheckinsQuery: () => ({ data: [] }),
}));

vi.mock("../../hooks/useLazyMockDefaults", () => ({
    useLazyMockDefaults: () => ({
        categories: [],
        baseProfiles: [],
        baseAllocations: [],
    }),
}));

vi.mock("../../components/budget/MonthPicker", () => ({
    MonthPicker: () => <div data-testid="month-picker" />,
}));

vi.mock("../../components/budget/BudgetEditorModal", () => ({
    BudgetEditorModal: () => null,
}));

vi.mock("../../components/budget/CategoryLimitToast", () => ({
    CategoryLimitToastHost: () => null,
}));

vi.mock("../../components/budget/CumulativeSurplusCard", () => ({
    CumulativeSurplusCard: () => null,
}));

vi.mock("../../components/budget/BudgetWaterfall", () => ({
    BudgetWaterfall: () => null,
}));

function renderPage() {
    return render(
        <LazyMotion features={domAnimation} strict>
            <BudgetPage selectedMonth="2026-11" />
        </LazyMotion>,
    );
}

describe("BudgetPage seedDefaultCategories loading & error states", () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        invalidateCategories.mockReset();
    });

    it("shows loading state while seeding and surfaces errors when seedDefaultCategories fails", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});

        let rejectSeed!: (err: Error) => void;
        const seedSpy = vi
            .spyOn(financeService, "seedDefaultCategories")
            .mockImplementationOnce(
                () =>
                    new Promise((_, reject) => {
                        rejectSeed = reject;
                    }),
            );

        renderPage();

        const presetsBtn = screen.getByRole("button", { name: "Presets" });
        expect(presetsBtn).not.toBeDisabled();

        fireEvent.click(presetsBtn);

        // Button enters loading/disabled state while pending
        await waitFor(() => {
            expect(presetsBtn).toBeDisabled();
        });
        expect(seedSpy).toHaveBeenCalledTimes(1);

        // Reject the seed request
        rejectSeed(new Error("Database write denied"));

        await waitFor(() => {
            const alert = screen.getByRole("alert");
            expect(alert).toHaveTextContent("Couldn't restore presets");
            expect(alert).toHaveTextContent("Database write denied");
        });

        expect(presetsBtn).not.toBeDisabled();
        expect(invalidateCategories).not.toHaveBeenCalled();

        // Retrying and succeeding clears the error and invalidates categories
        seedSpy.mockResolvedValueOnce([]);
        fireEvent.click(presetsBtn);

        await waitFor(() => {
            expect(invalidateCategories).toHaveBeenCalledTimes(1);
        });
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        expect(presetsBtn).not.toBeDisabled();
    });
});
