/**
 * What tapping a set-aside tile does, on Budget and Home: an open one opens
 * Add Expense for what remains, a done one its expenses for the month.
 */

import { expensesPath } from "./sectionPaths";
import { buildSetAsidePrefill, type SetAsideItem } from "./setAside";

export function openSetAside(
    item: SetAsideItem,
    ownerId: string,
    month: string,
    openPath: (path: string) => void,
): void {
    if (item.isDone) {
        openPath(expensesPath({ categoryId: item.categoryId, month }));
        return;
    }
    window.dispatchEvent(
        new CustomEvent("openQuickAdd", {
            detail: buildSetAsidePrefill(item, ownerId, month),
        }),
    );
}
