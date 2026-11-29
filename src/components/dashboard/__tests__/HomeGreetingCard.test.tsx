import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { LazyMotion, domAnimation } from "motion/react";
import { HomeGreetingCard } from "../HomeGreetingCard";
import { onAppEvent } from "../../../lib/appEvents";
import type { UseBubbyResult } from "../../../hooks/useBubby";

const pet = vi.fn();
let bubby: Partial<UseBubbyResult>;
let inbox: { available: boolean; pendingCount: number } | undefined;
let inboxPending = false;

vi.mock("../../../hooks/useBubby", () => ({
    useBubby: () => bubby,
}));
vi.mock("../../../hooks/finance/inbox", () => ({
    useInboxSummary: () => ({ data: inbox, isPending: inboxPending }),
}));

const me = { id: "m1", display_name: "Sam" };
const partner = { id: "m2", display_name: "Alex" };
const quest = (done: boolean) => ({
    id: "log" as const,
    label: "Log",
    reward: "food" as const,
    done,
});

function penguin(m: typeof me, isMe: boolean) {
    return {
        member: m,
        isMe,
        body: "regular",
        mood: "normal",
        reaction: null,
        sleepy: false,
        hatched: true,
    };
}

function setBubby(overrides: Partial<UseBubbyResult> = {}) {
    bubby = {
        isReady: true,
        body: "regular" as never,
        mood: "normal",
        reaction: null,
        sleepy: false,
        me: me as never,
        members: [me, partner] as never,
        penguins: [penguin(me, true), penguin(partner, false)] as never,
        fedToday: new Set<string>(["m1"]),
        minutes: 9 * 60,
        checkinMinutes: 18 * 60,
        pet,
        hatched: true,
        dailyQuests: [quest(true), quest(false)],
        weeklyQuests: [quest(false)],
        monthlyQuests: [quest(false)],
        onboardingQuests: [],
        ...overrides,
    } as Partial<UseBubbyResult>;
}

function renderCard(onOpenInbox = vi.fn()) {
    const utils = render(
        <LazyMotion features={domAnimation} strict>
            <HomeGreetingCard onOpenInbox={onOpenInbox} />
        </LazyMotion>,
    );
    return { onOpenInbox, ...utils };
}

describe("HomeGreetingCard", () => {
    beforeEach(() => {
        localStorage.clear();
        pet.mockClear();
        inbox = undefined;
        inboxPending = false;
        setBubby();
    });

    it.each([
        [9 * 60, "Morning, Sam"],
        [13 * 60, "Afternoon, Sam"],
        [20 * 60, "Evening, Sam"],
    ])("greets by time of day (%i min)", (minutes, text) => {
        setBubby({ minutes });
        renderCard();
        expect(screen.getByTestId("home-greeting-text")).toHaveTextContent(
            text,
        );
    });

    it("keeps an accessible Home heading", () => {
        renderCard();
        expect(
            screen.getByRole("heading", { level: 1, name: "Home" }),
        ).toBeInTheDocument();
    });

    it("shows only my penguin and the three tier bars", () => {
        renderCard();
        expect(screen.getAllByTestId("home-greeting-pet")).toHaveLength(1);
        expect(screen.getByLabelText("Today: 1 of 2 done")).toBeInTheDocument();
        expect(screen.getByLabelText("Week: 0 of 1 done")).toBeInTheDocument();
        expect(screen.getByLabelText("Month: 0 of 1 done")).toBeInTheDocument();
    });

    it("pets only me when the penguin is tapped, without opening the sheet", () => {
        const opened = vi.fn();
        const off = onAppEvent("bubby:open-sheet", opened);
        renderCard();
        fireEvent.click(screen.getByLabelText("Pet your Bubby"));
        expect(pet).toHaveBeenCalledWith(["m1"]);
        expect(opened).not.toHaveBeenCalled();
        off();
    });

    it("opens the sheet when the card is tapped", () => {
        const opened = vi.fn();
        const off = onAppEvent("bubby:open-sheet", opened);
        renderCard();
        fireEvent.click(screen.getByTestId("home-greeting-text"));
        fireEvent.click(screen.getByLabelText("Open Bubby"));
        expect(opened).toHaveBeenCalledTimes(2);
        expect(pet).not.toHaveBeenCalled();
        off();
    });

    it("makes the inbox line tappable and runs the inbox action", () => {
        inbox = { available: true, pendingCount: 3 };
        const opened = vi.fn();
        const off = onAppEvent("bubby:open-sheet", opened);
        const { onOpenInbox } = renderCard();
        const line = screen.getByTestId("home-greeting-line");
        expect(line).toHaveTextContent("3 to sort");
        fireEvent.click(line);
        expect(onOpenInbox).toHaveBeenCalledTimes(1);
        expect(opened).not.toHaveBeenCalled();
        off();
    });

    it("renders a plain line when there is no action", () => {
        renderCard();
        const line = screen.getByTestId("home-greeting-line");
        expect(line.tagName).toBe("P");
        expect(line).toHaveTextContent("Fresh start");
    });

    it("shows a skeleton, not the egg, while the member loads", () => {
        setBubby({ isMemberLoading: true, hatched: false, me: undefined });
        renderCard();
        expect(
            screen.getByTestId("home-greeting-avatar-skeleton"),
        ).toBeInTheDocument();
        expect(screen.queryByTestId("home-greeting-egg")).toBeNull();
        expect(screen.queryByTestId("home-greeting-pet")).toBeNull();
    });

    it("shows no subline until Bubby is ready", () => {
        setBubby({ isReady: false });
        renderCard();
        expect(screen.getByTestId("home-greeting-line-skeleton")).toBeTruthy();
        expect(screen.queryByTestId("home-greeting-line")).toBeNull();
    });

    it("shows no subline until the inbox summary settles", () => {
        inboxPending = true;
        renderCard();
        expect(screen.getByTestId("home-greeting-line-skeleton")).toBeTruthy();
        expect(screen.queryByTestId("home-greeting-line")).toBeNull();
    });

    it("shows the egg and starter progress before hatching", () => {
        const opened = vi.fn();
        const off = onAppEvent("bubby:open-sheet", opened);
        setBubby({
            hatched: false,
            onboardingQuests: [
                { id: "a", done: true },
                { id: "b", done: false },
                { id: "c", done: false },
            ] as never,
        });
        renderCard();
        expect(screen.queryByTestId("home-greeting-pet")).toBeNull();
        expect(screen.queryByLabelText("Today: 1 of 2 done")).toBeNull();
        expect(
            screen.getByLabelText("Starter: 1 of 3 done"),
        ).toBeInTheDocument();
        fireEvent.click(screen.getByTestId("home-greeting-egg"));
        expect(opened).toHaveBeenCalledTimes(1);
        off();
    });
});
