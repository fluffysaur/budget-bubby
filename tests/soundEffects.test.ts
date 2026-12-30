import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
    UI_TAP_SOUNDS_STORAGE_KEY,
    isUiTapSoundsEnabled,
    playBubbyChirp,
    playBudgetExceededSound,
    playBudgetWarningSound,
    playChaChingSound,
    playChomp,
    playCloudPuff,
    playHeadPatCoo,
    playKeypadBackspace,
    playKeypadTap,
    playNoSpendStamp,
    playOrbPluck,
    playQuestCheck,
    playSnackHop,
    playSoftPop,
    playStarTwinkle,
    playSuccessSound,
    playSwitchClick,
    playTabPop,
    readUiTapSoundsPreference,
    setUiTapSoundsEnabled,
} from "../src/lib/soundEffects";

describe("Sound Effects Engine", () => {
    it("executes audio chimes and cozy sounds without throwing", () => {
        expect(() => playChaChingSound()).not.toThrow();
        expect(() => playBudgetWarningSound()).not.toThrow();
        expect(() => playBudgetExceededSound()).not.toThrow();
        expect(() => playSoftPop()).not.toThrow();
        expect(() => playSuccessSound()).not.toThrow();
        expect(() => playChomp()).not.toThrow();
        expect(() => playTabPop()).not.toThrow();
        expect(() => playTabPop(2)).not.toThrow();
        expect(() => playSwitchClick()).not.toThrow();
        expect(() => playOrbPluck()).not.toThrow();
        expect(() => playCloudPuff()).not.toThrow();
        expect(() => playStarTwinkle()).not.toThrow();
        expect(() => playKeypadTap(5)).not.toThrow();
        expect(() => playKeypadBackspace()).not.toThrow();
        expect(() => playSnackHop()).not.toThrow();
        expect(() => playBubbyChirp()).not.toThrow();
        expect(() => playBubbyChirp(1)).not.toThrow();
        expect(() => playHeadPatCoo()).not.toThrow();
        expect(() => playHeadPatCoo(1)).not.toThrow();
        expect(() => playNoSpendStamp()).not.toThrow();
        expect(() => playQuestCheck()).not.toThrow();
    });
});

describe("Soft pop and success chime gating", () => {
    const oscillators = vi.fn();

    function param() {
        return {
            setValueAtTime: vi.fn(),
            exponentialRampToValueAtTime: vi.fn(),
        };
    }

    class FakeAudioContext {
        state = "running";
        currentTime = 0;
        destination = {};
        resume() {
            return Promise.resolve();
        }
        createOscillator() {
            oscillators();
            return {
                type: "sine",
                frequency: param(),
                connect: vi.fn(),
                start: vi.fn(),
                stop: vi.fn(),
            };
        }
        createGain() {
            return { gain: param(), connect: vi.fn() };
        }
    }

    const original = (window as unknown as { AudioContext?: unknown })
        .AudioContext;

    beforeEach(() => {
        localStorage.clear();
        oscillators.mockClear();
        Object.defineProperty(window, "AudioContext", {
            value: FakeAudioContext,
            writable: true,
            configurable: true,
        });
    });

    afterEach(() => {
        Object.defineProperty(window, "AudioContext", {
            value: original,
            writable: true,
            configurable: true,
        });
    });

    it("stays silent when sound is muted", () => {
        localStorage.setItem(
            "bb_notif_prefs_mem-1",
            JSON.stringify({ sound_enabled: false }),
        );
        playSoftPop();
        playSuccessSound();
        expect(oscillators).not.toHaveBeenCalled();
    });

    it("plays one blip for the pop and a three-note arpeggio for success", () => {
        playSoftPop();
        expect(oscillators).toHaveBeenCalledTimes(1);
        playSuccessSound();
        expect(oscillators).toHaveBeenCalledTimes(4);
    });

    it("isUiTapSoundsEnabled respects both master sound_enabled and bb_ui_tap_sounds_v1", () => {
        expect(readUiTapSoundsPreference()).toBe(true);
        expect(isUiTapSoundsEnabled()).toBe(true);

        setUiTapSoundsEnabled(false);
        expect(localStorage.getItem(UI_TAP_SOUNDS_STORAGE_KEY)).toBe("false");
        expect(readUiTapSoundsPreference()).toBe(false);
        expect(isUiTapSoundsEnabled()).toBe(false);

        setUiTapSoundsEnabled(true);
        expect(isUiTapSoundsEnabled()).toBe(true);

        localStorage.setItem(
            "bb_notif_prefs_mem-1",
            JSON.stringify({ sound_enabled: false }),
        );
        expect(isUiTapSoundsEnabled()).toBe(false);
    });

    it("mutes UI tap sounds when bb_ui_tap_sounds_v1 is false while keeping Bubby and milestone chimes active", () => {
        setUiTapSoundsEnabled(false);

        playTabPop();
        playSwitchClick();
        playOrbPluck();
        playCloudPuff();
        playStarTwinkle();
        playKeypadTap(3);
        playKeypadBackspace();
        expect(oscillators).not.toHaveBeenCalled();

        playBubbyChirp(1);
        playHeadPatCoo(0);
        playNoSpendStamp();
        playQuestCheck();
        playSnackHop();
        playChaChingSound();
        playSuccessSound();
        expect(oscillators).toHaveBeenCalled();
    });
});
