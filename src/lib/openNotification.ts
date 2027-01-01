import { emitAppEvent } from "./appEvents";
import type { NotificationAction } from "./notifications";

/** Runs a notification's action. Sheets open over the current page. */
export function openNotification(
    action: NotificationAction,
    onOpenPath?: (path: string) => void,
): void {
    switch (action.kind) {
        case "sort":
            emitAppEvent("inbox:open", {});
            break;
        case "add-expense":
            window.dispatchEvent(new Event("openQuickAdd"));
            break;
        case "pay":
            emitAppEvent("card:pay", {
                cardId: action.cardId,
                month: action.month,
            });
            break;
        case "bank-surplus":
            emitAppEvent("surplus:bank", {
                month: action.month,
                amount: action.amount,
            });
            break;
        case "recap":
            emitAppEvent("recap:open", {});
            break;
        case "open":
            onOpenPath?.(action.path);
            break;
    }
}
