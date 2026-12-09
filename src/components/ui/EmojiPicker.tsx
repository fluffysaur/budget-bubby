import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { m, AnimatePresence } from "motion/react";
import { pop } from "../../lib/motion";
import { EMOJI_PRESETS, type EmojiOption } from "../../lib/emojiPresets";

const COLUMNS = 6;

export interface EmojiPickerProps {
    value: string;
    onChange: (emoji: string) => void;
    /** Accessible name of the trigger, e.g. "Goal emoji". */
    ariaLabel: string;
    options?: readonly EmojiOption[];
    className?: string;
}

/**
 * Tap-only emoji field: a button showing the current emoji that opens a
 * 6-column grid popover. A value outside `options` is pinned as the first
 * cell so an existing custom emoji can be kept.
 *
 * The popover renders inline (not portalled) so it stays inside a modal's
 * focus trap, and stops Escape from also closing that modal.
 */
export function EmojiPicker({
    value,
    onChange,
    ariaLabel,
    options = EMOJI_PRESETS,
    className = "",
}: EmojiPickerProps) {
    const [isOpen, setIsOpen] = useState(false);
    const rootRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const gridRef = useRef<HTMLDivElement>(null);
    const dialogId = useId();

    const cells = useMemo<EmojiOption[]>(
        () =>
            value && !options.some((o) => o.emoji === value)
                ? [{ emoji: value, label: "Current emoji" }, ...options]
                : [...options],
        [value, options],
    );

    const close = (restoreFocus: boolean) => {
        setIsOpen(false);
        if (restoreFocus) triggerRef.current?.focus();
    };

    useEffect(() => {
        if (!isOpen) return;
        const selected =
            gridRef.current?.querySelector<HTMLButtonElement>(
                '[aria-pressed="true"]',
            ) ?? gridRef.current?.querySelector<HTMLButtonElement>("button");
        selected?.focus();

        const handlePointerDown = (e: PointerEvent) => {
            if (!rootRef.current?.contains(e.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener("pointerdown", handlePointerDown);
        return () =>
            document.removeEventListener("pointerdown", handlePointerDown);
    }, [isOpen]);

    const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
        if (e.key === "Escape") {
            e.stopPropagation();
            e.nativeEvent.stopImmediatePropagation();
            close(true);
            return;
        }
        const step: Record<string, number> = {
            ArrowRight: 1,
            ArrowLeft: -1,
            ArrowDown: COLUMNS,
            ArrowUp: -COLUMNS,
        };
        if (!(e.key in step)) return;
        const buttons = Array.from(
            gridRef.current?.querySelectorAll<HTMLButtonElement>("button") ??
                [],
        );
        const index = buttons.indexOf(e.target as HTMLButtonElement);
        const next = buttons[index + step[e.key]];
        if (index === -1 || !next) return;
        e.preventDefault();
        next.focus();
    };

    return (
        <div ref={rootRef} className={`relative shrink-0 ${className}`}>
            <button
                ref={triggerRef}
                type="button"
                aria-label={`${ariaLabel}: ${value}`}
                aria-haspopup="dialog"
                aria-expanded={isOpen}
                aria-controls={isOpen ? dialogId : undefined}
                onClick={() => setIsOpen((open) => !open)}
                className="flex h-12 w-14 cursor-pointer items-center justify-center rounded-xl border-2 border-(--border-ink) bg-(--accent-lilac-subtle) text-2xl shadow-cute-sm transition-press"
            >
                {value}
            </button>

            <AnimatePresence>
                {isOpen && (
                    <m.div
                        key="emoji-picker"
                        id={dialogId}
                        role="dialog"
                        aria-label="Pick an emoji"
                        onKeyDown={handleKeyDown}
                        {...pop}
                        className="absolute top-full left-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] origin-top-left rounded-2xl border-2 border-(--border-ink) bg-(--bg-card) p-2.5 shadow-cute"
                    >
                        <div ref={gridRef} className="grid grid-cols-6 gap-1">
                            {cells.map((cell) => {
                                const selected = cell.emoji === value;
                                return (
                                    <button
                                        key={cell.emoji}
                                        type="button"
                                        aria-label={cell.label}
                                        aria-pressed={selected}
                                        onClick={() => {
                                            onChange(cell.emoji);
                                            close(true);
                                        }}
                                        className={`flex min-h-11 cursor-pointer items-center justify-center rounded-xl border-2 text-2xl transition-press focus-visible:outline-2 focus-visible:outline-(--border-ink) ${
                                            selected
                                                ? "border-(--border-ink) bg-(--accent-lilac-subtle)"
                                                : "border-transparent hover:bg-(--bg-cream)"
                                        }`}
                                    >
                                        {cell.emoji}
                                    </button>
                                );
                            })}
                        </div>
                    </m.div>
                )}
            </AnimatePresence>
        </div>
    );
}

export default EmojiPicker;
