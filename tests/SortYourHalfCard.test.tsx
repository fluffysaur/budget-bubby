/** Your half of a shared spend, in Sort and in the expense form (#514). */

import {
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { LazyMotion, domAnimation } from "motion/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ExpenseFormModal } from "../src/components/expenses/ExpenseFormModal";
import { InboxSheet } from "../src/components/inbox/InboxSheet";
import { HouseholdProvider } from "../src/context/HouseholdContext";
import { queryClient } from "../src/lib/queryClient";
import { financeService } from "../src/services/financeService";
import { mockFinanceService } from "../src/services/mockFinanceService";
import type { CreateExpenseInput, InboxItem } from "../src/types/finance";

let me: string;
let partner: string;
let hobbies: string;
let treats: string;
let buffer: string;

const spend = (over: Partial<CreateExpenseInput> = {}) =>
    mockFinanceService.addExpense({
        payer_id: partner,
        category_id: hobbies,
        date: "2026-02-03",
        time: "09:15",
        item: "Pottery Class",
        amount: 100,
        is_shared: true,
        split_ratio: 0.3,
        ...over,
    });

const saved = async (id: string) =>
    (await mockFinanceService.getExpenses()).find((e) => e.id === id)!;
const rules = () => mockFinanceService.getSharedCategoryRules(me);

function wrap(children: React.ReactNode, perspective?: string) {
    return render(
        <LazyMotion features={domAnimation} strict>
            <QueryClientProvider client={queryClient}>
                <HouseholdProvider initialPerspective={perspective}>
                    <MemoryRouter initialEntries={["/spend"]}>
                        {children}
                    </MemoryRouter>
                </HouseholdProvider>
            </QueryClientProvider>
        </LazyMotion>,
    );
}
const renderSort = () => wrap(<InboxSheet isOpen onClose={vi.fn()} />);

const halfCard = (name = "Pottery Class") =>
    screen.findByRole("group", { name }, { timeout: 10000 });
const button = (name: string | RegExp) => screen.getByRole("button", { name });

beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    queryClient.clear();
    mockFinanceService.resetData();
    mockFinanceService.inbox.setItems([]);
    const { members } = await mockFinanceService.getHouseholdOverview();
    [me, partner] = members.map((m) => m.id);
    hobbies = (
        await mockFinanceService.addCategory({
            name: "Archery",
            member_id: partner,
        })
    ).id;
    treats = (
        await mockFinanceService.addCategory({
            name: "Treats",
            member_id: me,
        })
    ).id;
    buffer = (await mockFinanceService.getCategories()).find(
        (c) => c.name === "Buffer" && (!c.member_id || c.member_id === me),
    )!.id;
});
afterEach(() => vi.restoreAllMocks());

describe("Sort's card for your half", () => {
    it("shows both halves by the split, and my categories", async () => {
        await spend();
        renderSort();
        const card = await halfCard();
        expect(screen.getByText("1 to sort")).toBeInTheDocument();
        const theirs = within(card).getByRole("group", { name: "Sam's half" });
        expect(theirs).toHaveTextContent("70.00");
        expect(theirs).toHaveTextContent("Archery");
        const mine = within(card).getByRole("group", { name: "Your half" });
        expect(mine).toHaveTextContent("30.00");
        expect(mine).toHaveTextContent("No category yet");
        expect(button("Treats")).toBeInTheDocument();
        expect(button("Keep in Buffer")).toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: "Archery" }),
        ).not.toBeInTheDocument();
    });

    it("never shows my own spend", async () => {
        await spend({ payer_id: me, category_id: treats });
        renderSort();
        await screen.findByText(/No Captures|All Sorted/, undefined, {
            timeout: 10000,
        });
        expect(screen.queryByText("Your half goes to")).not.toBeInTheDocument();
    });

    it("sorts with one tap, brings up the next, and undoes", async () => {
        const first = await spend();
        await spend({ item: "Older Class", date: "2026-02-01" });
        renderSort();
        await halfCard();
        fireEvent.click(button("Treats"));
        await halfCard("Older Class");
        expect(screen.getByText("1 to sort")).toBeInTheDocument();
        await waitFor(async () =>
            expect((await saved(first.id)).partner_category_id).toBe(treats),
        );
        expect((await saved(first.id)).category_id).toBe(hobbies);
        expect(
            screen.getByText("Always use Treats for Archery?"),
        ).toBeInTheDocument();

        fireEvent.click(button("Undo last"));
        await halfCard();
        await waitFor(async () =>
            expect((await saved(first.id)).partner_category_id).toBeFalsy(),
        );
        expect(screen.getByText("2 to sort")).toBeInTheDocument();
    });

    it("keeps it in Buffer, with no Always offer", async () => {
        const first = await spend();
        renderSort();
        await halfCard();
        fireEvent.click(button("Keep in Buffer"));
        await screen.findByText("All Sorted");
        expect(screen.getByText("Kept in Buffer")).toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: "Always" }),
        ).not.toBeInTheDocument();
        await waitFor(async () =>
            expect((await saved(first.id)).partner_category_id).toBe(buffer),
        );
    });

    it("remembers with Always, and undo takes back all of it", async () => {
        const first = await spend();
        const second = await spend({ item: "Older Class", date: "2026-02-01" });
        renderSort();
        await halfCard();
        fireEvent.click(button("Treats"));
        fireEvent.click(await screen.findByRole("button", { name: "Always" }));
        await screen.findByText("All Sorted");
        await waitFor(async () =>
            expect((await saved(second.id)).partner_category_id).toBe(treats),
        );
        expect(await rules()).toMatchObject([
            { source_category_id: hobbies, category_id: treats },
        ]);

        fireEvent.click(button("Undo Last"));
        await halfCard();
        await waitFor(async () => {
            expect(await rules()).toEqual([]);
            expect((await saved(first.id)).partner_category_id).toBeFalsy();
            expect((await saved(second.id)).partner_category_id).toBeFalsy();
        });
        expect(screen.getByText("2 to sort")).toBeInTheDocument();
    });

    it("keeps the card when saving fails, and retries", async () => {
        const first = await spend();
        vi.spyOn(financeService, "sortSharedHalf").mockRejectedValueOnce(
            new Error("No connection to the server"),
        );
        renderSort();
        await halfCard();
        fireEvent.click(button("Treats"));
        expect(
            await screen.findByText("No connection to the server"),
        ).toBeInTheDocument();
        fireEvent.click(button("Retry"));
        await waitFor(async () =>
            expect((await saved(first.id)).partner_category_id).toBe(treats),
        );
    });

    it("loads the cards again with Retry", async () => {
        await spend();
        const load = vi
            .spyOn(financeService, "getUnsortedHalves")
            .mockRejectedValue(new Error("offline"));
        renderSort();
        const retry = await screen.findByRole(
            "button",
            { name: "Retry" },
            { timeout: 10000 },
        );
        load.mockRestore();
        fireEvent.click(retry);
        expect(await halfCard()).toBeInTheDocument();
    });

    it("drops a card quietly when the spend is gone", async () => {
        const first = await spend();
        renderSort();
        await halfCard();
        await mockFinanceService.deleteExpense(first.id);
        fireEvent.click(button("Treats"));
        await screen.findByText(/No Captures|All Sorted/);
        await waitFor(() =>
            expect(screen.queryByText(/Always use/)).not.toBeInTheDocument(),
        );
        expect(screen.queryByText(/Couldn't/)).not.toBeInTheDocument();
    });

    it("comes before captures that are ready, after ones that ask", async () => {
        const capture = (
            id: string,
            merchant: string,
            amount: number,
        ): InboxItem => ({
            id,
            household_id: "hh-00000000-0001",
            member_id: me,
            merchant,
            merchant_key: merchant.toLowerCase(),
            amount,
            currency: "SGD",
            captured_at: new Date().toISOString(),
            status: "pending",
        });
        // One the app can guess a category for, one it can't
        mockFinanceService.inbox.setItems([
            capture("ready", "Grab Food", 5),
            capture("asks", "Zzyzx", 77),
        ]);
        await spend();
        renderSort();
        const card = await screen.findByTestId("inbox-card", undefined, {
            timeout: 10000,
        });
        expect(card).toHaveAccessibleName("Zzyzx");
        expect(screen.getByText("3 to sort")).toBeInTheDocument();

        fireEvent.click(screen.getByRole("tab", { name: "List" }));
        const sections = screen
            .getAllByRole("region")
            .map((s) => s.getAttribute("aria-label"));
        expect(sections).toEqual(["Needs category", "Your half", "Ready"]);

        fireEvent.click(
            button("Category for your half of Pottery Class: none. Change"),
        );
        const picker = screen.getByRole("dialog", {
            name: "Pick a category to save",
        });
        fireEvent.click(within(picker).getByRole("button", { name: "Treats" }));
        await waitFor(() =>
            expect(
                screen.queryByRole("region", { name: "Your half" }),
            ).not.toBeInTheDocument(),
        );
    });
});

describe("My Category in the expense form", () => {
    async function openForm(id: string) {
        const onClose = vi.fn();
        wrap(
            <ExpenseFormModal
                isOpen
                onClose={onClose}
                expense={await saved(id)}
                categories={await mockFinanceService.getCategories()}
                members={
                    (await mockFinanceService.getHouseholdOverview()).members
                }
                goals={[]}
            />,
            // The app shows each member their own view
            me,
        );
        return onClose;
    }
    const alwaysSwitch = () =>
        screen.findByRole("switch", { name: "Always use for Archery" });
    const save = () => fireEvent.click(button(/save/i));
    const remember = () =>
        mockFinanceService.setSharedCategoryRule({
            member_id: me,
            source_category_id: hobbies,
            category_id: treats,
        });

    it("sets the remembered choice when switched on", async () => {
        const first = await spend();
        await mockFinanceService.sortSharedHalf({
            expense_id: first.id,
            member_id: me,
            category_id: treats,
        });
        await openForm(first.id);
        const toggle = await alwaysSwitch();
        expect(toggle).not.toBeChecked();
        fireEvent.click(toggle);
        save();
        await waitFor(async () =>
            expect(await rules()).toMatchObject([{ category_id: treats }]),
        );
    });

    it("is on for a remembered choice, and clears it when off", async () => {
        const first = await spend();
        await remember();
        await openForm(first.id);
        const toggle = await alwaysSwitch();
        await waitFor(() => expect(toggle).toBeChecked());
        fireEvent.click(toggle);
        expect(
            screen.getByText("Saving stops remembering it."),
        ).toBeInTheDocument();
        save();
        await waitFor(async () => expect(await rules()).toEqual([]));
        expect((await saved(first.id)).partner_category_id).toBe(treats);
    });

    it("leaves the choice alone when an old spend filed elsewhere is saved", async () => {
        const first = await spend();
        await mockFinanceService.sortSharedHalf({
            expense_id: first.id,
            member_id: me,
            category_id: buffer,
        });
        await remember();
        const onClose = await openForm(first.id);
        expect(await alwaysSwitch()).not.toBeChecked();
        save();
        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(await rules()).toHaveLength(1);
    });

    it("is never shown to the payer, whose field is locked", async () => {
        const first = await spend({ payer_id: me, category_id: treats });
        await mockFinanceService.sortSharedHalf({
            expense_id: first.id,
            member_id: partner,
            category_id: hobbies,
        });
        await openForm(first.id);
        expect(
            await screen.findByText(
                "Sam chose this, so only they can change it.",
            ),
        ).toBeInTheDocument();
        expect(screen.getByLabelText(/Partner's Category/)).toBeDisabled();
        expect(screen.queryByRole("switch")).not.toBeInTheDocument();
    });

    it("has no switch for a category I have", async () => {
        const first = await spend({ category_id: buffer });
        await openForm(first.id);
        expect(await screen.findByLabelText("My Category")).toBeInTheDocument();
        expect(screen.queryByRole("switch")).not.toBeInTheDocument();
    });
});
