/**
 * Your half of a shared spend the other member paid (#514): a receipt torn in
 * two, theirs already filed and yours waiting. One tap on a category sorts it.
 */

import { Undo2 } from "lucide-react";
import { m, useReducedMotion } from "motion/react";
import { getCategoryIconComponent } from "../../lib/categoryPresets";
import { formatDisplayDate } from "../../lib/dateUtils";
import { getMemberExpenseShare } from "../../lib/financialFormulas";
import { getHalfChoices } from "../../lib/inbox/yourHalf";
import type { Category, Expense, HouseholdMember } from "../../types/finance";
import { Alert } from "../ui/Alert";
import { Button } from "../ui/Button";
import { CHIP_CLASS, CHIP_OFF } from "../ui/chipStyles";
import { CurrencyText } from "../ui/CurrencyText";
import { StickerChip } from "../ui/stickers/StickerChip";
import { CardFace } from "./SortCard";

/** "Today 12:37" or "28 Dec 18:00"; the time is optional on a spend. */
// eslint-disable-next-line react-refresh/only-export-components
export function spentLabel(expense: Expense, today: string): string {
    const day =
        expense.date === today
            ? "Today"
            : formatDisplayDate(expense.date).replace(
                  ` ${today.slice(0, 4)}`,
                  "",
              );
    return expense.time ? `${day} ${expense.time.slice(0, 5)}` : day;
}

export interface HalfCardProps {
    expense: Expense;
    today: string;
    memberId: string;
    members: readonly HouseholdMember[];
    categories: readonly Category[];
    error?: { categoryId: string; message: string };
    onPick: (categoryId: string) => void;
}

const HALF = "flex min-w-0 flex-1 flex-col items-start gap-1 p-3";

export function HalfCard({
    expense,
    today,
    memberId,
    members,
    categories,
    error,
    onPick,
}: HalfCardProps) {
    const payer = members.find((mb) => mb.id === expense.payer_id);
    const payerName = payer?.display_name ?? "Partner";
    const theirs = categories.find((c) => c.id === expense.category_id);
    const choices = getHalfChoices(expense, memberId, categories);
    const { buffer } = choices;

    return (
        <CardFace>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
                {error && (
                    <div className="mb-3">
                        <Alert
                            variant="danger"
                            title="Couldn't save"
                            action={
                                <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => onPick(error.categoryId)}
                                >
                                    Retry
                                </Button>
                            }
                        >
                            {error.message}
                        </Alert>
                    </div>
                )}
                <p className="text-xs font-medium text-(--text-muted)">
                    {spentLabel(expense, today)}
                </p>
                <h3 className="font-display text-xl leading-tight font-bold wrap-break-word text-(--text-ink)">
                    {expense.item}
                </h3>

                <div className="mt-3 flex pr-1.5 pb-1.5">
                    <div
                        role="group"
                        aria-label={`${payerName}'s half`}
                        className={`${HALF} rounded-l-2xl bg-(--pastel-butter-light)`}
                    >
                        <span className="text-xs font-semibold wrap-anywhere text-(--text-muted)">
                            {payerName}
                        </span>
                        <CurrencyText
                            amount={getMemberExpenseShare(
                                expense,
                                expense.payer_id,
                                expense.payer_id,
                            )}
                            className="font-display text-lg font-bold text-(--text-ink)"
                        />
                        {theirs && (
                            <span className="mt-1 flex max-w-full items-center gap-1.5 rounded-xl bg-(--bg-card) py-1 pr-2.5 pl-1">
                                <StickerChip
                                    icon={getCategoryIconComponent(theirs.icon)}
                                    tint={theirs.color}
                                    className="h-6 w-6"
                                    iconClassName="h-4.5 w-4.5"
                                />
                                <span className="min-w-0 text-xs leading-tight font-bold wrap-break-word text-(--text-ink)">
                                    {theirs.name}
                                </span>
                            </span>
                        )}
                    </div>
                    <div
                        role="group"
                        aria-label="Your half"
                        className={`${HALF} translate-x-1.5 translate-y-1 rotate-2 rounded-r-2xl border-l-3 border-dashed border-(--border-field) bg-(--pastel-lilac-light)`}
                    >
                        <span className="text-xs font-semibold text-(--text-muted)">
                            You
                        </span>
                        <CurrencyText
                            amount={getMemberExpenseShare(
                                expense,
                                memberId,
                                memberId,
                            )}
                            className="font-display text-lg font-bold text-(--text-ink)"
                        />
                        <span
                            aria-hidden="true"
                            className="mt-1 rounded-full border-2 border-dashed border-(--border-field) px-5 py-0.5 text-sm font-bold text-(--text-ink)"
                        >
                            ?
                        </span>
                        <span className="sr-only">No category yet</span>
                    </div>
                </div>

                <p
                    id={`half-${expense.id}-choices`}
                    className="mt-4 mb-2 text-sm font-semibold text-(--text-ink)"
                >
                    Your half goes to
                </p>
                <div
                    role="group"
                    aria-labelledby={`half-${expense.id}-choices`}
                    className="flex flex-wrap gap-2"
                >
                    {choices.categories.map((c) => (
                        <button
                            key={c.id}
                            type="button"
                            onClick={() => onPick(c.id)}
                            className={`${CHIP_CLASS} ${CHIP_OFF} min-h-11 max-w-full pl-1.5!`}
                        >
                            <StickerChip
                                icon={getCategoryIconComponent(c.icon)}
                                tint={c.color}
                                className="h-7 w-7"
                                iconClassName="h-5 w-5"
                            />
                            <span className="min-w-0 text-left leading-tight wrap-break-word">
                                {c.name}
                            </span>
                        </button>
                    ))}
                </div>
            </div>
            {/* Outside the scroll, so many categories never hide it */}
            {buffer && (
                <div className="shrink-0 border-t border-(--border-subtle) p-3">
                    <Button
                        variant="secondary"
                        size="lg"
                        className="w-full"
                        onClick={() => onPick(buffer.id)}
                    >
                        Keep in Buffer
                    </Button>
                </div>
            )}
        </CardFace>
    );
}

/** The half on top of the deck, with the deck's Undo button under it. */
export function HalfTurn({
    canUndo,
    onUndo,
    ...card
}: HalfCardProps & { canUndo: boolean; onUndo: () => void }) {
    const reduced = useReducedMotion();
    return (
        <div
            className="flex min-h-0 flex-1 flex-col px-3 pt-2.5 pb-3"
            data-drag-ignore="true"
        >
            <m.div
                key={card.expense.id}
                initial={reduced ? false : { opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.18 }}
                className="min-h-0 flex-1"
                data-testid="half-card"
                role="group"
                aria-label={card.expense.item}
            >
                <HalfCard {...card} />
            </m.div>
            <div className="mt-2 flex shrink-0 justify-center">
                <button
                    type="button"
                    aria-label="Undo last"
                    disabled={!canUndo}
                    onClick={onUndo}
                    className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-full border border-(--border-slab) bg-(--bg-card) text-(--text-ink) shadow-dock transition-press active:scale-[0.94] disabled:pointer-events-none disabled:border-(--border-subtle) disabled:text-(--border-subtle) disabled:shadow-none"
                >
                    <Undo2 className="h-5 w-5" strokeWidth={2.5} />
                </button>
            </div>
        </div>
    );
}

export default HalfCard;
