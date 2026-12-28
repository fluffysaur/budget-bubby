/**
 * Maps a tapped Bubby quest to the place it can be completed.
 * Router-safe: outside a router, navigation quests are no-ops.
 */

import { useCallback } from "react";
import { useBubby } from "./useBubby";
import { useOptionalNavigate } from "./useOptionalNavigate";
import type { Quest } from "../lib/bubby/quests";
import { recapWeekFor } from "../lib/bubby/recap";
import { readBubbyStore } from "../lib/bubby/storage";
import { toSgtDateString } from "../lib/bubby/dates";
import { emitAppEvent, requestHomeRecap } from "../lib/appEvents";
import { sectionPagePath } from "../lib/sectionPaths";

/**
 * Whether a pending quest can be acted on right now. The recap quest needs the
 * "Last Week" card, which is only shown Mon-Wed until acknowledged.
 */
export function isQuestSelectable(quest: Quest): boolean {
    if (quest.id !== "recap") return true;
    return (
        recapWeekFor(toSgtDateString(), readBubbyStore().recapSeenWeek) !== null
    );
}

export function useQuestActions(onDone?: () => void) {
    const { pet } = useBubby();
    const navigate = useOptionalNavigate();

    return useCallback(
        (quest: Quest) => {
            if (quest.done) return;
            switch (quest.id) {
                case "log":
                    window.dispatchEvent(new Event("openQuickAdd"));
                    break;
                case "pet":
                    pet();
                    return;
                case "inbox":
                    emitAppEvent("inbox:open", {});
                    break;
                case "balances":
                    navigate?.(sectionPagePath("accounts", "accounts"));
                    break;
                case "cards":
                    navigate?.(sectionPagePath("accounts", "credit_cards"));
                    break;
                case "sweep":
                    navigate?.(sectionPagePath("spend", "expenses"));
                    break;
                case "recap":
                    // The recap lives in a sheet on Home: go there, then ask
                    // the alerts carousel to open it (even if the slide was
                    // dismissed). A no-op navigation when already on Home.
                    navigate?.("/");
                    requestHomeRecap();
                    break;
            }
            onDone?.();
        },
        [pet, navigate, onDone],
    );
}
