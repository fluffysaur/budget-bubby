/**
 * NotificationHost: the sheets a notification opens (pay a card, bank last
 * month's surplus, the weekly recap). Mounted once in App, as they open from
 * the bell on any page and outlive the row that opened them.
 */

import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import {
    useCreditCardsQuery,
    useCreditCardStatementsQuery,
} from "../../hooks/finance/cards";
import { useInvalidateFinance } from "../../hooks/finance/shared";
import { useLoggedInMember } from "../../hooks/useLoggedInMember";
import { writeSweptMonth } from "../../hooks/useMonthEndSurplus";
import { useNotificationLog } from "../../hooks/useNotificationLog";
import { onAppEvent } from "../../lib/appEvents";
import { toSgtDateString } from "../../lib/bubby/dates";
import { recapWeekFor, type RecapWeek } from "../../lib/bubby/recap";
import { readBubbyStore } from "../../lib/bubby/storage";
import {
    getUnpaidCardCycles,
    type CardCycle,
} from "../../lib/creditCardCycles";
import { getTodayDateString } from "../../lib/dateUtils";
import {
    recapNotificationId,
    surplusNotificationId,
} from "../../lib/notifications";
import { sectionPagePath } from "../../lib/sectionPaths";
import { MarkCardPaidModal } from "../accounts/MarkCardPaidModal";
import { BankSurplusModal } from "../budget/BankSurplusModal";
import { AnimatedModal, ModalBody, ModalHeader } from "../ui/AnimatedModal";

// Only needed when its sheet opens
const WeeklyRecapCard = lazy(() => import("../dashboard/WeeklyRecapCard"));

export interface NotificationHostProps {
    onOpenPath: (path: string) => void;
}

export function NotificationHost({ onOpenPath }: NotificationHostProps) {
    const { me } = useLoggedInMember();
    const memberId = me?.id ?? "";
    const { dismiss } = useNotificationLog(memberId);
    const { data: cards } = useCreditCardsQuery();
    const { data: statements } = useCreditCardStatementsQuery();
    const { invalidateCreditCards } = useInvalidateFinance();

    const [cycle, setCycle] = useState<CardCycle | null>(null);
    // Kept after closing, so the sheets animate out with their figures
    const [surplus, setSurplus] = useState({
        month: "",
        amount: 0,
        isOpen: false,
    });
    const [recap, setRecap] = useState<{
        week: RecapWeek;
        isOpen: boolean;
    } | null>(null);

    useEffect(
        () =>
            onAppEvent("card:pay", ({ cardId, month }) => {
                const due = getUnpaidCardCycles(
                    cards ?? [],
                    statements ?? [],
                    getTodayDateString(),
                ).find((c) => c.card.id === cardId && c.month === month);
                if (due) setCycle(due);
                else onOpenPath(sectionPagePath("accounts", "credit_cards"));
            }),
        [cards, statements, onOpenPath],
    );
    useEffect(
        () =>
            onAppEvent("surplus:bank", (detail) =>
                setSurplus({ ...detail, isOpen: true }),
            ),
        [],
    );
    useEffect(
        () =>
            onAppEvent("recap:open", () => {
                const week = recapWeekFor(
                    toSgtDateString(),
                    readBubbyStore().recapSeenWeek,
                );
                if (week) setRecap({ week, isOpen: true });
            }),
        [],
    );

    const closeRecap = useCallback(
        () => setRecap((prev) => prev && { ...prev, isOpen: false }),
        [],
    );

    return (
        <>
            <MarkCardPaidModal
                cycle={cycle}
                onClose={() => setCycle(null)}
                onPaid={invalidateCreditCards}
            />
            <BankSurplusModal
                isOpen={surplus.isOpen}
                onClose={() =>
                    setSurplus((prev) => ({ ...prev, isOpen: false }))
                }
                surplusAmount={surplus.amount}
                month={surplus.month}
                onConfirm={() => {
                    writeSweptMonth(surplus.month);
                    void dismiss({
                        key: surplusNotificationId(memberId, surplus.month),
                        type: "surplus",
                    });
                }}
            />
            {recap && (
                <AnimatedModal
                    isOpen={recap.isOpen}
                    onClose={closeRecap}
                    maxWidth="max-w-md"
                    ariaLabel="Weekly recap"
                >
                    <ModalHeader title="Last Week" onClose={closeRecap} />
                    <ModalBody>
                        <Suspense fallback={null}>
                            <WeeklyRecapCard
                                week={recap.week}
                                memberId={memberId || undefined}
                                onSeeSpend={() =>
                                    onOpenPath(
                                        sectionPagePath("spend", "expenses"),
                                    )
                                }
                                onAcknowledged={() => {
                                    closeRecap();
                                    void dismiss({
                                        key: recapNotificationId(
                                            memberId,
                                            recap.week,
                                        ),
                                        type: "recap",
                                    });
                                }}
                                bare
                            />
                        </Suspense>
                    </ModalBody>
                </AnimatedModal>
            )}
        </>
    );
}

export default NotificationHost;
