/**
 * A likely duplicate as two tickets side by side: the new capture and what it
 * matches. Tapping one keeps it. Used in the list and on the face-off card.
 */

import { useEffect, useRef, useState } from "react";
import { haptics } from "../../lib/haptics";
import type { SortView } from "../../lib/inbox/sortViews";
import { prefersReducedMotion } from "../../lib/motion";
import { formatDisplayDate } from "../../lib/dateUtils";
import type { Category, HouseholdMember } from "../../types/finance";
import { CapturedAmount, CategoryTile } from "./SortParts";
import { capturedLabel } from "./SortCard";

/** Which half of the pair to keep. */
export type KeepSide = "new" | "other";

/** Long enough to see which ticket won. */
const CHOICE_MS = 320;

interface Ticket {
    badge: "New" | "Logged";
    name: string;
    amount: number;
    currency: string;
    when: string;
    detail: string;
    category?: Category;
    isBill?: boolean;
}

function captureTicket(
    view: SortView,
    today: string,
    categories: ReadonlyMap<string, Category>,
): Ticket {
    return {
        badge: "New",
        name:
            view.payment?.card?.name ??
            (view.draft.item || view.item.merchant),
        amount: view.draft.amount,
        currency: view.draft.currencyCode,
        when: capturedLabel(view.item.captured_at, today),
        detail: view.payment ? "Card payment" : (view.item.card_name ?? ""),
        category: categories.get(view.draft.categoryId),
        isBill: Boolean(view.payment),
    };
}

function ticketsFor(
    view: SortView,
    today: string,
    categories: ReadonlyMap<string, Category>,
    members: readonly HouseholdMember[],
): [Ticket, Ticket] | null {
    const { duplicate } = view;
    if (!duplicate) return null;
    const own = captureTicket(view, today, categories);
    if (duplicate.kind === "captured")
        return [own, captureTicket(duplicate.view, today, categories)];
    const { expense } = duplicate;
    const day =
        expense.date === today
            ? "Today"
            : formatDisplayDate(expense.date).replace(
                  ` ${today.slice(0, 4)}`,
                  "",
              );
    const foreign =
        expense.original_currency &&
        expense.original_currency !== "SGD" &&
        expense.original_amount;
    const payer = members.find((mb) => mb.id === expense.payer_id);
    return [
        own,
        {
            badge: "Logged",
            name: expense.item,
            amount: Number(foreign ? expense.original_amount : expense.amount),
            currency: foreign ? expense.original_currency! : "SGD",
            when: expense.time ? `${day} ${expense.time.slice(0, 5)}` : day,
            detail: payer ? `By ${payer.display_name}` : "",
            category: categories.get(expense.category_id ?? ""),
        },
    ];
}

export interface DuplicateTicketsProps {
    view: SortView;
    today: string;
    categories: ReadonlyMap<string, Category>;
    members: readonly HouseholdMember[];
    onKeep: (side: KeepSide) => void;
}

export function DuplicateTickets({
    view,
    today,
    categories,
    members,
    onKeep,
}: DuplicateTicketsProps) {
    const [kept, setKept] = useState<KeepSide | null>(null);
    const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
    useEffect(() => () => clearTimeout(timer.current), []);
    const tickets = ticketsFor(view, today, categories, members);
    if (!tickets) return null;

    const keep = (side: KeepSide) => {
        if (kept) return;
        haptics.lightTap();
        setKept(side);
        timer.current = setTimeout(
            () => onKeep(side),
            prefersReducedMotion() ? 0 : CHOICE_MS,
        );
    };

    return (
        <div className="grid grid-cols-2 gap-2">
            {tickets.map((t, i) => {
                const side: KeepSide = i === 0 ? "new" : "other";
                const state =
                    kept === null
                        ? "bg-(--bg-card) text-(--text-ink)"
                        : kept === side
                          ? "scale-103 bg-(--pastel-mint) text-(--text-on-pastel)"
                          : "scale-95 bg-(--bg-card) text-(--text-ink) opacity-30";
                return (
                    <button
                        key={side}
                        type="button"
                        aria-label={`Keep ${t.badge.toLowerCase()}: ${t.name}, ${t.when}`}
                        onClick={() => keep(side)}
                        className={`flex min-w-0 cursor-pointer flex-col gap-0.5 rounded-2xl border-2 border-(--border-ink) p-2.5 text-left shadow-cute-sm transition-press ${state}`}
                    >
                        <span className="mb-1 flex items-center justify-between gap-1">
                            <CategoryTile
                                category={t.category}
                                isBill={t.isBill}
                                className="h-9 w-9"
                            />
                            <span
                                className={`rounded-full px-2 py-0.5 text-2xs font-extrabold ${
                                    t.badge === "New"
                                        ? "bg-(--pastel-lilac) text-(--text-on-pastel)"
                                        : "bg-(--bg-canvas) text-(--text-ink)"
                                }`}
                            >
                                {t.badge}
                            </span>
                        </span>
                        <span className="line-clamp-2 min-h-9 text-sm leading-tight font-extrabold wrap-break-word">
                            {t.name}
                        </span>
                        <CapturedAmount
                            amount={t.amount}
                            currency={t.currency}
                            className="text-base font-black"
                        />
                        <span className="text-xs font-bold opacity-75">
                            {t.when}
                        </span>
                        <span className="min-h-4 truncate text-xs font-bold opacity-75">
                            {t.detail}
                        </span>
                    </button>
                );
            })}
        </div>
    );
}

export default DuplicateTickets;
