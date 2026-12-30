import { describe, it, expect, beforeEach, vi } from "vitest";
import {
    render,
    screen,
    fireEvent,
    waitFor,
    within,
    act,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HomeAlertsCarousel } from "../src/components/dashboard/HomeAlertsCarousel";
import {
    DISMISSED_STORAGE_KEY,
    MAX_DISMISSED_ENTRIES,
    readDismissedAlerts,
} from "../src/lib/homeAlerts";
import { emitAppEvent } from "../src/lib/appEvents";
import { financeService } from "../src/services/financeService";
import type {
    CreditCard,
    MonthlyBudgetCategoryDetail,
} from "../src/types/finance";

// The real recap card pulls in Bubby; a stub keeps these tests about the sheet
vi.mock("../src/components/dashboard/WeeklyRecapCard", () => ({
    default: ({
        onAcknowledged,
        bare,
    }: {
        onAcknowledged?: () => void;
        bare?: boolean;
    }) => (
        <div data-testid="recap-card" data-bare={String(Boolean(bare))}>
            <button type="button" onClick={onAcknowledged}>
                Nice!
            </button>
        </div>
    ),
}));

const WEEK = { start: "2026-11-02", end: "2026-11-08" };

function cat(
    id: string,
    allocated: number,
    spent: number,
): MonthlyBudgetCategoryDetail {
    return {
        id: `mbc-${id}`,
        monthly_budget_id: "mb-01",
        category_id: id,
        percentage: 0.1,
        allocated_amount: allocated,
        actualSpent: spent,
        remaining: allocated - spent,
        category: {
            id,
            household_id: "hh-01",
            name: `Cat ${id}`,
            color: "#10B981",
            icon: "utensils",
            is_system: true,
            group: "spendable",
        },
    };
}

const card: CreditCard = {
    id: "c1",
    household_id: "h1",
    owner_id: "m1",
    name: "Daily Card",
    bank: "Bank",
    billing_day: 10,
    due_day: 28,
    color: "#000000",
    is_active: true,
};

/** Always the most urgent slide, so tests have one to compare against. */
const FIRST = cat("first", 100, 900);
const FIRST_ID = "home-alert-cap:household:first";

function renderCarousel(
    props: Partial<React.ComponentProps<typeof HomeAlertsCarousel>> = {},
    { withFirst = true } = {},
) {
    const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    const ui = (p: typeof props) => (
        <QueryClientProvider client={queryClient}>
            <HomeAlertsCarousel
                cards={[]}
                statements={[]}
                month="2026-11"
                perspectiveKey="household"
                ready
                recapWeek={null}
                today="2026-11-12"
                onPaid={vi.fn()}
                {...p}
                categories={[
                    ...(withFirst ? [FIRST] : []),
                    ...(p.categories ?? []),
                ]}
            />
        </QueryClientProvider>
    );
    const result = render(ui(props));
    return {
        ...result,
        rerenderWith: (p: typeof props) =>
            result.rerender(ui({ ...props, ...p })),
    };
}

describe("HomeAlertsCarousel", () => {
    beforeEach(() => {
        localStorage.clear();
        vi.restoreAllMocks();
    });

    it("renders ordered, labelled slides", () => {
        renderCarousel({
            categories: [cat("near", 100, 90), cat("over", 100, 150)],
            cards: [card],
        });
        const region = screen.getByRole("region", { name: "Alerts" });
        expect(region).toHaveAttribute("aria-roledescription", "carousel");
        const slides = within(region).getAllByRole("group");
        // over-cap (largest first), card bill, near-cap
        expect(slides).toHaveLength(4);
        expect(slides.map((s) => s.getAttribute("aria-label"))).toEqual([
            "1 of 4",
            "2 of 4",
            "3 of 4",
            "4 of 4",
        ]);
        expect(slides[0]).toHaveAttribute("data-testid", FIRST_ID);
        expect(slides[1]).toHaveAttribute(
            "data-testid",
            "home-alert-cap:household:over",
        );
        expect(slides[2].getAttribute("data-testid")).toMatch(
            /^home-alert-bill:/,
        );
        expect(slides[3]).toHaveAttribute(
            "data-testid",
            "home-alert-cap:household:near",
        );
        expect(screen.getByTestId("home-alerts-count")).toHaveTextContent(
            "1/4",
        );
    });

    it("runs each slide's action", () => {
        const onNavigateCategory = vi.fn();
        renderCarousel({
            categories: [cat("over", 100, 150)],
            onNavigateCategory,
        });
        fireEvent.click(
            within(
                screen.getByTestId("home-alert-cap:household:over"),
            ).getByRole("button", { name: "Review" }),
        );
        expect(onNavigateCategory).toHaveBeenCalledWith("over");
        // Captures have their own bar on Home, not a slide
        expect(screen.queryByRole("button", { name: "Sort Now" })).toBeNull();
    });

    it("dismiss hides the slide and persists it", async () => {
        renderCarousel({ categories: [cat("over", 100, 150)] });
        fireEvent.click(
            within(
                screen.getByTestId("home-alert-cap:household:over"),
            ).getByRole("button", { name: "Dismiss" }),
        );
        await waitFor(() =>
            expect(
                screen.queryByTestId("home-alert-cap:household:over"),
            ).not.toBeInTheDocument(),
        );
        expect(readDismissedAlerts()["cap:household:over"]).toBeTruthy();
        expect(screen.getByTestId(FIRST_ID)).toBeInTheDocument();
    });

    it("stays hidden on remount, and returns when the content changes", async () => {
        const first = renderCarousel({ categories: [cat("x", 100, 90)] });
        fireEvent.click(
            within(screen.getByTestId("home-alert-cap:household:x")).getByRole(
                "button",
                {
                    name: "Dismiss",
                },
            ),
        );
        await waitFor(() =>
            expect(
                screen.queryByTestId("home-alert-cap:household:x"),
            ).not.toBeInTheDocument(),
        );
        first.unmount();

        // Same content: still hidden
        const second = renderCarousel({ categories: [cat("x", 100, 92)] });
        expect(
            screen.queryByTestId("home-alert-cap:household:x"),
        ).not.toBeInTheDocument();
        second.unmount();

        // Near -> over changes the signature: it comes back
        renderCarousel({ categories: [cat("x", 100, 130)] });
        expect(
            screen.getByTestId("home-alert-cap:household:x"),
        ).toBeInTheDocument();
    });

    it("chevrons step through slides and stop at each end", () => {
        renderCarousel({ categories: [cat("over", 100, 150)] });
        const prev = screen.getByRole("button", { name: "Previous alert" });
        const next = screen.getByRole("button", { name: "Next alert" });
        expect(prev).toBeDisabled();
        fireEvent.click(next);
        expect(screen.getByTestId("home-alerts-count")).toHaveTextContent(
            "2/2",
        );
        expect(next).toBeDisabled();
        fireEvent.click(prev);
        expect(screen.getByTestId("home-alerts-count")).toHaveTextContent(
            "1/2",
        );
    });

    it("hides the chevrons when there is only one slide", () => {
        renderCarousel({});
        expect(screen.queryByTestId("home-alerts-count")).toBeNull();
        expect(
            screen.queryByRole("button", { name: "Next alert" }),
        ).toBeNull();
    });

    it("renders nothing when there are no alerts or all are dismissed", async () => {
        const empty = renderCarousel({}, { withFirst: false });
        expect(screen.queryByRole("region", { name: "Alerts" })).toBeNull();
        empty.unmount();

        renderCarousel();
        fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
        await waitFor(() =>
            expect(
                screen.queryByRole("region", { name: "Alerts" }),
            ).not.toBeInTheDocument(),
        );
    });

    it("does not crash when localStorage throws", () => {
        vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
            throw new Error("denied");
        });
        vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new Error("full");
        });
        renderCarousel({ categories: [cat("over", 100, 150)] });
        fireEvent.click(
            within(
                screen.getByTestId("home-alert-cap:household:over"),
            ).getByRole("button", { name: "Dismiss" }),
        );
        expect(localStorage.getItem).toBeDefined();
        expect(DISMISSED_STORAGE_KEY).toBeTruthy();
    });

    it("renders nothing until every source is ready", () => {
        renderCarousel({
            ready: false,
            categories: [cat("over", 100, 150)],
        });
        expect(screen.queryByRole("region", { name: "Alerts" })).toBeNull();
        expect(screen.queryByTestId("home-alerts-count")).toBeNull();
    });

    it("does not prune stored dismissals while loading, only once ready", async () => {
        const entries = Object.fromEntries(
            Array.from({ length: MAX_DISMISSED_ENTRIES + 5 }, (_, i) => [
                `old${i}`,
                "s",
            ]),
        );
        localStorage.setItem(DISMISSED_STORAGE_KEY, JSON.stringify(entries));

        const { rerenderWith } = renderCarousel({ ready: false });
        expect(Object.keys(readDismissedAlerts())).toHaveLength(
            MAX_DISMISSED_ENTRIES + 5,
        );

        rerenderWith({ ready: true });
        await waitFor(() =>
            expect(Object.keys(readDismissedAlerts())).toHaveLength(
                MAX_DISMISSED_ENTRIES,
            ),
        );
    });

    it("keeps a dismissal when the perspective switches and back", async () => {
        const categories = [cat("x", 100, 150)];
        const { rerenderWith } = renderCarousel({
            categories,
        });
        fireEvent.click(
            within(screen.getByTestId("home-alert-cap:household:x")).getByRole(
                "button",
                { name: "Dismiss" },
            ),
        );
        await waitFor(() =>
            expect(
                screen.queryByTestId("home-alert-cap:household:x"),
            ).not.toBeInTheDocument(),
        );

        // Another perspective has its own slide id, so it still shows
        rerenderWith({ perspectiveKey: "m1" });
        expect(screen.getByTestId("home-alert-cap:m1:x")).toBeInTheDocument();

        // Back again: the earlier dismissal still holds
        rerenderWith({ perspectiveKey: "household" });
        await waitFor(() =>
            expect(
                screen.queryByTestId("home-alert-cap:m1:x"),
            ).not.toBeInTheDocument(),
        );
        expect(
            screen.queryByTestId("home-alert-cap:household:x"),
        ).not.toBeInTheDocument();
        expect(readDismissedAlerts()["cap:household:x"]).toBeTruthy();
    });

    it("brings a dismissed bill back once it turns overdue", async () => {
        const { rerenderWith } = renderCarousel({
            cards: [card],
            today: "2026-11-20",
        });
        const slide = () => screen.queryByTestId(/^home-alert-bill:/);
        fireEvent.click(
            within(slide()!).getByRole("button", { name: "Dismiss" }),
        );
        await waitFor(() => expect(slide()).toBeNull());

        // Same cycle, day after the 28th due date
        rerenderWith({ today: "2026-11-29" });
        expect(slide()).not.toBeNull();
        expect(within(slide()!).getByText("overdue")).toBeInTheDocument();
    });

    it("opens the payment modal from Pay", async () => {
        renderCarousel({ cards: [card] });
        fireEvent.click(screen.getByRole("button", { name: "Pay" }));
        expect(
            await screen.findByRole("button", { name: "Mark Paid" }),
        ).toBeInTheDocument();
    });

    it("moves focus to the next slide's dismiss button, then to the region", async () => {
        renderCarousel({
            categories: [cat("over", 100, 150)],
        });
        const dismissIn = (testId: string) =>
            within(screen.getByTestId(testId)).getByRole("button", {
                name: "Dismiss",
            });

        fireEvent.click(dismissIn("home-alert-cap:household:over"));
        await waitFor(() =>
            expect(dismissIn(FIRST_ID)).toHaveFocus(),
        );

        // Last slide: focus goes to the region (which then collapses away,
        // instantly in jsdom, so assert the call rather than the active element)
        const region = screen.getByRole("region", { name: "Alerts" });
        expect(region).toHaveAttribute("tabindex", "-1");
        const focus = vi.spyOn(region, "focus");
        fireEvent.click(dismissIn(FIRST_ID));
        expect(focus).toHaveBeenCalled();
    });

    it("shows the right count after dismissing the last slide in view", async () => {
        renderCarousel({ categories: [cat("over", 100, 150)] });
        fireEvent.click(screen.getByRole("button", { name: "Next alert" }));
        expect(screen.getByTestId("home-alerts-count")).toHaveTextContent(
            "2/2",
        );
        fireEvent.click(
            within(screen.getByTestId(FIRST_ID)).getByRole("button", {
                name: "Dismiss",
            }),
        );
        await waitFor(() =>
            expect(
                screen.queryByTestId(FIRST_ID),
            ).not.toBeInTheDocument(),
        );
        // One slide left: no dots or counter
        expect(screen.queryByTestId("home-alerts-count")).toBeNull();
    });

    describe("return to the first alert", () => {
        const SLIDES = [cat("near", 100, 90), cat("over", 100, 150)];
        const count = () => screen.getByTestId("home-alerts-count");
        const setup = (
            props: Partial<
                React.ComponentProps<typeof HomeAlertsCarousel>
            > = {},
            options?: { withFirst?: boolean },
        ) => {
            const result = renderCarousel(
                { categories: SLIDES, cards: [card], ...props },
                options,
            );
            fireEvent.click(screen.getByRole("button", { name: "Next alert" }));
            fireEvent.click(screen.getByRole("button", { name: "Next alert" }));
            expect(count()).toHaveTextContent(/^3\//);
            return result;
        };

        it("when the app comes back to the foreground", () => {
            setup();
            fireEvent(document, new Event("visibilitychange"));
            expect(count()).toHaveTextContent("1/4");
        });

        it("when a new alert arrives or one changes", async () => {
            const { rerenderWith } = setup({}, { withFirst: false });
            rerenderWith({ categories: [...SLIDES, cat("new", 100, 500)] });
            await waitFor(() => expect(count()).toHaveTextContent("1/4"));

            fireEvent.click(screen.getByRole("button", { name: "Next alert" }));
            // "near" goes over its cap
            rerenderWith({
                categories: [
                    cat("near", 100, 130),
                    SLIDES[1],
                    cat("new", 100, 500),
                ],
            });
            await waitFor(() => expect(count()).toHaveTextContent("1/4"));
        });

        it("waits while the user is swiping", async () => {
            const { rerenderWith } = setup();
            const strip = screen
                .getByTestId(FIRST_ID)
                .closest("section")!
                .querySelector(".snap-x")!;
            fireEvent.touchStart(strip);
            rerenderWith({ categories: [...SLIDES, cat("new", 100, 500)] });
            expect(count()).toHaveTextContent("3/5");
            fireEvent.touchEnd(strip);
            await waitFor(() => expect(count()).toHaveTextContent("1/5"));
        });

        it("when Sort or a payment closes", async () => {
            setup();
            act(() => emitAppEvent("inbox:closed", {}));
            expect(count()).toHaveTextContent("1/4");

            fireEvent.click(screen.getByRole("button", { name: "Next alert" }));
            fireEvent.click(screen.getByRole("button", { name: "Pay" }));
            fireEvent.click(
                await screen.findByRole("button", { name: "Cancel" }),
            );
            await waitFor(() => expect(count()).toHaveTextContent("1/4"));
        });

        it("not when an alert is dismissed", async () => {
            setup();
            fireEvent.click(
                within(
                    screen.getByTestId("home-alert-cap:household:near"),
                ).getByRole("button", { name: "Dismiss" }),
            );
            await waitFor(() => expect(count()).toHaveTextContent("3/3"));
        });
    });

    describe("recap sheet", () => {
        beforeEach(() => {
            vi.spyOn(financeService, "getExpenses").mockResolvedValue([]);
        });

        it("acknowledging closes the sheet and dismisses the recap slide", async () => {
            renderCarousel({
                recapWeek: WEEK,
                weeklyBudget: 200,
            });
            fireEvent.click(
                await screen.findByRole("button", { name: "See Recap" }),
            );
            const dialog = await screen.findByRole("dialog");
            expect(within(dialog).getByText("Last Week")).toBeInTheDocument();
            expect(await screen.findByTestId("recap-card")).toHaveAttribute(
                "data-bare",
                "true",
            );

            fireEvent.click(screen.getByRole("button", { name: "Nice!" }));
            await waitFor(() =>
                expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
            );
            await waitFor(() =>
                expect(screen.queryByTestId("home-alert-recap")).toBeNull(),
            );
            expect(readDismissedAlerts().recap).toBe(WEEK.start);
        });

        it("the recap quest event opens the sheet even when the slide was dismissed", async () => {
            renderCarousel({ recapWeek: WEEK });
            fireEvent.click(
                within(await screen.findByTestId("home-alert-recap")).getByRole(
                    "button",
                    { name: "Dismiss" },
                ),
            );
            await waitFor(() =>
                expect(screen.queryByTestId("home-alert-recap")).toBeNull(),
            );

            act(() => emitAppEvent("home:open-recap", {}));
            expect(await screen.findByRole("dialog")).toBeInTheDocument();
        });

        it("ignores the recap event when no recap week exists", () => {
            renderCarousel({ recapWeek: null });
            act(() => emitAppEvent("home:open-recap", {}));
            expect(screen.queryByRole("dialog")).toBeNull();
        });
    });
});
