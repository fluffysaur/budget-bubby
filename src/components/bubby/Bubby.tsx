/**
 * Bubby, a household member's penguin: one layered inline SVG, drawn like the
 * app icon (white sticker edge, no black outlines). An optional
 * scarf colour tells partners' penguins apart. Four body shapes
 * (regular, chubby, lean, buff) with visual mood overlays (rumbly tummy,
 * tears, a little "miss you" sign). Moods are never named in the UI.
 * Motion is CSS only (keyframes keyed off `data-reaction`, `data-idle` and
 * `data-loop`) and stops under prefers-reduced-motion. `idle` adds a
 * breathing sway with a random head tilt (and yawns when sleepy); `loop`
 * repeats a moment, e.g. the loading screen's waddle. The `portrait` size is
 * the header's close-up: no tummy or sign, so the face alone shows the mood.
 */

import { useId } from "react";
import { FACE_ANCHOR, INK, LINE } from "../../lib/bubby/anchors";
import {
    CALM_REACTIONS,
    MOOD_FACE,
    type EyeShape,
    type BeakShape,
} from "../../lib/bubby/moods";
import { useBubbyIdle } from "../../hooks/useBubbyIdle";
import type { BubbyBody, BubbyMood } from "../../lib/bubby/body";
import type { BubbyReaction } from "../../lib/appEvents";
import { BodyEdge, BodyShape, Scarf } from "./parts/BodyShape";
import { Beak, Cheeks, Eyes } from "./parts/Face";
import {
    Dust,
    GlowRing,
    Hearts,
    MissYouSign,
    Rumble,
    Sparkles,
    Tears,
} from "./parts/Fx";

export type BubbySize =
    | "mini"
    | "xs"
    | "sm"
    | "md"
    | "pair"
    | "lg"
    | "portrait";

const SIZE_CLASS: Record<BubbySize, string> = {
    mini: "h-6 w-6",
    xs: "h-7 w-7",
    sm: "h-12 w-12",
    md: "h-24 w-24",
    pair: "h-28 w-28 sm:h-32 sm:w-32",
    lg: "h-40 w-40",
    // Head and shoulders: fills a `relative overflow-hidden` parent with the
    // 316-unit square at (98, 68). Cropped by size, not viewBox, so the motion
    // keeps its pivots.
    portrait:
        "absolute top-[-21.52%] left-[-31.01%] h-[162.03%] w-[162.03%] max-w-none",
};

export interface BubbyProps {
    body?: BubbyBody;
    mood?: BubbyMood;
    reaction?: BubbyReaction | null;
    size?: BubbySize;
    className?: string;
    /** Hide from screen readers (e.g. inside a labelled button). */
    decorative?: boolean;
    /** Scarf colour for this member's penguin (none when solo). */
    scarf?: string;
    /** Accessible name when not decorative. */
    label?: string;
    /** Sits on screen: breathe, sway and tilt now and then. */
    idle?: boolean;
    /** Night or unfed: idle Bubby also yawns. */
    sleepy?: boolean;
    /** Repeat a moment forever (loading screen). */
    loop?: "waddle";
}

function blinkDelayFor(id: string): string {
    let hash = 0;
    for (let i = 0; i < id.length; i++)
        hash = (hash * 31 + id.charCodeAt(i)) | 0;
    // Spread blinks over ±1s around the 5s loop
    return `${(Math.abs(hash) % 20) / 10 - 1}s`;
}

export function Bubby({
    body = "regular",
    mood = "normal",
    reaction = null,
    size = "md",
    className = "",
    decorative = false,
    scarf,
    label = "Bubby",
    idle = false,
    sleepy = false,
    loop,
}: BubbyProps) {
    const instanceId = useId();
    const uid = instanceId.replace(/[^a-zA-Z0-9_-]/g, "");
    const portrait = size === "portrait";
    const compact = portrait || size === "xs" || size === "mini";
    const detail = portrait ? "portrait" : compact ? "small" : "full";
    const line = LINE[detail];
    const idleAct = useBubbyIdle(idle && !loop && !compact, sleepy);
    // Feedback wins over the idle cycle
    const active = reaction ?? idleAct;
    // A feedback reaction (e.g. the reunion after a feed) shows the happy
    // face; calm moments keep the mood's face
    const happy = Boolean(active && !CALM_REACTIONS.has(active));
    const face = MOOD_FACE[happy ? "normal" : mood];

    let eyes: EyeShape = face.eyes;
    let beak: BeakShape = face.beak;
    if (active === "celebrate") {
        eyes = "sparkle";
        beak = "open";
    } else if (active === "pat") {
        eyes = "arc";
        beak = "open";
    } else if (active === "munch") {
        beak = "munch";
    } else if (active === "yawn") {
        eyes = "droop";
        beak = "open";
    }

    return (
        <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 512 512"
            className={`bubby ${SIZE_CLASS[size]} ${className}`}
            data-body={body}
            data-mood={mood}
            data-reaction={active ?? undefined}
            data-idle={idle && !loop && !compact ? "" : undefined}
            data-loop={loop}
            data-blink={!compact && eyes === "dot" ? "" : undefined}
            {...(decorative
                ? { "aria-hidden": true }
                : { role: "img", "aria-label": label })}
        >
            <g data-layer="ground">
                <ellipse
                    cx="256"
                    cy="476"
                    rx="140"
                    ry="14"
                    fill={INK}
                    opacity="0.12"
                />
            </g>

            {!compact && (
                <g data-layer="fx-back">
                    {active === "celebrate" && <GlowRing />}
                </g>
            )}

            <g data-layer="idle" className="bubby-idle">
                <g data-layer="body" className="bubby-body">
                    {/* Sticker edge; the left one waves with its flipper */}
                    <BodyEdge body={body} part="body" width={line.edge} />
                    <g className="bubby-flipper-l">
                        <BodyEdge
                            body={body}
                            part="flipperL"
                            width={line.edge}
                        />
                    </g>
                    <BodyEdge body={body} part="flipperR" width={line.edge} />
                    <BodyShape body={body} part="body" uid={uid} />
                    {face.overlay === "rumble" && !portrait && <Rumble />}
                    {scarf && (
                        <Scarf body={body} color={scarf} detail={detail} />
                    )}
                    <g data-layer="flipper-l" className="bubby-flipper-l">
                        <BodyShape body={body} part="flipperL" uid={uid} />
                    </g>
                    <g data-layer="flipper-r">
                        <BodyShape body={body} part="flipperR" uid={uid} />
                    </g>
                    <g data-layer="face" transform={FACE_ANCHOR[body]}>
                        <g className="bubby-face">
                            <Eyes
                                shape={eyes}
                                lineWidth={line.eye}
                                blinkDelay={blinkDelayFor(instanceId)}
                            />
                            {face.blush && <Cheeks />}
                            <Beak shape={beak} />
                            {face.overlay === "tears" && (
                                <Tears scale={portrait ? 1.4 : 1} />
                            )}
                        </g>
                    </g>
                    {face.overlay === "sign" && !portrait && (
                        <MissYouSign compact={compact} />
                    )}
                </g>
            </g>

            {!compact && (
                <g data-layer="fx-front">
                    {active === "celebrate" && <Sparkles />}
                    {(active === "reunion" || active === "pat") && <Hearts />}
                    {active === "poof" && <Dust />}
                </g>
            )}
        </svg>
    );
}

export default Bubby;
