import {
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LazyMotion, domAnimation } from "motion/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "../src/lib/queryClient";
import { HouseholdProvider } from "../src/context/HouseholdContext";
import { InboxSheet } from "../src/components/inbox/InboxSheet";
import { mockFinanceService as service } from "../src/services/mockFinanceService";
import { financeService } from "../src/services/financeService";
import type { InboxItem } from "../src/types/finance";

// The demo has a DBS card with an unpaid statement of S$842.50.

function Path() {
    return <p data-testid="path">{useLocation().pathname}</p>;
}

function renderInbox(onClose = vi.fn()) {
    render(
        <LazyMotion features={domAnimation} strict>
            <QueryClientProvider client={queryClient}>
                <HouseholdProvider>
                    <MemoryRouter initialEntries={["/spend"]}>
                        <InboxSheet isOpen={true} onClose={onClose} />
                        <Path />
                    </MemoryRouter>
                </HouseholdProvider>
            </QueryClientProvider>
        </LazyMotion>,
    );
    return onClose;
}

function transfer(over: Partial<InboxItem> = {}): InboxItem {
    return {
        id: "x1",
        household_id: "hh-00000000-0001",
        member_id: "mem-00000000-0011",
        source: "bank",
        merchant: "Dbs Bank Ltd",
        merchant_key: "dbs bank ltd",
        amount: 500,
        currency: "SGD",
        card_name: "OCBC",
        captured_at: new Date(Date.now() - 3600_000).toISOString(),
        status: "pending",
        ...over,
    };
}

const findCard = () =>
    screen.findByTestId("inbox-card", {}, { timeout: 10000 });
const click = (root: HTMLElement, name: string | RegExp) =>
    fireEvent.click(within(root).getByRole("button", { name }));
const confirm = () =>
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
const pending = async () => (await service.getInboxItems()).items;
const expenseCount = async () => (await service.getExpenses()).length;

describe("Paying a card?", () => {
    beforeEach(() => {
        localStorage.clear();
        service.resetData();
        queryClient.clear();
        vi.setSystemTime(new Date("2026-11-23T04:00:00Z"));
        service.inbox.setItems([transfer()]);
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it("asks before saving, then pays the statement and remembers", async () => {
        const before = await expenseCount();
        renderInbox();
        const card = await findCard();
        expect(within(card).getByText("Paying a card?")).toBeInTheDocument();
        expect(
            within(card).queryByRole("group", { name: "Category" }),
        ).toBeNull();

        // Unanswered: saving points at the question instead
        confirm();
        expect(within(card).getByRole("status")).toHaveTextContent(
            "Pick one to save",
        );
        expect(await pending()).toHaveLength(1);

        // The answer alone saves nothing
        click(card, "Card payment");
        expect(within(card).getByText("DBS Altitude Visa")).toBeInTheDocument();
        expect(within(card).getByText("Part-paid")).toBeInTheDocument();
        expect(await pending()).toHaveLength(1);

        confirm();
        await screen.findByText("All Sorted");
        await waitFor(async () => expect(await pending()).toEqual([]));
        expect(await expenseCount()).toBe(before);
        await waitFor(async () =>
            expect(await service.getMerchantRules()).toEqual([
                expect.objectContaining({
                    merchant_key: "dbs bank ltd",
                    action: "card_payment",
                }),
            ]),
        );
    });

    it("takes back the payment, still answered, on Undo", async () => {
        const owed = async () =>
            (await service.getCreditCardStatements()).map((s) => [
                s.id,
                s.is_paid,
                s.amount_paid ?? null,
            ]);
        const before = await owed();
        renderInbox();
        const card = await findCard();
        click(card, "Card payment");
        confirm();
        await screen.findByText("All Sorted");
        await waitFor(async () => expect(await owed()).not.toEqual(before));
        fireEvent.click(screen.getByRole("button", { name: "Undo Last" }));
        await waitFor(async () => expect(await owed()).toEqual(before));
        await waitFor(async () =>
            expect(await pending()).toEqual([
                expect.objectContaining({ kind: "card_payment" }),
            ]),
        );
        expect(
            within(await findCard()).getByText("DBS Altitude Visa"),
        ).toBeInTheDocument();
        // And it can be a spend after all
        click(await findCard(), "It's a spend");
        expect(
            within(await findCard()).getByRole("group", { name: "Category" }),
        ).toBeInTheDocument();
    });

    it("saves a spend as one, and doesn't ask about that payee again", async () => {
        const before = await expenseCount();
        renderInbox();
        const card = await findCard();
        fireEvent.keyDown(window, { key: "2" });
        expect(within(card).queryByText("Paying a card?")).toBeNull();
        click(card, /^Food/);
        confirm();
        await screen.findByText("All Sorted");
        await waitFor(async () => expect(await expenseCount()).toBe(before + 1));
        await waitFor(async () =>
            expect(await service.getMerchantRules()).toEqual([
                expect.objectContaining({
                    action: "categorise",
                    is_spend: true,
                }),
            ]),
        );
    });

    it("saves a captured card payment as a spend", async () => {
        service.inbox.setItems([
            transfer({ kind: "card_payment", card_name: "DBS Bank Ltd" }),
        ]);
        const before = await expenseCount();
        renderInbox();
        const card = await findCard();
        click(card, "It's a spend");
        click(card, /^Food/);
        confirm();
        await screen.findByText("All Sorted");
        await waitFor(async () => expect(await expenseCount()).toBe(before + 1));
    });

    it("offers Card payment under More for any purchase", async () => {
        service.inbox.setItems([
            transfer({ merchant: "Jordan Test", merchant_key: "jordan test" }),
        ]);
        renderInbox();
        const card = await findCard();
        click(card, "More");
        click(
            await screen.findByRole("dialog", { name: "Category" }),
            "Card payment",
        );
        expect(await within(card).findByText("Which card?")).toBeInTheDocument();
    });

    it("answers in the list, where a category counts as a spend", async () => {
        service.inbox.setItems([
            transfer(),
            transfer({
                id: "x2",
                merchant: "AXS",
                merchant_key: "axs",
                amount: 61,
            }),
        ]);
        renderInbox();
        await findCard();
        fireEvent.click(screen.getByRole("tab", { name: "List" }));
        const list = screen.getByTestId("sort-list");
        const asked = () =>
            within(list).queryByRole("region", { name: "Paying a card?" });
        expect(asked()).toHaveTextContent("Paying a card? 2");
        click(
            within(list).getByRole("group", {
                name: "Paying a card? Dbs Bank Ltd",
            }),
            "Card payment",
        );
        expect(
            within(list).getByRole("region", { name: "Ready" }),
        ).toHaveTextContent("DBS Altitude Visa");
        click(list, /^Category for AXS/);
        click(
            await screen.findByRole("dialog", { name: "Category" }),
            /^Food/,
        );
        expect(asked()).toBeNull();
        expect(
            within(list).getByRole("region", { name: "Ready" }),
        ).toHaveTextContent("AXS");
    });

    it("saves from the list right after a swipe asked for the category", async () => {
        class TestPointerEvent extends MouseEvent {
            pointerId: number;
            constructor(type: string, init: PointerEventInit = {}) {
                super(type, init);
                this.pointerId = init.pointerId ?? 0;
            }
        }
        vi.stubGlobal("PointerEvent", TestPointerEvent);
        const switchKind = vi.spyOn(financeService, "setInboxItemKind");
        service.inbox.setItems([
            transfer({
                merchant: "Dbs Cards",
                merchant_key: "dbs cards",
                kind: "card_payment",
                card_name: "Dbs Cards",
            }),
        ]);
        try {
            renderInbox();
            click(await findCard(), "It's a spend");
            fireEvent.click(screen.getByRole("tab", { name: "List" }));
            const row = screen.getByRole("button", { name: /^Dbs Cards/ });
            const at = (clientX: number) => ({
                button: 0,
                pointerId: 1,
                clientX,
                clientY: 100,
            });
            fireEvent.pointerDown(row, at(20));
            fireEvent.pointerMove(row, at(150));
            fireEvent.pointerMove(row, at(280));
            fireEvent.pointerUp(row, at(280));
            click(
                await screen.findByRole("dialog", {
                    name: "Pick a category to save",
                }),
                /^Food/,
            );
            await screen.findByText("All Sorted");
            expect(switchKind).toHaveBeenCalledWith("x1", "expense");
            await waitFor(async () => expect(await pending()).toEqual([]));
        } finally {
            vi.unstubAllGlobals();
        }
    });

    it("brings the card back, still answered, when a save fails", async () => {
        vi.spyOn(financeService, "confirmCardPayment").mockRejectedValueOnce(
            new Error("Check your connection."),
        );
        renderInbox();
        click(await findCard(), "Card payment");
        confirm();
        const card = await findCard();
        expect(
            await within(card).findByText("Couldn't save"),
        ).toBeInTheDocument();
        expect(within(card).getByText("DBS Altitude Visa")).toBeInTheDocument();
        click(card, "Retry");
        await screen.findByText("All Sorted");
        await waitFor(async () => expect(await pending()).toEqual([]));
    });

    it("sends you to add a card when there is none", async () => {
        vi.spyOn(financeService, "getCreditCards").mockResolvedValue([]);
        service.inbox.setItems([transfer({ merchant: "Dbs Cards" })]);
        const onClose = renderInbox();
        const card = await findCard();
        click(card, "Card payment");
        expect(within(card).getByText("No cards yet")).toBeInTheDocument();
        click(card, "Add Card");
        expect(onClose).toHaveBeenCalled();
        expect(screen.getByTestId("path")).toHaveTextContent("/accounts/cards");
    });

    it("doesn't ask before the migration", async () => {
        vi.spyOn(financeService, "getInboxItems").mockResolvedValue({
            available: true,
            items: [transfer()],
        });
        renderInbox();
        const card = await findCard();
        expect(within(card).queryByText("Paying a card?")).toBeNull();
        click(card, "More");
        const picker = await screen.findByRole("dialog", { name: "Category" });
        expect(
            within(picker).queryByRole("button", { name: "Card payment" }),
        ).toBeNull();
    });
});
