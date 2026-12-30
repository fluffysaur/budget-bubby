import { useState } from "react";
import type { MilesPoolKind } from "../../../types/finance";
import { getMilesPoolLogo } from "../../../lib/milesLogos";

export interface MilesPoolLogoProps {
    name: string;
    kind: MilesPoolKind;
    airlineCode?: string | null;
    presetKey?: string | null;
    /** Fallback text when no logo is bundled. */
    initials: string;
}

const TONE: Record<MilesPoolKind, string> = {
    airline:
        "bg-(--pastel-lilac-light) text-purple-900 dark:bg-purple-950/40 dark:text-(--pastel-lilac)",
    bank_points:
        "bg-(--pastel-butter-light) text-amber-900 dark:bg-amber-950/40 dark:text-amber-200",
};

/** Bank or airline logo in a rounded tile, or coloured initials. */
export function MilesPoolLogo({
    name,
    kind,
    airlineCode = null,
    presetKey = null,
    initials,
}: MilesPoolLogoProps) {
    const logo = getMilesPoolLogo({
        name,
        kind,
        airline_code: airlineCode,
        preset_key: presetKey,
    });
    const [failed, setFailed] = useState(false);

    if (logo && !failed) {
        return (
            <img
                src={logo}
                alt=""
                aria-hidden="true"
                width={36}
                height={36}
                onError={() => setFailed(true)}
                className="h-9 w-9 shrink-0 rounded-xl border border-(--border-subtle) bg-white object-cover"
            />
        );
    }
    return (
        <span
            aria-hidden="true"
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-(--border-subtle) text-[11px] font-black ${TONE[kind]}`}
        >
            {initials}
        </span>
    );
}
