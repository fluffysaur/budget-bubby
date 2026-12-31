/**
 * ShareSlider: a chunky − / slider / + for a share of the budget, filled in
 * the category's colour with the percentage inside. Everything snaps to 5%.
 * A vertical swipe that starts on it scrolls the page and changes nothing.
 */

import { useRef } from "react";
import { Minus, Plus } from "lucide-react";
import { haptics } from "../../lib/haptics";
import {
    SHARE_SLIDER_MAX,
    SHARE_STEP,
    formatShare,
    snapShare,
    stepShare,
} from "../../lib/shareSteps";

const DEAD_ZONE_PX = 8;
const DOTS = Array.from(
    { length: SHARE_SLIDER_MAX / SHARE_STEP - 1 },
    (_, i) => ((i + 1) * SHARE_STEP * 100) / SHARE_SLIDER_MAX,
);

export interface ShareSliderProps {
    /** 0 to 100. */
    value: number;
    onValueChange: (percent: number) => void;
    /** What the share is for: "Food share". */
    label: string;
    /** The category's colour. */
    tint?: string;
    /** The most this share can be; the slider and + stop there. */
    limit?: number;
    disabled?: boolean;
    className?: string;
    "data-testid"?: string;
}

const STEP_CLASS =
    "flex h-12 w-11 shrink-0 cursor-pointer items-center justify-center rounded-2xl border border-(--border-subtle) bg-(--bg-card) text-(--text-ink) transition-press active:scale-[0.94] focus:outline-none focus-visible:ring-2 focus-visible:ring-(--peony) disabled:cursor-not-allowed disabled:opacity-40";

export function ShareSlider({
    value,
    onValueChange,
    label,
    tint,
    limit = 100,
    disabled = false,
    className = "",
    "data-testid": dataTestId,
}: ShareSliderProps) {
    const trackRef = useRef<HTMLDivElement>(null);
    /** Where a press began; `isDragging` once it has moved sideways. */
    const pressRef = useRef<{ x: number; y: number; isDragging: boolean }>(
        null,
    );

    const change = (next: number) => {
        const capped = Math.min(next, Math.max(0, limit));
        if (disabled || capped === value) return;
        haptics.tick();
        onValueChange(capped);
    };
    const changeAt = (clientX: number) => {
        const rect = trackRef.current?.getBoundingClientRect();
        if (!rect?.width) return;
        const ratio = Math.min(
            1,
            Math.max(0, (clientX - rect.left) / rect.width),
        );
        change(snapShare(ratio * SHARE_SLIDER_MAX));
    };

    const fill = Math.min(1, Math.max(0, value / SHARE_SLIDER_MAX));
    const shown = formatShare(value);

    return (
        <div className={`flex items-center gap-2 ${className}`}>
            <button
                type="button"
                aria-label={`Decrease ${label}`}
                disabled={disabled || value <= 0}
                onClick={() => change(stepShare(value, -1))}
                className={STEP_CLASS}
            >
                <Minus className="h-4 w-4" strokeWidth={2.5} />
            </button>
            <div
                ref={trackRef}
                onPointerDown={(e) => {
                    if (disabled || e.button > 0) return;
                    const isMouse = e.pointerType === "mouse";
                    pressRef.current = {
                        x: e.clientX,
                        y: e.clientY,
                        isDragging: isMouse,
                    };
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                    if (isMouse) changeAt(e.clientX);
                }}
                onPointerMove={(e) => {
                    const press = pressRef.current;
                    if (!press) return;
                    if (!press.isDragging) {
                        const dx = Math.abs(e.clientX - press.x);
                        const dy = Math.abs(e.clientY - press.y);
                        if (Math.max(dx, dy) < DEAD_ZONE_PX) return;
                        if (dy >= dx) {
                            pressRef.current = null;
                            return;
                        }
                        press.isDragging = true;
                    }
                    changeAt(e.clientX);
                }}
                onPointerUp={(e) => {
                    if (pressRef.current) changeAt(e.clientX);
                    pressRef.current = null;
                }}
                onPointerCancel={() => {
                    pressRef.current = null;
                }}
                className={`relative h-12 min-w-0 flex-1 touch-pan-y overflow-hidden rounded-2xl bg-(--meter-track) select-none has-focus-visible:ring-2 has-focus-visible:ring-(--peony) ${disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"}`}
            >
                {/* Keyboard and screen readers use this; pointers use the bar */}
                <input
                    type="range"
                    aria-label={label}
                    aria-valuetext={shown}
                    data-testid={dataTestId}
                    min={0}
                    max={SHARE_SLIDER_MAX}
                    step="any"
                    value={Math.min(value, SHARE_SLIDER_MAX)}
                    disabled={disabled}
                    onChange={(e) => change(snapShare(Number(e.target.value)))}
                    onKeyDown={(e) => {
                        const direction =
                            e.key === "ArrowRight" || e.key === "ArrowUp"
                                ? 1
                                : e.key === "ArrowLeft" || e.key === "ArrowDown"
                                  ? -1
                                  : null;
                        if (!direction) return;
                        e.preventDefault();
                        change(stepShare(value, direction));
                    }}
                    className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
                />
                <span
                    aria-hidden="true"
                    className="absolute inset-0 origin-left transition-transform duration-(--duration-fast) ease-out-soft motion-reduce:transition-none"
                    style={{
                        transform: `scaleX(${fill})`,
                        backgroundColor: `color-mix(in srgb, ${tint ?? "var(--pastel-lilac)"} 42%, var(--bg-card))`,
                    }}
                />
                {DOTS.map((left) => (
                    <span
                        key={left}
                        aria-hidden="true"
                        className="absolute bottom-1.5 h-1 w-1 -translate-x-1/2 rounded-full bg-(--text-ink)/25"
                        style={{ left: `${left}%` }}
                    />
                ))}
                {/* The edge to drag; light, so the number stays readable over it */}
                <span
                    aria-hidden="true"
                    className="absolute inset-y-0 w-1.5 bg-(--bg-card) shadow-slab"
                    style={{ left: `calc(${fill * 100}% - 0.375rem)` }}
                />
                <span
                    aria-hidden="true"
                    className="absolute inset-0 flex items-center justify-center font-num text-lg font-extrabold text-(--text-ink)"
                >
                    {shown}
                </span>
            </div>
            <button
                type="button"
                aria-label={`Increase ${label}`}
                disabled={disabled || value >= limit}
                onClick={() => change(stepShare(value, 1, limit))}
                className={STEP_CLASS}
            >
                <Plus className="h-4 w-4" strokeWidth={2.5} />
            </button>
        </div>
    );
}

export default ShareSlider;
