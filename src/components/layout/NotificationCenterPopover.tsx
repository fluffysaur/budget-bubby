/**
 * The bell and the list behind it: the same notifications as the slot on
 * Home, grouped into what needs the member and what is just news.
 *
 * - The badge counts what is new since the list was last opened
 * - A full-screen sheet on phones, a popover on wider screens
 * - Sends due device notifications and keeps this device's push subscription
 *   in line with permission and preferences, so it stays mounted when hidden
 */

import { useState, useEffect, useRef, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { Bell, CheckCircle2 } from "lucide-react";
import {
    evaluateAndDispatchReminders,
    migrateLegacyDismissals,
} from "../../lib/notificationScheduler";
import { syncPushSubscription } from "../../lib/pushSubscription";
import { AnimatedModal } from "../ui/AnimatedModal";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Alert } from "../ui/Alert";
import { QueryErrorAlert } from "../ui/QueryErrorAlert";
import { Skeleton } from "../ui/Skeleton";
import { OverlayScrollbar } from "../ui/OverlayScrollbar";
import { NotificationRow } from "../notifications/NotificationRow";
import { emitAppEvent, onAppEvent } from "../../lib/appEvents";
import { financeService } from "../../services/financeService";
import { getTodayDateString } from "../../lib/dateUtils";
import { keys } from "../../lib/queryKeys";
import { openNotification } from "../../lib/openNotification";
import type { AppNotification } from "../../lib/notifications";
import { playChaChingSound } from "../../lib/soundEffects";
import { useHousehold } from "../../context/HouseholdContext";
import { cachedReminderSource } from "../../hooks/finance/reminderSource";
import { useSafeQueryClient } from "../../hooks/finance/shared";
import { useNotificationLog } from "../../hooks/useNotificationLog";
import { useNotifications } from "../../hooks/useNotifications";
import { useNotificationPermission } from "../../hooks/useNotificationPermission";
import { SideSheetHeader } from "./SideSheetHeader";

const GROUPS = [
    { id: "needs", title: "Needs You" },
    { id: "updates", title: "Updates" },
] as const;

function useIsMobile(breakpoint = 640): boolean {
    const [isMobile, setIsMobile] = useState<boolean>(() => {
        if (typeof window === "undefined") return false;
        return window.innerWidth < breakpoint;
    });

    useEffect(() => {
        if (typeof window === "undefined") return;
        const check = () => {
            setIsMobile(window.innerWidth < breakpoint);
        };
        check();
        window.addEventListener("resize", check);
        return () => window.removeEventListener("resize", check);
    }, [breakpoint]);

    return isMobile;
}

export interface NotificationCenterPopoverProps {
    className?: string;
    /** Opens a tab id or a full path. */
    onNavigateTab?: (tab: string) => void;
}

export function NotificationCenterPopover({
    className = "",
    onNavigateTab,
}: NotificationCenterPopoverProps) {
    const [searchParams, setSearchParams] = useSearchParams();
    const { refreshData } = useHousehold();
    const queryClient = useSafeQueryClient();
    const {
        memberId,
        notifications,
        unreadIds,
        isReady,
        error,
        retry,
        dismiss,
        markAllRead,
    } = useNotifications();
    const { markRead } = useNotificationLog(memberId);
    const isMobile = useIsMobile();
    const [isOpen, setIsOpen] = useState<boolean>(false);
    const [newIds, setNewIds] = useState<ReadonlySet<string>>(new Set());
    const [syncError, setSyncError] = useState<string | null>(null);
    const {
        permission,
        needsSystemSettings,
        isRequesting,
        request: requestPermission,
    } = useNotificationPermission();
    const [isProcessing, setIsProcessing] = useState<boolean>(false);
    const bellButtonRef = useRef<HTMLButtonElement>(null);
    const scrollContainerRef = useRef<HTMLDivElement>(null);

    const readParam = searchParams.get("read");
    const count = notifications.length;
    const unreadCount = unreadIds.size;

    // Once per member: move old dismissals over, then send what is due
    useEffect(() => {
        if (!memberId) return;
        let isCurrent = true;
        void migrateLegacyDismissals(memberId).then((moved) => {
            if (!isCurrent) return;
            if (moved) {
                void queryClient.invalidateQueries({
                    queryKey: keys.notifications.log(memberId),
                });
            }
            return evaluateAndDispatchReminders({
                memberId,
                source: cachedReminderSource(queryClient),
            });
        });
        return () => {
            isCurrent = false;
        };
    }, [memberId, queryClient]);

    // Keep this device's push subscription in line with permission and preferences
    const syncSubscription = useCallback(async () => {
        if (!memberId) return;
        try {
            const prefs =
                await financeService.getNotificationPreferences(memberId);
            if (permission === "unsupported") return;
            await syncPushSubscription(
                memberId,
                prefs.push_enabled,
                permission,
            );
        } catch (err) {
            setSyncError(
                err instanceof Error && err.message
                    ? err.message
                    : "Could not sync notification settings.",
            );
        }
    }, [memberId, permission]);

    useEffect(() => {
        syncSubscription();
    }, [syncSubscription]);

    // A tapped push opens the app with ?read=key1,key2: mark those read, then strip the param
    useEffect(() => {
        if (!readParam || !memberId) return;
        void markRead(
            readParam
                .split(",")
                .filter(Boolean)
                .map((key) => ({ key, type: "push" })),
        );
        setSearchParams(
            (prev) => {
                const next = new URLSearchParams(prev);
                next.delete("read");
                return next;
            },
            { replace: true },
        );
    }, [readParam, memberId, markRead, setSearchParams]);

    // Preferences decide which reminders there are
    useEffect(() => {
        const handlePreferencesUpdated = () => {
            void queryClient.invalidateQueries({
                queryKey: keys.notificationPrefs.member(memberId),
            });
            void queryClient.invalidateQueries({
                queryKey: keys.notifications.remindersAll,
            });
            void syncSubscription();
        };
        window.addEventListener(
            "notificationPreferencesUpdated",
            handlePreferencesUpdated,
        );
        return () =>
            window.removeEventListener(
                "notificationPreferencesUpdated",
                handlePreferencesUpdated,
            );
    }, [memberId, queryClient, syncSubscription]);

    // Opening the list marks everything in it as seen; what was new keeps its
    // dot until the list is next opened
    const open = useCallback(() => {
        setNewIds(unreadIds);
        setIsOpen(true);
        markAllRead();
    }, [markAllRead, unreadIds]);
    useEffect(() => onAppEvent("notifications:open", open), [open]);

    const handleAct = ({ action }: AppNotification) => {
        setIsOpen(false);
        openNotification(action, onNavigateTab);
    };

    // An honest "nothing today", from Bubby's nudge
    const handleNoSpend = async (notification: AppNotification) => {
        setIsProcessing(true);
        try {
            await financeService.recordDailyCheckin(
                memberId,
                getTodayDateString(),
                "no_spend",
            );
            playChaChingSound();
            dismiss(notification);
            await refreshData();
        } catch (err) {
            emitAppEvent("app:error", {
                title: "Check-in failed",
                subtitle:
                    err instanceof Error && err.message
                        ? err.message
                        : "Could not record no-spend check-in.",
            });
        } finally {
            setIsProcessing(false);
        }
    };

    const renderList = () => (
        <>
            {syncError && (
                <Alert variant="danger" onClose={() => setSyncError(null)}>
                    {syncError}
                </Alert>
            )}

            {permission === "default" && (
                <div
                    data-testid="push-permission-banner"
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-(--tone-ok-bg)"
                >
                    <div
                        data-testid="push-permission-banner-text"
                        className="min-w-0 flex-1 text-[11px] text-(--tone-ok-text) font-semibold"
                    >
                        {needsSystemSettings
                            ? "Allow notifications in browser or system settings, then reopen."
                            : "Get notifications on this device?"}
                    </div>
                    {!needsSystemSettings && (
                        <Button
                            variant="secondary"
                            size="sm"
                            className="shrink-0"
                            data-testid="enable-push-notifications-btn"
                            disabled={isRequesting}
                            onClick={() => void requestPermission()}
                        >
                            {isRequesting ? "Enabling..." : "Enable"}
                        </Button>
                    )}
                </div>
            )}

            {Boolean(error) && (
                <QueryErrorAlert
                    title="Notifications didn't load"
                    error={error}
                    onRetry={retry}
                />
            )}

            {!isReady && (
                <div aria-hidden="true" className="space-y-2.5">
                    <Skeleton className="h-16 w-full rounded-[22px]" />
                    <Skeleton className="h-16 w-full rounded-[22px]" />
                </div>
            )}

            {isReady && !error && count === 0 && (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-(--tone-ok-bg) text-(--tone-ok-text) mb-2.5">
                        <CheckCircle2 className="h-6 w-6" strokeWidth={2.5} />
                    </div>
                    <p className="text-sm font-semibold text-(--text-ink)">
                        No Notifications
                    </p>
                    <p className="text-xs text-(--text-muted) font-medium mt-0.5">
                        You're all caught up.
                    </p>
                </div>
            )}

            {GROUPS.map((group) => {
                const rows = notifications.filter((n) => n.group === group.id);
                if (rows.length === 0) return null;
                return (
                    <section key={group.id} aria-label={group.title}>
                        <h3 className="section-title px-1 pb-2">
                            {group.title}
                        </h3>
                        <Card
                            padding="none"
                            className="divide-y divide-(--border-subtle)"
                        >
                            {rows.map((notification) => (
                                <NotificationRow
                                    key={notification.id}
                                    notification={notification}
                                    onAct={handleAct}
                                    onDismiss={dismiss}
                                    isUnread={newIds.has(notification.id)}
                                    showCta={group.id === "needs"}
                                    extra={
                                        notification.type ===
                                            "daily_checkin" && (
                                            <Button
                                                variant="secondary"
                                                size="sm"
                                                className="mt-2"
                                                disabled={isProcessing}
                                                onClick={() =>
                                                    void handleNoSpend(
                                                        notification,
                                                    )
                                                }
                                            >
                                                No Spend
                                            </Button>
                                        )
                                    }
                                />
                            ))}
                        </Card>
                    </section>
                );
            })}
        </>
    );

    return (
        <div className={`relative inline-block ${className}`}>
            {/* Bell Icon Button */}
            <button
                ref={bellButtonRef}
                type="button"
                data-testid="notification-bell-btn"
                aria-label={`Notifications (${unreadCount} new)`}
                aria-expanded={isOpen}
                onClick={() => (isOpen ? setIsOpen(false) : open())}
                className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-(--control) text-(--text-ink) md:h-10 md:w-10 transition-press hover:bg-(--pill-home) active:scale-[0.94] cursor-pointer"
            >
                <Bell className="h-4 w-4" strokeWidth={2.5} />

                {unreadCount > 0 && (
                    <span
                        data-testid="notification-badge-count"
                        className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-(--peony) px-1 text-2xs font-bold text-(--text-on-pastel) ring-2 ring-(--bg-canvas) animate-pop font-num"
                    >
                        {unreadCount}
                    </span>
                )}
            </button>

            <AnimatedModal
                isOpen={isOpen}
                onClose={() => setIsOpen(false)}
                variant={isMobile ? "side-sheet" : "popover"}
                maxWidth=""
                anchorRef={bellButtonRef}
                ariaLabel="Notifications"
                data-testid={
                    isMobile
                        ? "notification-center-mobile-overlay"
                        : "notification-center-popover"
                }
                className={
                    isMobile ? "border-l-0 sm:border-l" : "bg-(--bg-canvas)"
                }
            >
                <SideSheetHeader
                    icon={<Bell className="h-4 w-4" strokeWidth={2.5} />}
                    title="Notifications"
                    badge={
                        count > 0 ? (
                            <span className="rounded-full bg-(--pill-home) px-2 py-0.5 text-2xs font-semibold text-(--text-ink) font-num">
                                {count}
                            </span>
                        ) : undefined
                    }
                    onClose={() => setIsOpen(false)}
                    closeAriaLabel="Close notifications"
                    closeTestId={
                        isMobile
                            ? "close-notification-overlay-btn"
                            : "close-notification-popover-btn"
                    }
                />

                <div className="relative min-h-0 flex-1 bg-(--bg-canvas)">
                    <div
                        ref={scrollContainerRef}
                        className={`overlay-scroll overflow-y-auto overscroll-contain space-y-4 ${
                            isMobile ? "h-full px-4 py-4 pb-12" : "max-h-88 p-4"
                        }`}
                    >
                        {renderList()}
                    </div>
                    <OverlayScrollbar targetRef={scrollContainerRef} />
                </div>
            </AnimatedModal>
        </div>
    );
}

export default NotificationCenterPopover;
