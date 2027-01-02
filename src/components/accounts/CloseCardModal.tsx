/**
 * CloseCardModal: closes a card without losing its statements. An unpaid bill
 * is still owed, and the last statement can be logged first.
 */

import { CreditCard as CreditCardIcon, Plus } from "lucide-react";
import { useCloseCreditCardMutation } from "../../hooks/finance/cards";
import { lastStatementMonth } from "../../lib/creditCardCycles";
import { formatShortDate, getTodayDateString } from "../../lib/dateUtils";
import { feedback } from "../../lib/delight/feedback";
import type { CreditCard, CreditCardStatement } from "../../types/finance";
import { Alert } from "../ui/Alert";
import {
    AnimatedModal,
    ModalBody,
    ModalFooter,
    ModalHeader,
} from "../ui/AnimatedModal";
import { Button } from "../ui/Button";
import { CurrencyText } from "../ui/CurrencyText";
import { MetaList } from "../ui/MetaList";
import { StickerIcon } from "../ui/stickers/StickerIcon";
import { ClosingTicket } from "./ClosingTicket";

export interface CloseCardModalProps {
    /** Null closes the sheet. */
    card: CreditCard | null;
    statements: CreditCardStatement[];
    onClose: () => void;
    onLogStatement: (card: CreditCard, month: string) => void;
}

export function CloseCardModal({ card, ...props }: CloseCardModalProps) {
    if (!card) return null;
    return <CloseCardSheet key={card.id} card={card} {...props} />;
}

function CloseCardSheet({
    card,
    statements,
    onClose,
    onLogStatement,
}: CloseCardModalProps & { card: CreditCard }) {
    const closeCard = useCloseCreditCardMutation();
    const unpaid = statements.filter(
        (s) => s.card_id === card.id && !s.is_paid,
    );
    const owed =
        Math.round(
            unpaid.reduce((sum, s) => sum + s.statement_amount, 0) * 100,
        ) / 100;
    const nextDue = unpaid.map((s) => s.due_date).sort()[0];
    const lastMonth = lastStatementMonth(
        { ...card, closed_at: getTodayDateString() },
        statements,
    );

    const handleClose = async () => {
        try {
            await closeCard.mutateAsync(card.id);
            feedback.routine("save");
            onClose();
        } catch {
            // Shown above the ticket
        }
    };

    return (
        <AnimatedModal
            isOpen
            onClose={onClose}
            isDirty={false}
            ariaLabel="Close Card?"
        >
            <ModalHeader title="Close Card?" onClose={onClose} />
            <ModalBody>
                {closeCard.isError && (
                    <Alert variant="danger" title="Couldn't close it">
                        Nothing changed. Try again.
                    </Alert>
                )}
                <ClosingTicket
                    icon={
                        <StickerIcon
                            icon={CreditCardIcon}
                            className="h-8 w-8"
                        />
                    }
                    name={card.name}
                    detail={
                        <MetaList
                            items={[
                                card.bank,
                                card.last4 && `•••• ${card.last4}`,
                            ]}
                        />
                    }
                />
                {unpaid.length > 0 && (
                    <Alert
                        variant="warning"
                        title={
                            <>
                                <CurrencyText amount={owed} /> still to pay
                            </>
                        }
                    >
                        Due {formatShortDate(nextDue)}. Stays in Cards until
                        it&apos;s paid.
                    </Alert>
                )}
                {lastMonth && (
                    <Button
                        variant="secondary"
                        size="lg"
                        className="w-full"
                        leftIcon={<Plus />}
                        onClick={() => onLogStatement(card, lastMonth)}
                        disabled={closeCard.isPending}
                    >
                        Log Last Statement
                    </Button>
                )}
            </ModalBody>
            <ModalFooter className="grid grid-cols-2">
                <Button
                    variant="secondary"
                    onClick={onClose}
                    disabled={closeCard.isPending}
                >
                    Cancel
                </Button>
                <Button
                    data-feel="press"
                    onClick={() => void handleClose()}
                    isLoading={closeCard.isPending}
                >
                    {closeCard.isError ? "Try Again" : "Close"}
                </Button>
            </ModalFooter>
        </AnimatedModal>
    );
}

export default CloseCardModal;
