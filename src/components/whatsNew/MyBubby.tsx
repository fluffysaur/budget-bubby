/** The signed-in person's own Bubby, or their egg before it hatches. */

import { useBubby } from "../../hooks/useBubby";
import type { BubbyReaction } from "../../lib/appEvents";
import { Bubby, type BubbySize } from "../bubby/Bubby";
import { BubbyEgg } from "../bubby/BubbyEgg";

export interface MyBubbyProps {
    size?: BubbySize;
    className?: string;
    /** Plays over Bubby's own reactions. */
    reaction?: BubbyReaction | null;
}

export function MyBubby({ size = "md", className, reaction }: MyBubbyProps) {
    const { penguins, hatched, onboardingQuests } = useBubby();
    const mine = penguins.find((p) => p.isMe) ?? penguins[0];
    if (!hatched) {
        return (
            <BubbyEgg
                cracks={onboardingQuests.filter((q) => q.done).length}
                accent={mine?.scarf}
                size={size}
                className={className}
                decorative
            />
        );
    }
    // The sleepy yawn after opening the app would spoil the news
    const own = mine?.reaction === "yawn" ? null : mine?.reaction;
    return (
        <Bubby
            body={mine?.body}
            scarf={mine?.scarf}
            reaction={reaction ?? own}
            size={size}
            className={className}
            idle
            decorative
        />
    );
}
