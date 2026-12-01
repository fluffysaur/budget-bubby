/**
 * MemberBubby & BubbyPair: render a household member's live Bubby penguin (or
 * unhatched BubbyEgg) — or a side-by-side pair for Shared/Joint indicators —
 * reading live condition from BubbyContext with a safe fallback when rendered
 * outside providers (e.g. isolated unit tests).
 */

import { useOptionalBubby } from "../../context/BubbyContext";
import { useOptionalHousehold } from "../../context/HouseholdContext";
import { SCARF_COLORS, scarfFor } from "../../lib/bubby/anchors";
import { isImageAvatarUrl } from "../../lib/bubby/avatarUrl";
import type { HouseholdMember } from "../../types/finance";
import { Bubby, type BubbySize } from "./Bubby";
import { BubbyEgg } from "./BubbyEgg";

export interface MemberBubbyProps {
    member?: HouseholdMember | null;
    memberId?: string | null;
    members?: readonly HouseholdMember[];
    /** Explicit avatar URL override; `http://`, `https://`, or `/` renders an `<img>`. */
    avatarUrl?: string | null;
    name?: string;
    size?: BubbySize;
    className?: string;
    imgClassName?: string;
    decorative?: boolean;
    label?: string;
}

export function MemberBubby({
    member,
    memberId,
    members,
    avatarUrl,
    name,
    size = "mini",
    className = "",
    imgClassName = "h-5 w-5 shrink-0 rounded-full object-cover",
    decorative = false,
    label,
}: MemberBubbyProps) {
    const bubby = useOptionalBubby();
    const household = useOptionalHousehold();

    const effectiveAvatarUrl =
        avatarUrl !== undefined ? avatarUrl : member?.avatar_url;
    if (isImageAvatarUrl(effectiveAvatarUrl)) {
        const alt = decorative
            ? ""
            : (label ?? member?.display_name ?? name ?? "Avatar");
        return (
            <img
                src={effectiveAvatarUrl}
                alt={alt}
                aria-hidden={decorative || undefined}
                className={imgClassName}
            />
        );
    }

    const targetId = member?.id ?? memberId ?? undefined;
    const displayName = member?.display_name ?? name;
    const penguin = targetId
        ? bubby?.penguins.find((p) => p.member.id === targetId)
        : displayName
          ? bubby?.penguins.find((p) => p.member.display_name === displayName)
          : undefined;

    const resolvedMembers =
        members && members.length > 0
            ? members
            : bubby?.members && bubby.members.length > 0
              ? bubby.members
              : household?.members;

    let scarf = penguin?.scarf;
    if (scarf === undefined && resolvedMembers && resolvedMembers.length > 1) {
        const idx = targetId
            ? resolvedMembers.findIndex((m) => m.id === targetId)
            : displayName
              ? resolvedMembers.findIndex((m) => m.display_name === displayName)
              : -1;
        if (idx >= 0) scarf = scarfFor(idx);
    }

    const hatched = penguin ? penguin.hatched !== false : true;
    if (!hatched) {
        const cracks =
            penguin?.isMe && bubby
                ? bubby.onboardingQuests.filter((q) => q.done).length
                : 0;
        return (
            <BubbyEgg
                cracks={cracks}
                accent={scarf}
                size={size}
                className={className}
                decorative={decorative}
                label={
                    label ??
                    (displayName ? `${displayName}'s Bubby egg` : "Bubby egg")
                }
            />
        );
    }

    return (
        <Bubby
            body={penguin?.body ?? "regular"}
            mood={penguin?.mood ?? "normal"}
            scarf={scarf}
            size={size}
            className={className}
            decorative={decorative}
            label={label ?? (displayName ? `${displayName}'s Bubby` : "Bubby")}
        />
    );
}

export interface BubbyPairProps {
    members?: readonly HouseholdMember[];
    penguinClassName?: string;
    className?: string;
    decorative?: boolean;
    label?: string;
}

export function BubbyPair({
    members,
    penguinClassName = "h-4 w-4",
    className = "",
    decorative = false,
    label = "Shared Bubbies",
}: BubbyPairProps) {
    const bubby = useOptionalBubby();
    const household = useOptionalHousehold();

    const resolvedMembers =
        members && members.length > 0
            ? members
            : bubby?.members && bubby.members.length > 0
              ? bubby.members
              : (household?.members ?? []);

    const pairMembers = resolvedMembers.slice(0, 2);
    if (pairMembers.length === 1) {
        return (
            <MemberBubby
                member={pairMembers[0]}
                members={resolvedMembers}
                size="mini"
                className={`${penguinClassName} ${className}`}
                decorative={decorative}
                label={label}
            />
        );
    }

    return (
        <span
            className={`inline-flex shrink-0 items-center -space-x-1.5 ${className}`}
            {...(decorative
                ? { "aria-hidden": true }
                : { role: "img", "aria-label": label })}
        >
            {pairMembers.length >= 2 ? (
                pairMembers.map((m, idx) => (
                    <MemberBubby
                        key={m.id}
                        member={m}
                        members={resolvedMembers}
                        size="mini"
                        className={`${penguinClassName} ${idx === 0 ? "relative z-10" : ""}`}
                        decorative
                    />
                ))
            ) : (
                <>
                    <Bubby
                        size="mini"
                        scarf={SCARF_COLORS[0]}
                        className={`relative z-10 ${penguinClassName}`}
                        decorative
                    />
                    <Bubby
                        size="mini"
                        scarf={SCARF_COLORS[1]}
                        className={penguinClassName}
                        decorative
                    />
                </>
            )}
        </span>
    );
}
