/**
 * "Same one?" card: a new capture faces what it probably duplicates. Swipe
 * left drops the new one, right keeps both, or tap the ticket to keep.
 */

import type { CategorySceneProps } from "./CategoryScene";
import { CategoryScene } from "./CategoryScene";
import {
    DuplicateTickets,
    type DuplicateTicketsProps,
} from "./DuplicateTickets";
import { CardFace } from "./SortCard";

export interface SortFaceOffProps extends DuplicateTicketsProps {
    payer: CategorySceneProps["payer"];
}

export function SortFaceOff({ payer, ...tickets }: SortFaceOffProps) {
    const { view, categories, members } = tickets;
    return (
        <CardFace>
            <CategoryScene
                category={categories.get(view.draft.categoryId)}
                payer={payer}
                partner={payer}
                members={members}
                className="min-h-24 flex-1"
            >
                <h3 className="absolute inset-x-0 top-3.5 text-center font-display text-2xl font-extrabold">
                    Same one?
                </h3>
            </CategoryScene>
            <div className="shrink-0 space-y-2.5 border-t border-(--border-subtle) bg-(--wash-food) px-3 pt-3 pb-10">
                <p className="text-center text-xs font-semibold text-(--tone-near-text)">
                    {view.duplicate?.kind === "logged"
                        ? "Looks logged already. Tap the one to keep."
                        : view.duplicate?.view.payment
                          ? "One card payment? Tap the one to keep."
                          : "Captured twice? Tap the one to keep."}
                </p>
                <DuplicateTickets {...tickets} />
            </div>
        </CardFace>
    );
}

export default SortFaceOff;
