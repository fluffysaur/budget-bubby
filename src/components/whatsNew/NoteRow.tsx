/** One change: its sticker, a short title and a line under it. */

import type { ReactNode } from "react";
import type {
    ReleaseNoteItem,
    ReleaseNoteTag,
} from "../../lib/releaseNotes";
import { Badge, type BadgeVariant } from "../ui/Badge";
import { StickerIcon } from "../ui/stickers/StickerIcon";

const TAGS: Record<
    ReleaseNoteTag,
    { label: string; variant: BadgeVariant; tile: string }
> = {
    new: {
        label: "New",
        variant: "lilac",
        tile: "bg-(--pastel-lilac-light)",
    },
    better: {
        label: "Better",
        variant: "mint",
        tile: "bg-(--pastel-mint-light)",
    },
    fixed: {
        label: "Fixed",
        variant: "butter",
        tile: "bg-(--pastel-butter-light)",
    },
};

export function NoteTile({ item }: { item: ReleaseNoteItem }) {
    return (
        <span
            aria-hidden="true"
            className={`flex h-11.5 w-11.5 shrink-0 items-center justify-center rounded-2xl text-(--text-ink) ${TAGS[item.tag].tile}`}
        >
            <StickerIcon icon={item.icon} className="h-7 w-7" />
        </span>
    );
}

export interface NoteRowProps {
    item: ReleaseNoteItem;
    /** Show New, Better or Fixed beside the title. */
    tagged?: boolean;
    trailing?: ReactNode;
}

export function NoteRow({ item, tagged = false, trailing }: NoteRowProps) {
    const tag = TAGS[item.tag];
    return (
        <span className="flex w-full items-center gap-4 text-left">
            <NoteTile item={item} />
            <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-display text-base font-bold leading-tight text-(--text-ink)">
                        {item.title}
                    </span>
                    {tagged && (
                        <Badge variant={tag.variant} size="sm">
                            {tag.label}
                        </Badge>
                    )}
                </span>
                <span className="mt-1 block text-sm leading-snug text-pretty text-(--text-muted) wrap-break-word">
                    {item.text}
                </span>
            </span>
            {trailing}
        </span>
    );
}
