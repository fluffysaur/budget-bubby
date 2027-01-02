/** One recurring item to pick, with the due date it would pay. */

import { feedback } from "../../lib/delight/feedback";
import { RECURRING_TYPE_LABELS } from "../../lib/recurringItems";
import type { PayableItem } from "../../lib/recurringLinks";
import type { Category, RecurringItem } from "../../types/finance";
import { CurrencyText } from "../ui/CurrencyText";
import { TruncatedText } from "../ui/TruncatedText";
import { DateStub } from "./DateStub";

export interface RecurringOptionProps {
    option: PayableItem;
    /** The item's category, if it has one. */
    category?: Category;
    onPick: (item: RecurringItem) => void;
}

export function RecurringOption({
    option: { item, dueOn },
    category,
    onPick,
}: RecurringOptionProps) {
    return (
        <button
            type="button"
            onClick={() => {
                feedback.routine("chip");
                onPick(item);
            }}
            className="flex min-h-14 w-full cursor-pointer items-stretch rounded-2xl bg-(--bg-cream) text-left text-(--text-ink) transition-press active:scale-[0.99]"
        >
            <DateStub
                date={dueOn}
                hideDay={item.frequency === "annually" && !item.due_day}
                className="rounded-2xl bg-(--oat)"
            />
            <span className="flex min-w-0 flex-1 flex-col justify-center py-2 pl-3">
                <span className="flex min-w-0 text-sm font-semibold">
                    <TruncatedText text={item.name} clickThrough />
                </span>
                <span className="truncate text-xs font-medium text-(--text-muted)">
                    {category?.name ?? RECURRING_TYPE_LABELS[item.type]}
                </span>
            </span>
            <span className="shrink-0 self-center px-3 text-right">
                <CurrencyText amount={item.amount} size="md" />
                <span className="block text-2xs font-medium text-(--text-muted)">
                    {item.frequency === "monthly" ? "a month" : "a year"}
                </span>
            </span>
        </button>
    );
}

export default RecurringOption;
