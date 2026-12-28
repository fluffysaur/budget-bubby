/**
 * One inbox item on the triage stack: merchant, card and time header,
 * duplicate/rate hints, and inline ExpenseFormFields. A card bill payment
 * (#426) shows its card and statement instead of the expense form. Swipe handlers come from
 * useSwipeCard; every action also has a button on the page.
 */

import type { Ref } from "react";
import { Card } from "../ui/Card";
import { CurrencyText } from "../ui/CurrencyText";
import { Alert } from "../ui/Alert";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { TruncatedText } from "../ui/TruncatedText";
import { MetaRule } from "../ui/MetaList";
import { formatDisplayDate } from "../../lib/dateUtils";
import { toSgtDateTime } from "../../lib/capture/sgTime";
import type { ExpenseFormDraft } from "../../lib/expenseFormDraft";
import type {
    Category,
    Expense,
    HouseholdMember,
    InboxItem,
    SavingsGoal,
} from "../../types/finance";
import { ExpenseFormFields } from "../expenses/ExpenseFormFields";
import {
    CardPaymentDetails,
    type CardPaymentDetailsProps,
} from "./CardPaymentDetails";

export interface InboxCardPayment extends CardPaymentDetailsProps {
    /** The matched or picked card's name, else the captured name. */
    title: string;
    last4: string | null;
}

export interface InboxCardProps {
    item: InboxItem;
    payerName?: string;
    /** Shown when the item belongs to the partner. */
    isPartnerItem: boolean;
    needsRateCheck: boolean;
    draft: ExpenseFormDraft;
    onDraftChange: (patch: Partial<ExpenseFormDraft>) => void;
    allCategories: Category[];
    initialShowMoreCategories?: boolean;
    members: HouseholdMember[];
    goals: SavingsGoal[];
    duplicate?: Expense;
    pendingDuplicate?: InboxItem;
    onSameOne: () => void;
    todayDate: string;
    cardRef?: Ref<HTMLDivElement>;
    confirmTintRef?: Ref<HTMLDivElement>;
    discardTintRef?: Ref<HTMLDivElement>;
    swipeHandlers?: React.HTMLAttributes<HTMLDivElement>;
    /** Set for a card bill payment: replaces the expense form. */
    cardPayment?: InboxCardPayment;
}

export function InboxCard({
    item,
    payerName,
    isPartnerItem,
    needsRateCheck,
    draft,
    onDraftChange,
    allCategories,
    initialShowMoreCategories = false,
    members,
    goals,
    duplicate,
    pendingDuplicate,
    onSameOne,
    todayDate,
    cardRef,
    confirmTintRef,
    discardTintRef,
    swipeHandlers,
    cardPayment,
}: InboxCardProps) {
    const sgt = toSgtDateTime(item.captured_at);
    const dayLabel = sgt
        ? sgt.date === todayDate
            ? "Today"
            : formatDisplayDate(sgt.date)
        : "";

    return (
        <div
            ref={cardRef}
            {...swipeHandlers}
            data-testid="inbox-card"
            className="relative touch-pan-y select-none will-change-transform"
        >
            <Card
                elevation="tactile"
                padding="md"
                className="relative overflow-hidden"
            >
                {/* Swipe tints */}
                <div
                    ref={confirmTintRef}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 z-10 flex items-center justify-start bg-(--pastel-mint-light)/85 pl-5 opacity-0"
                >
                    <span className="rounded-xl border-2 border-(--border-ink) bg-(--bg-card) px-3 py-1 text-xs font-black uppercase tracking-wider text-(--text-ink) shadow-cute-sm">
                        ✓ Confirm
                    </span>
                </div>
                <div
                    ref={discardTintRef}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 z-10 flex items-center justify-end bg-(--pastel-coral-light)/85 pr-5 opacity-0"
                >
                    <span className="rounded-xl border-2 border-(--border-ink) bg-(--bg-card) px-3 py-1 text-xs font-black uppercase tracking-wider text-(--text-ink) shadow-cute-sm">
                        ✕ Discard
                    </span>
                </div>

                <div className="relative space-y-3">
                    <div>
                        <div className="flex items-start gap-2">
                            <div className="min-w-0 flex-1">
                                <TruncatedText
                                    text={cardPayment?.title ?? item.merchant}
                                    as="div"
                                    className="font-display text-base font-black text-(--text-ink)"
                                />
                            </div>
                            {isPartnerItem && payerName && (
                                <Badge
                                    variant="lilac"
                                    size="sm"
                                    className="shrink-0"
                                >
                                    {payerName}
                                </Badge>
                            )}
                            <span className="shrink-0 text-xs font-bold text-(--text-muted) font-mono-num">
                                {sgt?.time}
                            </span>
                        </div>

                        {cardPayment ? (
                            <div className="mt-1 flex min-w-0 items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-(--text-muted)">
                                <Badge
                                    variant="mint"
                                    size="sm"
                                    className="shrink-0 normal-case tracking-normal"
                                >
                                    Card payment
                                </Badge>
                                {cardPayment.last4 && (
                                    <>
                                        <span className="shrink-0 font-mono-num">
                                            ••{cardPayment.last4}
                                        </span>
                                        <MetaRule className="mx-0.5" />
                                    </>
                                )}
                                <span className="shrink-0">{dayLabel}</span>
                            </div>
                        ) : (
                            <div className="mt-0.5 flex min-w-0 items-center gap-1 text-xs font-bold uppercase tracking-wider text-(--text-muted)">
                                {item.card_name && (
                                    <TruncatedText
                                        text={item.card_name}
                                        className="min-w-0"
                                    />
                                )}
                                {item.card_name && (
                                    <MetaRule className="mx-0.5" />
                                )}
                                <span className="shrink-0">{dayLabel}</span>
                            </div>
                        )}
                    </div>

                    {cardPayment ? (
                        <CardPaymentDetails {...cardPayment} />
                    ) : (
                        <>
                            {duplicate && (
                                <Alert
                                    variant="warning"
                                    title="Looks logged already"
                                    action={
                                        <Button
                                            type="button"
                                            variant="secondary"
                                            size="sm"
                                            onClick={onSameOne}
                                        >
                                            Same One
                                        </Button>
                                    }
                                >
                                    <CurrencyText amount={duplicate.amount} />{" "}
                                    on {formatDisplayDate(duplicate.date)}.
                                </Alert>
                            )}

                            {!duplicate && pendingDuplicate && (
                                <Alert
                                    variant="warning"
                                    title="Possible duplicate"
                                    action={
                                        <Button
                                            type="button"
                                            variant="secondary"
                                            size="sm"
                                            onClick={onSameOne}
                                        >
                                            Same One
                                        </Button>
                                    }
                                >
                                    Matches {pendingDuplicate.merchant} in
                                    Inbox.
                                </Alert>
                            )}

                            {needsRateCheck && (
                                <Alert variant="info" title="Check rate">
                                    Set the exchange rate in More to confirm.
                                </Alert>
                            )}

                            <ExpenseFormFields
                                draft={draft}
                                onChange={onDraftChange}
                                categories={allCategories}
                                members={members}
                                goals={goals}
                                idPrefix="inbox-expense"
                                initialShowMoreCategories={
                                    initialShowMoreCategories
                                }
                                resetKey={item.id}
                            />
                        </>
                    )}
                </div>
            </Card>
        </div>
    );
}

export function InboxCardSkeleton() {
    return (
        <Card
            elevation="tactile"
            padding="md"
            className="motion-safe:animate-pulse"
            aria-label="Loading auto-logged items"
        >
            <div className="space-y-4">
                <div className="h-4 w-24 bg-(--border-subtle)/70 rounded-md" />
                <div className="h-6 w-44 bg-(--border-subtle)/80 rounded-lg" />
                <div className="space-y-1">
                    <div className="h-8 w-32 bg-(--border-subtle)/90 rounded-lg" />
                    <div className="h-3.5 w-36 bg-(--border-subtle)/50 rounded-md" />
                </div>
                <div className="flex gap-2">
                    <div className="h-9 w-24 bg-(--border-subtle)/60 rounded-xl" />
                    <div className="h-9 w-24 bg-(--border-subtle)/60 rounded-xl" />
                    <div className="h-9 w-20 bg-(--border-subtle)/60 rounded-xl" />
                </div>
                <div className="h-9 w-40 bg-(--border-subtle)/50 rounded-xl" />
            </div>
        </Card>
    );
}

export default InboxCard;
