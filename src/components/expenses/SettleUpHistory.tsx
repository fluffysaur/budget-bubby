import { CurrencyText } from "../ui/CurrencyText";
import { TruncatedText } from "../ui/TruncatedText";
import { MetaFigure, MetaList } from "../ui/MetaList";
import { formatDisplayDate } from "../../lib/dateUtils";
import type { HouseholdMember, SettleUp } from "../../types/finance";

interface SettleUpHistoryProps {
    settleUps: SettleUp[];
    members: HouseholdMember[];
}

/** Past settle-ups, newest first. Renders nothing until there is one. */
export function SettleUpHistory({ settleUps, members }: SettleUpHistoryProps) {
    if (settleUps.length === 0) return null;

    const nameOf = (id: string) =>
        members.find((mem) => mem.id === id)?.display_name ?? "Someone";

    return (
        <section aria-label="History">
            <h3 className="text-sm font-bold text-(--text-ink)">History</h3>
            <ul className="mt-1 divide-y divide-(--border-subtle)">
                {settleUps.map((s) => (
                    <li
                        key={s.id}
                        className="flex min-h-11 items-center gap-3 py-2.5"
                    >
                        <div className="min-w-0 flex-1">
                            <TruncatedText
                                as="div"
                                text={`${nameOf(s.payer_id)} → ${nameOf(s.payee_id)}`}
                                className="text-sm font-semibold text-(--text-ink)"
                            />
                            <MetaList
                                className="text-xs text-(--text-muted)"
                                items={[
                                    formatDisplayDate(s.settled_on),
                                    <>
                                        <MetaFigure>
                                            {s.expense_ids.length}
                                        </MetaFigure>{" "}
                                        {s.expense_ids.length === 1
                                            ? "expense"
                                            : "expenses"}
                                    </>,
                                ]}
                            />
                        </div>
                        <CurrencyText
                            amount={s.amount}
                            className="shrink-0 text-sm font-bold"
                        />
                    </li>
                ))}
            </ul>
        </section>
    );
}

export default SettleUpHistory;
