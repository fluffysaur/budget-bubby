/**
 * StickerEdge - draws SVG artwork with a white sticker edge round its whole
 * shape, as on the app icon. The art is drawn twice: once behind in white,
 * widened by `width` (in the drawing's own units), then as it is. Mark small
 * details that should have no edge with `className="no-edge"`.
 */

import type { CSSProperties, ReactNode } from "react";

export interface StickerEdgeProps {
    width: number;
    children: ReactNode;
}

export function StickerEdge({ width, children }: StickerEdgeProps) {
    return (
        <>
            <g
                className="sticker-edge"
                style={{ "--sticker-edge": `${width}px` } as CSSProperties}
            >
                {children}
            </g>
            <g>{children}</g>
        </>
    );
}
