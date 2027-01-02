/**
 * One card in the Sort Spend deck. A purchase shows Bubby acting out its
 * category, then a name and amount you tap to change, and the likely
 * categories. A card bill payment (#426) shows its card and statement instead,
 * and one that only looks like it asks "Paying a card?" first.
 */

import { useRef, useState, type ReactNode } from "react";
import { CloudOff, Users } from "lucide-react";
import { m } from "motion/react";
import {
    convertToSGD,
    isZeroDecimalCurrency,
} from "../../lib/currencyConverter";
import { canSwitchKind } from "../../lib/capture/cardPaymentHint";
import { toSgtDateTime } from "../../lib/capture/sgTime";
import { formatDisplayDate } from "../../lib/dateUtils";
import { getHouseholdCurrency } from "../../lib/householdLocale";
import {
    hasKnownRate,
    type NewStatementDraft,
    type SortView,
} from "../../lib/inbox/sortViews";
import type { SplitState } from "../../lib/inbox/splitShare";
import { prefersReducedMotion } from "../../lib/motion";
import { isPaymentPlanned } from "../../lib/recurringLinks";
import type {
    Category,
    HouseholdMember,
    InboxItemKind,
    RecurringItem,
} from "../../types/finance";
import { PaysForRow } from "../expenses/PaysForRow";
import { RecurringOption } from "../recurring/RecurringOption";
import { RecurringTicket } from "../recurring/RecurringTicket";
import { MemberBubby } from "../bubby/MemberBubby";
import { Alert } from "../ui/Alert";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { CurrencyInput } from "../ui/CurrencyInput";
import { getCurrencySymbol } from "../../lib/currency";
import { CurrencyText } from "../ui/CurrencyText";
import { Input } from "../ui/Input";
import { MetaList } from "../ui/MetaList";
import { CardPaymentDetails } from "./CardPaymentDetails";
import { CardPaymentQuestion } from "./CardPaymentQuestion";
import { CategoryScene } from "./CategoryScene";
import { CapturedAmount, CategoryPill, Pill } from "./SortParts";

/** "Today 12:37" or "28 Dec 2026 19:20". */
// eslint-disable-next-line react-refresh/only-export-components
export function capturedLabel(capturedAt: string, today: string): string {
    const sgt = toSgtDateTime(capturedAt);
    if (!sgt) return "";
    const day =
        sgt.date === today
            ? "Today"
            : formatDisplayDate(sgt.date).replace(` ${today.slice(0, 4)}`, "");
    return `${day} ${sgt.time}`;
}

/** The card's frame, shared with the duplicate face-off. */
export function CardFace({ children }: { children: ReactNode }) {
    return (
        <div className="relative flex h-full flex-col overflow-hidden rounded-3xl border border-(--border-subtle) bg-(--bg-card) shadow-slab">
            {children}
        </div>
    );
}

export interface SortCardError {
    title: string;
    message: string;
}

function SaveError({
    title,
    message,
    onRetry,
}: SortCardError & {
    onRetry: () => void;
}) {
    return (
        <div className="absolute inset-x-3 top-3 z-10">
            <Alert
                variant="danger"
                title={title}
                icon={<CloudOff className="h-4 w-4" strokeWidth={2.5} />}
                action={
                    <Button variant="secondary" size="sm" onClick={onRetry}>
                        Retry
                    </Button>
                }
            >
                {message}
            </Alert>
        </div>
    );
}

export interface SortCardProps {
    view: SortView;
    today: string;
    payer?: HouseholdMember | null;
    /** Null in a one-member household: no Shared. */
    partner?: HouseholdMember | null;
    members: readonly HouseholdMember[];
    category?: Category | null;
    goalName?: string;
    /** Likely categories, best first. */
    chips: readonly Category[];
    /** Names used before at this merchant. */
    names: readonly string[];
    split: SplitState;
    categories: readonly Category[];
    /** Opens the recurring picker; not set until spends can be linked. */
    onLinkRecurring?: () => void;
    onPickRecurring: (item: RecurringItem) => void;
    onRemoveRecurring: () => void;
    /** A save was tried without a category (or card): point at it. */
    asking: boolean;
    error?: SortCardError;
    onRetry: () => void;
    onPickCategory: (categoryId: string) => void;
    onMoreCategories: () => void;
    onRename: (name: string) => void;
    onAmount: (amount: number) => void;
    onToggleShared: () => void;
    onOpenSplit: () => void;
    onEditAll: () => void;
    onPickCard: (cardId: string) => void;
    onAddCard: () => void;
    /** Answers "Paying a card?", or changes the answer. */
    onKind: (kind: InboxItemKind) => void;
    onNewStatementChange: (patch: Partial<NewStatementDraft>) => void;
}

/** Tap-to-edit text: a dotted underline and nothing else. */
const EDITABLE =
    "cursor-pointer text-left font-display font-bold text-(--text-ink) underline decoration-(--text-muted) decoration-dotted decoration-2 underline-offset-5";

const SHAKE = { x: [0, 12, -8, 5, 0] };

export function SortCard(props: SortCardProps) {
    return props.view.payment ? (
        <BillCard {...props} />
    ) : (
        <PurchaseCard {...props} />
    );
}

/** Outlines and shakes the part that needs an answer before saving. */
function AskBox({
    asking,
    prompt,
    children,
}: {
    asking: boolean;
    prompt: string;
    children: ReactNode;
}) {
    return (
        <m.div
            key={asking ? "ask" : "rest"}
            initial={false}
            animate={asking && !prefersReducedMotion() ? SHAKE : { x: 0 }}
            transition={{ duration: 0.36 }}
            className={asking ? "-mx-2 rounded-2xl bg-(--wash-food) p-2" : ""}
        >
            {asking && (
                <p
                    role="status"
                    className="mb-1.5 text-sm font-semibold text-(--text-ink)"
                >
                    {prompt}
                </p>
            )}
            {children}
        </m.div>
    );
}

function PurchaseCard({
    view,
    today,
    payer,
    partner,
    members,
    category,
    goalName,
    chips,
    names,
    split,
    asking,
    error,
    onRetry,
    onPickCategory,
    onMoreCategories,
    onRename,
    onAmount,
    onToggleShared,
    onOpenSplit,
    onEditAll,
    onKind,
    categories,
    onLinkRecurring,
    onPickRecurring,
    onRemoveRecurring,
}: SortCardProps) {
    const [editing, setEditing] = useState<"name" | "amount" | null>(null);
    /** Finished from the keyboard: focus goes back to what was tapped. */
    const [refocus, setRefocus] = useState<"name" | "amount" | null>(null);
    const { item, draft, hint } = view;
    // "Paying a card?" comes first
    const paysFor = hint ? undefined : view.paysFor;
    const payOptions = hint ? undefined : view.payOptions;
    const total = split.base?.amount ?? Number(item.amount);
    const isCut = Math.abs(draft.amount - total) >= 0.005;
    const isSharedByTwo = draft.isShared && Boolean(partner);
    const knownRate = hasKnownRate(draft);
    const sgd =
        draft.currencyCode !== getHouseholdCurrency() && knownRate
            ? convertToSGD(
                  draft.amount,
                  draft.currencyCode,
                  draft.customExchangeRate,
              ).amountInSGD
            : null;

    return (
        <CardFace>
            {error && <SaveError {...error} onRetry={onRetry} />}
            <CategoryScene
                category={category}
                isGoal={draft.isGoalSpend}
                isBill={Boolean(paysFor) && !category}
                payer={payer}
                partner={isSharedByTwo ? partner : null}
                members={members}
                className="min-h-24 flex-1"
            >
                {partner && !error && !hint && (
                    <button
                        type="button"
                        aria-pressed={draft.isShared}
                        aria-label={
                            draft.isShared
                                ? `Shared with ${partner.display_name}. Switch to Personal`
                                : "Personal. Switch to Shared"
                        }
                        onClick={onToggleShared}
                        className="absolute top-2.5 left-2.5 z-10 flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full bg-(--bg-card) pr-3 pl-2 text-xs font-bold text-(--text-ink) shadow-dock transition-press active:scale-[0.97]"
                    >
                        <span className="flex -space-x-2">
                            <MemberBubby
                                member={payer}
                                members={members}
                                size="xs"
                                decorative
                            />
                            {draft.isShared && (
                                <MemberBubby
                                    member={partner}
                                    members={members}
                                    size="xs"
                                    decorative
                                />
                            )}
                        </span>
                        {draft.isShared ? "Shared" : "Personal"}
                    </button>
                )}
            </CategoryScene>

            <div
                className={`flex shrink-0 flex-col gap-2 border-t border-(--border-subtle) px-3.5 pt-2.5 pb-10 ${
                    // Taller, so it scrolls on a short phone
                    paysFor || payOptions
                        ? "max-h-[80%] touch-pan-y overflow-y-auto"
                        : ""
                }`}
            >
                {editing === "name" ? (
                    <NameEditor
                        value={draft.item}
                        names={names}
                        onDone={(name, byKey) => {
                            setEditing(null);
                            setRefocus(byKey ? "name" : null);
                            if (name) onRename(name);
                        }}
                    />
                ) : (
                    <button
                        type="button"
                        autoFocus={refocus === "name"}
                        aria-label={`Edit name: ${draft.item || item.merchant}`}
                        onClick={() => setEditing("name")}
                        className={`${EDITABLE} flex min-h-11 items-center text-xl leading-snug wrap-break-word`}
                    >
                        <span className="line-clamp-2 pb-1.5">
                            {draft.item || item.merchant}
                        </span>
                    </button>
                )}

                <div className="flex items-center justify-between gap-2">
                    {editing === "amount" ? (
                        <AmountEditor
                            value={draft.amount}
                            currency={draft.currencyCode}
                            onDone={(amount, byKey) => {
                                setEditing(null);
                                setRefocus(byKey ? "amount" : null);
                                if (amount) onAmount(amount);
                            }}
                        />
                    ) : (
                        <button
                            type="button"
                            autoFocus={refocus === "amount"}
                            aria-label="Edit amount"
                            onClick={() => setEditing("amount")}
                            className={`${EDITABLE} flex min-h-11 min-w-0 items-center text-2xl`}
                        >
                            <CapturedAmount
                                amount={draft.amount}
                                currency={draft.currencyCode}
                                className="underline decoration-(--text-muted) decoration-dotted"
                            />
                        </button>
                    )}
                    {!hint && (
                        <Pill
                            className="shrink-0"
                            selected={split.people > 1}
                            icon={
                                <Users
                                    className="h-4 w-4 shrink-0"
                                    strokeWidth={2.5}
                                    aria-hidden="true"
                                />
                            }
                            onClick={onOpenSplit}
                        >
                            {split.people > 1
                                ? `Split ${split.people}`
                                : "Split"}
                        </Pill>
                    )}
                </div>

                <MetaList
                    nowrap
                    className="text-xs font-medium text-(--text-muted)"
                    items={[
                        isCut && (
                            <span className="text-(--text-ink)">
                                of{" "}
                                <CapturedAmount
                                    amount={total}
                                    currency={item.currency}
                                />
                            </span>
                        ),
                        sgd !== null && (
                            <span>
                                about{" "}
                                <CurrencyText
                                    className="font-semibold"
                                    amount={sgd}
                                />
                            </span>
                        ),
                        capturedLabel(item.captured_at, today),
                        item.card_name,
                    ]}
                />

                {!knownRate && (
                    <Alert
                        variant="info"
                        title="Check rate"
                        action={
                            <Button
                                variant="secondary"
                                size="sm"
                                onClick={onEditAll}
                            >
                                Set Rate
                            </Button>
                        }
                    >
                        No rate for {draft.currencyCode}.
                    </Alert>
                )}

                {paysFor && (
                    <div>
                        <RecurringTicket
                            item={paysFor.item}
                            dueOn={paysFor.dueOn}
                            stampsOnSave
                            onRemove={onRemoveRecurring}
                        />
                        {isPaymentPlanned(paysFor.item) && (
                            <p className="mt-1.5 px-1 text-xs font-medium text-(--text-muted)">
                                Already planned, so it adds{" "}
                                <CurrencyText amount={0} />.
                            </p>
                        )}
                    </div>
                )}

                {payOptions && (
                    <div
                        role="group"
                        aria-label="Pays for one of these?"
                        className="space-y-1.5"
                    >
                        <p className="text-sm font-semibold text-(--text-ink)">
                            Pays for one of these?
                        </p>
                        {payOptions.map((option) => (
                            <RecurringOption
                                key={option.item.id}
                                option={option}
                                category={categories.find(
                                    (c) => c.id === option.item.category_id,
                                )}
                                onPick={onPickRecurring}
                            />
                        ))}
                    </div>
                )}

                {hint ? (
                    <CardPaymentQuestion
                        hint={hint}
                        name={draft.item || item.merchant}
                        asking={asking}
                        onAnswer={onKind}
                    />
                ) : (
                    <AskBox
                        asking={asking}
                        prompt={
                            payOptions
                                ? "Pick an item or a category to save"
                                : "Pick a category to save"
                        }
                    >
                        <div
                            role="group"
                            aria-label="Category"
                            className="flex flex-wrap gap-1.5"
                        >
                            {draft.isGoalSpend && (
                                <Pill selected onClick={onEditAll}>
                                    {goalName ?? "Goal"}
                                </Pill>
                            )}
                            {chips.map((c) => (
                                <CategoryPill
                                    key={c.id}
                                    category={c}
                                    selected={
                                        !draft.isGoalSpend &&
                                        c.id === draft.categoryId
                                    }
                                    onClick={() => onPickCategory(c.id)}
                                />
                            ))}
                            <Pill onClick={onMoreCategories}>More</Pill>
                        </div>
                    </AskBox>
                )}

                {onLinkRecurring &&
                    !hint &&
                    !paysFor &&
                    !payOptions &&
                    !draft.isGoalSpend && (
                        <PaysForRow onOpen={onLinkRecurring} />
                    )}
            </div>
        </CardFace>
    );
}

function NameEditor({
    value,
    names,
    onDone,
}: {
    value: string;
    names: readonly string[];
    /** Null leaves the name alone. */
    onDone: (name: string | null, byKey: boolean) => void;
}) {
    const [name, setName] = useState(value);
    const done = useRef(false);
    const finish = (next: string | null, byKey = false) => {
        if (done.current) return;
        done.current = true;
        onDone(next, byKey);
    };
    return (
        <div className="space-y-2">
            <Input
                autoFocus
                aria-label="Name"
                value={name}
                enterKeyHint="done"
                autoComplete="off"
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => setName(e.target.value)}
                onBlur={() => finish(name.trim() || null)}
                onKeyDown={(e) => {
                    if (e.nativeEvent.isComposing) return;
                    if (e.key === "Enter") {
                        e.preventDefault();
                        finish(name.trim() || null, true);
                    }
                    if (e.key === "Escape") {
                        e.stopPropagation();
                        finish(null, true);
                    }
                }}
            />
            {names.length > 0 && (
                <div
                    role="group"
                    aria-label="Names used before"
                    className="flex flex-wrap gap-1.5"
                >
                    {names.map((n) => (
                        <Pill
                            key={n}
                            // Keep focus in the field, or its blur closes the
                            // editor before the tap lands
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => finish(n)}
                        >
                            {n}
                        </Pill>
                    ))}
                </div>
            )}
        </div>
    );
}

function AmountEditor({
    value,
    currency,
    onDone,
}: {
    value: number;
    currency: string;
    onDone: (amount: number | null, byKey: boolean) => void;
}) {
    const [text, setText] = useState(
        value > 0 ? value.toFixed(isZeroDecimalCurrency(currency) ? 0 : 2) : "",
    );
    const done = useRef(false);
    const finish = (next: string, byKey = false) => {
        if (done.current) return;
        done.current = true;
        const amount = Number(next);
        onDone(amount > 0 && amount !== value ? amount : null, byKey);
    };
    return (
        <CurrencyInput
            autoFocus
            aria-label="Amount"
            entry="cents"
            currency={currency}
            currencySymbol={getCurrencySymbol(currency)}
            value={text}
            enterKeyHint="done"
            containerClassName="min-w-0 flex-1"
            onValueChange={setText}
            onBlur={() => finish(text)}
            onKeyDown={(e) => {
                if (e.key === "Enter") {
                    e.preventDefault();
                    finish(text, true);
                }
                if (e.key === "Escape") {
                    e.stopPropagation();
                    finish("", true);
                }
            }}
        />
    );
}

function BillCard({
    view,
    today,
    payer,
    members,
    asking,
    error,
    onRetry,
    onPickCard,
    onAddCard,
    onKind,
    onNewStatementChange,
}: SortCardProps) {
    const { item, payment } = view;
    if (!payment) return null;
    const { last4 } = payment;
    return (
        <CardFace>
            {error && <SaveError {...error} onRetry={onRetry} />}
            <CategoryScene
                isBill
                payer={payer}
                members={members}
                className="min-h-24 flex-1"
            />
            <div className="flex max-h-[75%] shrink-0 touch-pan-y flex-col gap-2 overflow-y-auto border-t border-(--border-subtle) px-3.5 pt-3 pb-10">
                <div className="flex items-start justify-between gap-3">
                    <h3 className="line-clamp-2 min-w-0 flex-1 font-display text-xl leading-snug font-extrabold wrap-break-word text-(--text-ink)">
                        {payment.card?.name ?? item.merchant}
                    </h3>
                    <CapturedAmount
                        amount={Number(item.amount)}
                        currency={item.currency}
                        className="shrink-0 font-display text-2xl font-extrabold"
                    />
                </div>
                <div className="flex min-w-0 items-center gap-2">
                    <Badge variant="mint" size="sm" className="shrink-0">
                        Card payment
                    </Badge>
                    <MetaList
                        nowrap
                        className="text-xs font-medium text-(--text-muted)"
                        items={[
                            last4 && (
                                <span className="font-mono">••{last4}</span>
                            ),
                            capturedLabel(item.captured_at, today),
                        ]}
                    />
                </div>
                {view.blocker === "currency" && (
                    <Alert variant="warning" title="Not in S$">
                        Log this payment in Accounts instead.
                    </Alert>
                )}
                <AskBox
                    asking={asking && view.blocker !== "currency"}
                    prompt={
                        view.blocker === "statement"
                            ? "Set the dates to save"
                            : "Pick a card to save"
                    }
                >
                    <CardPaymentDetails
                        {...payment}
                        amount={Number(item.amount)}
                        onPickCard={onPickCard}
                        onAddCard={onAddCard}
                        onNewStatementChange={onNewStatementChange}
                    />
                </AskBox>
                {canSwitchKind(item) && (
                    <Button
                        variant="ghost"
                        className="self-center underline underline-offset-4"
                        onClick={() => onKind("expense")}
                    >
                        It&apos;s a spend
                    </Button>
                )}
            </div>
        </CardFace>
    );
}

export function SortCardSkeleton() {
    return (
        <Card
            elevation="tactile"
            padding="none"
            className="flex min-h-96 flex-1 flex-col overflow-hidden motion-safe:animate-pulse"
            aria-label="Loading auto-logged items"
        >
            <div className="min-h-24 flex-1 bg-(--border-subtle)/50" />
            <div className="space-y-3 p-4 pb-10">
                <div className="h-6 w-44 rounded-lg bg-(--border-subtle)/80" />
                <div className="h-8 w-28 rounded-lg bg-(--border-subtle)/90" />
                <div className="h-3.5 w-36 rounded-md bg-(--border-subtle)/50" />
                <div className="flex gap-2">
                    <div className="h-10 w-24 rounded-full bg-(--border-subtle)/60" />
                    <div className="h-10 w-24 rounded-full bg-(--border-subtle)/60" />
                </div>
            </div>
        </Card>
    );
}

export default SortCard;
