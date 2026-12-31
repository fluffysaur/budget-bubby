/**
 * Every past update on its own page: one roomy card per release, the newest
 * already open. Opened from Settings and from "See all changes".
 */

import { useId, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { RELEASE_NOTES } from "../../data/releaseNotes";
import { MONTH_NAMES_SHORT } from "../../lib/dateUtils";
import { collapse } from "../../lib/motion";
import {
    WELCOME_VERSION,
    getVisibleReleaseNotes,
    type ReleaseNote,
} from "../../lib/releaseNotes";
import { AnimatedModal } from "../ui/AnimatedModal";
import { Button } from "../ui/Button";
import { GiftBox } from "./GiftBox";
import { MyBubby } from "./MyBubby";
import { NoteRow } from "./NoteRow";

const HISTORY = getVisibleReleaseNotes(RELEASE_NOTES);

function formatNoteDate(iso: string): string {
    const [year, month, day] = iso.split("-").map(Number);
    if (!year || !month || !day) return iso;
    return `${day} ${MONTH_NAMES_SHORT[month - 1]} ${year}`;
}

function ReleaseCard({
    note,
    index,
    onReplay,
}: {
    note: ReleaseNote;
    index: number;
    onReplay: () => void;
}) {
    const [isOpen, setIsOpen] = useState(index === 0);
    const panelId = useId();
    return (
        <li
            data-testid={`whats-new-version-${note.version}`}
            className="rounded-[26px] border border-(--border-slab) bg-(--bg-card) shadow-slab"
        >
            <h3>
                <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => setIsOpen((open) => !open)}
                    className="flex min-h-21 w-full cursor-pointer items-center gap-4 rounded-[26px] px-5 py-4 text-left transition-press active:scale-[0.99]"
                >
                    <GiftBox index={index} className="h-11.5 w-11.5" />
                    <span className="min-w-0 flex-1">
                        <span className="block font-display text-lg font-bold leading-tight text-(--text-ink) wrap-break-word">
                            {note.headline ?? `v${note.version}`}
                        </span>
                        <span className="mt-1 flex items-center gap-2 text-xs text-(--text-muted)">
                            {formatNoteDate(note.date)}
                            <span className="font-num">v{note.version}</span>
                        </span>
                    </span>
                    <ChevronRight
                        aria-hidden="true"
                        strokeWidth={2.5}
                        className={`h-4.5 w-4.5 shrink-0 text-(--text-muted) transition-transform ${isOpen ? "rotate-90" : ""}`}
                    />
                </button>
            </h3>
            <AnimatePresence initial={false}>
                {isOpen && (
                    <m.div key="items" id={panelId} {...collapse}>
                        <div className="px-5 pb-5">
                            <ul className="divide-y divide-(--border-subtle) border-t border-(--border-subtle)">
                                {note.items.map((item) => (
                                    <li key={item.title} className="py-4.5">
                                        <NoteRow item={item} tagged />
                                    </li>
                                ))}
                            </ul>
                            {note.version === WELCOME_VERSION && (
                                <Button
                                    variant="secondary"
                                    size="md"
                                    className="w-full"
                                    onClick={onReplay}
                                >
                                    Replay welcome
                                </Button>
                            )}
                        </div>
                    </m.div>
                )}
            </AnimatePresence>
        </li>
    );
}

export interface WhatsNewHistoryProps {
    isOpen: boolean;
    onClose: () => void;
    onReplay: () => void;
}

export function WhatsNewHistory({
    isOpen,
    onClose,
    onReplay,
}: WhatsNewHistoryProps) {
    const titleId = useId();
    return (
        <AnimatedModal
            isOpen={isOpen}
            onClose={onClose}
            variant="fullscreen"
            ariaLabelledBy={titleId}
            data-testid="whats-new-history"
        >
            <header className="mx-auto flex w-full max-w-xl shrink-0 items-center gap-3 px-4 pt-[calc(0.75rem+env(safe-area-inset-top,0px))] pb-2">
                <button
                    type="button"
                    aria-label="Back"
                    onClick={onClose}
                    className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-(--control) text-(--text-ink) transition-press active:scale-[0.94]"
                >
                    <ChevronLeft
                        className="h-5 w-5"
                        strokeWidth={2.5}
                        aria-hidden="true"
                    />
                </button>
                <h2
                    id={titleId}
                    className="min-w-0 flex-1 font-display text-xl font-bold text-(--text-ink)"
                >
                    What's New
                </h2>
                <MyBubby size="sm" />
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                <ul className="mx-auto w-full max-w-xl space-y-3.5 px-4 pt-2 pb-[calc(1.75rem+env(safe-area-inset-bottom,0px))]">
                    {HISTORY.map((note, index) => (
                        <ReleaseCard
                            key={note.version}
                            note={note}
                            index={index}
                            onReplay={onReplay}
                        />
                    ))}
                </ul>
            </div>
        </AnimatedModal>
    );
}
