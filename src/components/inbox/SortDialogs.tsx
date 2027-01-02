/** Sheets that open over the Sort Spend cards: categories, split, full form. */

import type { ReactNode } from "react";
import { CreditCard as CreditCardIcon, Minus, Plus } from "lucide-react";
import { haptics } from "../../lib/haptics";
import type { ExpenseFormDraft } from "../../lib/expenseFormDraft";
import { isSpendableCategory } from "../../lib/financialFormulas";
import type { SortBlocker, SortView } from "../../lib/inbox/sortViews";
import {
    MAX_SPLIT_PEOPLE,
    shareOf,
    stepPeople,
    type SplitState,
} from "../../lib/inbox/splitShare";
import type {
    Category,
    HouseholdMember,
    SavingsGoal,
} from "../../types/finance";
import { ExpenseFormFields } from "../expenses/ExpenseFormFields";
import {
    AnimatedModal,
    ModalBody,
    ModalFooter,
    ModalHeader,
} from "../ui/AnimatedModal";
import { Button } from "../ui/Button";
import { SegmentedTabs } from "../ui/SegmentedTabs";
import { CapturedAmount, CategoryPill } from "./SortParts";

export interface CategoryPickerProps {
    isOpen: boolean;
    /** Picking one also saves the purchase. */
    saves: boolean;
    categories: readonly Category[];
    selectedId?: string;
    onPick: (categoryId: string) => void;
    /** Not set when it can't be a card bill payment. */
    onCardPayment?: () => void;
    onClose: () => void;
}

export function CategoryPicker({
    isOpen,
    saves,
    categories,
    selectedId,
    onPick,
    onCardPayment,
    onClose,
}: CategoryPickerProps) {
    const title = saves ? "Pick a category to save" : "Category";
    // Everyday categories first, then savings, investments and the like
    const ordered = [
        ...categories.filter((c) => isSpendableCategory(c)),
        ...categories.filter((c) => !isSpendableCategory(c)),
    ];
    return (
        <AnimatedModal
            isOpen={isOpen}
            onClose={onClose}
            maxWidth="max-w-md"
            isDrawerOnMobile
            isDirty={false}
            ariaLabel={title}
        >
            <ModalHeader title={title} onClose={onClose} />
            <ModalBody>
                {onCardPayment && (
                    <Button
                        variant="secondary"
                        size="lg"
                        className="mb-3 w-full"
                        leftIcon={
                            <CreditCardIcon
                                className="h-4.5 w-4.5"
                                strokeWidth={2.25}
                            />
                        }
                        onClick={onCardPayment}
                    >
                        Card payment
                    </Button>
                )}
                <div className="flex flex-wrap gap-2">
                    {ordered.map((c) => (
                        <CategoryPill
                            key={c.id}
                            category={c}
                            selected={c.id === selectedId}
                            className="min-h-11"
                            onClick={() => onPick(c.id)}
                        />
                    ))}
                </div>
            </ModalBody>
        </AnimatedModal>
    );
}

export interface SplitDialogProps {
    isOpen: boolean;
    view?: SortView;
    split: SplitState;
    partner?: HouseholdMember | null;
    onChange: (next: SplitState) => void;
    onClose: () => void;
}

const STEP_BUTTON = "min-h-12 min-w-12 rounded-full px-0";

export function SplitDialog({
    isOpen,
    view,
    split,
    partner,
    onChange,
    onClose,
}: SplitDialogProps) {
    const total = split.base?.amount ?? view?.draft.amount ?? 0;
    const currency = view?.draft.currencyCode ?? "SGD";
    const step = (by: 1 | -1) => {
        haptics.tick();
        onChange(
            stepPeople(split, by, Boolean(view?.draft.isShared && partner)),
        );
    };
    const canPayForTwo = Boolean(partner) && split.people > 1;
    return (
        <AnimatedModal
            isOpen={isOpen}
            onClose={onClose}
            maxWidth="max-w-md"
            isDrawerOnMobile
            isDirty={false}
            ariaLabel="Split"
        >
            <ModalHeader title="Split" onClose={onClose} />
            <ModalBody className="space-y-5">
                <div role="status">
                    <p className="text-sm font-medium text-(--text-muted)">
                        Your share
                    </p>
                    <CapturedAmount
                        amount={shareOf(total, split)}
                        currency={currency}
                        className="block font-display text-4xl font-extrabold text-(--text-ink)"
                    />
                    <p className="text-sm font-medium text-(--text-muted)">
                        of <CapturedAmount amount={total} currency={currency} />
                    </p>
                </div>
                <div className="flex items-center justify-between gap-3">
                    <span className="font-semibold text-(--text-ink)">
                        People
                    </span>
                    <div className="flex items-center gap-3">
                        <Button
                            variant="secondary"
                            className={STEP_BUTTON}
                            aria-label="Fewer people"
                            disabled={split.people <= 1}
                            onClick={() => step(-1)}
                        >
                            <Minus className="h-5 w-5" strokeWidth={3} />
                        </Button>
                        <span
                            data-testid="split-people"
                            className="min-w-9 text-center font-num text-2xl font-extrabold text-(--text-ink)"
                        >
                            {split.people}
                        </span>
                        <Button
                            variant="secondary"
                            className={STEP_BUTTON}
                            aria-label="More people"
                            disabled={split.people >= MAX_SPLIT_PEOPLE}
                            onClick={() => step(1)}
                        >
                            <Plus className="h-5 w-5" strokeWidth={3} />
                        </Button>
                    </div>
                </div>
                {partner && (
                    <div
                        inert={!canPayForTwo}
                        className={canPayForTwo ? "" : "opacity-40"}
                    >
                        <p className="mb-1.5 text-sm font-medium text-(--text-muted)">
                            Paying for
                        </p>
                        <SegmentedTabs
                            ariaLabel="Paying for"
                            className="sm:w-full"
                            tabClassName="min-h-10 min-w-0 sm:flex-1"
                            tabs={[
                                { id: "1", label: "Just me" },
                                {
                                    id: "2",
                                    label: (
                                        <span className="block max-w-36 truncate">
                                            Me and {partner.display_name}
                                        </span>
                                    ),
                                },
                            ]}
                            activeTab={String(split.mine) as "1" | "2"}
                            onChange={(id) =>
                                onChange({
                                    ...split,
                                    mine: id === "2" ? 2 : 1,
                                })
                            }
                        />
                    </div>
                )}
            </ModalBody>
            <ModalFooter>
                <Button
                    variant="primary"
                    size="lg"
                    className="w-full"
                    onClick={onClose}
                >
                    Done
                </Button>
            </ModalFooter>
        </AnimatedModal>
    );
}

const BLOCKER_HINT: Partial<Record<SortBlocker, string>> = {
    rate: "Set the exchange rate to save.",
    amount: "Add an amount to save.",
    name: "Add a name to save.",
    category: "Pick a category to save.",
};

export interface EditAllDialogProps {
    isOpen: boolean;
    view?: SortView;
    /** Opened by a blocked save, so finishing also saves. */
    saves: boolean;
    categories: Category[];
    members: HouseholdMember[];
    goals: SavingsGoal[];
    /** The recurring item it pays for, when that can be linked. */
    paysFor?: ReactNode;
    onChange: (patch: Partial<ExpenseFormDraft>) => void;
    onSave: () => void;
    onClose: () => void;
}

export function EditAllDialog({
    isOpen,
    view,
    saves,
    categories,
    members,
    goals,
    paysFor,
    onChange,
    onSave,
    onClose,
}: EditAllDialogProps) {
    const picked = categories.find((c) => c.id === view?.draft.categoryId);
    const hint = saves && view?.blocker ? BLOCKER_HINT[view.blocker] : null;
    return (
        <AnimatedModal
            isOpen={isOpen}
            onClose={onClose}
            maxWidth="max-w-lg"
            isDrawerOnMobile
            isDirty={false}
            ariaLabel="Edit all"
        >
            <ModalHeader title="Edit all" onClose={onClose} />
            <ModalBody>
                {hint && (
                    <p
                        role="status"
                        className="rounded-xl bg-(--tone-near-bg) px-3 py-2 text-sm font-semibold text-(--tone-near-text)"
                    >
                        {hint}
                    </p>
                )}
                {view && (
                    <ExpenseFormFields
                        draft={view.draft}
                        onChange={onChange}
                        categories={categories}
                        members={members}
                        goals={goals}
                        paysFor={paysFor}
                        idPrefix="inbox-expense"
                        initialShowMoreCategories={Boolean(
                            picked && !isSpendableCategory(picked),
                        )}
                        resetKey={view.item.id}
                    />
                )}
            </ModalBody>
            <ModalFooter>
                <Button
                    variant="primary"
                    size="lg"
                    className="w-full"
                    disabled={saves && Boolean(view?.blocker)}
                    onClick={saves ? onSave : onClose}
                >
                    {saves ? "Save" : "Done"}
                </Button>
            </ModalFooter>
        </AnimatedModal>
    );
}
