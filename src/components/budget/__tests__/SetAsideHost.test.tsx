import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    mockBaseAllocations,
    mockBaseProfiles,
    mockCategories,
    mockMembers,
} from "../../../data/mockSeedData";
import { onAppEvent } from "../../../lib/appEvents";
import { openSetAside } from "../../../lib/openSetAside";
import type { SetAsideItem } from "../../../lib/setAside";
import { financeService } from "../../../services/financeService";
import type { Expense } from "../../../types/finance";
import { SetAsideHost } from "../SetAsideHost";

const savings = mockCategories.find((c) => c.name === "Savings")!;
const owner = mockMembers[0];

const itemOf = (saved: number, target = 600): SetAsideItem => ({
    categoryId: savings.id,
    name: "Savings",
    icon: savings.icon,
    color: savings.color,
    target,
    saved,
    remaining: Math.max(0, target - saved),
    isDone: saved >= target,
});

const onOpenPath = vi.fn();

function openSheet(item: SetAsideItem, readOnly = false) {
    render(
        <QueryClientProvider client={new QueryClient()}>
            <SetAsideHost
                members={mockMembers}
                categories={mockCategories}
                onOpenPath={onOpenPath}
            />
        </QueryClientProvider>,
    );
    act(() =>
        openSetAside({ item, ownerId: owner.id, month: "2099-01", readOnly }),
    );
    return screen.findByTestId("set-aside-sheet");
}

describe("SetAsideHost", () => {
    beforeEach(() => {
        vi.spyOn(financeService, "getBaseProfiles").mockResolvedValue(
            mockBaseProfiles,
        );
        vi.spyOn(financeService, "getBaseAllocations").mockResolvedValue(
            mockBaseAllocations,
        );
        vi.spyOn(financeService, "getRecurringItems").mockResolvedValue([]);
    });
    afterEach(() => {
        vi.restoreAllMocks();
        onOpenPath.mockClear();
    });

    it("logs what is left for its owner in one tap, with Undo", async () => {
        const add = vi
            .spyOn(financeService, "addExpense")
            .mockImplementation(
                async (input) => ({ ...input, id: "new-1" }) as Expense,
            );
        const remove = vi
            .spyOn(financeService, "deleteExpense")
            .mockResolvedValue();
        const onAdded = vi.fn();
        const off = onAppEvent("expenseAdded", onAdded);

        await openSheet(itemOf(400));
        expect(screen.getByTestId("set-aside-progress")).toHaveTextContent(
            "S$400.00of S$600.00 set aside",
        );
        fireEvent.click(screen.getByRole("button", { name: "Log S$200.00" }));

        const toast = await screen.findByTestId("set-aside-undo");
        expect(toast).toHaveTextContent("Logged S$200.00");
        expect(add).toHaveBeenCalledTimes(1);
        expect(add.mock.calls[0][0]).toMatchObject({
            item: "Savings",
            amount: 200,
            category_id: savings.id,
            payer_id: owner.id,
            is_shared: false,
        });
        expect(onAdded).toHaveBeenCalledWith(
            expect.objectContaining({ id: "new-1", source: "set-aside" }),
        );

        fireEvent.click(screen.getByRole("button", { name: "Undo" }));
        await waitFor(() => expect(remove).toHaveBeenCalledWith("new-1"));
        off();
    });

    it("stays open and says why when the log fails", async () => {
        vi.spyOn(financeService, "addExpense").mockRejectedValue(
            new Error("Offline"),
        );
        await openSheet(itemOf(0));
        fireEvent.click(screen.getByRole("button", { name: /^Log/ }));
        expect(await screen.findByText("Offline")).toBeInTheDocument();
        expect(screen.queryByTestId("set-aside-undo")).toBeNull();
        expect(screen.getByRole("button", { name: /^Log/ })).toBeEnabled();
    });

    it("hands other amounts to Add Expense with the amount left blank", async () => {
        const opened = vi.fn();
        window.addEventListener("openQuickAdd", opened);
        await openSheet(itemOf(0));
        fireEvent.click(screen.getByRole("button", { name: "Other Amount" }));
        expect((opened.mock.calls[0][0] as CustomEvent).detail).toMatchObject({
            item: "Savings",
            amount: 0,
            payer_id: owner.id,
        });
        window.removeEventListener("openQuickAdd", opened);
    });

    it("offers Log More and its entries once done", async () => {
        await openSheet(itemOf(600));
        expect(
            screen.getByRole("button", { name: "Log More" }),
        ).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "See Entries" }));
        expect(onOpenPath).toHaveBeenCalledWith(
            expect.stringContaining(`category=${savings.id}`),
        );
    });

    it("changes the monthly amount by 5% and holds Log until it's saved", async () => {
        const save = vi
            .spyOn(financeService, "updateBaseProfile")
            .mockResolvedValue();
        vi.spyOn(financeService, "getMonthlyBudget").mockRejectedValue(
            new Error("No budget yet"),
        );
        await openSheet(itemOf(0));
        await screen.findByText("Tap to edit");
        fireEvent.click(screen.getByRole("button", { name: /Monthly amount/ }));
        const slider = screen.getByRole("slider");
        const before = parseFloat(slider.getAttribute("aria-valuetext")!);
        fireEvent.click(
            screen.getByRole("button", { name: /Decrease Monthly amount/ }),
        );
        expect(parseFloat(slider.getAttribute("aria-valuetext")!)).toBe(
            before - 5,
        );
        expect(screen.getByRole("button", { name: /^Log/ })).toBeDisabled();

        fireEvent.click(screen.getByRole("button", { name: "Save" }));
        await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
        const row = save.mock.calls[0][1].find(
            (a) => a.category_id === savings.id,
        );
        expect(row?.target_percentage).toBeCloseTo((before - 5) / 100, 8);
    });

    it("says when its category leaves the budget", async () => {
        savings.archives = [
            {
                category_id: savings.id,
                member_id: owner.id,
                from_month: "2099-02",
                restored_month: null,
                percentage: 0.2,
            },
        ];
        try {
            const sheet = await openSheet(itemOf(400));
            expect(sheet).toHaveTextContent(/Archived from Feb/);
            expect(
                screen.getByRole("button", { name: /^Monthly amount/ }),
            ).toBeDisabled();
        } finally {
            delete savings.archives;
        }
    });

    it("can't change a past month's amount", async () => {
        await openSheet(itemOf(0), true);
        expect(
            screen.getByRole("button", { name: /Monthly amount/ }),
        ).toBeDisabled();
        expect(screen.queryByText("Tap to edit")).toBeNull();
    });
});
