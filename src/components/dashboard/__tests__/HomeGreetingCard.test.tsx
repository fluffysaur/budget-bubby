import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { LazyMotion, domAnimation } from "motion/react";
import { HomeGreetingCard } from "../HomeGreetingCard";
import { onAppEvent } from "../../../lib/appEvents";
import type { UseBubbyResult } from "../../../hooks/useBubby";

const pet = vi.fn();
let bubby: Partial<UseBubbyResult>;

vi.mock("../../../hooks/useBubby", () => ({
    useBubby: () => bubby,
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

function ui() {
    return (
        <LazyMotion features={domAnimation} strict>
            <HomeGreetingCard />
        </LazyMotion>
    );
}

function renderCard() {
    return render(ui());
}

describe("HomeGreetingCard", () => {
    beforeEach(() => {
        localStorage.clear();
        pet.mockClear();
        setBubby();
    });

    it.each([
        [4 * 60 + 59, "Night, Sam 🥱"],
        [5 * 60, "Morning, Sam!"],
        [11 * 60 + 59, "Morning, Sam!"],
        [12 * 60, "Afternoon, Sam!"],
        [17 * 60 + 59, "Afternoon, Sam!"],
        [18 * 60, "Evening, Sam!"],
        [21 * 60 + 59, "Evening, Sam!"],
        [22 * 60, "Night, Sam 🥱"],
    ])("greets by time band (%i min)", (minutes, text) => {
        setBubby({ minutes });
        renderCard();
        expect(screen.getByTestId("home-greeting-text")).toHaveTextContent(
            text,
        );
    });

    it("keeps the punctuation outside the truncating name", () => {
        renderCard();
        const text = screen.getByTestId("home-greeting-text");
        expect(text.lastElementChild).toHaveTextContent("!");
        expect(text.lastElementChild).not.toContainElement(
            screen.getByText("Sam"),
        );
    });

    it("shows zzz only at night", () => {
        setBubby({ minutes: 23 * 60 });
        const { unmount } = renderCard();
        expect(screen.getByTestId("home-greeting-zzz")).toHaveAttribute(
            "aria-hidden",
            "true",
        );
        unmount();
        setBubby({ minutes: 9 * 60 });
        renderCard();
        expect(screen.queryByTestId("home-greeting-zzz")).toBeNull();
    });

    it("no zzz for the daytime sleepy state", () => {
        setBubby({ minutes: 14 * 60, sleepy: true });
        renderCard();
        expect(screen.queryByTestId("home-greeting-zzz")).toBeNull();
    });

    it("at night nudges to log, or says sweet dreams once logged", () => {
        setBubby({ minutes: 23 * 60, fedToday: new Set<string>() });
        const { unmount } = renderCard();
        expect(screen.getByTestId("home-greeting-line")).toHaveTextContent(
            "Log today?",
        );
        unmount();
        setBubby({ minutes: 23 * 60, fedToday: new Set(["m1"]) });
        renderCard();
        expect(screen.getByTestId("home-greeting-line")).toHaveTextContent(
            "Sweet dreams 💤",
        );
    });

    it("keeps an accessible Home heading", () => {
        renderCard();
        expect(
            screen.getByRole("heading", { level: 1, name: "Home" }),
        ).toBeInTheDocument();
    });

    it("shows only my penguin and a Today pip, no tier bars", () => {
        renderCard();
        expect(screen.getAllByTestId("home-greeting-pet")).toHaveLength(1);
        expect(screen.getByTestId("home-greeting-pip")).toHaveTextContent(
            "Today 1/2",
        );
        expect(screen.getByLabelText("Today: 1 of 2 done")).toBeInTheDocument();
        expect(screen.queryByLabelText(/Week:|Month:/)).toBeNull();
    });

    it("shows Today ✓ when every daily quest is done", () => {
        setBubby({ dailyQuests: [quest(true), quest(true)] });
        renderCard();
        expect(screen.getByTestId("home-greeting-pip")).toHaveTextContent(
            "Today ✓",
        );
    });

    it("pops only on the transition to done, not on mount", () => {
        setBubby({ dailyQuests: [quest(true), quest(true)] });
        const { rerender } = renderCard();
        const pip = screen.getByTestId("home-greeting-pip");
        expect(pip.style.transform).not.toMatch(/scale\(0\./);
        setBubby({ dailyQuests: [quest(true), quest(false)] });
        rerender(ui());
        setBubby({ dailyQuests: [quest(true), quest(true)] });
        rerender(ui());
        expect(screen.getByTestId("home-greeting-pip")).toHaveTextContent(
            "Today ✓",
        );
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
        fireEvent.click(screen.getByTestId("home-greeting-open"));
        expect(opened).toHaveBeenCalledTimes(2);
        expect(pet).not.toHaveBeenCalled();
        off();
    });

    it("never shows the inbox line", () => {
        renderCard();
        expect(screen.queryByText(/to sort/)).toBeNull();
        expect(screen.getByTestId("home-greeting-line").closest("button")).toBe(
            screen.getByTestId("home-greeting-open"),
        );
    });

    it("opens the sheet when the subline is tapped", () => {
        const opened = vi.fn();
        const off = onAppEvent("bubby:open-sheet", opened);
        renderCard();
        fireEvent.click(screen.getByTestId("home-greeting-line"));
        expect(opened).toHaveBeenCalledTimes(1);
        off();
    });

    it("renders a plain line when there is no action", () => {
        renderCard();
        const line = screen.getByTestId("home-greeting-line");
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
        expect(screen.queryByTestId("home-greeting-pip")).toBeNull();
    });

    it("shows no subline until Bubby is ready", () => {
        setBubby({ isReady: false });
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
        expect(screen.getByTestId("home-greeting-pip")).toHaveTextContent(
            "Starter 1/3",
        );
        expect(
            screen.getByLabelText("Starter: 1 of 3 done"),
        ).toBeInTheDocument();
        expect(screen.getByTestId("home-greeting-text")).toHaveTextContent(
            "Morning, Sam!",
        );
        fireEvent.click(screen.getByTestId("home-greeting-egg"));
        expect(opened).toHaveBeenCalledTimes(1);
        off();
    });
});
