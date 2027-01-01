/**
 * One ledger entry. Narrow containers show two lines (title, then category,
 * tag and any unusual split); wide ones line the same cells up as columns.
 * Tapping anywhere on the row opens the editor.
 */

import { ChevronRight, Repeat, Target } from "lucide-react";
import { m } from "motion/react";
import { AvatarDot } from "../ui/AvatarDot";
import { MetaList } from "../ui/MetaList";
import { TruncatedText } from "../ui/TruncatedText";
import { getCategoryIconComponent } from "../../lib/categoryPresets";
import { formatForeignAmount } from "../../lib/currencyConverter";
import { extractTimeFromISO, formatTime12h } from "../../lib/dateUtils";
import { feedback } from "../../lib/delight/feedback";
import { normalizeExpenseTags } from "../../lib/expenseFormDraft";
import { listItem } from "../../lib/motion";
import { isSameTag } from "../../lib/spendTags";
import type {
    Category,
    Expense,
    HouseholdMember,
    SavingsGoal,
} from "../../types/finance";
import { ExpenseAmount } from "./ExpenseAmount";
import { LEDGER_COLUMNS } from "./ledgerColumns";
import { StickerIcon } from "../ui/stickers/StickerIcon";
import { stickerWash } from "../../lib/stickerWash";

export interface ExpenseRowProps {
    expense: Expense;
    category?: Category;
    /** Combined view: the partner's category when it differs. */
    partnerCategory?: Category;
    goal?: SavingsGoal;
    payer?: HouseholdMember;
    /** Pays a recurring item; "planned" ones add nothing to spending. */
    recurring?: "counted" | "planned";
    /** Personal view: show this member's share of a shared expense. */
    shareMemberId?: string | null;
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
    recurring,
    shareMemberId,
    filterTags,
    onOpen,
}: ExpenseRowProps) {
    const isGoalSpend = Boolean(expense.goal_id);
    const categoryLabel = isGoalSpend
        ? goal?.title || "Goal Spend"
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

    const goalEmoji = isGoalSpend ? goal?.emoji : undefined;

    return (
        <m.div
            {...listItem}
            role="row"
            data-testid="expense-row"
            onClick={() => {
                feedback.routine("open");
                onOpen(expense);
            }}
            className={`group grid min-h-14 cursor-pointer grid-cols-[2.25rem_minmax(0,1fr)_auto_1.5rem] items-center gap-x-2 border-t border-(--border-subtle) px-3 py-2.5 transition-press hover:bg-(--pastel-butter-light)/40 active:scale-[0.99] active:bg-(--selected-light) sm:px-4 ${LEDGER_COLUMNS}`}
        >
            <div role="cell" className="col-start-1 row-span-2 row-start-1">
                <span
                    className="relative flex h-9 w-9 items-center justify-center rounded-xl"
                    style={
                        goalEmoji
                            ? {
                                  backgroundColor:
                                      "color-mix(in srgb, var(--pastel-lilac) 28%, var(--bg-card))",
                              }
                            : isGoalSpend
                              ? undefined
                              : stickerWash(category?.color)
                    }
                >
                    {isGoalSpend ? (
                        <span
                            role="img"
                            aria-label="Goal"
                            className="text-base"
                        >
                            {goalEmoji || <StickerIcon icon={Target} />}
                        </span>
                    ) : (
                        <StickerIcon
                            icon={getCategoryIconComponent(category?.icon)}
                            tint={category?.color}
                        />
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
                <div className="flex min-w-0 text-sm font-semibold text-(--text-ink)">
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
                <div className="-ml-[calc(1rem+1px)] flex flex-wrap items-center gap-y-0.5 text-xs font-medium text-(--text-muted) @min-[45rem]:contents">
                    <div
                        role="cell"
                        title={categoryLabel}
                        className={`${FACT} flex items-center gap-1.5 @min-[45rem]:col-start-3 @min-[45rem]:row-start-1 @min-[45rem]:text-(--text-ink)`}
                    >
                        <span className="min-w-0 truncate">
                            {categoryLabel}
                        </span>
                        {recurring && (
                            <span
                                data-testid="expense-recurring-mark"
                                className="inline-flex shrink-0 items-center gap-1 text-(--text-muted)"
                            >
                                <Repeat
                                    className="h-3 w-3"
                                    strokeWidth={2.5}
                                    aria-hidden="true"
                                />
                                {recurring === "planned"
                                    ? "Already planned"
                                    : "Recurring"}
                            </span>
                        )}
                    </div>
                    <div
                        role="cell"
                        title={tags.map((tag) => `#${tag}`).join(", ")}
                        className={`${shownTag ? FACT : "sr-only @min-[45rem]:not-sr-only"} font-semibold text-purple-700 dark:text-purple-300 @min-[45rem]:col-start-4 @min-[45rem]:row-start-1`}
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
                className={`col-start-3 row-span-2 row-start-1 self-start text-right @min-[45rem]:col-start-6 @min-[45rem]:self-center ${recurring === "planned" ? "text-(--text-muted)" : "text-(--text-ink)"}`}
            >
                <ExpenseAmount expense={expense} memberId={shareMemberId} />
                {foreignAmount && (
                    <div className="font-num text-2xs font-semibold text-(--text-muted)">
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
