/**
 * One ledger entry. Narrow containers show two lines (title, then category,
 * tag and any unusual split); wide ones line the same cells up as columns.
 * Tapping anywhere on the row opens the editor.
 */

import React from "react";
import { ChevronRight, Tag } from "lucide-react";
import { m } from "motion/react";
import { AvatarDot } from "../ui/AvatarDot";
import { CurrencyText } from "../ui/CurrencyText";
import { MetaList } from "../ui/MetaList";
import { TruncatedText } from "../ui/TruncatedText";
import { getCategoryIconComponent } from "../../lib/categoryPresets";
import { formatForeignAmount } from "../../lib/currencyConverter";
import { extractTimeFromISO, formatTime12h } from "../../lib/dateUtils";
import { normalizeExpenseTags } from "../../lib/expenseFormDraft";
import { listItem } from "../../lib/motion";
import { isSameTag } from "../../lib/spendTags";
import type {
    Category,
    Expense,
    HouseholdMember,
    SavingsGoal,
} from "../../types/finance";
import { LEDGER_COLUMNS } from "./ledgerColumns";

export interface ExpenseRowProps {
    expense: Expense;
    category?: Category;
    /** Combined view: the partner's category when it differs. */
    partnerCategory?: Category;
    goal?: SavingsGoal;
    payer?: HouseholdMember;
    /** Tags being filtered on; a matching tag is the one shown. */
    filterTags: string[];
    onOpen: (expense: Expense) => void;
}

/** A fact on the second line of a narrow row, split by a hairline rule. */
const FACT =
    "ml-2 min-w-0 max-w-full truncate border-l border-(--border-subtle) pl-2 @min-[45rem]:ml-0 @min-[45rem]:border-l-0 @min-[45rem]:pl-0";

/** "Personal" or "Split 70%"; an even shared split is the norm and unlabelled. */
function getSplitLabel(expense: Expense): string | null {
    if (!expense.is_shared) return "Personal";
    const ratio = expense.split_ratio;
    return ratio && ratio !== 0.5 ? `Split ${Math.round(ratio * 100)}%` : null;
}

export function ExpenseRow({
    expense,
    category,
    partnerCategory,
    goal,
    payer,
    filterTags,
    onOpen,
}: ExpenseRowProps) {
    const isGoalSpend = Boolean(expense.goal_id);
    const isPiggySpend = Boolean(expense.piggy_id);
    const categoryLabel = isGoalSpend
        ? goal?.title || "Goal Spend"
        : isPiggySpend
          ? "Piggy Spend"
          : category
            ? partnerCategory
                ? `${category.name} / ${partnerCategory.name}`
                : category.name
            : "Uncategorized";

    const tags = normalizeExpenseTags(expense.tags);
    const shownTag =
        tags.find((tag) => filterTags.some((f) => isSameTag(f, tag))) ??
        tags[0];

    const splitLabel = getSplitLabel(expense);
    const payerName = payer?.display_name || "Unknown";
    const foreignAmount =
        expense.original_currency &&
        expense.original_currency !== "SGD" &&
        expense.original_amount
            ? formatForeignAmount(
                  expense.original_amount,
                  expense.original_currency,
              )
            : null;
    const time =
        expense.time ||
        (expense.created_at ? extractTimeFromISO(expense.created_at) : "");

    const tint = isGoalSpend
        ? "var(--pastel-lilac)"
        : isPiggySpend
          ? "var(--pastel-pink)"
          : category?.color;
    const categoryIcon = React.createElement(
        category ? getCategoryIconComponent(category.icon) : Tag,
        { className: "h-4 w-4 text-(--text-ink)", "aria-hidden": true },
    );

    return (
        <m.div
            {...listItem}
            role="row"
            data-testid="expense-row"
            onClick={() => onOpen(expense)}
            className={`group grid min-h-14 cursor-pointer grid-cols-[2.25rem_minmax(0,1fr)_auto_1.5rem] items-center gap-x-2 border-t border-(--border-subtle) px-3 py-2.5 transition-colors hover:bg-(--pastel-butter-light)/40 active:bg-(--pastel-lilac-light) sm:px-4 ${LEDGER_COLUMNS}`}
        >
            <div role="cell" className="col-start-1 row-span-2 row-start-1">
                <span
                    className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-(--border-ink) bg-(--bg-canvas)"
                    style={
                        tint
                            ? {
                                  backgroundColor: `color-mix(in srgb, ${tint} 28%, var(--bg-card))`,
                              }
                            : undefined
                    }
                >
                    {isGoalSpend ? (
                        <span
                            role="img"
                            aria-label="Goal"
                            className="text-base"
                        >
                            {goal?.emoji || "🎯"}
                        </span>
                    ) : isPiggySpend ? (
                        <span
                            role="img"
                            aria-label="Piggy Bank"
                            className="text-base"
                        >
                            🐷
                        </span>
                    ) : (
                        categoryIcon
                    )}
                    <AvatarDot
                        name={payerName}
                        avatarUrl={payer?.avatar_url}
                        member={payer}
                        size="xs"
                        decorative
                        className="absolute -right-1.5 -bottom-1.5"
                    />
                </span>
            </div>

            <div role="cell" className="col-start-2 row-start-1 min-w-0">
                <div className="flex min-w-0 text-sm font-bold text-(--text-ink)">
                    <TruncatedText text={expense.item} clickThrough />
                </div>
                {(time || expense.remarks) && (
                    <MetaList
                        nowrap
                        className="mt-0.5 hidden! text-2xs text-(--text-muted) @min-[45rem]:block!"
                        items={[
                            time ? formatTime12h(time) : null,
                            expense.remarks,
                        ]}
                    />
                )}
            </div>

            {/* One wrapping line when narrow; its cells become columns when wide */}
            <div className="col-start-2 row-start-2 min-w-0 overflow-hidden @min-[45rem]:contents">
                <div className="-ml-[calc(1rem+1px)] flex flex-wrap items-center gap-y-0.5 text-xs font-semibold text-(--text-muted) @min-[45rem]:contents">
                    <div
                        role="cell"
                        title={categoryLabel}
                        className={`${FACT} @min-[45rem]:col-start-3 @min-[45rem]:row-start-1 @min-[45rem]:text-(--text-ink)`}
                    >
                        {categoryLabel}
                    </div>
                    <div
                        role="cell"
                        title={tags.map((tag) => `#${tag}`).join(", ")}
                        className={`${shownTag ? FACT : "sr-only @min-[45rem]:not-sr-only"} font-bold text-purple-700 dark:text-purple-300 @min-[45rem]:col-start-4 @min-[45rem]:row-start-1`}
                    >
                        {shownTag && (
                            <>
                                #{shownTag}
                                {tags.length > 1 && ` +${tags.length - 1}`}
                            </>
                        )}
                    </div>
                    <div
                        role="cell"
                        className={`${splitLabel ? FACT : "sr-only @min-[45rem]:not-sr-only"} @min-[45rem]:col-start-5 @min-[45rem]:row-start-1`}
                    >
                        <span className="sr-only text-(--text-ink) @min-[45rem]:not-sr-only @min-[45rem]:block @min-[45rem]:truncate">
                            {payerName}
                        </span>
                        {splitLabel && (
                            <span className="@min-[45rem]:block @min-[45rem]:text-2xs">
                                {splitLabel}
                            </span>
                        )}
                    </div>
                </div>
            </div>

            <div
                role="cell"
                className="col-start-3 row-span-2 row-start-1 self-start text-right text-(--text-ink) @min-[45rem]:col-start-6 @min-[45rem]:self-center"
            >
                <CurrencyText amount={expense.amount} size="md" />
                {foreignAmount && (
                    <div className="font-mono-num text-2xs font-semibold text-(--text-muted)">
                        {foreignAmount}
                    </div>
                )}
            </div>

            <div
                role="cell"
                className="col-start-4 row-span-2 row-start-1 ml-2 flex justify-end @min-[45rem]:col-start-7 @min-[45rem]:ml-0"
            >
                {/* The row's click handler opens the editor; this is its keyboard and screen reader control */}
                <button
                    type="button"
                    aria-label={`Edit ${expense.item}`}
                    className="relative flex h-8 w-4 cursor-pointer items-center justify-center rounded-md text-(--text-muted) transition-colors group-hover:text-(--text-ink) after:absolute after:-inset-y-1.5 after:-right-3 after:-left-4 after:content-['']"
                >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
            </div>
        </m.div>
    );
}

export default ExpenseRow;
