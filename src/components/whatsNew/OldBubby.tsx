/**
 * Bubby and the egg as they looked before 0.15, with black outlines. A frozen
 * copy for the welcome, where three taps unwrap the new look. Don't use it
 * anywhere else.
 */

import {
    BEAK,
    BLUSH,
    COIN,
    FEATHER,
    PINK,
} from "../../lib/bubby/anchors";

const OUTLINE = "#141414";
const LINE = {
    stroke: OUTLINE,
    strokeWidth: 11,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
};
const EYES = [193, 319];
const SCARF = "M 134 348 Q 256 378 378 348";

export interface OldBubbyProps {
    hatched: boolean;
    scarf?: string;
    /** Laughing, once tapped. */
    tickled?: boolean;
    className?: string;
}

export function OldBubby({
    hatched,
    scarf,
    tickled = false,
    className = "h-56 w-56",
}: OldBubbyProps) {
    return (
        <svg
            viewBox="0 0 512 512"
            aria-hidden="true"
            data-testid={hatched ? "old-bubby" : "old-egg"}
            className={`shrink-0 ${className}`}
        >
            {hatched ? (
                <Penguin scarf={scarf} tickled={tickled} />
            ) : (
                <Egg accent={scarf} />
            )}
        </svg>
    );
}

function Penguin({ scarf, tickled }: { scarf?: string; tickled: boolean }) {
    return (
        <>
            {[220, 292].map((cx) => (
                <ellipse
                    key={cx}
                    cx={cx}
                    cy="466"
                    rx="30"
                    ry="11"
                    fill={BEAK}
                    stroke={OUTLINE}
                    strokeWidth="7"
                />
            ))}
            <path
                d="M 136 462 C 116 384 124 304 136 246 C 152 166 198 124 256 124 C 314 124 360 166 376 246 C 388 304 396 384 376 462 Z"
                fill={FEATHER}
                {...LINE}
            />
            <path
                d="M 256 262 C 244 200 166 192 158 260 C 152 312 180 336 176 362 C 168 404 166 436 178 460 L 334 460 C 346 436 344 404 336 362 C 332 336 360 312 354 260 C 346 192 268 200 256 262 Z"
                fill="#ffffff"
                {...LINE}
            />
            {scarf && (
                <>
                    <path d={SCARF} fill="none" {...LINE} strokeWidth={44} />
                    <path
                        d={SCARF}
                        fill="none"
                        stroke={scarf}
                        strokeWidth="30"
                        strokeLinecap="round"
                    />
                    <path
                        d="M 288 362 L 296 398 L 324 394 L 316 356 Z"
                        fill={scarf}
                        {...LINE}
                    />
                </>
            )}
            <path
                d="M 144 286 C 106 248 62 220 58 248 C 54 280 82 344 138 378 Z"
                fill={FEATHER}
                {...LINE}
            />
            <path
                d="M 368 330 C 410 358 438 398 426 420 C 416 438 386 428 366 408 Z"
                fill={FEATHER}
                {...LINE}
            />
            {EYES.map((cx) =>
                tickled ? (
                    <path
                        key={cx}
                        d={`M ${cx - 21} 268 Q ${cx} 240 ${cx + 21} 268`}
                        fill="none"
                        {...LINE}
                    />
                ) : (
                    <g key={cx}>
                        <circle cx={cx} cy="260" r="14" fill={OUTLINE} />
                        <circle cx={cx + 5} cy="255" r="4.5" fill="#ffffff" />
                    </g>
                ),
            )}
            {[172, 340].map((cx) => (
                <ellipse
                    key={cx}
                    cx={cx}
                    cy="300"
                    rx="23"
                    ry="12.5"
                    fill={BLUSH}
                />
            ))}
            {tickled ? (
                <>
                    <path
                        d="M 220 282 Q 256 258 292 282 Q 286 326 256 330 Q 226 326 220 282 Z"
                        fill={BEAK}
                        {...LINE}
                    />
                    <path
                        d="M 233 289 Q 256 298 279 289 Q 273 318 256 320 Q 239 318 233 289 Z"
                        fill={PINK}
                        {...LINE}
                        strokeWidth={6}
                    />
                </>
            ) : (
                <>
                    <path
                        d="M 224 284 Q 256 264 288 284 Q 278 314 256 316 Q 234 314 224 284 Z"
                        fill={BEAK}
                        {...LINE}
                    />
                    <path
                        d="M 232 291 Q 256 299 280 291"
                        fill="none"
                        {...LINE}
                        strokeWidth={5}
                    />
                </>
            )}
        </>
    );
}

function Egg({ accent = "var(--pastel-lilac)" }: { accent?: string }) {
    return (
        <>
            <path
                d="M 256 106 C 328 106 382 214 382 314 C 382 398 328 450 256 450 C 184 450 130 398 130 314 C 130 214 184 106 256 106 Z"
                fill="#fffdf7"
                {...LINE}
            />
            <circle cx="198" cy="348" r="20" fill={accent} />
            <circle cx="320" cy="252" r="16" fill={COIN} />
            <circle cx="296" cy="376" r="13" fill="var(--pastel-mint)" />
            <path
                d="M 288 186 L 266 222 L 292 246 L 274 274 M 266 222 L 234 236 L 214 218"
                fill="none"
                {...LINE}
            />
        </>
    );
}
