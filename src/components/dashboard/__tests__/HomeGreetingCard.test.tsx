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

/** No quests left, so the bubble shows Bubby's own line. */
const DONE = { dailyQuests: [quest(true), quest(true)] };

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

    it("keeps the punctuation outside the truncating name, on two lines", () => {
        renderCard();
        const text = screen.getByTestId("home-greeting-text");
        expect(text.children).toHaveLength(2);
        expect(text.children[0]).toHaveTextContent("Morning,");
        const second = text.children[1];
        expect(second.lastElementChild).toHaveTextContent("!");
        expect(second.lastElementChild).not.toContainElement(
            screen.getByText("Sam"),
        );
    });

    it("truncates a very long name on its own line, punctuation beside it", () => {
        const long = "Bartholomew-Maximilian Featherstone-Wellington";
        setBubby({ me: { id: "m1", display_name: long } as never });
        renderCard();
        const text = screen.getByTestId("home-greeting-text");
        const nameLine = text.children[1];
        expect(text.children[0]).toHaveTextContent("Morning,");
        expect(nameLine).toHaveClass("flex", "min-w-0");
        // Name sits inside the truncating child; "!" is a separate shrink-0 span
        const name = screen.getByText(long);
        expect(nameLine.firstElementChild).toContainElement(name);
        expect(nameLine.lastElementChild).toHaveTextContent("!");
        expect(nameLine.lastElementChild).toHaveClass("shrink-0");
        expect(nameLine.lastElementChild).not.toContainElement(name);
    });

    it("renders one line when the name is empty", () => {
        setBubby({ me: { id: "m1", display_name: "" } as never });
        const { unmount } = renderCard();
        const text = screen.getByTestId("home-greeting-text");
        expect(text.children).toHaveLength(1);
        expect(text).toHaveTextContent("Morning!");
        unmount();
        setBubby({
            me: { id: "m1", display_name: "" } as never,
            minutes: 23 * 60,
        });
        renderCard();
        expect(screen.getByTestId("home-greeting-text")).toHaveTextContent(
            "Night 🥱",
        );
    });

    it.each([
        [4 * 60 + 59, "night"],
        [5 * 60, "morning"],
        [11 * 60 + 59, "morning"],
        [12 * 60, "afternoon"],
        [17 * 60 + 59, "afternoon"],
        [18 * 60, "evening"],
        [21 * 60 + 59, "evening"],
        [22 * 60, "night"],
    ])("sets the band at %i min", (minutes, band) => {
        setBubby({ minutes });
        renderCard();
        expect(screen.getByTestId("home-greeting-card")).toHaveAttribute(
            "data-band",
            band,
        );
    });

    it("shows decorative stars only at night", () => {
        setBubby({ minutes: 23 * 60 });
        const { unmount } = renderCard();
        const stars = screen.getAllByTestId("home-greeting-star");
        expect(stars.length).toBeGreaterThan(0);
        stars.forEach((st) =>
            expect(st).toHaveAttribute("aria-hidden", "true"),
        );
        unmount();
        setBubby({ minutes: 9 * 60 });
        renderCard();
        expect(screen.queryByTestId("home-greeting-star")).toBeNull();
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
        setBubby({ ...DONE, minutes: 23 * 60, fedToday: new Set<string>() });
        const { unmount } = renderCard();
        expect(screen.getByTestId("home-greeting-line")).toHaveTextContent(
            "Log today?",
        );
        unmount();
        setBubby({ ...DONE, minutes: 23 * 60, fedToday: new Set(["m1"]) });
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

    it("shows only my penguin and the quests left, no tier bars", () => {
        renderCard();
        expect(screen.getAllByTestId("home-greeting-pet")).toHaveLength(1);
        expect(screen.getByTestId("home-greeting-tasks")).toHaveTextContent(
            "1 quest left!",
        );
        expect(
            screen.getByRole("button", {
                name: "1 quest left! 1 of 2 done today",
            }),
        ).toBeInTheDocument();
        expect(screen.queryByTestId("home-greeting-line")).toBeNull();
        expect(screen.queryByLabelText(/Week:|Month:/)).toBeNull();
    });

    it("shows Bubby's own line once every daily quest is done", () => {
        setBubby(DONE);
        renderCard();
        expect(screen.queryByTestId("home-greeting-tasks")).toBeNull();
        expect(screen.getByTestId("home-greeting-line")).toHaveTextContent(
            "Fresh start",
        );
    });

    it("hides the tasks button when there are no quests", () => {
        setBubby({ dailyQuests: [] });
        renderCard();
        expect(screen.queryByTestId("home-greeting-tasks")).toBeNull();
    });

    it("pops only on the transition to done, not on mount", () => {
        setBubby(DONE);
        const { rerender } = renderCard();
        const line = () => screen.getByTestId("home-greeting-line");
        expect(line().style.transform).not.toMatch(/scale\(0\./);
        setBubby();
        rerender(ui());
        expect(screen.getByTestId("home-greeting-tasks")).toBeInTheDocument();
        setBubby(DONE);
        rerender(ui());
        expect(line().style.transform).toMatch(/scale\(0\./);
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

    it("opens the sheet from the speech bubble only", () => {
        const opened = vi.fn();
        const off = onAppEvent("bubby:open-sheet", opened);
        renderCard();
        fireEvent.click(screen.getByTestId("home-greeting-text"));
        fireEvent.click(screen.getByTestId("home-greeting-card"));
        expect(opened).not.toHaveBeenCalled();
        fireEvent.click(screen.getByTestId("home-greeting-tasks"));
        expect(opened).toHaveBeenCalledTimes(1);
        expect(pet).not.toHaveBeenCalled();
        off();
    });

    it("never shows the inbox line", () => {
        renderCard();
        expect(screen.queryByText(/to sort/)).toBeNull();
    });

    it("hides the speech bubble when there is no line", () => {
        setBubby({ ...DONE, isReady: false });
        renderCard();
        expect(screen.queryByTestId("home-greeting-line")).toBeNull();
    });

    it("doesn't open the sheet from Bubby's own line", () => {
        const opened = vi.fn();
        const off = onAppEvent("bubby:open-sheet", opened);
        setBubby(DONE);
        renderCard();
        fireEvent.click(screen.getByTestId("home-greeting-line"));
        expect(opened).not.toHaveBeenCalled();
        off();
    });

    it("shows what Home passes in beside Bubby and below", () => {
        render(
            <LazyMotion features={domAnimation} strict>
                <HomeGreetingCard figure={<p>S$600</p>}>
                    <p>Meter</p>
                </HomeGreetingCard>
            </LazyMotion>,
        );
        const band = screen.getByTestId("home-greeting-card");
        expect(band).toContainElement(screen.getByText("S$600"));
        expect(band).toContainElement(screen.getByText("Meter"));
    });

    it("shows skeletons, not the egg, while the member loads", () => {
        setBubby({ isMemberLoading: true, hatched: false, me: undefined });
        renderCard();
        expect(
            screen.getByTestId("home-greeting-avatar-skeleton"),
        ).toBeInTheDocument();
        expect(
            screen.getByTestId("home-greeting-text-skeleton"),
        ).toBeInTheDocument();
        expect(
            screen.getByTestId("home-greeting-tasks-skeleton"),
        ).toBeInTheDocument();
        expect(screen.queryByTestId("home-greeting-egg")).toBeNull();
        expect(screen.queryByTestId("home-greeting-pet")).toBeNull();
        expect(screen.queryByTestId("home-greeting-tasks")).toBeNull();
    });

    it("shows the egg and starter progress before hatching", () => {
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
        expect(screen.getByTestId("home-greeting-egg")).toBeInTheDocument();
        expect(screen.getByTestId("home-greeting-tasks")).toHaveTextContent(
            "2 quests left!",
        );
        expect(
            screen.getByLabelText("2 quests left! 1 of 3 starter quests done"),
        ).toBeInTheDocument();
        expect(screen.getByTestId("home-greeting-text")).toHaveTextContent(
            "Morning, Sam!",
        );
    });

    it("still opens the sheet to hatch once every starter quest is done", () => {
        const opened = vi.fn();
        const off = onAppEvent("bubby:open-sheet", opened);
        setBubby({
            hatched: false,
            onboardingQuests: [
                { id: "a", done: true },
                { id: "b", done: true },
            ] as never,
        });
        renderCard();
        fireEvent.click(
            screen.getByRole("button", {
                name: "Ready to hatch! 2 of 2 starter quests done",
            }),
        );
        expect(opened).toHaveBeenCalledTimes(1);
        off();
    });

    it("keeps items fully visible at rest and fades faster once past the fade start point", () => {
        const { container } = render(
            <LazyMotion features={domAnimation} strict>
                <main>
                    <HomeGreetingCard />
                </main>
            </LazyMotion>,
        );

        const main = container.querySelector("main")!;
        const text = screen.getByTestId("home-greeting-text");
        const firstLine = text.children[0] as HTMLElement;
        const secondLine = text.children[1] as HTMLElement;

        let scrollTop = 0;
        Object.defineProperty(main, "scrollTop", {
            get: () => scrollTop,
            configurable: true,
        });
        vi.spyOn(main, "getBoundingClientRect").mockReturnValue({
            top: 64,
            bottom: 800,
            left: 0,
            right: 390,
            width: 390,
            height: 736,
            x: 0,
            y: 64,
            toJSON: () => {},
        });
        // Top line starts 12px below header (center at edge + 26); second line starts lower (center at edge + 60)
        vi.spyOn(firstLine, "getBoundingClientRect").mockImplementation(() => {
            const top = 64 + 12 - scrollTop;
            return {
                top,
                bottom: top + 28,
                left: 16,
                right: 200,
                width: 184,
                height: 28,
                x: 16,
                y: top,
                toJSON: () => {},
            };
        });
        vi.spyOn(secondLine, "getBoundingClientRect").mockImplementation(
            () => {
                const top = 64 + 46 - scrollTop;
                return {
                    top,
                    bottom: top + 28,
                    left: 16,
                    right: 200,
                    width: 184,
                    height: 28,
                    x: 16,
                    y: top,
                    toJSON: () => {},
                };
            },
        );

        // At rest (scrollTop = 0), every item stays at full opacity
        fireEvent.scroll(main);
        expect(firstLine.style.opacity).toBe("");
        expect(secondLine.style.opacity).toBe("");

        // Scroll 16px: second line center is at edge + 44 (fade start threshold) -> still full opacity
        scrollTop = 16;
        fireEvent.scroll(main);
        expect(secondLine.style.opacity).toBe("");

        // Scroll 36px: second line is 20px past start (center at edge + 24, top still 10px below header) -> already opacity 0
        scrollTop = 36;
        fireEvent.scroll(main);
        expect(secondLine.style.opacity).toBe("0");
    });
});
