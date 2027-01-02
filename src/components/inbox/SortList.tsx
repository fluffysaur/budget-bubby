/**
 * Everything to sort as one list, in the same order as the cards. Rows swipe
 * like the cards do; tapping one opens its card, tapping its icon changes the
 * category. Likely duplicates sit side by side with what they match, and
 * "Paying a card?" is answered under its row.
 */

import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Repeat, Tag, X } from "lucide-react";
import { feedback } from "../../lib/delight/feedback";
import { haptics } from "../../lib/haptics";
import type { SwipeDirection } from "../../lib/inbox/swipeDecision";
import { type SortGroup, type SortView } from "../../lib/inbox/sortViews";
import { prefersReducedMotion } from "../../lib/motion";
import type {
    Category,
    HouseholdMember,
    InboxItemKind,
} from "../../types/finance";
import { Button } from "../ui/Button";
import { MetaList } from "../ui/MetaList";
import { TruncatedText } from "../ui/TruncatedText";
import { KindAnswers } from "./CardPaymentQuestion";
import { DuplicateTickets, type KeepSide } from "./DuplicateTickets";
import { capturedLabel } from "./SortCard";
import { CapturedAmount, CategoryTile } from "./SortParts";
import { useSwipe } from "./useSwipe";

export interface SortListProps {
    groups: readonly SortGroup[];
    today: string;
    categories: ReadonlyMap<string, Category>;
    members: readonly HouseholdMember[];
    /** What went wrong, by item id. */
    errors: Readonly<Record<string, string>>;
    /** Your halves of shared spends, listed before what is ready. */
    halves?: ReactNode;
    /** The card that was open, scrolled into view when the list opens. */
    startAt?: string;
    onOpen: (id: string) => void;
    onPickCategory: (id: string) => void;
    onBlocked: (id: string) => void;
    onKind: (id: string, kind: InboxItemKind) => void;
    onCommit: (id: string, direction: SwipeDirection) => void;
    onKeep: (id: string, side: KeepSide) => void;
    onKeepBoth: (id: string) => void;
    onDiscardAllNew: () => void;
}

function groupTitle(group: SortGroup): string {
    if (group.id === "duplicates") return "Likely duplicates";
    if (group.id === "kind") return "Paying a card?";
    if (group.id === "ready") return "Ready";
    if (group.views.every((v) => v.blocker === "card")) return "Needs card";
    return group.views.every((v) => v.blocker === "category")
        ? "Needs category"
        : "Needs details";
}

export function SortList({
    groups,
    today,
    categories,
    members,
    errors,
    halves,
    startAt,
    onOpen,
    onPickCategory,
    onBlocked,
    onKind,
    onCommit,
    onKeep,
    onKeepBoth,
    onDiscardAllNew,
}: SortListProps) {
    const listRef = useRef<HTMLDivElement>(null);
    const [startId] = useState(startAt);
    useEffect(() => {
        const row = [...(listRef.current?.querySelectorAll("li") ?? [])].find(
            (li) => li.dataset.itemId === startId,
        );
        row?.scrollIntoView?.({ block: "center" });
    }, [startId]);
    return (
        <div
            ref={listRef}
            data-testid="sort-list"
            className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-3 pt-2 pb-6"
        >
            {groups.map((group) => (
                <Fragment key={group.id}>
                    {group.id === "ready" && halves}
                    <section aria-label={groupTitle(group)}>
                        <div className="flex min-h-11 items-center justify-between gap-2">
                            <h3 className="section-title">
                                {groupTitle(group)}{" "}
                                <span className="text-(--text-muted)">
                                    {group.views.length}
                                </span>
                            </h3>
                            {group.id === "duplicates" && (
                                <Button
                                    variant="secondary"
                                    size="sm"
                                    className="shrink-0"
                                    onClick={onDiscardAllNew}
                                >
                                    {`Discard ${group.views.length} new`}
                                </Button>
                            )}
                        </div>
                        <ul className="divide-y divide-(--border-subtle) overflow-hidden rounded-[22px] border border-(--border-subtle) bg-(--bg-card) shadow-slab">
                            {group.views.map((view) => (
                                <li
                                    key={view.item.id}
                                    data-item-id={view.item.id}
                                >
                                    {view.duplicate ? (
                                        <div className="space-y-2 bg-(--pastel-butter-light) p-2.5">
                                            <DuplicateTickets
                                                view={view}
                                                today={today}
                                                categories={categories}
                                                members={members}
                                                onKeep={(side) =>
                                                    onKeep(view.item.id, side)
                                                }
                                            />
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="min-w-0 text-xs font-semibold text-(--tone-near-text)">
                                                    Tap the one to keep
                                                </span>
                                                <Button
                                                    variant="secondary"
                                                    className="shrink-0 bg-(--bg-card)"
                                                    onClick={() =>
                                                        onKeepBoth(view.item.id)
                                                    }
                                                >
                                                    Keep both
                                                </Button>
                                            </div>
                                        </div>
                                    ) : (
                                        <SortRow
                                            view={view}
                                            today={today}
                                            category={categories.get(
                                                view.draft.categoryId,
                                            )}
                                            error={errors[view.item.id]}
                                            onOpen={onOpen}
                                            onPickCategory={onPickCategory}
                                            onBlocked={onBlocked}
                                            onCommit={onCommit}
                                        />
                                    )}
                                    {!view.duplicate && view.hint && (
                                        <div className="bg-(--bg-card) px-2.5 pb-2.5">
                                            <KindAnswers
                                                name={
                                                    view.draft.item ||
                                                    view.item.merchant
                                                }
                                                onAnswer={(kind) =>
                                                    onKind(view.item.id, kind)
                                                }
                                            />
                                        </div>
                                    )}
                                </li>
                            ))}
                        </ul>
                    </section>
                </Fragment>
            ))}
            {!groups.some((g) => g.id === "ready") && halves}
        </div>
    );
}

const ROW_BACK = "transform 220ms var(--ease-out-soft)";
const ROW_OUT = "transform 180ms var(--ease-in-fast)";
const ROW_OUT_MS = 170;

function SortRow({
    view,
    today,
    category,
    error,
    onOpen,
    onPickCategory,
    onBlocked,
    onCommit,
}: {
    view: SortView;
    today: string;
    category?: Category;
    error?: string;
} & Pick<
    SortListProps,
    "onOpen" | "onPickCategory" | "onBlocked" | "onCommit"
>) {
    const { item, draft, payment, blocker } = view;
    const rowRef = useRef<HTMLDivElement>(null);
    const saveRef = useRef<HTMLDivElement>(null);
    const discardRef = useRef<HTMLDivElement>(null);
    const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
    useEffect(() => () => clearTimeout(timer.current), []);

    const paint = (x: number, transition = "") => {
        if (!rowRef.current) return;
        rowRef.current.style.transition = prefersReducedMotion()
            ? ""
            : transition;
        rowRef.current.style.transform = x ? `translateX(${x}px)` : "";
        if (saveRef.current) saveRef.current.style.opacity = x > 3 ? "1" : "0";
        if (discardRef.current)
            discardRef.current.style.opacity = x < -3 ? "1" : "0";
    };
    const swipe = useSwipe({
        enabled: true,
        axis: "x",
        onDrag: (x) => paint(x),
        onRelease: ({ direction }) => {
            if (!direction) return paint(0, ROW_BACK);
            if (direction === "right" && blocker) {
                paint(0, ROW_BACK);
                feedback.routine("error");
                onBlocked(item.id);
                return;
            }
            haptics.lightTap();
            const width = rowRef.current?.offsetWidth ?? 360;
            paint(direction === "right" ? width + 20 : -width - 20, ROW_OUT);
            timer.current = setTimeout(
                () => onCommit(item.id, direction),
                prefersReducedMotion() ? 0 : ROW_OUT_MS,
            );
        },
    });

    const name = payment?.card?.name ?? (draft.item || item.merchant);
    const tile = (
        <CategoryTile
            category={category}
            isBill={Boolean(payment || (view.paysFor && !category))}
            isGoal={draft.isGoalSpend}
        />
    );
    return (
        <div className="relative overflow-hidden" data-testid="sort-row">
            <div
                ref={saveRef}
                aria-hidden="true"
                className={`absolute inset-0 flex items-center gap-1.5 px-4 text-sm font-semibold text-(--text-on-pastel) opacity-0 ${
                    blocker ? "bg-(--pastel-butter)" : "bg-(--pastel-mint)"
                }`}
            >
                {blocker ? (
                    <Tag className="h-5 w-5" strokeWidth={3} />
                ) : (
                    <Check className="h-5 w-5" strokeWidth={3} />
                )}
                {blocker === "category"
                    ? "Pick category"
                    : blocker === "kind"
                      ? "Card or spend?"
                      : blocker
                        ? "Needs details"
                        : payment
                          ? "Paid"
                          : "Save"}
            </div>
            <div
                ref={discardRef}
                aria-hidden="true"
                className="absolute inset-0 flex items-center justify-end gap-1.5 bg-(--button-danger) px-4 text-sm font-semibold text-(--button-danger-ink) opacity-0"
            >
                Discard
                <X className="h-5 w-5" strokeWidth={3} />
            </div>
            <div
                ref={rowRef}
                {...swipe}
                data-drag-ignore="true"
                className="relative flex min-h-15 touch-pan-y items-center gap-2.5 bg-(--bg-card) py-1.5 pr-3 pl-2 select-none"
            >
                {payment ? (
                    <span className="p-0.5">{tile}</span>
                ) : (
                    <button
                        type="button"
                        aria-label={`Category for ${name}: ${category?.name ?? "none"}. Change`}
                        onClick={() => onPickCategory(item.id)}
                        className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl"
                    >
                        {tile}
                    </button>
                )}
                <button
                    type="button"
                    onClick={() => onOpen(item.id)}
                    className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
                >
                    <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 text-sm leading-tight font-semibold wrap-break-word text-(--text-ink)">
                            {name}
                        </span>
                        {error ? (
                            <span
                                role="alert"
                                className="block text-xs font-semibold text-(--tone-over-text)"
                            >
                                {error}
                            </span>
                        ) : (
                            <MetaList
                                nowrap
                                className="mt-0.5 text-xs font-medium text-(--text-muted)"
                                items={[
                                    capturedLabel(item.captured_at, today),
                                    payment ? "Card payment" : item.card_name,
                                ]}
                            />
                        )}
                        {!error && view.paysFor && !view.hint && (
                            <span className="mt-0.5 flex min-w-0 items-center gap-1 text-xs font-medium text-(--text-muted)">
                                <Repeat
                                    className="h-3 w-3 shrink-0"
                                    strokeWidth={2.5}
                                    aria-hidden="true"
                                />
                                <span className="min-w-0 flex-1">
                                    <TruncatedText
                                        text={`Pays for ${view.paysFor.item.name}`}
                                        clickThrough
                                    />
                                </span>
                            </span>
                        )}
                    </span>
                    <CapturedAmount
                        amount={draft.amount}
                        currency={draft.currencyCode}
                        className="shrink-0 text-sm font-bold text-(--text-ink)"
                    />
                </button>
            </div>
        </div>
    );
}

export default SortList;
