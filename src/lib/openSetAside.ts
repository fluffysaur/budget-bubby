/**
 * What tapping a set-aside tile does, on Budget and Home: opens the set-aside
 * sheet, which App hosts so its Undo outlives the page's own cards.
 */

import { emitAppEvent } from "./appEvents";
import type { SetAsideItem } from "./setAside";

export interface SetAsideTarget {
    item: SetAsideItem;
    ownerId: string;
    month: string;
    /** Past or locked month: log only, the monthly amount can't change. */
    readOnly: boolean;
}

export function openSetAside(target: SetAsideTarget): void {
    emitAppEvent("setAside:open", target);
}
