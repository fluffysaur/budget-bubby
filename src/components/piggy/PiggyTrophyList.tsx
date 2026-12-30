/**
 * Smashed piggies with their total, date and owner, listed in the Trophies
 * sheet.
 */

import { History, Trash2 } from "lucide-react";
import type { PiggyBank, PiggyCoin } from "../../types/finance";
import { formatDisplayDate } from "../../lib/dateUtils";
import { canManagePiggy, piggyTotal } from "../../lib/piggyBank";
import { Button } from "../ui/Button";
import { CurrencyText } from "../ui/CurrencyText";
import { MetaList } from "../ui/MetaList";
import { TruncatedText } from "../ui/TruncatedText";
import { PiggyArt } from "./PiggyArt";

export interface PiggyTrophyListProps {
    piggies: readonly PiggyBank[];
    coins: readonly PiggyCoin[];
    memberNames: ReadonlyMap<string, string>;
    currentMemberId: string | null;
    onHistory: (piggy: PiggyBank) => void;
    onDelete: (piggy: PiggyBank) => void;
}

export function PiggyTrophyList({
    piggies,
    coins,
    memberNames,
    currentMemberId,
    onHistory,
    onDelete,
}: PiggyTrophyListProps) {
    if (piggies.length === 0) {
        return (
            <p className="py-6 text-center text-sm text-(--text-muted)">
                No trophies yet.
            </p>
        );
    }

    return (
        <ul className="divide-y divide-(--border-subtle)">
            {piggies.map((piggy) => (
                <li
                    key={piggy.id}
                    data-testid={`trophy-card-${piggy.id}`}
                    className="flex min-h-16 items-center gap-3 py-2"
                >
                    <PiggyArt
                        mood="smashed"
                        size="sm"
                        className="h-12 w-12 shrink-0"
                    />
                    <div className="min-w-0 flex-1 space-y-0.5">
                        <h3 className="text-sm font-bold text-(--text-ink)">
                            <TruncatedText text={piggy.name} />
                        </h3>
                        <p className="text-sm font-black text-(--text-ink)">
                            <CurrencyText
                                amount={piggyTotal(coins, piggy.id)}
                            />
                        </p>
                        <MetaList
                            items={[
                                piggy.smashed_at
                                    ? formatDisplayDate(piggy.smashed_at)
                                    : "",
                                piggy.owner_id === null
                                    ? "Shared"
                                    : (memberNames.get(piggy.owner_id) ??
                                      "Personal"),
                            ]}
                            className="text-2xs text-(--text-muted)"
                        />
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                        <Button
                            variant="ghost"
                            size="icon-md"
                            aria-label={`View history for ${piggy.name}`}
                            onClick={() => onHistory(piggy)}
                        >
                            <History className="h-4 w-4" />
                        </Button>
                        {canManagePiggy(piggy, currentMemberId) && (
                            <Button
                                variant="ghost"
                                size="icon-md"
                                aria-label={`Delete ${piggy.name}`}
                                data-testid={`delete-trophy-btn-${piggy.id}`}
                                onClick={() => onDelete(piggy)}
                                className="text-(--accent-coral-ink)"
                            >
                                <Trash2 className="h-4 w-4" />
                            </Button>
                        )}
                    </div>
                </li>
            ))}
        </ul>
    );
}

export default PiggyTrophyList;
