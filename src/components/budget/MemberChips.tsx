/**
 * MemberChips: compact member toggle for the Combined perspective.
 * One tap switches the member being edited.
 */

import { MemberBubby } from "../bubby/MemberBubby";
import type { HouseholdMember } from "../../types/finance";

export interface MemberChipsProps {
    members: HouseholdMember[];
    selectedId: string;
    onSelect: (memberId: string) => void;
}

export function MemberChips({
    members,
    selectedId,
    onSelect,
}: MemberChipsProps) {
    return (
        <div
            role="group"
            aria-label="Member"
            className="flex shrink-0 items-center gap-1.5 overflow-x-auto no-scrollbar px-4 pb-1 pt-3 sm:px-5"
        >
            {members.map((m) => {
                const isSelected = m.id === selectedId;
                return (
                    <button
                        key={m.id}
                        type="button"
                        aria-pressed={isSelected}
                        data-testid={`member-chip-${m.id}`}
                        onClick={() => onSelect(m.id)}
                        className={`relative after:absolute after:-inset-x-1 after:-inset-y-1.5 after:content-[''] flex min-h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs whitespace-nowrap transition-colors cursor-pointer ${
                            isSelected
                                ? "border-(--peony) bg-(--pastel-lilac) font-bold text-(--text-on-pastel)"
                                : "border-(--border-subtle) bg-(--bg-card) font-semibold text-(--text-muted) hover:text-(--text-ink)"
                        }`}
                    >
                        <MemberBubby
                            member={m}
                            members={members}
                            className="h-4.5 w-4.5 shrink-0"
                            decorative
                        />
                        <span>{m.display_name}</span>
                    </button>
                );
            })}
        </div>
    );
}
