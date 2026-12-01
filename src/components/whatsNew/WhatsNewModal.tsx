import { useNavigate } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import {
    AnimatedModal,
    ModalHeader,
    ModalBody,
    ModalFooter,
} from "../ui/AnimatedModal";
import { Badge, type BadgeVariant } from "../ui/Badge";
import { Button } from "../ui/Button";
import { BubbyIcon } from "../ui/BubbyIcon";
import { MONTH_NAMES_SHORT } from "../../lib/dateUtils";
import type { ReleaseNote, ReleaseNoteTag } from "../../lib/releaseNotes";
import { getReleaseNoteLink } from "../../lib/releaseNoteLinks";

const TAG_LABEL: Record<ReleaseNoteTag, string> = {
    new: "New",
    better: "Better",
    fixed: "Fixed",
};

const TAG_VARIANT: Record<ReleaseNoteTag, BadgeVariant> = {
    new: "lilac",
    better: "mint",
    fixed: "butter",
};

const TAG_ICON_BG: Record<ReleaseNoteTag, string> = {
    new: "bg-(--pastel-lilac-light)",
    better: "bg-(--pastel-mint-light)",
    fixed: "bg-(--pastel-butter-light)",
};

function formatNoteDate(iso: string): string {
    const [year, month, day] = iso.split("-").map(Number);
    if (!year || !month || !day) return iso;
    return `${day} ${MONTH_NAMES_SHORT[month - 1]} ${year}`;
}

export interface WhatsNewModalProps {
    isOpen: boolean;
    onClose: () => void;
    notes: ReleaseNote[];
    /** Called after an "Open <page>" button navigates, e.g. to also close Settings. */
    onNavigate?: () => void;
}

export function WhatsNewModal({
    isOpen,
    onClose,
    notes,
    onNavigate,
}: WhatsNewModalProps) {
    const navigate = useNavigate();

    const handleOpen = (to: string) => {
        onClose();
        onNavigate?.();
        navigate(to);
    };

    return (
        <AnimatedModal
            isOpen={isOpen}
            onClose={onClose}
            maxWidth="max-w-md"
            ariaLabelledBy="whats-new-title"
            data-testid="whats-new-modal"
        >
            <div className="flex flex-col min-h-0 flex-1 overflow-hidden">
                <ModalHeader
                    id="whats-new-title"
                    title="What's New"
                    icon={<BubbyIcon className="h-7 w-7" />}
                    iconBgColor="bg-(--pastel-butter-light)"
                    onClose={onClose}
                />

                <ModalBody overlayScrollbar className="space-y-6">
                    {notes.map((note) => (
                        <section
                            key={note.version}
                            aria-labelledby={`whats-new-${note.version}`}
                            data-testid={`whats-new-version-${note.version}`}
                            className="space-y-2.5"
                        >
                            <div className="flex items-center gap-2">
                                <div className="min-w-0 flex-1">
                                    <h3
                                        id={`whats-new-${note.version}`}
                                        className="text-base font-black font-display leading-tight text-(--text-ink) wrap-break-word"
                                    >
                                        {note.headline ?? `v${note.version}`}
                                    </h3>
                                    <p className="text-xs font-semibold text-(--text-muted)">
                                        {formatNoteDate(note.date)}
                                    </p>
                                </div>
                                {note.headline && (
                                    <span className="shrink-0 rounded-full border border-(--border-ink) bg-(--bg-cream) px-2 py-0.5 text-2xs font-black text-(--text-ink) font-mono-num">
                                        v{note.version}
                                    </span>
                                )}
                            </div>

                            <ul className="space-y-2.5">
                                {note.items.map((item) => {
                                    const Icon = item.icon;
                                    const link = item.to
                                        ? getReleaseNoteLink(item.to)
                                        : undefined;
                                    const LinkIcon = link?.icon;
                                    return (
                                        <li
                                            key={item.text}
                                            className="rounded-2xl border-2 border-(--border-ink) bg-(--bg-cream) p-3.5 shadow-cute-sm"
                                        >
                                            <div className="flex items-center gap-2">
                                                <span
                                                    className={`shrink-0 rounded-xl border-2 border-(--border-ink) p-1.5 text-(--text-ink) ${TAG_ICON_BG[item.tag]}`}
                                                >
                                                    <Icon
                                                        className="h-4 w-4"
                                                        strokeWidth={2.5}
                                                        aria-hidden="true"
                                                    />
                                                </span>
                                                <Badge
                                                    variant={
                                                        TAG_VARIANT[item.tag]
                                                    }
                                                    size="sm"
                                                >
                                                    {TAG_LABEL[item.tag]}
                                                </Badge>
                                            </div>
                                            <p className="mt-2 text-sm font-semibold text-(--text-ink) wrap-break-word">
                                                {item.text}
                                            </p>
                                            {item.to && (
                                                <div className="mt-3 flex justify-end">
                                                    <Button
                                                        variant="secondary"
                                                        size="sm"
                                                        onClick={() =>
                                                            handleOpen(item.to!)
                                                        }
                                                        leftIcon={
                                                            LinkIcon && (
                                                                <LinkIcon
                                                                    className="h-3.5 w-3.5"
                                                                    strokeWidth={
                                                                        2.5
                                                                    }
                                                                    aria-hidden="true"
                                                                />
                                                            )
                                                        }
                                                        rightIcon={
                                                            <ChevronRight
                                                                className="h-3.5 w-3.5"
                                                                strokeWidth={
                                                                    2.5
                                                                }
                                                                aria-hidden="true"
                                                            />
                                                        }
                                                    >
                                                        {link
                                                            ? `Open ${link.label}`
                                                            : "Open"}
                                                    </Button>
                                                </div>
                                            )}
                                        </li>
                                    );
                                })}
                            </ul>
                        </section>
                    ))}
                </ModalBody>

                <ModalFooter className="border-t-2 border-(--border-subtle) px-4 py-3">
                    <Button
                        variant="primary"
                        size="md"
                        onClick={onClose}
                        className="w-full"
                    >
                        Got it
                    </Button>
                </ModalFooter>
            </div>
        </AnimatedModal>
    );
}

export default WhatsNewModal;
