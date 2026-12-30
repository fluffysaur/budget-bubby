import { getCategoryIconComponent } from "../../../lib/categoryPresets";
import type { Category, HouseholdMember } from "../../../types/finance";
import { AvatarDot } from "../AvatarDot";
import type { SelectOption } from "./types";
import { StickerIcon } from "../stickers/StickerIcon";

/** Category row with its sticker. */
export function categoryToSelectOption(category: Category): SelectOption {
    return {
        value: category.id,
        label: category.name,
        icon: (
            <StickerIcon
                icon={getCategoryIconComponent(category.icon)}
                tint={category.color}
                className="h-6 w-6"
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
