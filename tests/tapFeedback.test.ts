import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { feedback } from "../src/lib/delight/feedback";
import {
    handleTap,
    initTapFeedback,
    tapCueFor,
} from "../src/lib/delight/tapFeedback";
import { haptics } from "../src/lib/haptics";

function mount(html: string): HTMLElement {
    document.body.innerHTML = html;
    return document.body.querySelector<HTMLElement>("[data-tap]")!;
}

describe("tapCueFor", () => {
    it.each([
        ["a plain button opens", "<button data-tap>Edit</button>", "open"],
        ["a link opens", '<a href="/x" data-tap>Goals</a>', "open"],
        ["a close button closes", '<button aria-label="Close Edit" data-tap />', "close"],
        ["Cancel closes", "<button data-tap>Cancel</button>", "close"],
        ["an open disclosure closes", '<button aria-expanded="true" data-tap>More</button>', "close"],
        ["a shut one opens", '<button aria-expanded="false" data-tap>More</button>', "open"],
        ["a switch that is off", '<button role="switch" aria-checked="false" data-tap />', "switch-on"],
        ["a switch that is on", '<button role="switch" aria-checked="true" data-tap />', "switch-off"],
        ["another tab", '<button role="tab" aria-selected="false" data-tap />', "tab"],
        ["an option", '<button role="option" data-tap />', "chip"],
        ["a pressed chip", '<button aria-pressed="false" data-tap />', "chip"],
        ["a form's submit waits for the save", '<form><button type="submit" data-tap>Save</button></form>', "press"],
        ["an icon inside a button", "<button>Edit<i data-tap></i></button>", "open"],
        ["an override", '<button data-feel="press" data-tap>Delete</button>', "press"],
    ])("%s", (_name, html, cue) => {
        expect(tapCueFor(mount(html))).toBe(cue);
    });

    it.each([
        ["plain content", "<p data-tap>Text</p>"],
        ["a text field", '<input type="text" data-tap />'],
        ["a disabled button", "<button disabled data-tap>Save</button>"],
        ["an aria-disabled button", '<button aria-disabled="true" data-tap />'],
        ["the open tab", '<button role="tab" aria-selected="true" data-tap />'],
        ["the open page", '<button aria-current="page" data-tap />'],
        ["a silenced area", '<div data-feel="none"><button data-tap /></div>'],
    ])("stays silent for %s", (_name, html) => {
        expect(tapCueFor(mount(html))).toBeNull();
    });

    it("reads a native checkbox after the browser has flipped it", () => {
        expect(
            tapCueFor(mount('<input type="checkbox" checked data-tap />')),
        ).toBe("switch-on");
    });
});

describe("handleTap", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        localStorage.clear();
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it("fills in both channels when the control has no cue", () => {
        const fill = vi.spyOn(feedback, "fill");
        handleTap(mount("<button data-tap>Edit</button>"));
        vi.runAllTimers();
        expect(fill).toHaveBeenCalledWith("open", { sound: true, haptic: true });
    });

    it("adds nothing on top of a control's own cue", () => {
        const fill = vi.spyOn(feedback, "fill");
        handleTap(mount("<button data-tap>Add</button>"));
        feedback.routine("fab");
        vi.runAllTimers();
        expect(fill).toHaveBeenCalledWith("open", {
            sound: false,
            haptic: false,
        });
    });

    it("adds only the sound when the control just vibrates", () => {
        const fill = vi.spyOn(feedback, "fill");
        handleTap(mount("<button data-tap>Next</button>"));
        haptics.tick();
        vi.runAllTimers();
        expect(fill).toHaveBeenCalledWith("open", {
            sound: true,
            haptic: false,
        });
    });

    it("ignores clicks made by code", () => {
        const fill = vi.spyOn(feedback, "fill");
        const stop = initTapFeedback();
        mount("<button data-tap>Edit</button>").click();
        vi.runAllTimers();
        stop();
        expect(fill).not.toHaveBeenCalled();
    });
});
