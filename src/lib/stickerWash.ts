import type { CSSProperties } from "react";

/** The soft wash behind a category's sticker, in its own colour. */
export function stickerWash(colour?: string): CSSProperties | undefined {
    if (!colour) return undefined;
    return {
        backgroundColor: `color-mix(in srgb, ${colour} 16%, var(--bg-card))`,
    };
}
