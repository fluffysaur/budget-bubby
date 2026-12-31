/**
 * SetAsideTile Component
 * One set-aside item as a single button, matching the spend cards (chip,
 * corners, text) but with a jar that fills instead of a bar. Open: amount so
 * far and the target. Done: green ticked jar, target only.
 */

import { usePrivacy } from "../../context/PrivacyContext";
import { getCategoryIconComponent } from "../../lib/categoryPresets";
import {
    formatSGDEstimate,
    formatSGDTarget,
    maskSGDText,
} from "../../lib/currency";
import type { SetAsideItem } from "../../lib/setAside";
import { CurrencyText } from "../ui/CurrencyText";
import { TruncatedText } from "../ui/TruncatedText";
import { SetAsideJar } from "./SetAsideJar";
import { StickerChip } from "../ui/stickers/StickerChip";

export interface SetAsideTileProps {
    item: SetAsideItem;
    /** Whose item it is, for the button's label. */
    ownerName?: string;
    onClick: () => void;
}

export function SetAsideTile({ item, ownerName, onClick }: SetAsideTileProps) {
    const { isPrivacyMode } = usePrivacy();
    const { name, icon, color, target, saved, isDone } = item;
    const progress = isDone
        ? `done, ${formatSGDTarget(target)} set aside`
        : `${formatSGDTarget(saved)} of ${formatSGDTarget(target)} set aside`;
    // Whole dollars to match the spend cards; the label keeps the cents
    const shown = isDone ? target : Math.floor(saved);
    const label = [ownerName, name, progress].filter(Boolean).join(", ");

    return (
        <button
            type="button"
            data-testid={`set-aside-tile-${item.categoryId}`}
            data-done={isDone}
            aria-label={isPrivacyMode ? maskSGDText(label) : label}
            onClick={onClick}
            className="flex w-full min-w-0 cursor-pointer flex-col gap-2 rounded-[20px] border border-(--border-slab) bg-(--bg-card) p-3 text-left shadow-slab transition-press hover:bg-(--bg-cream) active:scale-[0.97]"
        >
            <span className="flex w-full min-w-0 items-center gap-2 text-(--text-muted)">
                <StickerChip
                    icon={getCategoryIconComponent(icon)}
                    tint={color}
                    className="h-7 w-7"
                    iconClassName="h-4.5 w-4.5"
                />
                <span className="flex min-w-0 flex-1">
                    <TruncatedText
                        text={name}
                        clickThrough
                        className="text-xs font-medium"
                    />
                </span>
            </span>
            <span className="flex w-full items-end justify-between gap-2">
                <span className="min-w-0 flex-1">
                    <CurrencyText
                        formatted={formatSGDEstimate(shown)}
                        className="block text-base font-bold text-(--text-ink)"
                    />
                    <span className="block text-xs font-medium text-(--text-muted)">
                        {isDone ? (
                            "set aside"
                        ) : (
                            <>
                                of{" "}
                                <CurrencyText
                                    className="font-semibold"
                                    formatted={formatSGDEstimate(target)}
                                />
                            </>
                        )}
                    </span>
                </span>
                <SetAsideJar value={saved} max={target} />
            </span>
        </button>
    );
}

export default SetAsideTile;
