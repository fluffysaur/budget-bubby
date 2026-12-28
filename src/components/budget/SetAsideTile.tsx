/**
 * SetAsideTile Component
 * One set-aside item as a single button. Open: raised, amount so far and the
 * target. Done: flat and mint, target only.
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
            className={`flex w-full min-w-0 cursor-pointer flex-col gap-2 rounded-2xl border-2 p-3 text-left transition-press active:translate-x-0.5 active:translate-y-0.5 ${
                isDone
                    ? "border-(--border-subtle) bg-(--pastel-mint-light)"
                    : "border-(--border-ink) bg-(--bg-card) shadow-cute-sm hover:bg-(--bg-cream)"
            }`}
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
                        className="font-display text-sm font-black"
                    />
                </span>
            </span>
            <span className="flex w-full items-end justify-between gap-2">
                <span className="min-w-0 flex-1">
                    <CurrencyText
                        formatted={formatSGDTarget(isDone ? target : saved)}
                        className={`block text-base font-black ${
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
