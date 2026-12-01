/**
 * MemberChips: compact member toggle for the Combined perspective.
 * One tap switches the member being edited.
 */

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
                        className={`relative after:absolute after:-inset-x-1 after:-inset-y-1.5 after:content-[''] min-h-8 shrink-0 rounded-full border-2 px-3 text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                            isSelected
                                ? "border-(--border-ink) bg-(--pastel-butter) text-(--text-on-pastel)"
                                : "border-(--border-subtle) bg-(--bg-card) text-(--text-muted) hover:text-(--text-ink)"
                        }`}
                    >
                        {m.display_name}
                    </button>
                );
            })}
        </div>
    );
}
