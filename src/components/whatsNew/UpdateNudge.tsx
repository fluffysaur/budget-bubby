/**
 * A regular update: Bubby walks over to the bottom menu and says there is
 * something new. The page stays usable. A tap opens a short list in place,
 * with Bubby on top of it. On desktop both sit in the bottom corner.
 */

import { useEffect, useId, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronRight, X } from "lucide-react";
import { m, useReducedMotion } from "motion/react";
import { HOME_BUBBY_LAYOUT_ID } from "../../hooks/useHomeBubbyDock";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { pop, springSnappy } from "../../lib/motion";
import {
    SHORT_LIST_MAX,
    type ReleaseNote,
} from "../../lib/releaseNotes";
import { Button } from "../ui/Button";
import { MyBubby } from "./MyBubby";
import { NoteRow } from "./NoteRow";

export interface UpdateNudgeProps {
    notes: ReleaseNote[];
    isOpen: boolean;
    onOpen: () => void;
    onClose: () => void;
    onSeeAll: () => void;
}

const ROW = "flex w-full items-center py-3.5";
const CLOSE_BTN =
    "flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-(--oat) text-(--text-ink) transition-press active:scale-[0.94]";

export function UpdateNudge({
    notes,
    isOpen,
    onOpen,
    onClose,
    onSeeAll,
}: UpdateNudgeProps) {
    const navigate = useNavigate();
    const reduce = useReducedMotion();
    const isDesktop = useMediaQuery("(min-width: 768px)");
    const titleId = useId();
    const panelRef = useRef<HTMLDivElement>(null);

    const items = notes.flatMap((note) => note.items);
    const shown = items.slice(0, SHORT_LIST_MAX);
    const extra = items.length - shown.length;

    useEffect(() => {
        if (isOpen) panelRef.current?.focus({ preventScroll: true });
    }, [isOpen]);

    // Walks here from the greeting or the header on phones
    const bubby = (
        <m.span
            layoutId={reduce || isDesktop ? undefined : HOME_BUBBY_LAYOUT_ID}
            initial={isDesktop && !reduce ? { y: 40, opacity: 0 } : false}
            animate={{ y: 0, opacity: 1 }}
            transition={springSnappy}
            className="block"
        >
            <MyBubby size="md" className="h-26! w-26!" />
        </m.span>
    );
    const closeButton = (
        <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className={CLOSE_BTN}
        >
            <X className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
        </button>
    );

    return (
        <aside
            aria-label="What's New"
            data-testid="update-nudge"
            className="pointer-events-none fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] z-40 mx-auto max-w-md md:right-6 md:bottom-6 md:left-auto md:mx-0 md:w-96"
        >
            {isOpen ? (
                <div className="mb-3 md:mb-0">
                    <div className="-mb-1.5 ml-3 w-26">{bubby}</div>
                    <m.div
                        {...pop}
                        ref={panelRef}
                        tabIndex={-1}
                        role="dialog"
                        aria-labelledby={titleId}
                        onKeyDown={(e) => {
                            if (e.key === "Escape") onClose();
                        }}
                        className="pointer-events-auto flex max-h-[calc(100dvh-15rem-env(safe-area-inset-bottom,0px)-env(safe-area-inset-top,0px))] flex-col rounded-[26px] border border-(--border-slab) bg-(--bg-card) px-4.5 pt-4.5 pb-2 shadow-dock focus:outline-none"
                    >
                        <div className="flex shrink-0 items-center gap-3">
                            <div className="min-w-0 flex-1">
                                <h2
                                    id={titleId}
                                    className="font-display text-lg font-bold leading-tight text-(--text-ink)"
                                >
                                    What's New
                                </h2>
                                <p className="text-xs text-(--text-muted)">
                                    {notes.length > 1
                                        ? `${notes.length} updates since last time`
                                        : (notes[0]?.headline ??
                                          "A small update")}
                                </p>
                            </div>
                            {closeButton}
                        </div>
                        <ul className="min-h-0 divide-y divide-(--border-subtle) overflow-y-auto overscroll-contain">
                            {shown.map((item) => (
                                <li key={item.title}>
                                    {item.to ? (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                onClose();
                                                navigate(item.to!);
                                            }}
                                            className={`${ROW} cursor-pointer transition-press active:scale-[0.99]`}
                                        >
                                            <NoteRow
                                                item={item}
                                                trailing={
                                                    <ChevronRight
                                                        className="h-4 w-4 shrink-0 text-(--text-muted)"
                                                        strokeWidth={2.5}
                                                        aria-hidden="true"
                                                    />
                                                }
                                            />
                                        </button>
                                    ) : (
                                        <div className={ROW}>
                                            <NoteRow item={item} />
                                        </div>
                                    )}
                                </li>
                            ))}
                        </ul>
                        {extra > 0 && (
                            <p className="shrink-0 pt-1 pb-3 text-xs text-(--text-muted)">
                                And {extra} more in See all changes
                            </p>
                        )}
                        <Button
                            variant="primary"
                            size="lg"
                            className="w-full shrink-0"
                            onClick={onClose}
                        >
                            Got it
                        </Button>
                        <Button
                            variant="ghost"
                            size="sm"
                            className="mx-auto mt-1 shrink-0"
                            onClick={onSeeAll}
                        >
                            See all changes
                        </Button>
                    </m.div>
                </div>
            ) : (
                <div className="flex items-end gap-1 pl-3">
                    <button
                        type="button"
                        aria-label="Open What's New"
                        data-feel="present"
                        onClick={onOpen}
                        className="pointer-events-auto -mb-1.5 w-26 shrink-0 cursor-pointer"
                    >
                        {bubby}
                    </button>
                    <m.div
                        {...pop}
                        className="pointer-events-auto relative mb-7 flex min-w-0 flex-1 items-center gap-1 rounded-[22px] border border-(--border-slab) bg-(--bg-card) py-2 pr-2 pl-4 shadow-dock"
                    >
                        <span
                            aria-hidden="true"
                            className="absolute bottom-5 -left-1.5 h-4 w-4 rotate-45 rounded-xs bg-(--bg-card)"
                        />
                        <button
                            type="button"
                            data-feel="present"
                            onClick={onOpen}
                            className="relative min-h-11 min-w-0 flex-1 cursor-pointer text-left font-display text-base font-bold leading-tight text-(--text-ink)"
                        >
                            Psst, I brought you something
                        </button>
                        {closeButton}
                    </m.div>
                </div>
            )}
        </aside>
    );
}
