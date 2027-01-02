/** Picks the recurring item a spend pays for, soonest due first. */

import { Plus, Repeat } from "lucide-react";
import type { PayableItem } from "../../lib/recurringLinks";
import type { Category, RecurringItem } from "../../types/finance";
import { RecurringOption } from "../recurring/RecurringOption";
import { Button } from "../ui/Button";
import { DetailSheet } from "../ui/DetailSheet";
import { EmptyStateCard } from "../ui/EmptyStateCard";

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
                    {options.map((option) => (
                        <li key={option.item.id}>
                            <RecurringOption
                                option={option}
                                category={categories.find(
                                    (c) => c.id === option.item.category_id,
                                )}
                                onPick={onPick}
                            />
                        </li>
                    ))}
                </ul>
            )}
        </DetailSheet>
    );
}

export default PaysForSheet;
