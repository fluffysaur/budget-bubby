/**
 * TrendCurve: a smooth line with a soft fill, as wide as its container. For a
 * figure's recent shape. It has no axes, so show the figure beside it.
 */

import { useId } from "react";
import { smoothPath, toCurvePoints } from "../../lib/curvePath";

export interface TrendCurveProps {
    /** Oldest first. Nothing is drawn below two values. */
    data: number[];
    className?: string;
    /** "accent" for headers; "up" and "neutral" for a list of figures. */
    tone?: TrendCurveTone;
    /** Marks the latest value. */
    showDot?: boolean;
    "aria-label": string;
}

export type TrendCurveTone = "accent" | "up" | "neutral";

const TONE_CLASSES: Record<TrendCurveTone, { line: string; dot: string }> = {
    accent: {
        line: "text-violet-500 dark:text-violet-300",
        dot: "bg-violet-500 dark:bg-violet-300",
    },
    up: {
        line: "text-emerald-600 dark:text-emerald-400",
        dot: "bg-emerald-600 dark:bg-emerald-400",
    },
    neutral: { line: "text-(--text-muted)", dot: "bg-(--text-muted)" },
};

const WIDTH = 300;
const HEIGHT = 64;
const PAD = 6;

export function TrendCurve({
    data,
    className = "h-16",
    tone = "accent",
    showDot = true,
    "aria-label": ariaLabel,
}: TrendCurveProps) {
    const gradientId = useId();
    if (data.length < 2) return null;

    const points = toCurvePoints(data, WIDTH, HEIGHT, PAD);
    const line = smoothPath(points);
    const last = points[points.length - 1];

    return (
        <div
            role="img"
            aria-label={ariaLabel}
            className={`${showDot ? "pr-1.5" : ""} ${className}`}
        >
            <div className="relative h-full w-full">
                <svg
                    aria-hidden="true"
                    viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
                    preserveAspectRatio="none"
                    className={`block h-full w-full overflow-visible ${TONE_CLASSES[tone].line}`}
                >
                    <defs>
                        <linearGradient
                            id={gradientId}
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="1"
                        >
                            <stop
                                offset="0%"
                                stopColor="currentColor"
                                stopOpacity={0.28}
                            />
                            <stop
                                offset="100%"
                                stopColor="currentColor"
                                stopOpacity={0}
                            />
                        </linearGradient>
                    </defs>
                    <path
                        d={`${line} L${WIDTH},${HEIGHT} L0,${HEIGHT} Z`}
                        fill={`url(#${gradientId})`}
                    />
                    <path
                        d={line}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={showDot ? 2.5 : 2}
                        strokeLinecap="round"
                        vectorEffect="non-scaling-stroke"
                    />
                </svg>
                {/* Outside the SVG, which stretches and would squash it */}
                {showDot && (
                    <span
                        aria-hidden="true"
                        className={`absolute right-0 h-2.5 w-2.5 translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-(--bg-card) ${TONE_CLASSES[tone].dot}`}
                        style={{ top: `${(last.y / HEIGHT) * 100}%` }}
                    />
                )}
            </div>
        </div>
    );
}

export default TrendCurve;
