/**
 * Miles tab (#466): one total, the top goal, slim pool rows, and the detail
 * behind sheets.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
    render,
    screen,
    fireEvent,
    waitFor,
    within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MilesTabSection } from "../src/components/accounts/miles/MilesTabSection";
import { HouseholdProvider } from "../src/context/HouseholdContext";
import { financeService } from "../src/services/financeService";
import { mockFinanceService } from "../src/services/mockFinanceService";
import { openSheet } from "./helpers/sheet";
import type { HouseholdMember } from "../src/types/finance";

const members: HouseholdMember[] = [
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

function renderTab() {
    const client = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    return render(
        <QueryClientProvider client={client}>
            <HouseholdProvider>
                <MilesTabSection members={members} perspective="household" />
            </HouseholdProvider>
        </QueryClientProvider>,
    );
}

describe("MilesTabSection", () => {
    beforeEach(() => {
        // jsdom has no scrollIntoView; the balance form calls it on a timer.
        window.HTMLElement.prototype.scrollIntoView = vi.fn();
        mockFinanceService.resetData();
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date("2026-11-30T04:00:00.000Z"));
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it("leads with the best airline's total, not a sum of airlines", async () => {
        renderTab();

        const figure = await screen.findByTestId("miles-hero-figure");
        expect(figure).toHaveTextContent("117,500");
        expect(screen.getByTestId("miles-hero")).toHaveTextContent(
            "KrisFlyer miles",
        );
        expect(screen.queryByTestId("miles-airline-list")).toBeNull();
    });

    it("doesn't claim there are no pools when they failed to load", async () => {
        vi.spyOn(financeService, "getMilesPools").mockRejectedValue(
            new Error("offline"),
        );
        renderTab();

        expect(
            await screen.findByText("offline", {}, { timeout: 5000 }),
        ).toBeInTheDocument();
        expect(screen.queryByText("No Pools")).toBeNull();
    });

    it("opens the airline list, then an airline, in sheets", async () => {
        renderTab();

        const list = await openSheet(/^All airlines/, "All Airlines");
        fireEvent.click(
            within(list).getByRole("button", {
                name: /^KrisFlyer, 117,500 miles/,
            }),
        );

        const sheet = await screen.findByRole("dialog", { name: "KrisFlyer" });
        expect(sheet).toHaveTextContent("Miles Pools");
    });

    it("shows the top goal and keeps the others in a sheet", async () => {
        renderTab();

        const card = await screen.findByRole("button", { name: /^Goals, / });
        const goals = await financeService.getMilesGoals();
        const [top, ...rest] = goals.goals;
        expect(card).toHaveTextContent(top.name);
        for (const goal of rest) {
            expect(screen.queryByText(goal.name)).not.toBeInTheDocument();
        }

        fireEvent.click(card);
        const sheet = await screen.findByRole("dialog", { name: "Goals" });
        for (const goal of goals.goals) {
            expect(
                within(sheet).getByRole("button", {
                    name: `Edit ${goal.name}`,
                }),
            ).toBeInTheDocument();
        }
        expect(
            within(sheet).getByRole("button", { name: "Add Goal" }),
        ).toBeInTheDocument();
    });

    it("opens a pool's sheet with its actions, which follows a save", async () => {
        renderTab();

        const sheet = await openSheet(/^Citi Miles/, "Citi Miles");
        for (const name of [
            "Update Balance",
            "Transfer",
            "Edit Citi Miles",
            "Delete Citi Miles",
        ]) {
            expect(
                within(sheet).getByRole("button", { name }),
            ).toBeInTheDocument();
        }

        fireEvent.click(
            within(sheet).getByRole("button", { name: "Update Balance" }),
        );
        fireEvent.change(await screen.findByLabelText("Citi Miles balance"), {
            target: { value: "15000" },
        });
        fireEvent.click(screen.getByRole("button", { name: "Save Balances" }));

        await waitFor(() => {
            expect(
                screen.getByRole("dialog", { name: "Citi Miles" }),
            ).toHaveTextContent("15,000");
        });
    });

    it("closes a pool's sheet when the pool is deleted", async () => {
        renderTab();

        const sheet = await openSheet(/^Citi Miles/, "Citi Miles");
        fireEvent.click(
            within(sheet).getByRole("button", { name: "Delete Citi Miles" }),
        );
        const confirm = await screen.findByRole("dialog", {
            name: "Delete Pool",
        });
        fireEvent.click(
            within(confirm).getByRole("button", { name: /Confirm|Delete/ }),
        );

        await waitFor(() => {
            expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        });
        expect(
            screen.queryByRole("button", { name: /^Citi Miles/ }),
        ).not.toBeInTheDocument();
    });

    it("shows a loading state rather than the empty one", () => {
        renderTab();

        expect(screen.getByTestId("miles-loading")).toBeInTheDocument();
        expect(screen.queryByText("No Pools")).not.toBeInTheDocument();
    });

    it("shows the empty state without pools", async () => {
        vi.spyOn(financeService, "getMilesPools").mockResolvedValue({
            pools: [],
            available: true,
        });
        renderTab();

        expect(await screen.findByText("No Pools")).toBeInTheDocument();
    });
});
