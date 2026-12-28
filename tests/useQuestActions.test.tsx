import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import type { ReactNode } from "react";
import {
    isQuestSelectable,
    useQuestActions,
} from "../src/hooks/useQuestActions";
import {
    clearHomeRecapRequest,
    hasPendingHomeRecap,
    onAppEvent,
} from "../src/lib/appEvents";
import type { Quest } from "../src/lib/bubby/quests";

const pet = vi.fn();

vi.mock("../src/hooks/useBubby", () => ({
    useBubby: () => ({ pet }),
}));

const quest = (id: Quest["id"], done = false): Quest => ({
    id,
    label: id,
    reward: "food",
    done,
});

function wrapper({ children }: { children: ReactNode }) {
    return <MemoryRouter initialEntries={["/"]}>{children}</MemoryRouter>;
}

function renderActions(onDone?: () => void) {
    return renderHook(
        () => ({ select: useQuestActions(onDone), loc: useLocation() }),
        { wrapper },
    );
}

describe("useQuestActions", () => {
    beforeEach(() => {
        pet.mockClear();
    });

    it("opens quick add for the log quest and then calls onDone", () => {
        const onDone = vi.fn();
        const listener = vi.fn();
        window.addEventListener("openQuickAdd", listener);
        const { result } = renderActions(onDone);

        result.current.select(quest("log"));

        expect(listener).toHaveBeenCalledTimes(1);
        expect(onDone).toHaveBeenCalledTimes(1);
        window.removeEventListener("openQuickAdd", listener);
    });

    it("pets Bubby without calling onDone (sheet stays open)", () => {
        const onDone = vi.fn();
        const { result } = renderActions(onDone);

        result.current.select(quest("pet"));

        expect(pet).toHaveBeenCalledTimes(1);
        expect(onDone).not.toHaveBeenCalled();
    });

    it.each<[Quest["id"], string]>([
        ["balances", "/accounts?tab=accounts"],
        ["cards", "/accounts?tab=credit_cards"],
        ["sweep", "/expenses"],
    ])("navigates for the %s quest", (id, path) => {
        const onDone = vi.fn();
        const { result } = renderActions(onDone);

        act(() => result.current.select(quest(id)));

        expect(onDone).toHaveBeenCalledTimes(1);
        // MemoryRouter's navigator pushes onto its history
        const { pathname, search } = result.current.loc;
        expect(pathname + search).toBe(path);
    });

    it("opens the Inbox sheet for the inbox quest without navigating", () => {
        const handler = vi.fn();
        const off = onAppEvent("inbox:open", handler);
        const onDone = vi.fn();
        const { result } = renderActions(onDone);

        act(() => result.current.select(quest("inbox")));

        expect(handler).toHaveBeenCalledTimes(1);
        expect(onDone).toHaveBeenCalledTimes(1);
        expect(result.current.loc.pathname).toBe("/");
        off();
    });

    it("goes Home and asks the carousel to open the recap sheet", () => {
        const handler = vi.fn();
        const off = onAppEvent("home:open-recap", handler);
        const onDone = vi.fn();
        const { result } = renderActions(onDone);

        act(() => result.current.select(quest("recap")));

        expect(handler).toHaveBeenCalledTimes(1);
        expect(result.current.loc.pathname).toBe("/");
        expect(hasPendingHomeRecap()).toBe(true);
        expect(onDone).toHaveBeenCalledTimes(1);
        off();
        clearHomeRecapRequest();
    });

    it("ignores quests that are already done", () => {
        const onDone = vi.fn();
        const { result } = renderActions(onDone);

        result.current.select(quest("pet", true));

        expect(pet).not.toHaveBeenCalled();
        expect(onDone).not.toHaveBeenCalled();
    });

    it("recap quest is only selectable while the recap card is due", () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        try {
            // Wednesday: recap card still shown
            vi.setSystemTime(new Date("2026-11-11T04:00:00.000Z"));
            expect(isQuestSelectable(quest("recap"))).toBe(true);
            // Thursday: recap card gone
            vi.setSystemTime(new Date("2026-11-12T04:00:00.000Z"));
            expect(isQuestSelectable(quest("recap"))).toBe(false);
            expect(isQuestSelectable(quest("inbox"))).toBe(true);
        } finally {
            vi.useRealTimers();
        }
    });
});
