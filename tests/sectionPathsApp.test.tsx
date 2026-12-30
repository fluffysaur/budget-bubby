/**
 * Old Spend, Accounts and Plan links in the running app: where they land,
 * and what switching pages keeps.
 */

import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { closeSheet, openFilters } from "./helpers/sheet";
import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from "@testing-library/react";
import { useLocation } from "react-router-dom";
import * as onboarding from "../src/lib/onboarding";
import { mockFinanceService } from "../src/services/mockFinanceService";
import { queryClient } from "../src/lib/queryClient";
import { App } from "../src/App";

vi.mock("../src/components/pwa/OfflineBanner", () => ({
    OfflineBanner: () => {
        const { pathname, search } = useLocation();
        return <output data-testid="url">{pathname + search}</output>;
    },
}));

const url = () => screen.getByTestId("url").textContent;
const tab = (name: string) =>
    within(screen.getByRole("main")).findByRole("tab", { name });

beforeAll(async () => {
    await Promise.all([
        import("../src/pages/SpendPage"),
        import("../src/pages/AccountsPage"),
        import("../src/pages/PlanPage"),
    ]);
}, 60_000);

beforeEach(() => {
    localStorage.clear();
    queryClient.clear();
    mockFinanceService.resetData();
    localStorage.setItem(
        "bb_onboarding_v1",
        JSON.stringify({ seen: true, hatched: true }),
    );
});

describe("section paths in the app", () => {
    it.each([
        ["/accounts?tab=credit_cards", "/accounts/cards", "Credit Cards"],
        ["/budget", "/spend/budget", "Budget"],
        ["/plan?tab=bonus", "/plan/bonus", "Bonus"],
        ["/spend/nope", "/spend", "Expenses"],
    ])("%s opens %s", async (from, to, name) => {
        render(<App initialEntries={[from]} />);
        expect(await tab(name)).toHaveAttribute("aria-selected", "true");
        expect(url()).toBe(to);
    });

    it("opens a prefilled Add Expense from an old capture link", async () => {
        render(
            <App
                initialEntries={["/expenses?action=new&amount=12.50&merchant=Grab"]}
            />,
        );
        expect(await screen.findByDisplayValue("Grab")).toBeInTheDocument();
        await waitFor(() => expect(url()).toBe("/spend/expenses"));
    });

    it("keeps the Expenses search and scroll when switching tabs", async () => {
        render(<App initialEntries={["/spend"]} />);
        const main = screen.getByRole("main");
        await within(main).findByRole("button", { name: "Filter" });
        openFilters();
        fireEvent.change(screen.getByPlaceholderText(/Search merchant/i), {
            target: { value: "coffee" },
        });
        expect(
            await within(main).findByRole("button", { name: "Filter, 1 on" }),
        ).toBeInTheDocument();
        await closeSheet("Filter");
        // The first load sets scroll again on the next frame; let that pass first
        await act(() => new Promise((done) => requestAnimationFrame(done)));
        main.scrollTop = 120;

        fireEvent.click(await tab("Budget"));
        await waitFor(() => expect(url()).toBe("/spend/budget"));
        fireEvent.click(await tab("Expenses"));
        await waitFor(() => expect(url()).toBe("/spend/expenses"));

        expect(
            within(main).getByRole("button", {
                name: 'Remove filter "coffee"',
            }),
        ).toBeInTheDocument();
        expect(main.scrollTop).toBe(120);
    });

    it("puts the open Plan tab in the URL", async () => {
        render(<App initialEntries={["/plan"]} />);
        await act(async () => {
            fireEvent.click(await tab("Recurring"));
        });
        expect(url()).toBe("/plan/recurring");
        expect(await tab("Recurring")).toHaveAttribute("aria-selected", "true");
    });

    it.each([
        ["/spend/budget", "budget"],
        ["/budget", "budget"],
        ["/plan/piggy", "plan"],
        ["/plan", "plan"],
    ])("%s completes the %s starter quest", async (path, quest) => {
        const done = vi.spyOn(onboarding, "completeOnboardingTask");
        render(<App initialEntries={[path]} />);
        await waitFor(() =>
            expect(done).toHaveBeenCalledWith(quest, expect.anything()),
        );
        done.mockRestore();
    });
});
