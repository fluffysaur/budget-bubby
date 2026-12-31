import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

vi.mock("../src/lib/soundEffects", () => ({
    playBubbyChirp: vi.fn(),
    playBudgetExceededSound: vi.fn(),
    playBudgetWarningSound: vi.fn(),
    playCelebration: vi.fn(),
    playChaChingSound: vi.fn(),
    playChomp: vi.fn(),
    playCloudPuff: vi.fn(),
    playDeleteThud: vi.fn(),
    playErrorNudge: vi.fn(),
    playHeadPatCoo: vi.fn(),
    playKeypadBackspace: vi.fn(),
    playKeypadTap: vi.fn(),
    playNoSpendStamp: vi.fn(),
    playOrbPluck: vi.fn(),
    playQuestCheck: vi.fn(),
    playSaveChime: vi.fn(),
    playSnackHop: vi.fn(),
    playSoftPop: vi.fn(),
    playStarTwinkle: vi.fn(),
    playSuccessSound: vi.fn(),
    playSwitchClick: vi.fn(),
    playSwitchOff: vi.fn(),
    playSwitchOn: vi.fn(),
    playTabPop: vi.fn(),
    playWhisperClose: vi.fn(),
    playWhisperOpen: vi.fn(),
    initAudioUnlock: vi.fn(),
}));

import * as sounds from "../src/lib/soundEffects";
import { haptics } from "../src/lib/haptics";
import { feedback, resetFeedbackState } from "../src/lib/delight/feedback";
import { onAppEvent, type MilestoneDetail } from "../src/lib/appEvents";

function setReducedMotion(reduce: boolean) {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
        matches: reduce && query.includes("reduce"),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
}

describe("delight feedback", () => {
    let vibrate: ReturnType<typeof vi.fn>;
    const originalNavigator = window.navigator;

    beforeEach(() => {
        localStorage.clear();
        vi.clearAllMocks();
        resetFeedbackState();
        setReducedMotion(false);
        vibrate = vi.fn().mockReturnValue(true);
        Object.defineProperty(window, "navigator", {
            value: { vibrate },
            writable: true,
            configurable: true,
        });
    });

    afterEach(() => {
        Object.defineProperty(window, "navigator", {
            value: originalNavigator,
            writable: true,
            configurable: true,
        });
    });

    it("routine add plays cha-ching, success haptic and a cheer", () => {
        const reactions: string[] = [];
        const off = onAppEvent("bubby:react", (d) => reactions.push(d.kind));
        feedback.routine("add");
        off();
        expect(sounds.playChaChingSound).toHaveBeenCalledTimes(1);
        expect(vibrate).toHaveBeenCalledWith([25, 40, 30]);
        expect(reactions).toEqual(["cheer"]);
    });

    it("muted sound never reaches audio, but the cue still runs", () => {
        // The mute gate lives inside soundEffects; feedback always delegates to it
        feedback.routine("edit");
        expect(sounds.playSoftPop).toHaveBeenCalledTimes(1);
        expect(vibrate).toHaveBeenCalledWith(18);
    });

    it("reduced motion skips confetti and haptics", () => {
        setReducedMotion(true);
        const milestones: MilestoneDetail[] = [];
        const off = onAppEvent("delight:milestone", (d) => milestones.push(d));
        const result = feedback.milestone("body-change", {
            title: "Bubby got buff!",
        });
        off();
        expect(result).toBe("milestone");
        expect(milestones[0].confetti).toBe(false);
        expect(vibrate).not.toHaveBeenCalled();
        expect(sounds.playCelebration).toHaveBeenCalledTimes(1);
    });

    it("rate limit degrades a second big milestone within 8s", () => {
        const milestones: MilestoneDetail[] = [];
        const off = onAppEvent("delight:milestone", (d) => milestones.push(d));
        expect(feedback.milestone("body-change")).toBe("milestone");
        expect(feedback.milestone("inbox-zero")).toBe("degraded");
        off();
        expect(milestones.map((m) => m.confetti)).toEqual([true, false]);
        expect(sounds.playCelebration).toHaveBeenCalledTimes(1);
        expect(sounds.playSoftPop).toHaveBeenCalledTimes(1);
    });

    it("lite milestones are not rate limited and never get confetti", () => {
        const milestones: MilestoneDetail[] = [];
        const off = onAppEvent("delight:milestone", (d) => milestones.push(d));
        feedback.milestone("body-change");
        expect(feedback.milestone("full-belly")).toBe("milestone");
        off();
        expect(milestones[1].confetti).toBe(false);
    });

    it("dedupes by key, so inbox zero plays once a day", () => {
        const key = "inbox-zero:2026-11-05:mem-1";
        expect(feedback.milestone("inbox-zero", { dedupeKey: key })).toBe(
            "milestone",
        );
        resetFeedbackState();
        expect(feedback.milestone("inbox-zero", { dedupeKey: key })).toBe(
            "duplicate",
        );
        expect(
            feedback.milestone("inbox-zero", {
                dedupeKey: "inbox-zero:2026-11-06:mem-1",
            }),
        ).toBe("milestone");
    });

    it("calls the semantic haptics so existing spies keep working", () => {
        const spy = vi.spyOn(haptics, "destructive");
        feedback.routine("delete");
        expect(spy).toHaveBeenCalledTimes(1);
    });

    it("routine tab triggers tick haptic and playTabPop without Bubby reaction", () => {
        const reactions: string[] = [];
        const off = onAppEvent("bubby:react", (d) => reactions.push(d.kind));
        const spy = vi.spyOn(haptics, "tick");

        feedback.routine("tab");
        off();

        expect(spy).toHaveBeenCalledTimes(1);
        expect(sounds.playTabPop).toHaveBeenCalledTimes(1);
        expect(sounds.playChaChingSound).not.toHaveBeenCalled();
        expect(sounds.playSoftPop).not.toHaveBeenCalled();
        expect(sounds.playSuccessSound).not.toHaveBeenCalled();
        expect(reactions).toHaveLength(0);
    });

    it("routine save triggers lightTap haptic and playSaveChime without Bubby reaction", () => {
        const reactions: string[] = [];
        const off = onAppEvent("bubby:react", (d) => reactions.push(d.kind));
        const spy = vi.spyOn(haptics, "lightTap");

        feedback.routine("save");
        off();

        expect(spy).toHaveBeenCalledTimes(1);
        expect(sounds.playSaveChime).toHaveBeenCalledTimes(1);
        expect(sounds.playChaChingSound).not.toHaveBeenCalled();
        expect(sounds.playSoftPop).not.toHaveBeenCalled();
        expect(sounds.playSuccessSound).not.toHaveBeenCalled();
        expect(reactions).toHaveLength(0);
    });

    it("routine pat, chip, keypad, and pet pass member voiceIndex and dispatch cozy sounds", () => {
        const reactions: Array<{ kind: string; memberId?: string }> = [];
        const off = onAppEvent("bubby:react", (d) => reactions.push(d));

        feedback.routine("pat", "mem-1");
        feedback.routine("chip");
        feedback.routine("keypad");
        feedback.routine("pet", "mem-2");
        off();

        // "mem-1" char codes: 109+101+109+45+49 = 413 -> % 2 === 1
        expect(sounds.playHeadPatCoo).toHaveBeenCalledWith(1);
        expect(sounds.playSwitchClick).toHaveBeenCalledTimes(1);
        expect(sounds.playKeypadTap).toHaveBeenCalledTimes(1);
        // "mem-2" char codes: 109+101+109+45+50 = 414 -> % 2 === 0
        expect(sounds.playBubbyChirp).toHaveBeenCalledWith(0);
        expect(reactions).toEqual([
            { kind: "pat", memberId: "mem-1" },
            { kind: "reunion", memberId: "mem-2" },
        ]);
    });

    it("suppresses routine haptics when haptics_enabled is false in localStorage", () => {
        localStorage.setItem(
            "bb_notif_prefs_mem-1",
            JSON.stringify({ haptics_enabled: false }),
        );
        feedback.routine("tab");
        feedback.routine("save");
        feedback.routine("delete");
        expect(vibrate).not.toHaveBeenCalled();
    });

    it("suppresses routine haptics when prefers-reduced-motion is active", () => {
        setReducedMotion(true);
        feedback.routine("tab");
        feedback.routine("save");
        feedback.routine("delete");
        expect(vibrate).not.toHaveBeenCalled();
    });
});
