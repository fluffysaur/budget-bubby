/**
 * Home declutter:
 * - The Settle sheet on Expenses offers Settle Up with a confirmation
 * - Header Bubby (where the streak chip was) opens the sheet on tap, no counts
 */

import {
    render,
    screen,
    fireEvent,
    waitFor,
    act,
    within,
} from "@testing-library/react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { openSheet } from "./helpers/sheet";
import { BubbyAvatarButton } from "../src/components/bubby/BubbyAvatarButton";
import { onAppEvent } from "../src/lib/appEvents";
import { readBubbyStore } from "../src/lib/bubby/storage";
import { ExpensesPage } from "../src/pages/ExpensesPage";
import { HouseholdProvider } from "../src/context/HouseholdContext";
import { AuthProvider } from "../src/context/AuthContext";
import { financeService } from "../src/services/financeService";
import { mockMembers } from "../src/data/mockSeedData";
import { toSgtDateString } from "../src/lib/bubby/dates";
import type { HouseholdOverview } from "../src/types/finance";

vi.mock("../src/lib/soundEffects", () => ({
    playBudgetWarningSound: vi.fn(),
    playBudgetExceededSound: vi.fn(),
    playChaChingSound: vi.fn(),
    initAudioUnlock: vi.fn(),
}));

/** Settle sheet, then Settle Up, which asks before settling. */
async function openSettleUp() {
    const sheet = await openSheet(/^Settle, money owed$/, "Settle");
    fireEvent.click(within(sheet).getByRole("button", { name: "Settle Up" }));
}

const confirmSettle = () =>
    within(screen.getByRole("dialog", { name: "Settle Up" })).getByRole(
        "button",
        { name: "Settle" },
    );

describe("Expenses Settle Up", () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        localStorage.clear();
    });

    async function renderExpensesWithBalance(netBalance: number) {
        const real = await financeService.getHouseholdOverview();
        const overview: HouseholdOverview = {
            ...real,
            settlementSummary: {
                netBalance,
                debtorId: netBalance > 0 ? (real.members[1]?.id ?? null) : null,
                creditorId:
                    netBalance > 0 ? (real.members[0]?.id ?? null) : null,
                settlementText:
                    netBalance > 0 ? "Sam owes Alex" : "All settled up",
                member1OwesMember2: 0,
                member2OwesMember1: netBalance,
            },
        };
        vi.spyOn(financeService, "getHouseholdOverview").mockResolvedValue(
            overview,
        );
        const queryClient = new QueryClient({
            defaultOptions: { queries: { retry: false } },
        });
        render(
            <QueryClientProvider client={queryClient}>
                <HouseholdProvider>
                    <ExpensesPage />
                </HouseholdProvider>
            </QueryClientProvider>,
        );
        return overview;
    }

    it("confirms before settling and calls settleSharedExpenses", async () => {
        const overview = await renderExpensesWithBalance(120);
        const settleSpy = vi
            .spyOn(financeService, "settleSharedExpenses")
            .mockResolvedValue();

        await openSettleUp();

        expect(
            await screen.findByText(/Mark shared expenses settled/),
        ).toBeInTheDocument();
        expect(settleSpy).not.toHaveBeenCalled();

        await act(async () => {
            fireEvent.click(confirmSettle());
        });

        await waitFor(() => {
            expect(settleSpy).toHaveBeenCalledWith(
                overview.members[0].id,
                overview.members[1].id,
            );
        });
    });

    it("passes explicit unsettled shared expenseIds when settling up (M11)", async () => {
        const real = await financeService.getHouseholdOverview();
        const explicitIds = ["exp-shared-1", "exp-shared-2"];
        const overview: HouseholdOverview = {
            ...real,
            settlementSummary: {
                netBalance: 85,
                debtorId: real.members[1]?.id ?? null,
                creditorId: real.members[0]?.id ?? null,
                settlementText: "Sam owes Alex S$85.00",
                member1OwesMember2: 0,
                member2OwesMember1: 85,
                expenseIds: explicitIds,
            },
        };
        vi.spyOn(financeService, "getHouseholdOverview").mockResolvedValue(
            overview,
        );
        const settleSpy = vi
            .spyOn(financeService, "settleSharedExpenses")
            .mockResolvedValue();
        const queryClient = new QueryClient({
            defaultOptions: { queries: { retry: false } },
        });
        render(
            <QueryClientProvider client={queryClient}>
                <HouseholdProvider>
                    <ExpensesPage />
                </HouseholdProvider>
            </QueryClientProvider>,
        );

        await openSettleUp();

        await act(async () => {
            fireEvent.click(confirmSettle());
        });

        await waitFor(() => {
            expect(settleSpy).toHaveBeenCalledWith(
                overview.members[0].id,
                overview.members[1].id,
                explicitIds,
                undefined, // ids match no loaded expense, so no history record
            );
        });
    });

    it("records the settle-up direction and amount for the expenses being settled", async () => {
        const real = await financeService.getHouseholdOverview();
        const [m1, m2] = real.members;
        const all = await financeService.getExpenses();
        const unsettled = all.filter(
            (e) =>
                e.is_shared &&
                !e.settled &&
                (e.payer_id === m1.id || e.payer_id === m2.id),
        );
        expect(unsettled.length).toBeGreaterThan(0);
        const ids = unsettled.map((e) => e.id);
        const overview: HouseholdOverview = {
            ...real,
            settlementSummary: {
                ...real.settlementSummary,
                netBalance: 10,
                debtorId: m2.id,
                creditorId: m1.id,
                expenseIds: ids,
            },
        };
        vi.spyOn(financeService, "getHouseholdOverview").mockResolvedValue(
            overview,
        );
        const settleSpy = vi
            .spyOn(financeService, "settleSharedExpenses")
            .mockResolvedValue();
        const queryClient = new QueryClient({
            defaultOptions: { queries: { retry: false } },
        });
        render(
            <QueryClientProvider client={queryClient}>
                <HouseholdProvider>
                    <ExpensesPage />
                </HouseholdProvider>
            </QueryClientProvider>,
        );

        await openSettleUp();
        await act(async () => {
            fireEvent.click(confirmSettle());
        });

        await waitFor(() => {
            expect(settleSpy).toHaveBeenCalledWith(
                m1.id,
                m2.id,
                ids,
                expect.objectContaining({ amount: expect.any(Number) }),
            );
        });
        const record = settleSpy.mock.calls[0][3]!;
        expect(record.amount).toBeGreaterThan(0);
        expect([record.payerId, record.payeeId].sort()).toEqual(
            [m1.id, m2.id].sort(),
        );
    });

    it("hides Settle Up when nothing is owed", async () => {
        await renderExpensesWithBalance(0);
        const sheet = await openSheet(/^Settle/, "Settle");
        expect(sheet).toHaveTextContent("All settled");
        expect(
            screen.queryByRole("button", { name: /settle up/i }),
        ).not.toBeInTheDocument();
    });
});

describe("Header Bubby", () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        localStorage.clear();
        localStorage.setItem(
            "bb_onboarding_v1",
            JSON.stringify({ seen: true, hatched: true }),
        );
        vi.spyOn(financeService, "getExpenses").mockResolvedValue([]);
        vi.spyOn(financeService, "getAllAccountSnapshots").mockResolvedValue(
            [],
        );
    });

    it("shows no counts or fed dots, and opens the sheet on tap without petting", async () => {
        const sam = mockMembers.find((m) => m.display_name === "Sam")!;
        const today = toSgtDateString();
        vi.spyOn(financeService, "getDailyCheckins").mockResolvedValue([
            {
                id: "r-0",
                household_id: "hh-01",
                member_id: sam.id,
                checkin_date: today,
                type: "expense" as const,
            },
        ]);

        await act(async () => {
            render(
                <AuthProvider
                    initialAuthenticated
                    initialMemberEmail="sam@example.com"
                >
                    <HouseholdProvider defaultPerspective="household">
                        <BubbyAvatarButton />
                    </HouseholdProvider>
                </AuthProvider>,
            );
        });

        const button = await screen.findByRole("button", { name: /^Bubby/ });
        expect(
            screen.queryByRole("img", { name: "Sam, fed Bubby today" }),
        ).not.toBeInTheDocument();
        expect(button.textContent ?? "").not.toMatch(/\d/);
        expect(screen.queryByTestId("bubby-pair")).not.toBeInTheDocument();

        const opened = vi.fn();
        const off = onAppEvent("bubby:open-sheet", opened);
        fireEvent.click(button);
        off();
        expect(opened).toHaveBeenCalledTimes(1);
        expect(readBubbyStore().petDays?.[sam.id]).toBeUndefined();
    });
});
