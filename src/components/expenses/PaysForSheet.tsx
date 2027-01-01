/** Picks the recurring item a spend pays for, soonest due first. */

import { Plus, Repeat } from "lucide-react";
import { feedback } from "../../lib/delight/feedback";
import type { PayableItem } from "../../lib/recurringLinks";
import { RECURRING_TYPE_LABELS } from "../../lib/recurringItems";
import type { Category, RecurringItem } from "../../types/finance";
import { DateStub } from "../recurring/DateStub";
import { Button } from "../ui/Button";
import { CurrencyText } from "../ui/CurrencyText";
import { DetailSheet } from "../ui/DetailSheet";
import { EmptyStateCard } from "../ui/EmptyStateCard";
import { TruncatedText } from "../ui/TruncatedText";

export interface PaysForSheetProps {
    isOpen: boolean;
    onClose: () => void;
    options: PayableItem[];
    categories: Category[];
    onPick: (item: RecurringItem) => void;
    onCreate: () => void;
}

export function PaysForSheet({
    isOpen,
    onClose,
    options,
    categories,
    onPick,
    onCreate,
}: PaysForSheetProps) {
    return (
        <DetailSheet
            isOpen={isOpen}
            onClose={onClose}
            title="Pays For"
            icon={<Repeat className="h-4 w-4" strokeWidth={2.5} />}
            data-testid="pays-for-sheet"
            footer={
                <Button
                    variant="secondary"
                    type="button"
                    className="w-full"
                    leftIcon={<Plus className="h-4 w-4" strokeWidth={2.5} />}
                    onClick={onCreate}
                >
                    New Subscription
                </Button>
            }
        >
            {options.length === 0 ? (
                <EmptyStateCard
                    compact
                    title="No Items"
                    description="Add a subscription or bill to link it."
                />
            ) : (
                <ul className="space-y-2">
                    {options.map(({ item, dueOn }) => {
                        const category = categories.find(
                            (c) => c.id === item.category_id,
                        );
                        return (
                            <li key={item.id}>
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
                                        className="rounded-2xl bg-(--oat)"
                                    />
                                    <span className="flex min-w-0 flex-1 flex-col justify-center py-2 pl-3">
                                        <span className="flex min-w-0 text-sm font-semibold">
                                            <TruncatedText
                                                text={item.name}
                                                clickThrough
                                            />
                                        </span>
                                        <span className="truncate text-xs font-medium text-(--text-muted)">
                                            {category?.name ??
                                                RECURRING_TYPE_LABELS[
                                                    item.type
                                                ]}
                                        </span>
                                    </span>
                                    <span className="shrink-0 self-center px-3 text-right">
                                        <CurrencyText
                                            amount={item.amount}
                                            size="md"
                                        />
                                        <span className="block text-2xs font-medium text-(--text-muted)">
                                            {item.frequency === "monthly"
                                                ? "a month"
                                                : "a year"}
                                        </span>
                                    </span>
                                </button>
                            </li>
                        );
                    })}
                </ul>
            )}
        </DetailSheet>
    );
}

export default PaysForSheet;
