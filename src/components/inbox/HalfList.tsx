/** Your halves of shared spends in Sort's list (#514). */

import { getMemberExpenseShare } from "../../lib/financialFormulas";
import type { Expense, HouseholdMember } from "../../types/finance";
import { CurrencyText } from "../ui/CurrencyText";
import { MetaList } from "../ui/MetaList";
import { spentLabel } from "./HalfCard";
import { CategoryTile } from "./SortParts";

export interface HalfListProps {
    halves: readonly Expense[];
    today: string;
    memberId: string;
    members: readonly HouseholdMember[];
    errors: Readonly<Record<string, unknown>>;
    onOpen: (id: string) => void;
    onPickCategory: (id: string) => void;
}

export function HalfList({
    halves,
    today,
    memberId,
    members,
    errors,
    onOpen,
    onPickCategory,
}: HalfListProps) {
    if (halves.length === 0) return null;
    return (
        <section aria-label="Your half">
            <div className="flex min-h-11 items-center">
                <h3 className="section-title">
                    Your half{" "}
                    <span className="text-(--text-muted)">{halves.length}</span>
                </h3>
            </div>
            <ul className="divide-y divide-(--border-subtle) overflow-hidden rounded-[22px] border border-(--border-subtle) bg-(--bg-card) shadow-slab">
                {halves.map((half) => (
                    <li
                        key={half.id}
                        data-item-id={half.id}
                        className="flex min-h-15 items-center gap-2.5 py-1.5 pr-3 pl-2"
                    >
                        <button
                            type="button"
                            aria-label={`Category for your half of ${half.item}: none. Change`}
                            onClick={() => onPickCategory(half.id)}
                            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl"
                        >
                            <CategoryTile />
                        </button>
                        <button
                            type="button"
                            onClick={() => onOpen(half.id)}
                            className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
                        >
                            <span className="min-w-0 flex-1">
                                <span className="line-clamp-2 text-sm leading-tight font-semibold wrap-break-word text-(--text-ink)">
                                    {half.item}
                                </span>
                                {half.id in errors ? (
                                    <span
                                        role="alert"
                                        className="block text-xs font-semibold text-(--tone-over-text)"
                                    >
                                        Couldn't save
                                    </span>
                                ) : (
                                    <MetaList
                                        nowrap
                                        className="mt-0.5 text-xs font-medium text-(--text-muted)"
                                        items={[
                                            spentLabel(half, today),
                                            `${members.find((mb) => mb.id === half.payer_id)?.display_name ?? "Partner"} paid`,
                                        ]}
                                    />
                                )}
                            </span>
                            <CurrencyText
                                amount={getMemberExpenseShare(
                                    half,
                                    memberId,
                                    memberId,
                                )}
                                className="shrink-0 text-sm font-bold text-(--text-ink)"
                            />
                        </button>
                    </li>
                ))}
            </ul>
        </section>
    );
}

export default HalfList;
