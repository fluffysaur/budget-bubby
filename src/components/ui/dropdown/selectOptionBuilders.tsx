import { getCategoryIconComponent } from "../../../lib/categoryPresets";
import type { Category, HouseholdMember } from "../../../types/finance";
import { AvatarDot } from "../AvatarDot";
import type { SelectOption } from "./types";
import { StickerChip } from "../stickers/StickerChip";

/** Category row with its sticker. */
export function categoryToSelectOption(category: Category): SelectOption {
    return {
        value: category.id,
        label: category.name,
        icon: (
            <StickerChip
                icon={getCategoryIconComponent(category.icon)}
                tint={category.color}
                className="h-7 w-7"
                iconClassName="h-5 w-5"
            />
        ),
    };
}

/** Household member row with their Bubby avatar. */
export function memberToSelectOption(
    member: HouseholdMember,
    _index?: number,
    members?: readonly HouseholdMember[],
): SelectOption {
    return {
        value: member.id,
        label: member.display_name,
        icon: (
            <AvatarDot
                name={member.display_name}
                avatarUrl={member.avatar_url}
                member={member}
                members={members}
                size="sm"
                decorative
            />
        ),
    };
}
