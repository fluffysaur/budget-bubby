/**
 * MemberChips: compact member toggle for the Combined perspective.
 * One tap switches the member being edited.
 */

import { MemberBubby } from "../bubby/MemberBubby";
import { CHIP_CLASS, CHIP_OFF, CHIP_ON } from "../ui/chipStyles";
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
                        className={`${CHIP_CLASS} shrink-0 ${isSelected ? CHIP_ON : CHIP_OFF}`}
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
