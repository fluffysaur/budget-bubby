/** The Closed row under the cards: those that owe nothing. */

import { useState } from "react";
import { CreditCard as CreditCardIcon } from "lucide-react";
import { useReopenCreditCardMutation } from "../../hooks/finance/cards";
import { closedCards } from "../../lib/closing";
import { lastStatementMonth } from "../../lib/creditCardCycles";
import { formatShortMonth } from "../../lib/dateUtils";
import type { CreditCard, CreditCardStatement } from "../../types/finance";
import { Button } from "../ui/Button";
import { CurrencyText } from "../ui/CurrencyText";
import { StickerIcon } from "../ui/stickers/StickerIcon";
import { ClosedDetailSheet } from "./ClosedDetailSheet";
import { ClosedSection } from "./ClosedSection";

export function ClosedCards({
    cards,
    statements,
    onLogStatement,
}: {
    cards: CreditCard[];
    statements: CreditCardStatement[];
    onLogStatement: (card: CreditCard, month: string) => void;
}) {
    const reopen = useReopenCreditCardMutation();
    const [openId, setOpenId] = useState<string | null>(null);
    // One that still owes money keeps its tile until it is paid
    const closed = closedCards(cards).filter(
        (card) => !statements.some((s) => s.card_id === card.id && !s.is_paid),
    );
    const open = closed.find((c) => c.id === openId);
    const lastMonth = open ? lastStatementMonth(open, statements) : null;

    return (
        <>
            <ClosedSection
                items={closed.map((card) => ({
                    id: card.id,
                    name: card.name,
                    closedOn: card.closed_at,
                    icon: (
                        <StickerIcon
                            icon={CreditCardIcon}
                            className="h-7 w-7"
                        />
                    ),
                }))}
                onOpen={(id) => {
                    reopen.reset();
                    setOpenId(id);
                }}
            />
            {open && (
                <ClosedDetailSheet
                    name={open.name}
                    closedOn={open.closed_at}
                    rows={statements
                        .filter((s) => s.card_id === open.id)
                        .sort((a, b) => b.month.localeCompare(a.month))
                        .map((s) => ({
                            id: s.id,
                            label: formatShortMonth(s.month),
                            value: <CurrencyText amount={s.statement_amount} />,
                        }))}
                    onClose={() => setOpenId(null)}
                    onReopen={() => reopen.mutateAsync(open.id)}
                    isReopening={reopen.isPending}
                    reopenFailed={reopen.isError}
                    actions={
                        lastMonth && (
                            <Button
                                variant="secondary"
                                size="lg"
                                className="flex-1"
                                onClick={() => {
                                    setOpenId(null);
                                    onLogStatement(open, lastMonth);
                                }}
                            >
                                Log Last Statement
                            </Button>
                        )
                    }
                />
            )}
        </>
    );
}

export default ClosedCards;
