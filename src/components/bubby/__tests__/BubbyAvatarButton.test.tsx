import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { BubbyAvatarButton } from "../BubbyAvatarButton";
import * as useBubbyModule from "../../../hooks/useBubby";
import * as appEvents from "../../../lib/appEvents";
import type { Quest } from "../../../lib/bubby/quests";

type BubbyState = ReturnType<typeof useBubbyModule.useBubby>;

const quest = (id: Quest["id"], done: boolean): Quest => ({
    id,
    label: id,
    reward: "food",
    done,
});

function mockBubby(overrides: Partial<BubbyState> = {}) {
    const pet = vi.fn();
    vi.spyOn(useBubbyModule, "useBubby").mockReturnValue({
        isMemberLoading: false,
        body: "regular",
        mood: "normal",
        reaction: null,
        penguins: [],
        fedToday: new Set(),
        dailyQuests: [],
        me: { id: "mem-1" },
        members: [],
        hatched: true,
        isReady: true,
        onboardingQuests: [],
        pet,
        ...overrides,
    } as unknown as BubbyState);
    return pet;
}

describe("BubbyAvatarButton", () => {
    afterEach(() => vi.restoreAllMocks());

    it("opens the sheet on tap without petting", () => {
        const pet = mockBubby();
        const emit = vi.spyOn(appEvents, "emitAppEvent");
        render(<BubbyAvatarButton />);

        fireEvent.click(screen.getByTestId("bubby-avatar"));

        expect(emit).toHaveBeenCalledWith("bubby:open-sheet", {});
        expect(pet).not.toHaveBeenCalled();
    });

    it("draws a portrait, with the mood in the face only", () => {
        mockBubby({ mood: "missyou" });
        const { container, rerender } = render(<BubbyAvatarButton />);
        expect(container.querySelector("svg.bubby")).toHaveClass("absolute");
        expect(container.querySelector("[data-overlay]")).toBeNull();

        mockBubby({ mood: "teary" });
        rerender(<BubbyAvatarButton />);
        expect(
            container.querySelector('[data-overlay="tears"]'),
        ).toBeInTheDocument();
    });

    it("shows a tasks dot while my daily quests are pending", () => {
        mockBubby({ dailyQuests: [quest("log", true), quest("pet", false)] });
        render(<BubbyAvatarButton />);

        expect(screen.getByTestId("bubby-tasks-dot")).toBeInTheDocument();
        expect(screen.getByTestId("bubby-avatar")).toHaveAccessibleName(
            "Bubby, tasks to do",
        );
    });

    it("swaps the dot for a tick once all daily quests are done", () => {
        mockBubby({ dailyQuests: [quest("log", true), quest("pet", true)] });
        render(<BubbyAvatarButton />);

        expect(screen.queryByTestId("bubby-tasks-dot")).not.toBeInTheDocument();
        expect(screen.getByTestId("bubby-done-badge")).toBeInTheDocument();
        expect(screen.getByTestId("bubby-avatar")).toHaveAccessibleName(
            "Bubby, all done",
        );
    });

    it("hides the dot until data is ready", () => {
        mockBubby({ isReady: false, dailyQuests: [quest("log", false)] });
        render(<BubbyAvatarButton />);

        expect(screen.queryByTestId("bubby-done-badge")).toBeNull();
        expect(screen.queryByTestId("bubby-tasks-dot")).not.toBeInTheDocument();
        expect(screen.getByTestId("bubby-avatar")).toHaveAccessibleName(
            "Bubby",
        );
    });

    it("hides the dot while loading or before hatching", () => {
        mockBubby({
            isMemberLoading: true,
            dailyQuests: [quest("log", false)],
        });
        const { unmount } = render(<BubbyAvatarButton />);
        expect(screen.queryByTestId("bubby-tasks-dot")).not.toBeInTheDocument();
        unmount();

        mockBubby({ hatched: false, dailyQuests: [quest("log", false)] });
        render(<BubbyAvatarButton />);
        expect(screen.queryByTestId("bubby-tasks-dot")).not.toBeInTheDocument();
    });
});
