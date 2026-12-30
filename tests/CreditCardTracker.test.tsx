/**
 * Credit Card Tracker: Statements, Due Dates & Card Management
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
    render,
    screen,
    fireEvent,
    waitFor,
    within,
} from "@testing-library/react";
import { getSelectTrigger, selectOption } from "./helpers/select";
import { closeSheet, openSheet } from "./helpers/sheet";
import {
    CreditCardTrackerSection,
    getRelativeDueLabel,
} from "../src/components/accounts/CreditCardTrackerSection";
import { AddEditCreditCardModal } from "../src/components/accounts/AddEditCreditCardModal";
import { financeService } from "../src/services/financeService";
import { mockFinanceService } from "../src/services/mockFinanceService";
import { formatSGD } from "../src/lib/currency";
import { feedback } from "../src/lib/delight/feedback";
import type { HouseholdMember } from "../src/types/finance";

const testMembers: HouseholdMember[] = [
    {
        id: "mem-00000000-0011",
        household_id: "hh-00000000-0001",
        display_name: "Alex",
        role: "owner",
    },
    {
        id: "mem-00000000-0012",
        household_id: "hh-00000000-0001",
        display_name: "Sam",
        role: "member",
    },
];

describe("Credit Card Statements & Due Date Tracker", () => {
    beforeEach(() => {
        mockFinanceService.resetData();
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe("getRelativeDueLabel Helper", () => {
        it("returns Paid label when statement is paid", () => {
            const result = getRelativeDueLabel(
                "2026-11-05",
                true,
                "2026-10-25T10:00:00.000Z",
            );
            expect(result.label).toContain("Paid on");
            expect(result.isOverdue).toBe(false);
        });

        it("returns In X days when due date is in the future", () => {
            // Future date relative to today
            const futureDate = "2099-12-31";
            const result = getRelativeDueLabel(futureDate, false);
            expect(result.label).toMatch(/In \d+ days/i);
            expect(result.isOverdue).toBe(false);
        });

        it("returns Overdue X days when due date is in the past", () => {
            const pastDate = "2020-01-01";
            const result = getRelativeDueLabel(pastDate, false);
            expect(result.label).toMatch(/Overdue \d+ days/i);
            expect(result.isOverdue).toBe(true);
        });
    });

    describe("CreditCardTrackerSection Component", () => {
        // Mock seed statements live in 2026-10; pin the clock so the tracker
        // (which defaults to the current month) opens on that month.
        beforeEach(() => {
            vi.useFakeTimers({ toFake: ["Date"] });
            vi.setSystemTime(new Date("2026-10-15T04:00:00.000Z"));
        });

        afterEach(() => {
            vi.useRealTimers();
        });

        it("shows no unpaid total when statements failed to load", async () => {
            vi.spyOn(
                financeService,
                "getCreditCardStatements",
            ).mockRejectedValue(new Error("offline"));
            render(
                <CreditCardTrackerSection
                    members={testMembers}
                    perspective="household"
                />,
            );

            // After the query's one retry
            expect(
                await screen.findByText("offline", {}, { timeout: 5000 }),
            ).toBeInTheDocument();
            expect(await screen.findByTestId("credit-card-list")).toBeVisible();
            expect(screen.queryByTestId("credit-card-hero")).toBeNull();
        });

        it("renders configured cards and monthly summary statistics for 2026-10", async () => {
            render(
                <CreditCardTrackerSection
                    members={testMembers}
                    perspective="household"
                />,
            );

            // Wait for cards to load
            await waitFor(() => {
                expect(
                    screen.getByText("DBS Altitude Visa"),
                ).toBeInTheDocument();
                expect(screen.getByText("UOB One Card")).toBeInTheDocument();
                expect(
                    screen.getByText("OCBC 365 Dining & Groceries"),
                ).toBeInTheDocument();
            });

            // Switch to 2026-10 month history to inspect all October statements together
            fireEvent.click(
                screen.getByRole("button", { name: "Previous Month" }),
            );

            // Owner label flex defense
            const ownerLabels = screen.getAllByText("Alex");
            expect(ownerLabels.length).toBeGreaterThanOrEqual(1);
            ownerLabels.forEach((label) => {
                expect(label).toHaveClass(
                    "truncate",
                    "whitespace-nowrap",
                    "min-w-0",
                );
            });

            // In mock seed data for 2026-10:
            // DBS: 842.50 (unpaid)
            // UOB: 620.00 (paid)
            // OCBC: 350.20 (unpaid)
            // Total due = 842.50 + 620.00 + 350.20 = 1812.70
            // Total paid = 620.00
            // Total unpaid = 842.50 + 350.20 = 1192.70
            const hero = screen.getByTestId("credit-card-hero");
            expect(
                within(hero).getByTestId("credit-card-unpaid"),
            ).toHaveTextContent(formatSGD(1192.7));
            expect(hero).toHaveTextContent("Unpaid for Oct 2026");
            expect(hero).toHaveTextContent(`Billed ${formatSGD(1812.7)}`);
            expect(hero).toHaveTextContent(`Paid ${formatSGD(620.0)}`);
            expect(hero).toHaveTextContent("3 cards");

            // Card last 4 and bank details are in the card's sheet
            const sheet = await openSheet(
                /^DBS Altitude Visa/,
                "DBS Altitude Visa",
            );
            const last4Chip = within(sheet).getByText(/4128/);
            expect(last4Chip).toHaveClass("shrink-0", "whitespace-nowrap");
            expect(within(sheet).getByText("DBS")).toHaveClass(
                "truncate",
                "min-w-0",
            );
            await closeSheet("DBS Altitude Visa");
            const uob = await openSheet(/^UOB One Card/, "UOB One Card");
            expect(within(uob).getByText(/8832/)).toBeInTheDocument();
        });

        it("labels the unpaid figure", async () => {
            render(
                <CreditCardTrackerSection
                    members={testMembers}
                    perspective="household"
                />,
            );

            await screen.findByText("DBS Altitude Visa");
            expect(
                within(screen.getByTestId("credit-card-hero")).getByText(
                    "Unpaid",
                ),
            ).toBeInTheDocument();
        });

        it("keeps the pay button beside the card's open button", async () => {
            render(
                <CreditCardTrackerSection
                    members={testMembers}
                    perspective="household"
                />,
            );

            const pay = await screen.findByRole("button", {
                name: /Mark DBS Altitude Visa statement as Paid/i,
            });
            const open = screen.getByRole("button", {
                name: /^DBS Altitude Visa/,
            });
            expect(open).not.toContainElement(pay);
            expect(pay).toHaveClass("min-h-11");
            expect(pay).toHaveTextContent("Mark Paid");
        });

        it("updates the open sheet when a statement is logged from it", async () => {
            render(
                <CreditCardTrackerSection
                    members={testMembers}
                    perspective="household"
                />,
            );

            await screen.findByText("DBS Altitude Visa");
            const prev = screen.getByRole("button", { name: "Previous Month" });
            fireEvent.click(prev);
            fireEvent.click(prev);

            const sheet = await openSheet(
                /^DBS Altitude Visa/,
                "DBS Altitude Visa",
            );
            expect(sheet).toHaveTextContent("Pending Sep");
            fireEvent.click(
                within(sheet).getByRole("button", {
                    name: "Log statement for DBS Altitude Visa",
                }),
            );
            fireEvent.change(screen.getByLabelText(/Balance/i), {
                target: { value: "450.75" },
            });
            fireEvent.change(screen.getByLabelText("Notes"), {
                target: { value: "Dining" },
            });
            fireEvent.click(
                screen.getByRole("button", { name: "Save Statement" }),
            );

            await waitFor(() => {
                expect(
                    screen.getByRole("dialog", { name: "DBS Altitude Visa" }),
                ).toHaveTextContent(formatSGD(450.75));
            });
            expect(
                screen.getByRole("dialog", { name: "DBS Altitude Visa" }),
            ).toHaveTextContent("Dining");
        });

        it("closes the sheet when its card is deleted", async () => {
            render(
                <CreditCardTrackerSection
                    members={testMembers}
                    perspective="household"
                />,
            );

            const sheet = await openSheet(
                /^DBS Altitude Visa/,
                "DBS Altitude Visa",
            );
            fireEvent.click(
                within(sheet).getByRole("button", {
                    name: "Delete DBS Altitude Visa",
                }),
            );
            const confirm = await screen.findByRole("dialog", {
                name: "Delete DBS Altitude Visa?",
            });
            fireEvent.click(
                within(confirm).getByRole("button", { name: "Delete" }),
            );

            await waitFor(() => {
                expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
                expect(
                    screen.queryByText("DBS Altitude Visa"),
                ).not.toBeInTheDocument();
            });
        });

        it("marks a statement paid in full via the paid modal", async () => {
            render(
                <CreditCardTrackerSection
                    members={testMembers}
                    perspective="household"
                />,
            );

            await waitFor(() => {
                expect(
                    screen.getByText("DBS Altitude Visa"),
                ).toBeInTheDocument();
            });

            fireEvent.click(
                screen.getByRole("button", { name: "Previous Month" }),
            );

            // DBS Altitude Visa is initially unpaid: find Mark as Paid button
            const dbsMarkPaidBtn = screen.getByRole("button", {
                name: /Mark DBS Altitude Visa statement as Paid/i,
            });
            expect(dbsMarkPaidBtn).toBeInTheDocument();

            // Tap Mark as Paid, then confirm a full payment
            fireEvent.click(dbsMarkPaidBtn);
            fireEvent.click(
                await screen.findByRole("button", { name: "Confirm" }),
            );

            // Verify it toggles to Paid
            await waitFor(() => {
                const dbsUnpaidBtn = screen.getByRole("button", {
                    name: /Mark DBS Altitude Visa statement as Unpaid/i,
                });
                expect(dbsUnpaidBtn).toBeInTheDocument();
            });

            // Check updated Total Paid summary: 620.00 + 842.50 = 1462.50
            await waitFor(() => {
                expect(
                    screen.getByTestId("credit-card-hero"),
                ).toHaveTextContent(`Paid ${formatSGD(1462.5)}`);
            });
        });

        it("celebrates when a statement is marked paid, not when un-paid", async () => {
            const milestone = vi
                .spyOn(feedback, "milestone")
                .mockReturnValue("milestone");

            render(
                <CreditCardTrackerSection
                    members={testMembers}
                    perspective="household"
                />,
            );

            await waitFor(() => {
                expect(
                    screen.getByText("DBS Altitude Visa"),
                ).toBeInTheDocument();
            });

            fireEvent.click(
                screen.getByRole("button", {
                    name: /Mark DBS Altitude Visa statement as Paid/i,
                }),
            );
            fireEvent.click(
                await screen.findByRole("button", { name: "Confirm" }),
            );

            await waitFor(() => {
                expect(milestone).toHaveBeenCalledTimes(1);
            });
            expect(milestone).toHaveBeenCalledWith(
                "bill-paid",
                expect.objectContaining({
                    dedupeKey: expect.stringMatching(/^bill-paid:/),
                }),
            );

            fireEvent.click(
                await screen.findByRole("button", {
                    name: /Mark DBS Altitude Visa statement as Unpaid/i,
                }),
            );

            await waitFor(() => {
                expect(
                    screen.getByRole("button", {
                        name: /Mark DBS Altitude Visa statement as Paid/i,
                    }),
                ).toBeInTheDocument();
            });
            expect(milestone).toHaveBeenCalledTimes(1);
        });

        it("keeps the statement unpaid and shows the error when marking paid fails", async () => {
            vi.spyOn(
                financeService,
                "upsertCreditCardStatement",
            ).mockRejectedValueOnce(new Error("Network failure"));

            render(
                <CreditCardTrackerSection
                    members={testMembers}
                    perspective="household"
                />,
            );

            await waitFor(() => {
                expect(
                    screen.getByText("DBS Altitude Visa"),
                ).toBeInTheDocument();
            });

            const dbsMarkPaidBtn = screen.getByRole("button", {
                name: /Mark DBS Altitude Visa statement as Paid/i,
            });
            expect(dbsMarkPaidBtn).toBeInTheDocument();

            fireEvent.click(dbsMarkPaidBtn);
            fireEvent.click(
                await screen.findByRole("button", { name: "Confirm" }),
            );

            // The error shows in the modal, which stays open
            expect(
                await screen.findByText(/Network failure/i),
            ).toBeInTheDocument();

            // Cancel: the statement is still unpaid
            fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
            expect(
                await screen.findByRole("button", {
                    name: /Mark DBS Altitude Visa statement as Paid/i,
                }),
            ).toBeInTheDocument();
        });

        it("allows logging a new statement balance for a card without one in the month", async () => {
            // Change month to 2026-12 (which has no statements in mock seed)
            render(
                <CreditCardTrackerSection
                    members={testMembers}
                    perspective="household"
                />,
            );

            await waitFor(() => {
                expect(
                    screen.getByText("DBS Altitude Visa"),
                ).toBeInTheDocument();
            });

            // Step from Current -> October 2026 -> September 2026 (no seed statements)
            const prevMonthBtn = screen.getByRole("button", {
                name: "Previous Month",
            });
            fireEvent.click(prevMonthBtn);
            fireEvent.click(prevMonthBtn);

            await waitFor(() => {
                expect(screen.getByText(/September 2026/i)).toBeInTheDocument();
            });

            // Click "Log Statement" for DBS Altitude Visa
            await openSheet(/^DBS Altitude Visa/, "DBS Altitude Visa");
            const logStmtBtns = await waitFor(() => {
                const btns = screen.getAllByRole("button", {
                    name: /Log statement for/i,
                });
                expect(btns.length).toBeGreaterThan(0);
                return btns;
            });
            fireEvent.click(logStmtBtns[0]);

            // Fill in amount
            const amountInput = screen.getByLabelText(/Balance/i);
            fireEvent.change(amountInput, { target: { value: "450.75" } });

            // Save Statement
            const saveBtn = screen.getByRole("button", {
                name: "Save Statement",
            });
            fireEvent.click(saveBtn);

            await waitFor(() => {
                expect(
                    screen.getAllByText(formatSGD(450.75)).length,
                ).toBeGreaterThanOrEqual(1);
            });
        });

        it("renders proper English ordinals (1st, 22nd) instead of 1th/22th for billing and due days", async () => {
            await financeService.addCreditCard({
                owner_id: testMembers[0].id,
                name: "Citibank Rewards",
                bank: "Citi",
                last4: "1122",
                billing_day: 1,
                due_day: 22,
            });

            render(
                <CreditCardTrackerSection
                    members={testMembers}
                    perspective="household"
                />,
            );

            await waitFor(() => {
                expect(
                    screen.getByText("Citibank Rewards"),
                ).toBeInTheDocument();
            });

            await openSheet(/^Citibank Rewards/, "Citibank Rewards");
            expect(screen.getByText("1st")).toBeInTheDocument();
            expect(screen.getByText("22nd")).toBeInTheDocument();
            expect(screen.queryByText("1th")).not.toBeInTheDocument();
            expect(screen.queryByText("22th")).not.toBeInTheDocument();
        });

        it("sets default due date input using the real due day clamped to month length (not clamped to 28)", async () => {
            await financeService.addCreditCard({
                owner_id: testMembers[0].id,
                name: "End-of-Month Card",
                bank: "Standard Chartered",
                last4: "9900",
                billing_day: 31,
                due_day: 31,
            });

            render(
                <CreditCardTrackerSection
                    members={testMembers}
                    perspective="household"
                />,
            );

            await waitFor(() => {
                expect(
                    screen.getByText("End-of-Month Card"),
                ).toBeInTheDocument();
            });

            fireEvent.click(
                screen.getByRole("button", { name: "Previous Month" }),
            );

            await openSheet(/^End-of-Month Card/, "End-of-Month Card");
            const logStmtBtn = screen.getByRole("button", {
                name: /Log statement for End-of-Month Card/i,
            });
            fireEvent.click(logStmtBtn);

            const dueDateInput = screen.getByLabelText(
                /Due Date/i,
            ) as HTMLInputElement;
            // October statement -> November due date (30 days in Nov): 2026-11-30, NOT 2026-11-28
            expect(dueDateInput.value).toBe("2026-11-30");
        });

        it("defaults due date to current month when due_day > billing_day (Issue #80)", async () => {
            await financeService.addCreditCard({
                owner_id: testMembers[0].id,
                name: "Mid-Month Due Card",
                bank: "DBS",
                last4: "1234",
                billing_day: 5,
                due_day: 25,
            });

            render(
                <CreditCardTrackerSection
                    members={testMembers}
                    perspective="household"
                />,
            );

            await waitFor(() => {
                expect(
                    screen.getByText("Mid-Month Due Card"),
                ).toBeInTheDocument();
            });

            await openSheet(/^Mid-Month Due Card/, "Mid-Month Due Card");
            const logStmtBtn = screen.getByRole("button", {
                name: /Log statement for Mid-Month Due Card/i,
            });
            fireEvent.click(logStmtBtn);

            const dueDateInput = screen.getByLabelText(
                /Due Date/i,
            ) as HTMLInputElement;
            // October statement: billing day 5, due day 25 -> same month 2026-10-25
            expect(dueDateInput.value).toBe("2026-10-25");
        });

        it("shows older unpaid bills in Active view, includes them in totals, and lets them be marked paid there", async () => {
            // Pin clock to Dec 2026: all seed statements are in 2026-10, nothing logged for 2026-12.
            // DBS (842.50 unpaid) + OCBC (350.20 unpaid) = 1,192.70; UOB (620.00 paid).
            vi.setSystemTime(new Date("2026-12-30T04:00:00.000Z"));

            render(
                <CreditCardTrackerSection
                    members={testMembers}
                    perspective="household"
                />,
            );

            await waitFor(() => {
                expect(
                    screen.getByText("DBS Altitude Visa"),
                ).toBeInTheDocument();
            });

            expect(
                screen.getByTestId("credit-card-period-label"),
            ).toHaveTextContent("Current");

            // Both Due and Unpaid show S$1,192.70 (not S$0.00)
            expect(
                screen.getAllByText(formatSGD(1192.7)),
            ).toHaveLength(2);

            // Older unpaid bills are visible in Active view for DBS and OCBC, not UOB (already paid)
            expect(
                screen.getByTestId(
                    "credit-card-unpaid-cc-00000000-0001-2026-10",
                ),
            ).toBeInTheDocument();
            expect(
                screen.getByTestId(
                    "credit-card-unpaid-cc-00000000-0003-2026-10",
                ),
            ).toBeInTheDocument();
            expect(
                screen.queryByTestId(
                    "credit-card-unpaid-cc-00000000-0002-2026-10",
                ),
            ).not.toBeInTheDocument();

            // Mark DBS's older Oct 2026 bill paid right from Active view
            fireEvent.click(
                screen.getByRole("button", {
                    name: /Mark DBS Altitude Visa Oct 2026 statement as Paid/i,
                }),
            );
            fireEvent.click(
                await screen.findByRole("button", { name: "Confirm" }),
            );

            // DBS older unpaid row clears and Unpaid drops to OCBC's S$350.20
            await waitFor(() => {
                expect(
                    screen.queryByTestId(
                        "credit-card-unpaid-cc-00000000-0001-2026-10",
                    ),
                ).not.toBeInTheDocument();
            });
            expect(
                screen.getAllByText(formatSGD(350.2)).length,
            ).toBeGreaterThanOrEqual(2);
        });

        it("sums both older unpaid and latest unpaid statements on the same card in Active view", async () => {
            vi.setSystemTime(new Date("2026-12-30T04:00:00.000Z"));
            // Log an unpaid Dec 2026 statement on DBS alongside its unpaid Oct 2026 statement (842.50)
            await financeService.upsertCreditCardStatement({
                card_id: "cc-00000000-0001",
                month: "2026-12",
                statement_amount: 200,
                due_date: "2027-01-05",
                is_paid: false,
            });

            render(
                <CreditCardTrackerSection
                    members={testMembers}
                    perspective="mem-00000000-0011"
                    activeMemberId="mem-00000000-0011"
                />,
            );

            await waitFor(() => {
                expect(
                    screen.getByText("DBS Altitude Visa"),
                ).toBeInTheDocument();
            });

            // Alex owns DBS (842.50 Oct + 200.00 Dec) + OCBC (350.20 Oct) = 1,392.70
            expect(
                screen.getAllByText(formatSGD(1392.7)),
            ).toHaveLength(2);
            expect(
                screen.getByTestId(
                    "credit-card-unpaid-cc-00000000-0001-2026-10",
                ),
            ).toBeInTheDocument();
        });
    });

    describe("AddEditCreditCardModal Component", () => {
        it("creates a new credit card and saves to financeService", async () => {
            const onCardSaved = vi.fn();
            const onClose = vi.fn();

            render(
                <AddEditCreditCardModal
                    isOpen={true}
                    onClose={onClose}
                    members={testMembers}
                    onCardSaved={onCardSaved}
                />,
            );

            fireEvent.change(screen.getByLabelText(/Card Name \*/i), {
                target: { value: "HSBC Revolution" },
            });
            fireEvent.change(screen.getByLabelText(/Issuing Bank/i), {
                target: { value: "HSBC" },
            });
            fireEvent.change(screen.getByLabelText(/Last 4 Digits/i), {
                target: { value: "5566" },
            });
            fireEvent.change(screen.getByLabelText(/Credit Limit/i), {
                target: { value: "8000" },
            });
            await selectOption(/Cardholder/i, testMembers[0].display_name);

            fireEvent.click(screen.getByRole("button", { name: "Add Card" }));

            await waitFor(() => {
                expect(onCardSaved).toHaveBeenCalled();
                expect(onClose).toHaveBeenCalled();
            });

            const cards = await financeService.getCreditCards();
            const hsbc = cards.find((c) => c.name === "HSBC Revolution");
            expect(hsbc).toBeDefined();
            expect(hsbc?.last4).toBe("5566");
            expect(hsbc?.credit_limit).toBe(8000);
        });

        it("defaults the cardholder to the current member", async () => {
            render(
                <AddEditCreditCardModal
                    isOpen={true}
                    onClose={vi.fn()}
                    members={[
                        { ...testMembers[1], email: "alex@example.com" },
                        testMembers[0],
                    ]}
                />,
            );
            expect(getSelectTrigger(/Cardholder/i)).toHaveTextContent(
                testMembers[1].display_name,
            );
        });

        it("shows no cardholder and blocks saving when none is chosen", async () => {
            const createSpy = vi.spyOn(financeService, "addCreditCard");
            render(
                <AddEditCreditCardModal
                    isOpen={true}
                    onClose={vi.fn()}
                    members={testMembers}
                />,
            );

            expect(getSelectTrigger(/Cardholder/i)).toHaveTextContent(
                "Choose cardholder",
            );

            fireEvent.change(screen.getByLabelText(/Card Name \*/i), {
                target: { value: "HSBC Revolution" },
            });
            fireEvent.change(screen.getByLabelText(/Issuing Bank/i), {
                target: { value: "HSBC" },
            });
            fireEvent.click(screen.getByRole("button", { name: "Add Card" }));

            expect(
                await screen.findByText("Please select a cardholder."),
            ).toBeInTheDocument();
            expect(createSpy).not.toHaveBeenCalled();
        });

        it("offers Delete only when editing a card and hands the card to onDelete", async () => {
            const onDelete = vi.fn();
            const cards = await financeService.getCreditCards();
            const card = cards[0];

            const { rerender } = render(
                <AddEditCreditCardModal
                    isOpen={true}
                    onClose={vi.fn()}
                    members={testMembers}
                    onDelete={onDelete}
                />,
            );
            expect(
                screen.queryByRole("button", { name: "Delete" }),
            ).not.toBeInTheDocument();

            rerender(
                <AddEditCreditCardModal
                    isOpen={true}
                    onClose={vi.fn()}
                    card={card}
                    members={testMembers}
                    onDelete={onDelete}
                />,
            );
            fireEvent.click(screen.getByRole("button", { name: "Delete" }));
            expect(onDelete).toHaveBeenCalledWith(card);
        });

        it("allows clearing and retyping billing day and due day (Issue #79)", async () => {
            const onCardSaved = vi.fn();
            const onClose = vi.fn();

            render(
                <AddEditCreditCardModal
                    isOpen={true}
                    onClose={onClose}
                    members={testMembers}
                    onCardSaved={onCardSaved}
                />,
            );

            const billingDayInput = screen.getByLabelText(/Statement Day/i, {
                selector: "input",
            });
            const dueDayInput = screen.getByLabelText(/Payment Due Day/i, {
                selector: "input",
            });

            // Verify defaults
            expect(billingDayInput).toHaveValue("15");
            expect(dueDayInput).toHaveValue("5");

            // Clearing input sets it to empty without forcing it to 1
            fireEvent.change(billingDayInput, { target: { value: "" } });
            expect(billingDayInput).toHaveValue("");

            // Retype value
            fireEvent.change(billingDayInput, { target: { value: "25" } });
            expect(billingDayInput).toHaveValue("25");

            // Same for due day
            fireEvent.change(dueDayInput, { target: { value: "" } });
            expect(dueDayInput).toHaveValue("");

            fireEvent.change(dueDayInput, { target: { value: "18" } });
            expect(dueDayInput).toHaveValue("18");

            // Fill in required name and save
            fireEvent.change(screen.getByLabelText(/Card Name \*/i), {
                target: { value: "Custom Cycle Card" },
            });
            fireEvent.change(screen.getByLabelText(/Issuing Bank/i), {
                target: { value: "HSBC" },
            });
            await selectOption(/Cardholder/i, testMembers[0].display_name);

            fireEvent.click(screen.getByRole("button", { name: "Add Card" }));

            await waitFor(() => {
                expect(onCardSaved).toHaveBeenCalled();
                expect(onClose).toHaveBeenCalled();
            });

            const cards = await financeService.getCreditCards();
            const savedCard = cards.find((c) => c.name === "Custom Cycle Card");
            expect(savedCard).toBeDefined();
            expect(savedCard?.billing_day).toBe(25);
            expect(savedCard?.due_day).toBe(18);
        });

        it("validates that billing day and due day must not be empty or out-of-range on submit", async () => {
            render(
                <AddEditCreditCardModal
                    isOpen={true}
                    onClose={vi.fn()}
                    members={testMembers}
                />,
            );

            fireEvent.change(screen.getByLabelText(/Card Name \*/i), {
                target: { value: "Invalid Day Card" },
            });
            fireEvent.change(screen.getByLabelText(/Issuing Bank/i), {
                target: { value: "HSBC" },
            });

            // Clear billing day
            fireEvent.change(
                screen.getByLabelText(/Statement Day/i, { selector: "input" }),
                { target: { value: "" } },
            );

            fireEvent.click(screen.getByRole("button", { name: "Add Card" }));

            expect(
                await screen.findByText("Day must be 1-31"),
            ).toBeInTheDocument();
        });

        it("uses a free-text bank input that prefills when editing", async () => {
            const cards = await financeService.getCreditCards();
            const card = { ...cards[0], bank: "Bank of Somewhere" };

            const { rerender } = render(
                <AddEditCreditCardModal
                    isOpen={true}
                    onClose={vi.fn()}
                    members={testMembers}
                />,
            );
            const addBank = screen.getByLabelText(
                /Issuing Bank/i,
            ) as HTMLInputElement;
            expect(addBank.tagName).toBe("INPUT");
            expect(addBank).toHaveAttribute("placeholder", "e.g. DBS");
            expect(addBank.value).toBe("");

            rerender(
                <AddEditCreditCardModal
                    isOpen={true}
                    onClose={vi.fn()}
                    card={card}
                    members={testMembers}
                />,
            );
            expect(
                (screen.getByLabelText(/Issuing Bank/i) as HTMLInputElement)
                    .value,
            ).toBe("Bank of Somewhere");
        });
    });
});
