/**
 * One notification as a compact row: sticker, name over one line, and its
 * action. Used by the slot on Home and by the list behind the bell. Without a
 * button (`showCta={false}`) the whole row is tappable instead.
 */

import type { ReactNode } from "react";
import {
    BookOpen,
    CalendarClock,
    CreditCard,
    Fish,
    Landmark,
    PiggyBank,
    ReceiptText,
    Sparkles,
    Target,
    TriangleAlert,
    Users,
    X,
    type LucideIcon,
} from "lucide-react";
import { useMoneyMask } from "../../hooks/useMoneyMask";
import type {
    AppNotification,
    NotificationType,
} from "../../lib/notifications";
import { Button } from "../ui/Button";
import { StickerIcon } from "../ui/stickers/StickerIcon";
import { TruncatedText } from "../ui/TruncatedText";

const ICONS: Record<NotificationType, LucideIcon> = {
    to_sort: ReceiptText,
    inbox_pending: ReceiptText,
    credit_card_due: CreditCard,
    credit_card_missing_stmt: CreditCard,
    budget_limit: TriangleAlert,
    settlement_due: Users,
    partner_shared_spend: Users,
    allocation_funding: PiggyBank,
    monthly_budget_review: BookOpen,
    balance_update: Landmark,
    surplus: PiggyBank,
    daily_checkin: Fish,
    recurring_bill_due: CalendarClock,
    goal_pacing: Target,
    piggy_full: PiggyBank,
    piggy_smashed: PiggyBank,
    recap: Sparkles,
};

export interface NotificationRowProps {
    notification: AppNotification;
    onAct: (notification: AppNotification) => void;
    onDismiss?: (notification: AppNotification) => void;
    isUnread?: boolean;
    showCta?: boolean;
    /** A second, quieter action under the text. */
    extra?: ReactNode;
}

export function NotificationRow({
    notification,
    onAct,
    onDismiss,
    isUnread = false,
    showCta = true,
    extra,
}: NotificationRowProps) {
    const mask = useMoneyMask();
    const { id, type, title, cta, canDismiss } = notification;
    const meta = mask(notification.meta);
    const dismissible = Boolean(onDismiss) && canDismiss;

    return (
        <div
            data-testid={`notification-${id}`}
            className={`relative flex min-h-16 items-center gap-2.5 py-2 pl-3 ${
                dismissible ? "pr-1" : "pr-3"
            }`}
        >
            <span className="relative flex w-9 shrink-0 items-center justify-center">
                <StickerIcon icon={ICONS[type]} className="h-7 w-7" />
                {isUnread && (
                    <span
                        role="img"
                        aria-label="New"
                        data-testid={`notification-new-${id}`}
                        className="absolute -top-1 right-0 h-2.5 w-2.5 rounded-full bg-(--peony) ring-2 ring-(--bg-card)"
                    />
                )}
            </span>
            <div className="min-w-0 flex-1">
                <div className="flex min-w-0 items-center">
                    {showCta ? (
                        <TruncatedText
                            text={title}
                            className="text-sm font-semibold text-(--text-ink)"
                        />
                    ) : (
                        <button
                            type="button"
                            onClick={() => onAct(notification)}
                            // Covers the row, so all of it is tappable
                            className="min-w-0 cursor-pointer truncate text-left text-sm font-semibold text-(--text-ink) after:absolute after:inset-0 after:content-['']"
                        >
                            {title}
                        </button>
                    )}
                </div>
                <TruncatedText
                    as="p"
                    text={meta}
                    className="text-xs text-(--text-muted)"
                />
                {extra}
            </div>
            {showCta && (
                <Button
                    variant="primary"
                    size="sm"
                    className="shrink-0"
                    aria-label={`${cta}: ${title}`}
                    onClick={() => onAct(notification)}
                >
                    {cta}
                </Button>
            )}
            {dismissible && (
                <Button
                    variant="ghost"
                    size="icon-sm"
                    className="relative z-10 shrink-0"
                    aria-label={`Dismiss ${title}`}
                    onClick={() => onDismiss?.(notification)}
                >
                    <X className="h-4 w-4" strokeWidth={2.5} />
                </Button>
            )}
        </div>
    );
}

export default NotificationRow;
