import {
    describe,
    it,
    expect,
    vi,
    beforeAll,
    beforeEach,
    afterEach,
} from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { App } from "../src/App";
import { mockFinanceService } from "../src/services/mockFinanceService";

/** Phone layout: only the max-width query matches. */
function mockViewport(isPhone: boolean) {
    vi.spyOn(window, "matchMedia").mockImplementation(
        (query: string) =>
            ({
                matches: query.includes("max-width: 767.98px") && isPhone,
                media: query,
                addEventListener: () => {},
                removeEventListener: () => {},
                addListener: () => {},
                removeListener: () => {},
                dispatchEvent: () => false,
                onchange: null,
            }) as MediaQueryList,
    );
}

const header = () => within(screen.getByRole("banner"));

describe("Inner page header on phones", () => {
    beforeAll(async () => {
        await Promise.all([
            import("../src/components/nav/SectionMenu"),
            import("../src/pages/AccountsPage"),
            import("../src/pages/SpendPage"),
            import("../src/pages/PlanPage"),
        ]);
    });

    beforeEach(() => {
        localStorage.clear();
        localStorage.setItem(
            "bb_onboarding_v1",
            JSON.stringify({ seen: true, hatched: true }),
        );
        mockFinanceService.resetData();
    });

    afterEach(() => {
        vi.restoreAllMocks();
        mockFinanceService.resetData();
    });

    it.each([
        ["/spend/expenses", "Expenses", "Spend"],
        ["/spend/budget", "Budget", "Spend"],
        ["/accounts/miles", "Miles", "Accounts"],
        ["/plan/goals", "Goals", "Plan"],
    ])("%s shows one slim row", async (path, name, section) => {
        mockViewport(true);
        render(<App initialEntries={[path]} />);

        await screen.findByRole("heading", { level: 1, name });
        expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
        expect(
            header().getByRole("button", { name: `Back to ${section}` }),
        ).toBeInTheDocument();
        expect(
            header().getByRole("button", {
                name: "Select Financial Perspective, now Combined",
            }),
        ).toBeInTheDocument();
        expect(header().queryByTestId("open-bubby-chat-btn")).toBeNull();
        expect(header().queryByTestId("header-bubby-slot")).toBeNull();
        // The bell stays mounted (reminders, push taps) but out of sight
        expect(
            header().getByTestId("notification-bell-btn").closest(".hidden"),
        ).not.toBeNull();
    });

    it("switches view from the avatar", async () => {
        mockViewport(true);
        render(<App initialEntries={["/accounts/miles"]} />);

        fireEvent.click(
            await screen.findByRole("button", {
                name: "Select Financial Perspective, now Combined",
            }),
        );
        expect(screen.getByTestId("mobile-settings-btn")).toBeInTheDocument();
        const option = screen.getAllByRole("option")[1];
        const who = option.textContent;
        fireEvent.click(option);
        expect(
            screen.getByRole("button", {
                name: `Select Financial Perspective, now ${who}`,
            }),
        ).toBeInTheDocument();
    });

    it("puts the month pill and page actions in the content", async () => {
        mockViewport(true);
        render(<App initialEntries={["/spend/expenses"]} />);

        const picker = await screen.findByTestId("spend-month-picker");
        expect(picker.closest("main")).not.toBeNull();
        expect(
            await screen.findByRole("button", { name: "+ Bulk Add" }),
        ).toBeInTheDocument();
        expect(screen.queryByTestId("spend-tab-actions")).toBeNull();
    });

    it("puts Edit beside the Budget figure", async () => {
        mockViewport(true);
        render(<App initialEntries={["/spend/budget"]} />);

        const hero = await screen.findByTestId("budget-hero");
        expect(
            await within(hero).findByRole("button", { name: "Edit Budget" }),
        ).toHaveTextContent("Edit");
        expect(screen.getByTestId("spend-month-picker")).toBeInTheDocument();
    });

    it("keeps the current header on Home and on desktop", async () => {
        mockViewport(false);
        render(<App initialEntries={["/accounts/miles"]} />);

        await screen.findByRole("tab", { name: "Miles" });
        expect(
            header().getByRole("button", {
                name: "Select Financial Perspective",
            }),
        ).toBeInTheDocument();
        expect(header().queryByRole("heading")).toBeNull();
    });
});
