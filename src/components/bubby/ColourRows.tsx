/**
 * The My Bubby and App Theme rows, shared by the Colours sheet and the
 * welcome. Pair with `useColourPicker`.
 */

import { useId, type ReactNode } from "react";
import {
    COLOUR_SAVE_FAILED,
    type ColourPicker,
} from "../../hooks/useColourPicker";
import { setAccent, useAccent } from "../../lib/accent";
import { initialOf } from "../../lib/members";
import {
    COLOUR_IDS,
    COLOUR_NAMES,
    profileColourFor,
    scarfOf,
    type ProfileColour,
} from "../../lib/personalColours";
import { Alert } from "../ui/Alert";
import { Button } from "../ui/Button";

const BUBBY_CHOICES: readonly ProfileColour[] = ["none", ...COLOUR_IDS];

function SwatchRow({
    title,
    caption,
    children,
}: {
    title: string;
    caption?: string;
    children: ReactNode;
}) {
    const titleId = useId();
    return (
        <section>
            <div className="mb-1.5 flex items-baseline justify-between gap-3">
                <h3
                    id={titleId}
                    className="text-sm font-bold text-(--text-ink)"
                >
                    {title}
                </h3>
                {caption && (
                    <span className="text-xs font-medium text-(--text-muted)">
                        {caption}
                    </span>
                )}
            </div>
            <div
                role="radiogroup"
                aria-labelledby={titleId}
                className="flex justify-between"
            >
                {children}
            </div>
        </section>
    );
}

/** A 44px target round a 36px colour, a little narrower on tiny phones. */
function Swatch({
    name,
    label,
    checked,
    onPick,
    children,
}: {
    name: string;
    label: string;
    checked: boolean;
    onPick: () => void;
    children: ReactNode;
}) {
    return (
        <label className="relative flex h-11 w-11 max-w-full min-w-0 cursor-pointer items-center justify-center rounded-full transition-press active:scale-[0.94]">
            <input
                type="radio"
                name={name}
                aria-label={label}
                checked={checked}
                onChange={onPick}
                className="peer sr-only"
            />
            <span
                aria-hidden="true"
                className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full ring-(--text-ink) ring-offset-2 ring-offset-(--bg-card) peer-checked:ring-2 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-5 peer-focus-visible:outline-(--peony)"
            >
                {children}
            </span>
        </label>
    );
}

export interface ColourRowsProps {
    picker: ColourPicker;
    /** After a My Bubby pick, e.g. for a happier cue than the usual tap. */
    onPickBubby?: () => void;
}

export function ColourRows({ picker, onPickBubby }: ColourRowsProps) {
    const { members, me, partners, mine, failed, pick, retry } = picker;
    const accent = useAccent();
    const groupId = useId();

    return (
        <div className="space-y-4">
            {failed && (
                <Alert
                    variant="danger"
                    action={
                        <Button
                            variant="secondary"
                            size="sm"
                            onClick={retry}
                        >
                            Retry
                        </Button>
                    }
                >
                    {COLOUR_SAVE_FAILED}
                </Alert>
            )}

            {me && (
                <SwatchRow
                    title="My Bubby"
                    caption={
                        partners.length > 0
                            ? "You both see this"
                            : undefined
                    }
                >
                    {BUBBY_CHOICES.map((colour) => {
                        const wearer = partners.find(
                            (m) =>
                                colour !== "none" &&
                                profileColourFor(m, members) === colour,
                        );
                        const name =
                            colour === "none"
                                ? "None"
                                : COLOUR_NAMES[colour];
                        return (
                            <div key={colour} className="relative min-w-0">
                                <Swatch
                                    name={`${groupId}-bubby`}
                                    label={
                                        wearer
                                            ? `${name}, ${wearer.display_name} has this`
                                            : name
                                    }
                                    checked={mine === colour}
                                    onPick={() => {
                                        pick(colour);
                                        onPickBubby?.();
                                    }}
                                >
                                    {colour === "none" ? (
                                        <span className="flex h-full w-full items-center justify-center rounded-full border-2 border-(--border-field) bg-(--oat)">
                                            <span className="h-0.5 w-full -rotate-45 bg-(--border-field)" />
                                        </span>
                                    ) : (
                                        <span
                                            className="h-full w-full"
                                            style={{
                                                backgroundColor:
                                                    scarfOf(colour),
                                            }}
                                        />
                                    )}
                                </Swatch>
                                {wearer && (
                                    <span
                                        aria-hidden="true"
                                        className="pointer-events-none absolute right-0 bottom-0 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-(--bg-card) text-2xs font-bold text-(--text-ink)"
                                    >
                                        {initialOf(wearer.display_name)}
                                    </span>
                                )}
                            </div>
                        );
                    })}
                </SwatchRow>
            )}

            <SwatchRow title="App Theme" caption="Only on this phone">
                {COLOUR_IDS.map((colour) => (
                    <Swatch
                        key={colour}
                        name={`${groupId}-theme`}
                        label={COLOUR_NAMES[colour]}
                        checked={accent === colour}
                        onPick={() => setAccent(colour)}
                    >
                        <span
                            data-accent={colour}
                            className="h-full w-full bg-[linear-gradient(135deg,var(--button-main)_50%,var(--selected)_50%)]"
                        />
                    </Swatch>
                ))}
            </SwatchRow>
        </div>
    );
}
