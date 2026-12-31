/**
 * Colours sheet (lazy): the household's Bubbies on this phone's Home sky, with
 * a row to pick My Bubby (saved for both partners) and one for App Theme (this
 * phone only). Every tap applies and saves straight away.
 */

import { useEffect, useId, useRef, type ReactNode } from "react";
import { useHousehold } from "../../context/HouseholdContext";
import {
    useSetProfileColourMutation,
    type SetProfileColourInput,
} from "../../hooks/finance/household";
import { useSgtClock } from "../../hooks/useBubby";
import { emitAppEvent } from "../../lib/appEvents";
import { setAccent, useAccent } from "../../lib/accent";
import { timeBandKey, type BandKey } from "../../lib/bubby/greeting";
import { initialOf } from "../../lib/members";
import {
    COLOUR_IDS,
    COLOUR_NAMES,
    profileColourFor,
    scarfOf,
    type ProfileColour,
} from "../../lib/personalColours";
import { Alert } from "../ui/Alert";
import { AnimatedModal, ModalHeader } from "../ui/AnimatedModal";
import { Button } from "../ui/Button";
import { MemberBubby } from "./MemberBubby";

const SAVE_FAILED = "Couldn't save your colour";
/** The Home sky, painted on the sheet so it runs up behind the drag handle. */
const SKY: Record<BandKey, string> = {
    morning: "bg-(image:--band-morning)",
    afternoon: "bg-(image:--band-afternoon)",
    evening: "bg-(image:--band-evening)",
    night: "bg-(image:--band-night)",
};
const BUBBY_CHOICES: readonly ProfileColour[] = ["none", ...COLOUR_IDS];

export interface ColoursSheetProps {
    isOpen: boolean;
    onClose: () => void;
}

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

/** A 44px target round a 36px colour. */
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
        <label className="relative flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full transition-press active:scale-[0.94]">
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

export function ColoursSheet({ isOpen, onClose }: ColoursSheetProps) {
    const { members, currentMember } = useHousehold();
    const accent = useAccent();
    const { minutes } = useSgtClock();
    const save = useSetProfileColourMutation();
    const groupId = useId();
    const titleId = useId();

    const me = currentMember ?? (members.length === 1 ? members[0] : null);
    const partners = members.filter((m) => m.id !== me?.id);
    const mine = profileColourFor(me, members);

    const isOpenRef = useRef(isOpen);
    useEffect(() => {
        isOpenRef.current = isOpen;
    }, [isOpen]);

    const saveColour = (input: SetProfileColourInput) =>
        save.mutate(input, {
            onError: () => {
                // Closed before the save failed: say so outside the sheet
                if (!isOpenRef.current)
                    emitAppEvent("app:error", { title: SAVE_FAILED });
            },
        });
    const handleRetry = () => {
        if (save.variables) saveColour(save.variables);
    };
    const handleClose = () => {
        if (save.isError) save.reset();
        onClose();
    };

    return (
        <AnimatedModal
            isOpen={isOpen}
            onClose={handleClose}
            maxWidth="max-w-md"
            className={`${SKY[timeBandKey(minutes)]} bg-size-[100%_17rem] bg-no-repeat`}
            ariaLabelledBy={titleId}
            data-testid="colours-sheet"
        >
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                <div className="pb-9">
                    <ModalHeader
                        id={titleId}
                        title={<span className="sr-only">Colours</span>}
                        onClose={handleClose}
                        className="border-b-0"
                    />
                    <div className="-mt-6 flex h-36 items-end justify-center">
                        {me && (
                            <MemberBubby
                                member={me}
                                members={members}
                                avatarUrl={null}
                                size="lg"
                                className="h-36! w-36!"
                            />
                        )}
                        {partners.map((member) => (
                            <MemberBubby
                                key={member.id}
                                member={member}
                                members={members}
                                avatarUrl={null}
                                size="md"
                                className={me ? "-ml-3" : ""}
                            />
                        ))}
                    </div>
                </div>

                <div className="relative -mt-5 space-y-4 rounded-t-3xl bg-(--bg-card) p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:p-5">
                    {save.isError && (
                        <Alert
                            variant="danger"
                            action={
                                <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={handleRetry}
                                >
                                    Retry
                                </Button>
                            }
                        >
                            {SAVE_FAILED}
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
                                    <div key={colour} className="relative">
                                        <Swatch
                                            name={`${groupId}-bubby`}
                                            label={
                                                wearer
                                                    ? `${name}, ${wearer.display_name} has this`
                                                    : name
                                            }
                                            checked={mine === colour}
                                            onPick={() =>
                                                saveColour({
                                                    memberId: me.id,
                                                    colour,
                                                })
                                            }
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

                    <Button
                        variant="primary"
                        className="w-full"
                        onClick={handleClose}
                    >
                        Done
                    </Button>
                </div>
            </div>
        </AnimatedModal>
    );
}

export default ColoursSheet;
