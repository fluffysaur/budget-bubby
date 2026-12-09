import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ExpenseFormModal } from "../ExpenseFormModal";
import type { Category } from "../../../types/finance";

const CATEGORIES: Category[] = [
    {
        id: "c-food",
        name: "Food",
        color: "#aaaaaa",
        icon: "",
        group: "spendable",
    } as Category,
];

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
            getCategories: () => Promise.resolve(CATEGORIES),
            getGoals: () => Promise.resolve([]),
        },
    };
});

function renderModal() {
    const client = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    return render(
        <QueryClientProvider client={client}>
            <ExpenseFormModal
                isOpen
                onClose={() => {}}
                categories={CATEGORIES}
            />
        </QueryClientProvider>,
    );
}

describe("ExpenseFormModal inline errors", () => {
    it("shows the description error under its field", async () => {
        renderModal();
        await screen.findByLabelText("Category Selection");
        const form = screen.getByLabelText("Description").closest("form");
        fireEvent.submit(form as HTMLFormElement);

        const item = screen.getByLabelText("Description");
        expect(item).toHaveAttribute("aria-invalid", "true");
        expect(item).toHaveAccessibleDescription(
            "Please enter a description for this expense",
        );
        expect(
            screen.getByRole("textbox", { name: /Amount/ }),
        ).toHaveAccessibleDescription(
            "Please enter a valid expense amount greater than 0",
        );
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("clears the description error as it is edited", async () => {
        renderModal();
        await screen.findByLabelText("Category Selection");
        const item = screen.getByLabelText("Description");
        fireEvent.submit(item.closest("form") as HTMLFormElement);
        expect(item).toHaveAttribute("aria-invalid", "true");

        fireEvent.change(item, { target: { value: "Lunch" } });

        expect(item).not.toHaveAttribute("aria-invalid");
    });
});
