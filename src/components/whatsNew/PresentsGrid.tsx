/**
 * Up to four presents, opened in any order or left alone. Three put the first
 * one across the top.
 */

import { ChevronRight } from "lucide-react";
import { feedback } from "../../lib/delight/feedback";
import type { ReleaseNoteItem } from "../../lib/releaseNotes";
import { Button } from "../ui/Button";
import { GiftBox } from "./GiftBox";
import { NoteTile } from "./NoteRow";

const TILE =
    "flex min-h-34 min-w-0 flex-col items-center justify-center gap-2 rounded-[22px] p-3 text-center text-(--text-ink)";

export interface PresentsGridProps {
    items: ReleaseNoteItem[];
    /** Indexes of the opened presents, in the order they were opened. */
    opened: readonly number[];
    onOpen: (index: number) => void;
    /** Sits on the sky (raised slabs) or inside a white sheet. */
    surface?: "sky" | "sheet";
    /** Adds a button to presents that lead to a page. */
    onNavigate?: (to: string) => void;
}

export function PresentsGrid({
    items,
    opened,
    onOpen,
    surface = "sky",
    onNavigate,
}: PresentsGridProps) {
    const fill =
        surface === "sky" ? "bg-(--bg-card) shadow-slab" : "bg-(--oat)";
    const latest = opened[opened.length - 1];

    const handleOpen = (index: number) => {
        feedback.routine(
            items.length > 1 && opened.length === items.length - 1
                ? "all-open"
                : "present",
        );
        onOpen(index);
    };

    return (
        <ul
            className={`grid gap-3 ${items.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}
        >
            {items.map((item, index) => (
                <li
                    key={item.title}
                    className={`grid min-w-0 ${items.length === 3 && index === 0 ? "col-span-2" : ""}`}
                >
                    {opened.includes(index) ? (
                        <div
                            data-testid="opened-present"
                            tabIndex={-1}
                            // The button it replaces had the focus
                            ref={(el) => {
                                if (el && index === latest)
                                    el.focus({ preventScroll: true });
                            }}
                            className={`${TILE} ${fill} animate-pop focus:outline-none`}
                        >
                            <NoteTile item={item} />
                            <span className="min-w-0">
                                <span className="block font-display text-base font-bold leading-tight">
                                    {item.title}
                                </span>
                                <span className="mt-1 block text-xs leading-snug text-(--text-muted)">
                                    {item.text}
                                </span>
                            </span>
                            {item.to && onNavigate && (
                                <Button
                                    variant="secondary"
                                    size="sm"
                                    aria-label={`Try ${item.title}`}
                                    onClick={() => onNavigate(item.to!)}
                                    rightIcon={
                                        <ChevronRight
                                            className="h-3.5 w-3.5"
                                            strokeWidth={2.5}
                                            aria-hidden="true"
                                        />
                                    }
                                >
                                    Try it
                                </Button>
                            )}
                        </div>
                    ) : (
                        <button
                            type="button"
                            aria-label={`Open present ${index + 1} of ${items.length}`}
                            onClick={() => handleOpen(index)}
                            className={`${TILE} ${fill} cursor-pointer transition-press active:scale-[0.97]`}
                        >
                            <span
                                className={
                                    opened.length === 0 && index === 0
                                        ? "animate-present-wiggle"
                                        : undefined
                                }
                            >
                                <GiftBox index={index} className="h-17 w-17" />
                            </span>
                        </button>
                    )}
                </li>
            ))}
        </ul>
    );
}
