import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { Input } from "../../ui/Input";
import { useSwipe, type SwipeRelease } from "../useSwipe";

// jsdom's own drops the pointer details
class TestPointerEvent extends MouseEvent {
    pointerId: number;
    pointerType: string;
    isPrimary: boolean;
    constructor(type: string, init: PointerEventInit = {}) {
        super(type, init);
        this.pointerId = init.pointerId ?? 0;
        this.pointerType = init.pointerType ?? "";
        this.isPrimary = init.isPrimary ?? false;
    }
}

function Swipeable({
    onDrag,
    onRelease,
}: {
    onDrag: (x: number) => void;
    onRelease: (release: SwipeRelease) => void;
}) {
    const swipe = useSwipe({ enabled: true, axis: "x", onDrag, onRelease });
    return (
        <div data-testid="target" {...swipe}>
            <Input aria-label="Name" />
        </div>
    );
}

function setup() {
    const onDrag = vi.fn();
    const onRelease = vi.fn();
    render(<Swipeable onDrag={onDrag} onRelease={onRelease} />);
    const target = screen.getByTestId("target");
    const at = (clientX: number, buttons: number) => ({
        pointerId: 1,
        pointerType: "mouse",
        isPrimary: true,
        button: 0,
        clientX,
        clientY: 50,
        buttons,
    });
    return {
        onDrag,
        onRelease,
        target,
        at,
        down: (x: number) => fireEvent.pointerDown(target, at(x, 1)),
        move: (x: number, buttons = 1) =>
            fireEvent.pointerMove(target, at(x, buttons)),
        up: (x: number) => fireEvent.pointerUp(target, at(x, 0)),
    };
}

describe("useSwipe with a mouse", () => {
    beforeEach(() => {
        vi.stubGlobal("PointerEvent", TestPointerEvent);
    });
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it("keeps the swipe through a no-button move in the same place", () => {
        const { onDrag, onRelease, down, move, up } = setup();
        down(300);
        move(270);
        // WebKit's own move, sent when the page changes under the mouse
        move(270, 0);
        move(100);
        expect(onDrag).toHaveBeenLastCalledWith(-200, 0, expect.anything());
        up(100);
        expect(onRelease).toHaveBeenCalledTimes(1);
        expect(onRelease.mock.calls[0][0].direction).toBe("left");
    });

    it("springs back when the button was let go out of sight", () => {
        const { onDrag, onRelease, down, move, up } = setup();
        down(300);
        move(100);
        move(140, 0);
        expect(onRelease).toHaveBeenCalledTimes(1);
        expect(onRelease).toHaveBeenCalledWith(
            expect.objectContaining({ direction: null, x: -200 }),
        );
        onDrag.mockClear();
        move(160, 0);
        up(160);
        expect(onDrag).not.toHaveBeenCalled();
        expect(onRelease).toHaveBeenCalledTimes(1);
    });

    it("stops the browser dragging selected text during a swipe", () => {
        const { target, down, move, up } = setup();
        down(300);
        move(270);
        // False when cancelled
        expect(fireEvent.dragStart(target)).toBe(false);
        up(100);
        expect(fireEvent.dragStart(target)).toBe(true);
    });

    it("leaves text in a field draggable", () => {
        const { at } = setup();
        const field = screen.getByLabelText("Name");
        fireEvent.pointerDown(field, at(300, 1));
        expect(fireEvent.dragStart(field)).toBe(true);
    });
});
