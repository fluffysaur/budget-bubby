import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { EmojiPicker } from "../EmojiPicker";
import { EMOJI_PRESETS } from "../../../lib/emojiPresets";

const openPicker = () =>
    fireEvent.click(screen.getByRole("button", { name: /Goal emoji/ }));

describe("EmojiPicker", () => {
    it("shows the current emoji on a closed trigger", () => {
        render(
            <EmojiPicker
                value="💍"
                onChange={() => {}}
                ariaLabel="Goal emoji"
            />,
        );
        const trigger = screen.getByRole("button", { name: /Goal emoji/ });
        expect(trigger).toHaveTextContent("💍");
        expect(trigger).toHaveAttribute("aria-expanded", "false");
        expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("opens a grid of every preset with the current one pressed", () => {
        render(
            <EmojiPicker
                value="💍"
                onChange={() => {}}
                ariaLabel="Goal emoji"
            />,
        );
        openPicker();

        const dialog = screen.getByRole("dialog", { name: "Pick an emoji" });
        const cells = dialog.querySelectorAll("button");
        expect(cells).toHaveLength(EMOJI_PRESETS.length);
        const pressed = dialog.querySelectorAll('[aria-pressed="true"]');
        expect(pressed).toHaveLength(1);
        expect(pressed[0]).toHaveTextContent("💍");
    });

    it("sets the picked emoji and closes", () => {
        const onChange = vi.fn();
        render(
            <EmojiPicker
                value="🎯"
                onChange={onChange}
                ariaLabel="Goal emoji"
            />,
        );
        openPicker();
        fireEvent.click(screen.getByRole("button", { name: "Pet" }));

        expect(onChange).toHaveBeenCalledWith("🐶");
        expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("pins a custom emoji that is not a preset, pressed and first", () => {
        render(
            <EmojiPicker
                value="🦖"
                onChange={() => {}}
                ariaLabel="Goal emoji"
            />,
        );
        openPicker();

        const cells = screen.getByRole("dialog").querySelectorAll("button");
        expect(cells).toHaveLength(EMOJI_PRESETS.length + 1);
        expect(cells[0]).toHaveTextContent("🦖");
        expect(cells[0]).toHaveAttribute("aria-pressed", "true");
    });

    it("closes on Escape without changing and keeps Escape from the modal", () => {
        const onChange = vi.fn();
        const onWindowKey = vi.fn();
        window.addEventListener("keydown", onWindowKey);
        render(
            <EmojiPicker
                value="🎯"
                onChange={onChange}
                ariaLabel="Goal emoji"
            />,
        );
        openPicker();
        fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });

        expect(screen.queryByRole("dialog")).toBeNull();
        expect(onChange).not.toHaveBeenCalled();
        expect(onWindowKey).not.toHaveBeenCalled();
        window.removeEventListener("keydown", onWindowKey);
    });

    it("closes on a press outside", () => {
        render(
            <div>
                <p>outside</p>
                <EmojiPicker
                    value="🎯"
                    onChange={() => {}}
                    ariaLabel="Goal emoji"
                />
            </div>,
        );
        openPicker();
        fireEvent.pointerDown(screen.getByText("outside"));
        expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("moves focus with arrow keys across the grid", () => {
        render(
            <EmojiPicker
                value="🎯"
                onChange={() => {}}
                ariaLabel="Goal emoji"
            />,
        );
        openPicker();
        const cells = screen.getByRole("dialog").querySelectorAll("button");
        const start = Array.from(cells).findIndex(
            (c) => c.getAttribute("aria-pressed") === "true",
        );
        expect(cells[start]).toHaveFocus();

        fireEvent.keyDown(cells[start], { key: "ArrowRight" });
        expect(cells[start + 1]).toHaveFocus();
        fireEvent.keyDown(cells[start + 1], { key: "ArrowDown" });
        expect(cells[start + 7]).toHaveFocus();
    });
});
