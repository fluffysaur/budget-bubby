import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { AnimatedModal } from "../AnimatedModal";
import {
    isDialogOpen,
    isModalHandledPopstate,
    isModalHistoryState,
    markDialogClosing,
    pushModalHistoryState,
    registerOpenDialog,
    resetNativeBackState,
} from "../../../lib/nativeBack";

function simulateNativeBack() {
    // Clear modal history state to simulate browser popping the top entry
    window.history.replaceState({}, "", window.location.href);
    window.dispatchEvent(new PopStateEvent("popstate"));
}

describe("AnimatedModal native back navigation", () => {
    beforeEach(() => {
        resetNativeBackState();
        window.history.replaceState({}, "", "/spend");
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("closes a clean modal on native back (popstate)", () => {
        const onClose = vi.fn();
        render(
            <AnimatedModal isOpen={true} onClose={onClose} ariaLabel="Test">
                <div>Modal content</div>
            </AnimatedModal>,
        );

        expect(screen.getByText("Modal content")).toBeInTheDocument();

        act(() => {
            simulateNativeBack();
        });

        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("tells a listener added before the modal to leave back alone", () => {
        // Like App's: on window from page load, so it runs first
        const seen: boolean[] = [];
        const appListener = () => {
            seen.push(isDialogOpen() || isModalHandledPopstate());
        };
        window.addEventListener("popstate", appListener);
        const modal = (isOpen: boolean) => (
            <AnimatedModal isOpen={isOpen} onClose={vi.fn()} ariaLabel="Test">
                <div>Modal content</div>
            </AnimatedModal>
        );
        const { rerender } = render(modal(true));

        act(() => {
            simulateNativeBack();
        });
        rerender(modal(false));

        expect(seen).toEqual([true]);
        expect(isDialogOpen()).toBe(false);
        window.removeEventListener("popstate", appListener);
    });

    it("triggers discard warning on first back when dirty, and dismisses warning on second back", () => {
        const onClose = vi.fn();
        render(
            <AnimatedModal
                isOpen={true}
                onClose={onClose}
                isDirty={true}
                ariaLabel="Dirty form"
            >
                <input aria-label="Amount" defaultValue="10" />
            </AnimatedModal>,
        );

        act(() => {
            simulateNativeBack();
        });

        expect(onClose).not.toHaveBeenCalled();
        expect(
            screen.getByText("Discard unsaved changes?"),
        ).toBeInTheDocument();

        // Second native back dismisses the discard warning and keeps the form open
        act(() => {
            simulateNativeBack();
        });

        expect(onClose).not.toHaveBeenCalled();
        expect(
            screen.queryByText("Discard unsaved changes?"),
        ).not.toBeInTheDocument();
        expect(screen.getByLabelText("Amount")).toBeInTheDocument();
    });

    it("only closes the top-most modal when multiple modals are stacked", () => {
        const onCloseBottom = vi.fn();
        const onCloseTop = vi.fn();

        render(
            <>
                <AnimatedModal
                    isOpen={true}
                    onClose={onCloseBottom}
                    ariaLabel="Bottom"
                >
                    <div>Bottom modal</div>
                </AnimatedModal>
                <AnimatedModal
                    isOpen={true}
                    onClose={onCloseTop}
                    ariaLabel="Top"
                >
                    <div>Top modal</div>
                </AnimatedModal>
            </>,
        );

        act(() => {
            simulateNativeBack();
        });

        expect(onCloseTop).toHaveBeenCalledTimes(1);
        expect(onCloseBottom).not.toHaveBeenCalled();
    });

    it("does not close non-dismissible modals (closeOnEscape=false) on back", () => {
        const onClose = vi.fn();
        render(
            <AnimatedModal
                isOpen={true}
                onClose={onClose}
                closeOnEscape={false}
                ariaLabel="Locked"
            >
                <div>Locked modal</div>
            </AnimatedModal>,
        );

        act(() => {
            simulateNativeBack();
        });

        expect(onClose).not.toHaveBeenCalled();
        fireEvent.keyDown(window, { key: "Escape" });
        expect(onClose).not.toHaveBeenCalled();
    });

    it("gives a closing dialog's history entry to the one replacing it", () => {
        pushModalHistoryState("form");
        registerOpenDialog("form");
        pushModalHistoryState("picker");
        const unregisterPicker = registerOpenDialog("picker");
        const entries = window.history.length;

        // The picker is still playing its exit as the next dialog opens
        markDialogClosing("picker", true);
        pushModalHistoryState("create");
        unregisterPicker();

        expect(window.history.length).toBe(entries);
        expect(isModalHistoryState("create")).toBe(true);
    });

    it("stacks a dialog opened over one that stays open", () => {
        pushModalHistoryState("form");
        registerOpenDialog("form");
        const entries = window.history.length;
        pushModalHistoryState("picker");
        expect(window.history.length).toBe(entries + 1);
    });
});
