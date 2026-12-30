/**
 * PiggyBankPage: the piggy, its shelf and Drop Coin lead the page; coin
 * history and trophies sit in sheets.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import {
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PiggyBankPage } from "../src/pages/PiggyBankPage";
import { AuthProvider } from "../src/context/AuthContext";
import { HouseholdProvider } from "../src/context/HouseholdContext";
import { financeService } from "../src/services/financeService";
import type { PiggyBank, PiggyCoin } from "../src/types/finance";
import { closeSheet, openSheet } from "./helpers/sheet";

const piggy = (id: string, extra: Partial<PiggyBank> = {}): PiggyBank => ({
    id,
    household_id: "hh-1",
    owner_id: null,
    name: `Piggy ${id}`,
    target_amount: 200,
    smashed_at: null,
    smashed_by: null,
    created_at: "2026-01-01T00:00:00Z",
    ...extra,
});

const coin = (id: string, piggyId: string, amount: number): PiggyCoin => ({
    id,
    household_id: "hh-1",
    piggy_id: piggyId,
    member_id: null,
    amount,
    note: `Note ${id}`,
    created_at: "2026-02-01T00:00:00Z",
});

const ramen = piggy("ramen");
const matcha = piggy("matcha");
const staycay = piggy("staycay", { smashed_at: "2026-03-01T00:00:00Z" });
const coins = [
    coin("c1", "ramen", 50),
    coin("c2", "matcha", 20),
    coin("c3", "staycay", 300),
];

function mockPiggies(piggies: PiggyBank[], list: PiggyCoin[] = coins) {
    return vi
        .spyOn(financeService, "getPiggyBanks")
        .mockResolvedValue({ piggies, coins: list, tableUnavailable: false });
}

function renderPage() {
    const client = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    return render(
        <QueryClientProvider client={client}>
            <MemoryRouter>
                <AuthProvider
                    initialAuthenticated={true}
                    initialMemberEmail="alex@example.com"
                >
                    <HouseholdProvider defaultPerspective="household">
                        <PiggyBankPage embedded />
                    </HouseholdProvider>
                </AuthProvider>
            </MemoryRouter>
        </QueryClientProvider>,
    );
}

describe("PiggyBankPage", () => {
    beforeEach(() => {
        localStorage.clear();
        vi.restoreAllMocks();
    });

    it("leads with the selected piggy and Drop Coin, keeping detail off the page", async () => {
        mockPiggies([ramen, matcha, staycay]);
        renderPage();

        const card = await screen.findByTestId("piggy-card-ramen");
        expect(card).toHaveTextContent("Piggy ramen");
        expect(card).toHaveTextContent("S$50");
        expect(
            within(card).getByRole("button", {
                name: "Drop Coin into Piggy ramen",
            }),
        ).toHaveTextContent("Drop Coin");
        expect(screen.queryByText("Note c1")).not.toBeInTheDocument();
        expect(screen.queryByTestId("trophy-card-staycay")).toBeNull();
        expect(screen.getByTestId("piggy-shelf-new")).toBeInTheDocument();
    });

    it("shows the selected piggy's coins in a sheet and follows a delete", async () => {
        const spy = mockPiggies([ramen, matcha]);
        const remove = vi
            .spyOn(financeService, "deletePiggyCoin")
            .mockImplementation(async () => {
                spy.mockResolvedValue({
                    piggies: [ramen, matcha],
                    coins: [],
                    tableUnavailable: false,
                });
            });
        renderPage();

        fireEvent.click(await screen.findByRole("tab", { name: "Piggy matcha" }));
        const sheet = await openSheet(/^Coin History/, "Coin History");
        expect(within(sheet).getByText("Note c2")).toBeInTheDocument();
        expect(within(sheet).queryByText("Note c1")).not.toBeInTheDocument();

        fireEvent.click(
            within(sheet).getByRole("button", { name: "Delete coin entry" }),
        );
        fireEvent.click(screen.getByRole("button", { name: "Delete" }));

        await waitFor(() => expect(remove).toHaveBeenCalledWith("c2"));
        expect(
            await within(sheet).findByText("No coins dropped yet."),
        ).toBeInTheDocument();
    });

    it("keeps trophies, their history and delete in a sheet", async () => {
        mockPiggies([ramen, staycay]);
        renderPage();

        const sheet = await openSheet(/^Trophies/, "Trophies");
        const trophy = within(sheet).getByTestId("trophy-card-staycay");
        expect(trophy).toHaveTextContent("S$300");

        fireEvent.click(
            within(trophy).getByRole("button", {
                name: "View history for Piggy staycay",
            }),
        );
        const history = await screen.findByRole("dialog", {
            name: "Coin History",
        });
        expect(within(history).getByText("Note c3")).toBeInTheDocument();
        expect(
            within(history).queryByRole("button", {
                name: "Delete coin entry",
            }),
        ).not.toBeInTheDocument();
        await closeSheet("Coin History");

        fireEvent.click(
            within(sheet).getByRole("button", { name: "Delete Piggy staycay" }),
        );
        expect(
            await screen.findByText(/and its coin history\?/),
        ).toBeInTheDocument();
    });

    it("keeps trophies reachable with no active piggy", async () => {
        mockPiggies([staycay]);
        renderPage();

        expect(
            await screen.findByText("No Active Piggies"),
        ).toBeInTheDocument();
        const sheet = await openSheet(/^Trophies/, "Trophies");
        expect(
            within(sheet).getByTestId("trophy-card-staycay"),
        ).toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: /^Coin History/ }),
        ).not.toBeInTheDocument();
    });

    it("prompts for a first piggy when there are none", async () => {
        mockPiggies([], []);
        renderPage();

        expect(await screen.findByText("No Piggies")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "New Piggy" }));
        expect(await screen.findByRole("dialog")).toBeInTheDocument();
    });
});
