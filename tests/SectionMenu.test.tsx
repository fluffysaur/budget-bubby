import {
    describe,
    it,
    expect,
    vi,
    beforeAll,
    beforeEach,
    afterEach,
} from "vitest";
import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from "@testing-library/react";
import { App } from "../src/App";
import { mockFinanceService } from "../src/services/mockFinanceService";
import { financeService } from "../src/services/financeService";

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

const row = (name: RegExp) =>
    within(screen.getByTestId("section-menu")).getByRole("link", { name });

describe("Section menus", () => {
    // App loads these lazily; the first import can outlast findBy's timeout
    beforeAll(async () => {
        await Promise.all([
            import("../src/components/nav/SectionMenu"),
            import("../src/pages/AccountsPage"),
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
        ["/spend", "Spend", ["Expenses", "Budget"]],
        ["/accounts", "Accounts", ["Accounts", "Credit Cards", "Miles"]],
        ["/plan", "Plan", ["Goals", "Piggy", "Recurring", "Bonus"]],
    ])("%s opens its menu on phones", async (path, title, pages) => {
        mockViewport(true);
        render(<App initialEntries={[path]} />);

        const menu = await screen.findByTestId("section-menu");
        expect(
            within(menu).getByRole("heading", { level: 1, name: title }),
        ).toBeInTheDocument();
        const links = within(menu).getAllByRole("link");
        expect(links).toHaveLength(pages.length);
        pages.forEach((page, i) =>
            expect(links[i]).toHaveAccessibleName(new RegExp(`^${page}`)),
        );
        expect(within(menu).queryByRole("tab")).not.toBeInTheDocument();
    });

    it("keeps the tabs on desktop", async () => {
        mockViewport(false);
        render(<App initialEntries={["/accounts"]} />);

        const tab = await screen.findByRole("tab", { name: "Credit Cards" });
        fireEvent.click(tab);
        expect(tab).toHaveAttribute("aria-selected", "true");
        expect(screen.queryByTestId("section-menu")).not.toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: "Back to Accounts" }),
        ).not.toBeInTheDocument();
    });

    it("opens a page from the menu and returns with the back arrow", async () => {
        mockViewport(true);
        render(<App initialEntries={["/accounts"]} />);
        await screen.findByTestId("section-menu");

        fireEvent.click(row(/^Credit Cards/));
        expect(
            await screen.findByRole("heading", {
                level: 1,
                name: "Credit Cards",
            }),
        ).toBeInTheDocument();
        expect(
            screen.queryByRole("tab", { name: "Miles" }),
        ).not.toBeInTheDocument();

        fireEvent.click(
            screen.getByRole("button", { name: "Back to Accounts" }),
        );
        expect(await screen.findByTestId("section-menu")).toBeInTheDocument();
    });

    it("skips the menu for a link to one page", async () => {
        mockViewport(true);
        render(<App initialEntries={["/accounts/miles"]} />);

        expect(
            await screen.findByRole("heading", { level: 1, name: "Miles" }),
        ).toBeInTheDocument();
        expect(screen.queryByTestId("section-menu")).not.toBeInTheDocument();
    });

    it("shows a figure per row, and leaves out the unbuilt Loans page", async () => {
        mockViewport(true);
        render(<App initialEntries={["/plan"]} />);
        await screen.findByTestId("section-menu");

        await waitFor(() =>
            expect(row(/^Goals/)).toHaveAccessibleName(/^Goals\s*\d+ active$/),
        );
        await waitFor(() =>
            expect(row(/^Recurring/)).toHaveAccessibleName(
                /S\$[\d,.]+ a month/,
            ),
        );
        expect(screen.queryByText("Loans")).not.toBeInTheDocument();
    });

    it("Spend leads with what's left, over a bar of the budget spent", async () => {
        mockViewport(true);
        render(<App initialEntries={["/spend"]} />);

        const card = await screen.findByTestId("spend-left");
        expect(card).toHaveTextContent(/S\$[\d,.]+\s*(left to spend|over)/);
        expect(
            within(card).getByRole("progressbar", {
                name: "Spend budget progress",
            }),
        ).toBeInTheDocument();
        expect(screen.getAllByTestId("spend-left")).toHaveLength(1);
    });

    it("Accounts leads with net worth over its 6-month curve", async () => {
        mockViewport(true);
        render(<App initialEntries={["/accounts"]} />);

        const card = await screen.findByTestId("net-worth-header");
        expect(card).toHaveTextContent(/S\$[\d,.]+\s*Net worth$/);
        expect(
            await within(card).findByRole("img", {
                name: /^Net worth over the last \d months$/,
            }),
        ).toBeInTheDocument();
        // The menu only links onwards; the full history lives on the page
        expect(within(card).queryByRole("button")).not.toBeInTheDocument();
    });

    it("leaves net worth out when accounts can't load", async () => {
        mockViewport(true);
        vi.spyOn(financeService, "getAccounts").mockRejectedValue(
            new Error("offline"),
        );
        render(<App initialEntries={["/accounts"]} />);
        await screen.findByTestId("section-menu");

        await waitFor(
            () => expect(row(/^Accounts/)).toHaveAccessibleName("Accounts"),
            { timeout: 5000 },
        );
        expect(screen.queryByTestId("net-worth-header")).toBeNull();
    });

    it("Plan leads with how much of the goals is funded", async () => {
        mockViewport(true);
        render(<App initialEntries={["/plan"]} />);

        const card = await screen.findByTestId("goals-funded");
        expect(card).toHaveTextContent(/^\d+%\s*of goals funded$/);
        expect(
            within(card).getByRole("progressbar", { name: "Goals funded" }),
        ).toBeInTheDocument();
    });

    it("still opens a page whose figure can't load", async () => {
        mockViewport(true);
        vi.spyOn(financeService, "getMilesPools").mockRejectedValue(
            new Error("offline"),
        );
        render(<App initialEntries={["/accounts"]} />);
        await screen.findByTestId("section-menu");

        await waitFor(
            () => expect(row(/^Miles/)).toHaveAccessibleName("Miles"),
            { timeout: 5000 },
        );
        await act(async () => {
            fireEvent.click(row(/^Miles/));
        });
        expect(
            await screen.findByRole("heading", { level: 1, name: "Miles" }),
        ).toBeInTheDocument();
    });

    it("counts older unpaid card statements in the Accounts menu when the latest month is unlogged", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date("2026-12-30T04:00:00.000Z"));
        try {
            mockViewport(true);
            render(<App initialEntries={["/accounts"]} />);
            await screen.findByTestId("section-menu");

            // Seed statements live in 2026-10: DBS 842.50 + OCBC 350.20 = 1,192.70 unpaid
            await waitFor(() =>
                expect(row(/^Credit Cards/)).toHaveAccessibleName(
                    /S\$1,192\.70 unpaid/,
                ),
            );
        } finally {
            vi.useRealTimers();
        }
    });
});
