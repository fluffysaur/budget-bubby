/**
 * SetAsideTile Component
 * One set-aside item as a single button on a white slab. Open: amount so far
 * and the target. Done: green ticked jar, target only.
 */

import { createElement } from "react";
import { usePrivacy } from "../../context/PrivacyContext";
import { getCategoryIconComponent } from "../../lib/categoryPresets";
import { formatSGDTarget, maskSGDText } from "../../lib/currency";
import type { SetAsideItem } from "../../lib/setAside";
import { CurrencyText } from "../ui/CurrencyText";
import { TruncatedText } from "../ui/TruncatedText";
import { SetAsideJar } from "./SetAsideJar";

export interface SetAsideTileProps {
    item: SetAsideItem;
    /** Whose item it is, for the button's label. */
    ownerName?: string;
    onClick: () => void;
}

export function SetAsideTile({ item, ownerName, onClick }: SetAsideTileProps) {
    const { isPrivacyMode } = usePrivacy();
    const { name, icon, target, saved, isDone } = item;
    const progress = isDone
        ? `done, ${formatSGDTarget(target)} set aside`
        : `${formatSGDTarget(saved)} of ${formatSGDTarget(target)} set aside`;
    const label = [ownerName, name, progress].filter(Boolean).join(", ");

    return (
        <button
            type="button"
            data-testid={`set-aside-tile-${item.categoryId}`}
            data-done={isDone}
            aria-label={isPrivacyMode ? maskSGDText(label) : label}
            onClick={onClick}
            className="flex w-full min-w-0 cursor-pointer flex-col gap-2 rounded-2xl border border-(--border-slab) bg-(--bg-card) p-3 text-left shadow-slab transition-press hover:bg-(--bg-cream) active:scale-[0.97]"
        >
            <span className="flex w-full min-w-0 items-center gap-1.5 text-(--text-ink)">
                {createElement(getCategoryIconComponent(icon), {
                    "aria-hidden": true,
                    className: "h-4 w-4 shrink-0",
                    strokeWidth: 2.5,
                })}
                <span className="flex min-w-0 flex-1">
                    <TruncatedText
                        text={name}
                        clickThrough
                        className="text-sm font-bold"
                    />
                </span>
            </span>
            <span className="flex w-full items-end justify-between gap-2">
                <span className="min-w-0 flex-1">
                    <CurrencyText
                        formatted={formatSGDTarget(isDone ? target : saved)}
                        className={`block text-base font-bold ${
                            isDone || saved === 0
                                ? "text-(--text-muted)"
                                : "text-(--text-ink)"
                        }`}
                    />
                    {!isDone && (
                        <span className="block text-xs font-semibold text-(--text-muted)">
                            of{" "}
                            <CurrencyText formatted={formatSGDTarget(target)} />
                        </span>
                    )}
                </span>
                <SetAsideJar value={saved} max={target} />
            </span>
        </button>
    );
}

export default SetAsideTile;
