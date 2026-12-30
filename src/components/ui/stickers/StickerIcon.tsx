/**
 * StickerIcon - a little pastel sticker (dark outline, white edge) for icons
 * that name something: a category, a menu page, an alert, a setting. Actions
 * such as arrows, plus and close stay plain lucide icons.
 */

import type { LucideIcon } from "lucide-react";
import { STICKER_ART, STICKER_PAINT, type StickerShape } from "./stickerArt";

const INK = "#2b1f27";
const EDGE = "#ffffff";

export interface StickerIconProps {
    /** The lucide icon to draw. One with no drawing shows as it is. */
    icon: LucideIcon;
    /** `line` is the same drawing as a plain outline in the text colour. */
    variant?: "sticker" | "line";
    /** Sets the size: `h-8 w-8` in a row, `h-5.5 w-5.5` beside a name. */
    className?: string;
}

function Shape({ shape, fill }: { shape: StickerShape; fill?: string }) {
    if ("d" in shape) return <path d={shape.d} fill={fill} />;
    if ("circle" in shape) {
        const [cx, cy, r] = shape.circle;
        return <circle cx={cx} cy={cy} r={r} fill={fill} />;
    }
    if ("ellipse" in shape) {
        const [cx, cy, rx, ry] = shape.ellipse;
        return <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={fill} />;
    }
    if ("rect" in shape) {
        const [x, y, width, height, rx] = shape.rect;
        return (
            <rect
                x={x}
                y={y}
                width={width}
                height={height}
                rx={rx}
                fill={fill}
            />
        );
    }
    const [cx, cy, r] = shape.dot;
    return <circle cx={cx} cy={cy} r={r} fill={fill} stroke="none" />;
}

/** Every shape in one colour, as wide as the white edge. */
function Silhouette({
    art,
    colour,
}: {
    art: readonly StickerShape[];
    colour: string;
}) {
    return art.map((shape, i) => (
        <Shape key={i} shape={shape} fill={shape.fill ? colour : "none"} />
    ));
}

export function StickerIcon({
    icon: Icon,
    variant = "sticker",
    className = "h-8 w-8",
}: StickerIconProps) {
    const art = STICKER_ART.get(Icon);
    const classes = `shrink-0 ${className}`;
    if (!art) {
        return (
            <Icon aria-hidden="true" className={classes} strokeWidth={2.25} />
        );
    }
    const isLine = variant === "line";
    return (
        <svg
            aria-hidden="true"
            viewBox="0 0 64 64"
            fill="none"
            stroke={isLine ? "currentColor" : INK}
            strokeWidth={isLine ? 4.6 : 3.6}
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`overflow-visible ${classes}`}
            data-sticker={variant}
        >
            {!isLine && (
                <>
                    {/* A shape, not a blur filter: lists hold many of these */}
                    <g
                        stroke={INK}
                        strokeWidth={14}
                        opacity={0.12}
                        transform="translate(0 2.5)"
                    >
                        <Silhouette art={art} colour={INK} />
                    </g>
                    <g stroke={EDGE} strokeWidth={13}>
                        <Silhouette art={art} colour={EDGE} />
                    </g>
                </>
            )}
            {art.map((shape, i) => (
                <g key={i} strokeWidth={isLine ? undefined : shape.width}>
                    <Shape
                        shape={shape}
                        fill={
                            "dot" in shape
                                ? isLine
                                    ? "currentColor"
                                    : INK
                                : isLine || !shape.fill
                                  ? "none"
                                  : STICKER_PAINT[shape.fill]
                        }
                    />
                </g>
            ))}
        </svg>
    );
}
