/** Sort Spend: a captured charge that pays for a recurring item (#508). */

import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LazyMotion, domAnimation } from "motion/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { InboxSheet } from "../src/components/inbox/InboxSheet";
import { HouseholdProvider } from "../src/context/HouseholdContext";
import { queryClient } from "../src/lib/queryClient";
import { financeService } from "../src/services/financeService";
import { mockFinanceService as service } from "../src/services/mockFinanceService";
import type { InboxItem, RecurringItem } from "../src/types/finance";

const ALEX = "mem-00000000-0011";
const LIFESTYLE = "cat-00000000-0102";

function charge(over: Partial<InboxItem> = {}): InboxItem {
    return {
        id: "x1",
        household_id: "hh-00000000-0001",
        member_id: ALEX,
        source: "apple_wallet",
        merchant: "Streamly",
        merchant_key: "streamly",
        amount: 22,
        currency: "SGD",
        card_name: "Visa 4821",
        captured_at: "2026-11-23T02:00:00Z",
        status: "pending",
        duplicate_dismissed: false,
        ...over,
    };
}

const addItem = (over: Partial<RecurringItem> = {}) =>
    service.addRecurringItem({
        owner_id: "joint",
        type: "subscription",
        name: "Streamly Premium",
        amount: 20,
        frequency: "monthly",
        due_day: 23,
        category_id: LIFESTYLE,
        ...over,
    });

function renderInbox() {
    render(
        <LazyMotion features={domAnimation} strict>
            <QueryClientProvider client={queryClient}>
                <HouseholdProvider>
                    <MemoryRouter>
                        <InboxSheet isOpen onClose={vi.fn()} />
                    </MemoryRouter>
                </HouseholdProvider>
            </QueryClientProvider>
        </LazyMotion>,
    );
}

const findCard = async () =>
    within(await screen.findByTestId("inbox-card", {}, { timeout: 10000 }));
const press = (name: string | RegExp) =>
    fireEvent.click(screen.getByRole("button", { name }));
const savedSpend = async (name = "Streamly") =>
    (await service.getExpenses()).find((e) => e.item === name);
const ruleFor = async (key = "streamly") =>
    (await service.getMerchantRules()).find((r) => r.merchant_key === key);
const priceOf = async (id: string) =>
    (await service.getRecurringItems()).find((i) => i.id === id)?.amount;

describe("Sort Spend and recurring items", () => {
    beforeEach(() => {
        localStorage.clear();
        service.resetData();
        queryClient.clear();
        vi.setSystemTime(new Date("2026-11-23T04:00:00Z"));
        service.inbox.setItems([charge()]);
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it("pre-picks the item, saves the link and remembers the shop", async () => {
        const item = await addItem();
        renderInbox();
        const card = await findCard();
        expect(card.getByTestId("recurring-ticket")).toHaveTextContent(
            /23Nov.*Streamly Premium/,
        );
        expect(
            card.getByRole("button", { name: /^Lifestyle/, pressed: true }),
        ).toBeInTheDocument();
        press("Confirm");

        expect(
            await screen.findByText("Streamly Premium paid"),
        ).toBeInTheDocument();
        await waitFor(async () =>
            expect(await savedSpend()).toMatchObject({
                recurring_item_id: item.id,
                recurring_due_on: "2026-11-23",
                category_id: LIFESTYLE,
                is_shared: true,
            }),
        );
        await waitFor(async () =>
            expect((await ruleFor())?.recurring_item_id).toBe(item.id),
        );
    });

    it("offers the new price, and only changes it when asked", async () => {
        const item = await addItem();
        renderInbox();
        await findCard();
        press("Confirm");
        await screen.findByText(/was/);
        expect(await priceOf(item.id)).toBe(20);
        press("Update");
        await waitFor(async () => expect(await priceOf(item.id)).toBe(22));
        expect(
            await screen.findByText("Streamly Premium updated"),
        ).toBeInTheDocument();
    });

    it("never offers a new price for a bill", async () => {
        await addItem({ type: "bill" });
        renderInbox();
        await findCard();
        press("Confirm");
        await screen.findByText("Streamly Premium paid");
        expect(screen.queryByRole("button", { name: "Update" })).toBeNull();
    });

    it("takes the item off in one tap, and then forgets it", async () => {
        const item = await addItem();
        await service.upsertMerchantRule({
            merchant_key: "streamly",
            category_id: LIFESTYLE,
            recurring_item_id: item.id,
        });
        renderInbox();
        const card = await findCard();
        press("Not for Streamly Premium");
        expect(card.queryByTestId("recurring-ticket")).toBeNull();
        press("Confirm");
        await screen.findByText(/^Saved/);
        await waitFor(async () => expect(await savedSpend()).toBeDefined());
        expect((await savedSpend())?.recurring_item_id ?? null).toBeNull();
        await waitFor(async () =>
            expect((await ruleFor())?.recurring_item_id).toBeNull(),
        );
    });

    it("brings the card back with its item after an undo", async () => {
        const item = await addItem();
        renderInbox();
        await findCard();
        press("Confirm");
        await screen.findByText("Streamly Premium paid");
        await waitFor(async () => expect(await savedSpend()).toBeDefined());
        press("Undo");
        const card = await findCard();
        expect(card.getByTestId("recurring-ticket")).toBeInTheDocument();
        await waitFor(async () => expect(await savedSpend()).toBeUndefined());
        const items = await service.getRecurringItems();
        expect(items.find((i) => i.id === item.id)?.payments).toEqual([]);
    });

    it("asks when it could be one of several items", async () => {
        await addItem({ name: "Streamly Video", amount: 15 });
        const music = await addItem({ name: "Streamly Music", amount: 30 });
        renderInbox();
        const card = await findCard();
        const asked = within(
            card.getByRole("group", { name: "Pays for one of these?" }),
        );
        press("Confirm");
        expect(
            await card.findByText("Pick an item or a category to save"),
        ).toBeInTheDocument();
        expect(await savedSpend()).toBeUndefined();

        // Asked for by a save, so the answer saves too
        fireEvent.click(asked.getByRole("button", { name: /Streamly Music/ }));
        await screen.findByText("Streamly Music paid");
        await waitFor(async () =>
            expect((await savedSpend())?.recurring_item_id).toBe(music.id),
        );
    });

    it("links any item from the quiet row", async () => {
        const item = await addItem({ name: "Gym" });
        renderInbox();
        const card = await findCard();
        expect(card.queryByTestId("recurring-ticket")).toBeNull();
        fireEvent.click(
            card.getByRole("button", { name: "Pays for a recurring item" }),
        );
        const sheet = within(await screen.findByTestId("pays-for-sheet"));
        fireEvent.click(sheet.getByRole("button", { name: /Gym/ }));
        expect(
            await card.findByRole("button", { name: "Not for Gym" }),
        ).toBeInTheDocument();
        press("Confirm");
        await waitFor(async () =>
            expect((await ruleFor())?.recurring_item_id).toBe(item.id),
        );
    });

    it("says what insurance adds, and saves it without a category", async () => {
        const item = await addItem({
            type: "insurance",
            name: "Streamly Cover",
            category_id: null,
        });
        renderInbox();
        const card = await findCard();
        expect(
            card.getByText(/Already planned, so it adds/),
        ).toBeInTheDocument();
        press("Confirm");
        await waitFor(async () =>
            expect(await savedSpend()).toMatchObject({
                recurring_item_id: item.id,
                category_id: null,
            }),
        );
    });

    it("shows what a row pays for in the list", async () => {
        await addItem();
        renderInbox();
        await findCard();
        fireEvent.click(screen.getByRole("tab", { name: "List" }));
        expect(
            await screen.findByText("Pays for Streamly Premium"),
        ).toBeInTheDocument();
    });

    it("hides linking until the database has it", async () => {
        await addItem();
        vi.spyOn(financeService, "supportsSpendLinks").mockResolvedValue(false);
        renderInbox();
        const card = await findCard();
        await act(async () => {});
        expect(card.queryByTestId("recurring-ticket")).toBeNull();
        expect(
            card.queryByRole("button", { name: "Pays for a recurring item" }),
        ).toBeNull();
    });
});
