import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ExpenseFormModal } from "../ExpenseFormModal";
import type { Category, Expense } from "../../../types/finance";

const CATEGORIES: Category[] = [
    {
        id: "c-food",
        name: "Food",
        color: "#aaaaaa",
        icon: "",
        group: "spendable",
    } as Category,
    {
        id: "c-savings",
        name: "Savings",
        color: "#bbbbbb",
        icon: "",
    } as Category,
];

const getCategories = vi.fn();

// Real (non-demo) data: the mode that hid the empty piggy deposit modal
vi.mock("../../../context/HouseholdContext", () => ({
    useOptionalHousehold: () => ({
        members: [{ id: "m1", name: "Alex" }],
        activeMember: { id: "m1", name: "Alex" },
        perspective: "personal",
        isMockMode: false,
    }),
}));

vi.mock("../../../services/financeService", async (importOriginal) => {
    const actual =
        await importOriginal<
            typeof import("../../../services/financeService")
        >();
    return {
        ...actual,
        isMockModeActive: () => false,
        financeService: {
            ...actual.financeService,
            getCategories: () => getCategories(),
            getGoals: () => Promise.resolve([]),
        },
    };
});

function renderModal(props: Partial<Parameters<typeof ExpenseFormModal>[0]>) {
    const client = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    return render(
        <QueryClientProvider client={client}>
            <ExpenseFormModal isOpen onClose={() => {}} {...props} />
        </QueryClientProvider>,
    );
}

describe("ExpenseFormModal categories", () => {
    beforeEach(() => {
        getCategories.mockReset();
        getCategories.mockResolvedValue(CATEGORIES);
    });

    it("fetches and preselects categories for a piggy deposit with no categories prop", async () => {
        renderModal({ piggyTarget: { id: "p1", name: "Holiday" } });

        const group = await screen.findByLabelText("Category Selection");
        const food = await within(group).findByRole("button", {
            name: /Food/,
        });
        expect(food).toHaveAttribute("aria-pressed", "true");
        expect(
            within(group).queryByRole("button", { name: /Savings/ }),
        ).not.toBeInTheDocument();
        expect(getCategories).toHaveBeenCalledTimes(1);
    });

    it("uses the categories prop without fetching when one is passed", async () => {
        renderModal({ categories: CATEGORIES });

        const group = await screen.findByLabelText("Category Selection");
        expect(
            within(group).getByRole("button", { name: /Food/ }),
        ).toBeInTheDocument();
        expect(getCategories).not.toHaveBeenCalled();
    });

    it("leaves out an archived category, except on a spend that uses it (#513)", async () => {
        const categories = [
            ...CATEGORIES,
            {
                id: "c-fun",
                name: "Fun",
                color: "#cccccc",
                icon: "",
                group: "spendable",
                archives: [
                    {
                        category_id: "c-fun",
                        member_id: "m1",
                        from_month: "2026-11",
                        percentage: 0,
                    },
                ],
            } as Category,
        ];
        const fun = async () =>
            within(
                await screen.findByLabelText("Category Selection"),
            ).queryByRole("button", { name: /Fun/ });

        const { unmount } = renderModal({ categories });
        expect(await fun()).not.toBeInTheDocument();
        unmount();

        renderModal({
            categories,
            expense: {
                id: "e1",
                household_id: "hh",
                payer_id: "m1",
                category_id: "c-fun",
                date: "2026-10-02",
                item: "Movie",
                amount: 20,
                is_shared: false,
                split_ratio: 0.5,
                settled: false,
            } as Expense,
        });
        expect(await fun()).toHaveAttribute("aria-pressed", "true");
    });
});
