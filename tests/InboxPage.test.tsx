import {
    render,
    screen,
    fireEvent,
    waitFor,
    within,
} from "@testing-library/react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { LazyMotion, domAnimation } from "motion/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "../src/lib/queryClient";
import { HouseholdProvider } from "../src/context/HouseholdContext";
import { InboxSheet } from "../src/components/inbox/InboxSheet";
import { mockFinanceService } from "../src/services/mockFinanceService";
import { financeService } from "../src/services/financeService";
import { onInboxEvent } from "../src/lib/inbox/inboxEvents";
import { mockCategories } from "../src/data/mockSeedData";
import { keys } from "../src/lib/queryKeys";
import type {
    CreateExpenseInput,
    InboxItem,
    InboxItemsResult,
} from "../src/types/finance";

function renderInbox(onClose = vi.fn()) {
    return {
        onClose,
        ...render(
            <LazyMotion features={domAnimation} strict>
                <QueryClientProvider client={queryClient}>
                    <HouseholdProvider>
                        <MemoryRouter initialEntries={["/spend"]}>
                            <InboxSheet isOpen={true} onClose={onClose} />
                        </MemoryRouter>
                    </HouseholdProvider>
                </QueryClientProvider>
            </LazyMotion>,
        ),
    };
}

const transport = mockCategories.find((c) => c.name === "Transport")!;
const food = mockCategories.find((c) => c.name === "Food")!;
const tithing = mockCategories.find((c) => c.name === "Tithing")!;

function item(over: Partial<InboxItem>): InboxItem {
    return {
        id: "x1",
        household_id: "hh-00000000-0001",
        member_id: "mem-00000000-0011",
        merchant: "Grab Food",
        merchant_key: "grab food",
        amount: 12.5,
        currency: "SGD",
        captured_at: new Date(Date.now() - 3600_000).toISOString(),
        status: "pending",
        ...over,
    };
}

async function findCard() {
    return screen.findByTestId("inbox-card", {}, { timeout: 10000 });
}

describe("InboxPage", () => {
    beforeEach(() => {
        localStorage.clear();
        mockFinanceService.resetData();
        // Pin the clock to midday SGT so seeded relative timestamps (e.g. "45
        // minutes ago") never cross an SGT day boundary and flip "Today".
        vi.setSystemTime(new Date("2026-11-23T04:00:00Z"));
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it("shows the newest item with its category guessed", async () => {
        renderInbox();
        const card = await findCard();
        expect(within(card).getByText("Grab Food")).toBeInTheDocument();
        expect(screen.getByText("3 to sort")).toBeInTheDocument();
        expect(
            within(card).getByRole("button", { name: /Transport/ }),
        ).toHaveAttribute("aria-pressed", "true");
    });

    it("confirms by button and emits inbox:item-confirmed", async () => {
        const handler = vi.fn();
        const off = onInboxEvent("inbox:item-confirmed", handler);
        renderInbox();
        await findCard();
        fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
        await waitFor(() =>
            expect(screen.getByText("2 to sort")).toBeInTheDocument(),
        );
        await waitFor(() => expect(handler).toHaveBeenCalled());
        expect(handler.mock.calls[0][0]).toMatchObject({
            via: "button",
            categoryId: transport.id,
            usedSuggestion: true,
            remaining: 2,
            amountSgd: 18.4,
        });
        const expenses = await mockFinanceService.getExpenses();
        expect(expenses.find((e) => e.item === "Grab Food")?.category_id).toBe(
            transport.id,
        );
        // The choice is remembered for next time
        const rules = await mockFinanceService.getMerchantRules();
        expect(rules).toEqual([
            expect.objectContaining({
                merchant_key: "grab food",
                category_id: transport.id,
            }),
        ]);
        off();
    });

    it("confirms by keyboard with a picked chip", async () => {
        renderInbox();
        const card = await findCard();
        fireEvent.click(within(card).getByRole("button", { name: /^Food/ }));
        fireEvent.keyDown(window, { key: "ArrowRight" });
        await waitFor(() =>
            expect(screen.getByText("2 to sort")).toBeInTheDocument(),
        );
        const expenses = await mockFinanceService.getExpenses();
        expect(expenses.find((e) => e.item === "Grab Food")?.category_id).toBe(
            food.id,
        );
    });

    it("discards by keyboard and Undo restores", async () => {
        const handler = vi.fn();
        const off = onInboxEvent("inbox:item-discarded", handler);
        renderInbox();
        await findCard();
        fireEvent.keyDown(window, { key: "ArrowLeft" });
        await waitFor(() =>
            expect(screen.getByText("2 to sort")).toBeInTheDocument(),
        );
        expect(handler).toHaveBeenCalledWith(
            expect.objectContaining({ reason: "discarded", remaining: 2 }),
        );
        fireEvent.click(await screen.findByRole("button", { name: "Undo" }));
        await waitFor(() =>
            expect(screen.getByText("3 to sort")).toBeInTheDocument(),
        );
        off();
    });

    it("saves a rename and a typed amount, and Enter only closes the field", async () => {
        renderInbox();
        await findCard();
        fireEvent.click(
            screen.getByRole("button", { name: "Edit name: Grab Food" }),
        );
        const name = screen.getByLabelText("Name");
        fireEvent.change(name, { target: { value: "Grab Dinner" } });
        fireEvent.keyDown(name, { key: "Enter" });
        const amountButton = await within(await findCard()).findByRole(
            "button",
            { name: "Edit amount" },
        );
        expect(screen.getByText("3 to sort")).toBeInTheDocument();

        fireEvent.click(amountButton);
        const amount = screen.getByLabelText("Amount");
        fireEvent.change(amount, { target: { value: "24.50" } });
        fireEvent.keyDown(amount, { key: "Enter" });
        expect(screen.getByText("3 to sort")).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
        expect(await screen.findByText("2 to sort")).toBeInTheDocument();
        await waitFor(async () =>
            expect(
                (await mockFinanceService.getExpenses()).find(
                    (e) => e.item === "Grab Dinner",
                )?.amount,
            ).toBe(24.5),
        );
    });


    it("asks for a missing category, then saves with the one tapped", async () => {
        mockFinanceService.inbox.setItems([
            item({ merchant: "Zenith Trading", merchant_key: "zenith trading" }),
        ]);
        renderInbox();
        const card = await findCard();
        fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
        expect(
            await screen.findByText("Pick a category to save"),
        ).toBeInTheDocument();
        expect(screen.getByText("1 to sort")).toBeInTheDocument();
        fireEvent.click(within(card).getByRole("button", { name: "Food" }));
        expect(await screen.findByText("All Sorted")).toBeInTheDocument();
        await waitFor(async () =>
            expect(
                (await mockFinanceService.getExpenses()).find(
                    (e) => e.item === "Zenith Trading",
                )?.category_id,
            ).toBe(food.id),
        );
    });

    it("brings the card back when a save fails, and Retry saves it", async () => {
        vi.spyOn(financeService, "confirmInboxItem").mockRejectedValueOnce(
            new Error("permission denied"),
        );
        renderInbox();
        await findCard();
        fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
        expect(await screen.findByText("Couldn't save")).toBeInTheDocument();
        expect(screen.getByText("permission denied")).toBeInTheDocument();
        expect(screen.getByText("3 to sort")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Retry" }));
        expect(await screen.findByText("2 to sort")).toBeInTheDocument();
    });

    it("keeps what is being typed when the card is saved mid-edit", async () => {
        renderInbox();
        await findCard();
        fireEvent.click(
            within(await findCard()).getByRole("button", {
                name: "Edit amount",
            }),
        );
        fireEvent.change(screen.getByLabelText("Amount"), {
            target: { value: "12.50" },
        });
        fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
        expect(await screen.findByText("2 to sort")).toBeInTheDocument();
        await waitFor(async () =>
            expect(
                (await mockFinanceService.getExpenses()).find(
                    (e) => e.item === "Grab Food",
                )?.amount,
            ).toBe(12.5),
        );
    });

    it("undoes the first save before saving again, when that undo failed", async () => {
        renderInbox();
        await findCard();
        fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
        expect(await screen.findByText("2 to sort")).toBeInTheDocument();
        await waitFor(async () =>
            expect(
                (await mockFinanceService.getExpenses()).some(
                    (e) => e.item === "Grab Food",
                ),
            ).toBe(true),
        );

        let failUndo: (err: Error) => void = () => {};
        const undo = vi
            .spyOn(financeService, "undoInboxItem")
            .mockImplementationOnce(
                () => new Promise((_, reject) => (failUndo = reject)),
            );
        fireEvent.click(await screen.findByRole("button", { name: "Undo" }));
        expect(await screen.findByText("3 to sort")).toBeInTheDocument();
        await waitFor(() => expect(undo).toHaveBeenCalledTimes(1));

        fireEvent.click(
            within(await findCard()).getByRole("button", {
                name: "Edit amount",
            }),
        );
        const amount = screen.getByLabelText("Amount");
        fireEvent.change(amount, { target: { value: "12.50" } });
        fireEvent.keyDown(amount, { key: "Enter" });
        fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
        expect(await screen.findByText("2 to sort")).toBeInTheDocument();
        failUndo(new Error("timeout"));

        await waitFor(async () =>
            expect(
                (await mockFinanceService.getExpenses())
                    .filter((e) => e.item === "Grab Food")
                    .map((e) => e.amount),
            ).toEqual([12.5]),
        );
        expect(undo).toHaveBeenCalledTimes(2);
        expect(screen.queryByText(/Couldn't undo/)).not.toBeInTheDocument();
    });

    it("brings back every item of a batch whose undo failed", async () => {
        const at = (s: number) => new Date(Date.now() - s * 1000).toISOString();
        const pair = (id: string, amount: number) =>
            [0, 30].map((s) =>
                item({
                    id: `${id}${s}`,
                    amount,
                    merchant: id,
                    merchant_key: id,
                    captured_at: at(3600 + s),
                }),
            );
        mockFinanceService.inbox.setItems([...pair("gojek", 9), ...pair("tada", 8)]);
        renderInbox();
        await findCard();
        fireEvent.click(screen.getByRole("tab", { name: "List" }));
        fireEvent.click(screen.getByRole("button", { name: "Discard 2 new" }));
        expect(await screen.findByText("2 to sort")).toBeInTheDocument();

        const resolve = vi
            .spyOn(financeService, "resolveInboxItem")
            .mockRejectedValueOnce(new Error("nope"))
            .mockRejectedValueOnce(new Error("nope"));
        fireEvent.click(await screen.findByRole("button", { name: "Undo" }));
        expect(await screen.findByText(/Couldn't undo/)).toBeInTheDocument();
        expect(screen.getByText("2 to sort")).toBeInTheDocument();
        expect(resolve).toHaveBeenCalledTimes(2);

        fireEvent.keyDown(window, { key: "z" });
        expect(await screen.findByText("4 to sort")).toBeInTheDocument();
    });

    it("puts an undone item back in the cached inbox without a refetch", async () => {
        renderInbox();
        await findCard();
        fireEvent.click(screen.getByRole("button", { name: "Discard" }));
        expect(await screen.findByText("2 to sort")).toBeInTheDocument();
        const cached = () =>
            queryClient
                .getQueryData<InboxItemsResult>(keys.inbox.items)
                ?.items.map((i) => i.merchant);
        await waitFor(() => expect(cached()).toHaveLength(2));
        vi.spyOn(financeService, "getInboxItems").mockReturnValue(
            new Promise(() => {}),
        );
        fireEvent.click(await screen.findByRole("button", { name: "Undo" }));
        await waitFor(() => expect(cached()).toHaveLength(3));
        expect(cached()?.[0]).toBe("Grab Food");
    });

    it("keeps the session while a query that had failed is fetched again", async () => {
        const rules = vi
            .spyOn(financeService, "getMerchantRules")
            .mockRejectedValue(new Error("nope"));
        renderInbox();
        await findCard();
        await waitFor(() => expect(rules).toHaveBeenCalledTimes(2), {
            timeout: 5000,
        });
        rules.mockReturnValue(new Promise(() => {}));
        fireEvent.click(await screen.findByRole("button", { name: "Discard" }));
        expect(await screen.findByText("2 to sort")).toBeInTheDocument();
        await waitFor(() =>
            expect(
                queryClient.getQueryState(keys.inbox.rules)?.fetchStatus,
            ).toBe("fetching"),
        );
        expect(
            screen.getByRole("button", { name: "Undo last" }),
        ).toBeEnabled();
    });

    it("keeps the logged exchange rate when the new capture replaces it", async () => {
        const logged = await mockFinanceService.addExpense({
            household_id: "hh-00000000-0001",
            payer_id: "mem-00000000-0011",
            category_id: food.id,
            date: "2026-11-23",
            item: "Beer",
            amount: 4,
            original_amount: 50000,
            original_currency: "XYZ",
            exchange_rate: 12500,
            is_shared: false,
        } as CreateExpenseInput);
        mockFinanceService.inbox.setItems([
            item({ currency: "XYZ", amount: 50000, merchant: "Bia Hoi" }),
        ]);
        renderInbox();
        await findCard();
        fireEvent.click(screen.getByRole("button", { name: /^Keep new/ }));
        expect(await screen.findByText("All Sorted")).toBeInTheDocument();
        await waitFor(async () =>
            expect(
                (await mockFinanceService.getExpenses()).find(
                    (e) => e.id === logged.id,
                ),
            ).toMatchObject({
                item: "Bia Hoi",
                amount: 4,
                exchange_rate: 12500,
            }),
        );
    });

    it("undoes a save, taking its expense away", async () => {
        const before = (await mockFinanceService.getExpenses()).length;
        renderInbox();
        await findCard();
        fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
        expect(await screen.findByText("2 to sort")).toBeInTheDocument();
        await waitFor(async () =>
            expect(await mockFinanceService.getExpenses()).toHaveLength(
                before + 1,
            ),
        );
        fireEvent.click(await screen.findByRole("button", { name: "Undo" }));
        expect(await screen.findByText("3 to sort")).toBeInTheDocument();
        await waitFor(async () =>
            expect(await mockFinanceService.getExpenses()).toHaveLength(before),
        );
    });

    it("shows a likely duplicate beside the logged one and keeps that one", async () => {
        const [existing] = await mockFinanceService.getExpenses();
        mockFinanceService.inbox.setItems([
            item({
                member_id: existing.payer_id,
                amount: existing.amount,
                captured_at: `${existing.date}T04:00:00.000Z`,
            }),
        ]);
        renderInbox();
        await findCard();
        expect(screen.getByText(/^Looks logged already/)).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: /^Keep logged/ }));
        expect(await screen.findByText("All Sorted")).toBeInTheDocument();
    });


    it("fires inbox:cleared once the last item is sorted", async () => {
        mockFinanceService.inbox.setItems([item({})]);
        const handler = vi.fn();
        const off = onInboxEvent("inbox:cleared", handler);
        renderInbox();
        await findCard();
        fireEvent.click(screen.getByRole("button", { name: "Discard" }));
        await waitFor(() => expect(handler).toHaveBeenCalledTimes(1));
        expect(handler.mock.calls[0][0]).toMatchObject({ clearedCount: 1 });
        off();
    });

    it("shows both empty states", async () => {
        mockFinanceService.inbox.setItems([]);
        const { unmount } = renderInbox();
        expect(await screen.findByText("No Captures")).toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: "Set Up" }),
        ).toBeInTheDocument();
        unmount();
        queryClient.clear();
        await mockFinanceService.createCaptureToken("iPhone");
        renderInbox();
        expect(await screen.findByText("All Sorted")).toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: "Add Expense" }),
        ).toBeInTheDocument();
    });

    it("opens the full form for an unsupported currency instead of saving", async () => {
        mockFinanceService.inbox.setItems([
            item({ currency: "XYZ", amount: 50 }),
        ]);
        renderInbox();
        await findCard();
        fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
        expect(
            await screen.findByLabelText("Description"),
        ).toBeInTheDocument();
        expect(screen.getByText("1 to sort")).toBeInTheDocument();
    });



    it("moves between cards by keyboard and keeps each card's edits", async () => {
        renderInbox();
        await findCard();
        fireEvent.click(
            screen.getByRole("button", { name: "Edit name: Grab Food" }),
        );
        const name = screen.getByLabelText("Name");
        fireEvent.change(name, { target: { value: "Edited Grab" } });
        fireEvent.keyDown(name, { key: "Enter" });

        fireEvent.keyDown(window, { key: "ArrowDown" });
        expect(
            within(await findCard()).queryByText("Edited Grab"),
        ).not.toBeInTheDocument();
        fireEvent.keyDown(window, { key: "ArrowUp" });
        expect(
            within(await findCard()).getByText("Edited Grab"),
        ).toBeInTheDocument();
    });


    it("swipes from a button, but not from a text field", async () => {
        class TestPointerEvent extends MouseEvent {
            pointerId: number;
            constructor(type: string, init: PointerEventInit = {}) {
                super(type, init);
                this.pointerId = init.pointerId ?? 0;
            }
        }
        vi.stubGlobal("PointerEvent", TestPointerEvent);
        const swipe = (from: Element, pointerId: number) => {
            const at = (clientX: number) => ({
                button: 0,
                pointerId,
                clientX,
                clientY: 100,
            });
            fireEvent.pointerDown(from, at(250));
            fireEvent.pointerMove(from, at(150));
            fireEvent.pointerMove(from, at(50));
            fireEvent.pointerUp(from, at(50));
        };
        try {
            renderInbox();
            const card = await findCard();
            fireEvent.click(
                screen.getByRole("button", { name: "Edit name: Grab Food" }),
            );
            const name = screen.getByLabelText("Name");
            swipe(name, 1);
            expect(screen.getByText("3 to sort")).toBeInTheDocument();
            fireEvent.keyDown(name, { key: "Escape" });

            // Let go outside the card: the next press must still work
            fireEvent.pointerDown(card, {
                button: 0,
                pointerId: 1,
                clientX: 5,
                clientY: 100,
            });

            swipe(within(card).getByRole("button", { name: /^Transport/ }), 2);
            expect(await screen.findByText("2 to sort")).toBeInTheDocument();
        } finally {
            vi.unstubAllGlobals();
        }
    });

    it("auto-expands non-spendable category chips when the guessed category is an allocation category", async () => {
        await mockFinanceService.upsertMerchantRule({
            merchant_key: "giving sg",
            category_id: tithing.id,
        });
        mockFinanceService.inbox.setItems([
            item({
                id: "alloc-1",
                merchant: "Giving SG",
                merchant_key: "giving sg",
                amount: 50,
            }),
        ]);
        renderInbox();
        const card = await findCard();
        expect(
            within(card).getByRole("button", { name: /^Tithing/ }),
        ).toHaveAttribute("aria-pressed", "true");
    });

    it("picks a category with keys 1-3", async () => {
        renderInbox();
        const card = await findCard();
        const chips = within(
            within(card).getByRole("group", { name: "Category" }),
        ).getAllByRole("button");
        const second = chips[1].textContent!;
        expect(chips[1]).toHaveAttribute("aria-pressed", "false");
        fireEvent.keyDown(window, { key: "2" });
        expect(
            within(card).getByRole("button", { name: second }),
        ).toHaveAttribute("aria-pressed", "true");
    });

    it("closes the sheet before the migration", async () => {
        vi.spyOn(financeService, "getInboxItems").mockResolvedValue({
            available: false,
            items: [],
        });
        const onClose = vi.fn();
        renderInbox(onClose);
        await waitFor(() => expect(onClose).toHaveBeenCalled());
    });
});
