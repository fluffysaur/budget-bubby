import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ShareSlider } from "../ShareSlider";

// jsdom has no PointerEvent, so fireEvent would drop the coordinates
class TestPointerEvent extends MouseEvent {
    pointerId: number;
    pointerType: string;
    constructor(type: string, init: PointerEventInit = {}) {
        super(type, init);
        this.pointerId = init.pointerId ?? 1;
        this.pointerType = init.pointerType ?? "touch";
    }
}
vi.stubGlobal("PointerEvent", TestPointerEvent);

function setup(start: number, limit?: number) {
    const onChange = vi.fn();
    function Host() {
        const [value, setValue] = useState(start);
        return (
            <ShareSlider
                label="Food share"
                value={value}
                limit={limit}
                onValueChange={(v) => {
                    onChange(v);
                    setValue(v);
                }}
            />
        );
    }
    render(<Host />);
    const slider = screen.getByRole("slider", { name: "Food share" });
    const bar = slider.parentElement!;
    // 600px wide, so 10px is 1%
    bar.getBoundingClientRect = () =>
        ({ left: 0, width: 600, top: 0, height: 48 }) as DOMRect;
    const at = (x: number, y = 10) => ({
        clientX: x,
        clientY: y,
        pointerId: 1,
        pointerType: "touch",
    });
    return { onChange, slider, bar, at };
}

describe("ShareSlider", () => {
    it("snaps a tap and a sideways drag to 5%", () => {
        const { slider, bar, at } = setup(17);
        expect(slider).toHaveAttribute("aria-valuetext", "17%");
        fireEvent.pointerDown(bar, at(231));
        expect(slider).toHaveAttribute("aria-valuetext", "17%");
        fireEvent.pointerUp(bar, at(231));
        expect(slider).toHaveAttribute("aria-valuetext", "25%");

        fireEvent.pointerDown(bar, at(250));
        fireEvent.pointerMove(bar, at(410));
        expect(slider).toHaveAttribute("aria-valuetext", "40%");
        fireEvent.pointerUp(bar, at(410));
    });

    it("ignores a swipe that scrolls the page", () => {
        const { onChange, bar, at } = setup(15);
        fireEvent.pointerDown(bar, at(400, 10));
        fireEvent.pointerMove(bar, at(404, 40));
        fireEvent.pointerUp(bar, at(404, 90));
        fireEvent.pointerDown(bar, at(400, 10));
        fireEvent.pointerCancel(bar, at(400, 10));
        fireEvent.pointerUp(bar, at(400, 10));
        expect(onChange).not.toHaveBeenCalled();
    });

    it("stops at the limit", () => {
        const { slider, bar, at } = setup(25, 28);
        const plus = screen.getByRole("button", {
            name: "Increase Food share",
        });
        fireEvent.click(plus);
        expect(slider).toHaveAttribute("aria-valuetext", "28%");
        expect(plus).toBeDisabled();
        fireEvent.pointerDown(bar, at(550));
        fireEvent.pointerUp(bar, at(550));
        expect(slider).toHaveAttribute("aria-valuetext", "28%");
    });

    it("steps past the end of the bar", () => {
        const { slider } = setup(60);
        fireEvent.click(
            screen.getByRole("button", { name: "Increase Food share" }),
        );
        expect(slider).toHaveAttribute("aria-valuetext", "65%");
    });
});
