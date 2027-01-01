import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { fullText } from "./helpers/fullText";
import { closeSheet, openSheet } from "./helpers/sheet";
import {
    render,
    screen,
    fireEvent,
    waitFor,
    within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CreditCardTrackerSection } from "../src/components/accounts/CreditCardTrackerSection";
import { NotificationHost } from "../src/components/notifications/NotificationHost";
import { NotificationRow } from "../src/components/notifications/NotificationRow";
import { HouseholdProvider } from "../src/context/HouseholdContext";
import { useNotifications } from "../src/hooks/useNotifications";
import { openNotification } from "../src/lib/openNotification";
import { financeService } from "../src/services/financeService";
import { mockFinanceService } from "../src/services/mockFinanceService";
import type { HouseholdMember } from "../src/types/finance";

const testMembers: HouseholdMember[] = [
    {
        id: "mem-00000000-0011",
        household_id: "hh-00000000-0001",
        display_name: "Alex",
        role: "owner",
    },
];

/** Every notification, with the sheets they open. */
function NotificationsHarness() {
    const { notifications } = useNotifications();
    return (
        <>
            {notifications.map((n) => (
                <NotificationRow
                    key={n.id}
                    notification={n}
                    onAct={({ action }) => openNotification(action)}
                />
            ))}
            <NotificationHost onOpenPath={() => {}} />
        </>
    );
}

describe("Credit Card Active Cycle & Bidirectional Sync", () => {
    beforeEach(() => {
        mockFinanceService.resetData();
        vi.useFakeTimers({ toFake: ["Date"] });
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it("aligns each card to its latest closed billing cycle in Active Cycle mode and toggles to month history", async () => {
        vi.setSystemTime(new Date("2026-10-15T04:00:00.000Z"));
        const queryClient = new QueryClient({
            defaultOptions: { queries: { retry: false } },
        });

        render(
            <QueryClientProvider client={queryClient}>
                <CreditCardTrackerSection
                    members={testMembers}
                    perspective="household"
                />
            </QueryClientProvider>,
        );

        await waitFor(() => {
            expect(screen.getByText("DBS Altitude Visa")).toBeInTheDocument();
        });

        // On 2026-10-15: DBS (billing_day 15) closed 2026-10; UOB (20) & OCBC (28) are on 2026-09
        const expectCycles = async (expected: Record<string, RegExp>) => {
            for (const [name, label] of Object.entries(expected)) {
                const sheet = await openSheet(new RegExp(`^${name}`), name);
                expect(
                    within(sheet).getByText(fullText(label)),
                ).toBeInTheDocument();
                await closeSheet(name);
            }
        };
        const current = {
            "DBS Altitude Visa": /^Statement Oct 2026$/,
            "UOB One Card": /^Pending Sept? 2026$/,
            "OCBC 365 Dining & Groceries": /^Pending Sept? 2026$/,
        };
        expect(
            screen.getByTestId("credit-card-period-label"),
        ).toHaveTextContent("Current");
        await expectCycles(current);

        // Step < into October 2026 month history -> all 3 show October statements
        fireEvent.click(screen.getByRole("button", { name: "Previous Month" }));
        expect(
            screen.getByTestId("credit-card-period-label"),
        ).toHaveTextContent("October 2026");
        await expectCycles({
            "DBS Altitude Visa": /^Statement Oct 2026$/,
            "UOB One Card": /^Statement Oct 2026$/,
            "OCBC 365 Dining & Groceries": /^Statement Oct 2026$/,
        });

        // Step > back to Current
        fireEvent.click(screen.getByRole("button", { name: "Next Month" }));
        expect(
            screen.getByTestId("credit-card-period-label"),
        ).toHaveTextContent("Current");
        await expectCycles(current);
    });

    it("syncs paid and unpaid status bidirectionally between Credit Cards tab and notifications across different billing days", async () => {
        vi.setSystemTime(new Date("2026-11-12T04:00:00.000Z"));

        // Clear seed cards/statements by marking or adding fresh cards with distinct billing_days
        const existingCards = await financeService.getCreditCards();
        for (const c of existingCards) {
            await financeService.deleteCreditCard(c.id);
        }

        const cardEarly = await financeService.addCreditCard({
            owner_id: testMembers[0].id,
            name: "Early Cycle Card",
            bank: "DBS",
            billing_day: 10,
            due_day: 15,
        });
        const cardLate = await financeService.addCreditCard({
            owner_id: testMembers[0].id,
            name: "Late Cycle Card",
            bank: "OCBC",
            billing_day: 25,
            due_day: 10,
        });

        // Log unpaid statements for each card's latest closed cycle on 2026-11-12:
        // Early (billing_day 10) -> 2026-11; Late (billing_day 25) -> 2026-10
        await financeService.upsertCreditCardStatement({
            card_id: cardEarly.id,
            month: "2026-11",
            statement_amount: 150,
            due_date: "2026-11-15",
            is_paid: false,
        });
        await financeService.upsertCreditCardStatement({
            card_id: cardLate.id,
            month: "2026-10",
            statement_amount: 240,
            due_date: "2026-11-10",
            is_paid: false,
        });

        const queryClient = new QueryClient({
            defaultOptions: { queries: { retry: false } },
        });

        render(
            <QueryClientProvider client={queryClient}>
                <HouseholdProvider>
                    <NotificationsHarness />
                    <CreditCardTrackerSection
                        members={testMembers}
                        perspective="household"
                    />
                </HouseholdProvider>
            </QueryClientProvider>,
        );

        // Both cards appear in notifications & Credit Cards tab on their respective cycles
        await waitFor(() => {
            expect(
                screen.getByRole("button", { name: "Pay: Early Cycle Card" }),
            ).toBeInTheDocument();
            expect(
                screen.getByRole("button", { name: "Pay: Late Cycle Card" }),
            ).toBeInTheDocument();
        });
        for (const [name, label] of [
            ["Early Cycle Card", /^Statement Nov 2026$/],
            ["Late Cycle Card", /^Statement Oct 2026$/],
        ] as const) {
            const sheet = await openSheet(new RegExp(`^${name}`), name);
            expect(
                within(sheet).getByText(fullText(label)),
            ).toBeInTheDocument();
            await closeSheet(name);
        }

        // 1. Mark Late Cycle Card paid in Credit Cards tab -> disappears from notifications
        fireEvent.click(
            screen.getByRole("button", {
                name: /Mark Late Cycle Card statement as Paid/i,
            }),
        );
        fireEvent.click(await screen.findByRole("button", { name: "Confirm" }));

        await waitFor(() => {
            expect(
                screen.queryByRole("button", { name: "Pay: Late Cycle Card" }),
            ).not.toBeInTheDocument();
            expect(
                screen.getByRole("button", {
                    name: /Mark Late Cycle Card statement as Unpaid/i,
                }),
            ).toBeInTheDocument();
        });

        // 2. Mark Late Cycle Card unpaid in Credit Cards tab -> reappears in notifications
        fireEvent.click(
            screen.getByRole("button", {
                name: /Mark Late Cycle Card statement as Unpaid/i,
            }),
        );

        await waitFor(() => {
            expect(
                screen.getByRole("button", { name: "Pay: Late Cycle Card" }),
            ).toBeInTheDocument();
        });

        // 3. Mark both cards paid from notifications -> Credit Cards tab updates & no bill is left
        fireEvent.click(
            screen.getByRole("button", { name: "Pay: Early Cycle Card" }),
        );
        fireEvent.click(
            await screen.findByRole("button", { name: "Mark Paid" }),
        );

        await waitFor(
            () => {
                expect(
                    screen.getByRole("button", {
                        name: /Mark Early Cycle Card statement as Unpaid/i,
                    }),
                ).toBeInTheDocument();
            },
            { timeout: 5000 },
        );

        fireEvent.click(
            screen.getByRole("button", { name: "Pay: Late Cycle Card" }),
        );
        fireEvent.click(
            await screen.findByRole("button", { name: "Mark Paid" }),
        );

        await waitFor(
            () => {
                expect(
                    screen.getByRole("button", {
                        name: /Mark Late Cycle Card statement as Unpaid/i,
                    }),
                ).toBeInTheDocument();
                // Nothing left to pay: no bills remain
                expect(
                    screen.queryByRole("button", { name: /^Pay: / }),
                ).not.toBeInTheDocument();
            },
            { timeout: 5000 },
        );
    });
});
