/**
 * CreditCardTile: a card's name and amount, then its due status and the pay
 * button. Tapping anywhere else opens the card's detail sheet.
 */

import { CheckCircle2, ChevronRight } from "lucide-react";
import { m } from "motion/react";
import { isPartialPayment } from "../../lib/creditCardPayments";
import { listItem } from "../../lib/motion";
import { isCardClosed } from "../../lib/closing";
import { formatShortDate } from "../../lib/dateUtils";
import type { HouseholdMember } from "../../types/finance";
import { AvatarDot } from "../ui/AvatarDot";
import { Card } from "../ui/Card";
import { CurrencyText } from "../ui/CurrencyText";
import { TruncatedText } from "../ui/TruncatedText";
import { CreditCardDueBadge } from "./CreditCardDueBadge";
import type { CreditCardEntry } from "./creditCardEntry";

export interface CreditCardTileProps {
    entry: CreditCardEntry;
    members: HouseholdMember[];
    onOpen: () => void;
    onPay: () => void;
}

export function CreditCardTile({
    entry,
    members,
    onOpen,
    onPay,
}: CreditCardTileProps) {
    const { card, stmt } = entry;
    const owner = members.find((member) => member.id === card.owner_id);
    const isPaid = Boolean(stmt?.is_paid);

    return (
        <m.div {...listItem}>
            <Card
                padding="none"
                data-testid={`credit-card-card-${card.id}`}
                className="relative h-full overflow-hidden"
            >
                <div
                    aria-hidden="true"
                    className="absolute inset-x-0 top-0 h-1.5"
                    style={{
                        backgroundColor: card.color || "var(--pastel-lilac)",
                    }}
                />
                <button
                    type="button"
                    onClick={onOpen}
                    className="block h-full w-full cursor-pointer px-3.5 pt-4 pb-3 text-left transition-press active:scale-[0.99]"
                >
                    <span className="flex min-h-8 items-center gap-2">
                        <span className="min-w-0 flex-1">
                            <TruncatedText
                                text={card.name}
                                clickThrough
                                className="font-display text-sm font-semibold text-(--text-ink)"
                            />
                            {isCardClosed(card) && (
                                <span className="block text-xs font-semibold text-(--text-muted)">
                                    {stmt && !isPaid
                                        ? `Closed, last bill due ${formatShortDate(stmt.due_date)}`
                                        : "Closed"}
                                </span>
                            )}
                            {owner && (
                                <span className="flex min-w-0 items-center gap-1 text-xs text-(--text-muted)">
                                    <AvatarDot
                                        name={owner.display_name}
                                        avatarUrl={owner.avatar_url}
                                        member={owner}
                                        members={members}
                                        size="xs"
                                        decorative
                                    />
                                    <span className="min-w-0 truncate whitespace-nowrap font-semibold">
                                        {owner.display_name}
                                    </span>
                                </span>
                            )}
                        </span>
                        {stmt ? (
                            <CurrencyText
                                amount={stmt.statement_amount}
                                size="md"
                                className="shrink-0 text-(--text-ink)"
                            />
                        ) : (
                            <span className="shrink-0 text-xs font-medium text-(--text-muted)">
                                Not logged
                            </span>
                        )}
                        <ChevronRight
                            aria-hidden="true"
                            className="h-4 w-4 shrink-0 text-(--text-muted)"
                            strokeWidth={2.5}
                        />
                    </span>
                    {/* Room on the right for the pay button */}
                    <span className="mt-2 flex min-h-11 items-center pr-28">
                        <CreditCardDueBadge
                            entry={entry}
                            label={
                                stmt && isPartialPayment(stmt)
                                    ? "Part paid"
                                    : undefined
                            }
                        />
                    </span>
                </button>
                <button
                    type="button"
                    aria-label={`Mark ${card.name} statement as ${isPaid ? "Unpaid" : "Paid"}`}
                    onClick={onPay}
                    className={`absolute right-3.5 bottom-3 inline-flex min-h-11 w-26 cursor-pointer items-center justify-center gap-1.5 rounded-full text-sm font-bold transition-press active:scale-[0.95] ${
                        isPaid
                            ? "bg-(--tone-ok-bg) text-(--tone-ok-text)"
                            : "bg-(--oat) text-(--text-ink) hover:brightness-97 dark:hover:brightness-115"
                    }`}
                >
                    {isPaid && (
                        <CheckCircle2
                            aria-hidden="true"
                            className="h-3.5 w-3.5 shrink-0"
                        />
                    )}
                    {isPaid ? "Paid" : "Mark Paid"}
                </button>
            </Card>
        </m.div>
    );
}

export default CreditCardTile;
