/**
 * Push master row: toggle, permission badge, this-device status and the
 * Enable / Test actions, stacked so nothing squeezes on narrow phones. While
 * push is on, `settings` (quiet hours) opens inside the card.
 */

import { useState, useEffect } from "react";
import { Bell, Send } from "lucide-react";
import { m, AnimatePresence } from "motion/react";
import { collapse } from "../../lib/motion";
import { useNotificationPermission } from "../../hooks/useNotificationPermission";
import {
    getDevicePushStatus,
    type DevicePushStatus,
} from "../../lib/pushSubscription";
import { dispatchPWANotification } from "../../lib/notificationScheduler";
import { Alert } from "../ui/Alert";
import { Badge, type BadgeVariant } from "../ui/Badge";
import { Button } from "../ui/Button";
import { SwitchButton } from "../ui/Switch";
import { SettingsGroup, SettingsRow } from "./SettingsRow";

const DEVICE_PUSH_LABELS: Record<DevicePushStatus, string> = {
    subscribed: "Subscribed",
    not_subscribed: "Not subscribed",
    unsupported: "Push unsupported",
    app_only: "App alerts only",
};

const PERMISSION_VARIANTS: Record<string, BadgeVariant> = {
    granted: "mint",
    denied: "coral",
    default: "butter",
};

export interface PushNotificationRowProps {
    pushEnabled: boolean;
    onToggle: (next: boolean) => void;
    /** Shown inside the card while push is on. */
    settings?: React.ReactNode;
}

export function PushNotificationRow({
    pushEnabled,
    onToggle,
    settings,
}: PushNotificationRowProps) {
    const {
        permission,
        needsSystemSettings,
        isRequesting,
        refresh: refreshPermission,
        request: requestPermission,
    } = useNotificationPermission();
    const [devicePushStatus, setDevicePushStatus] =
        useState<DevicePushStatus | null>(null);
    const [testPushSent, setTestPushSent] = useState<boolean>(false);

    // Re-read permission and this device's subscription on mount and on change
    useEffect(() => {
        refreshPermission();
        let cancelled = false;
        getDevicePushStatus().then((status) => {
            if (!cancelled) setDevicePushStatus(status);
        });
        return () => {
            cancelled = true;
        };
    }, [permission, pushEnabled, refreshPermission]);

    const handleTestPush = async () => {
        let currentPerm = permission;
        if (currentPerm !== "granted") {
            currentPerm = await requestPermission();
        }
        if (currentPerm === "granted") {
            const success = await dispatchPWANotification(
                "Budget Bubbies Test Notification 🔔",
                {
                    body: "Notifications are working smoothly on your device! ✨",
                    tag: "test-notification",
                },
            );
            if (success) {
                setTestPushSent(true);
                setTimeout(() => setTestPushSent(false), 3000);
            }
        }
    };

    const showEnable = permission === "default" && !needsSystemSettings;
    const showTest = permission === "granted";

    return (
        <div>
            <SettingsGroup>
                <SettingsRow
                    icon={<Bell className="h-4 w-4" strokeWidth={2.5} />}
                    wash="bg-(--wash-groceries)"
                    title="Push Notifications"
                    control={
                        <SwitchButton
                            checked={pushEnabled}
                            onChange={(next) => {
                                if (next && permission === "default") {
                                    void requestPermission();
                                }
                                onToggle(next);
                            }}
                            label="Toggle push notifications"
                            testId="toggle-push-enabled"
                        />
                    }
                >
                    <div className="space-y-3 pb-4">
                        <div className="flex flex-wrap items-center gap-2">
                            <Badge
                                variant={
                                    PERMISSION_VARIANTS[permission] ?? "butter"
                                }
                                size="sm"
                                className="shrink-0 capitalize"
                            >
                                {permission}
                            </Badge>
                            <p
                                data-testid="device-push-status"
                                className="min-w-0 text-xs font-medium text-(--text-muted)"
                            >
                                {devicePushStatus
                                    ? `This device: ${DEVICE_PUSH_LABELS[devicePushStatus]}`
                                    : "System alerts on this device"}
                            </p>
                        </div>

                        {showEnable && (
                            <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                data-testid="settings-enable-push-btn"
                                disabled={isRequesting}
                                onClick={() => {
                                    void requestPermission();
                                }}
                            >
                                {isRequesting ? "Enabling..." : "Enable"}
                            </Button>
                        )}

                        {showTest && (
                            <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                data-testid="settings-test-push-btn"
                                onClick={handleTestPush}
                                title="Send test push notification"
                                leftIcon={
                                    <Send
                                        className="h-3 w-3"
                                        strokeWidth={2.5}
                                    />
                                }
                            >
                                {testPushSent ? "Sent!" : "Test"}
                            </Button>
                        )}

                        {settings && (
                            <AnimatePresence initial={false}>
                                {pushEnabled && (
                                    <m.div key="push-settings" {...collapse}>
                                        <div
                                            className="border-t border-(--border-subtle) pt-3"
                                            data-testid="push-settings"
                                        >
                                            {settings}
                                        </div>
                                    </m.div>
                                )}
                            </AnimatePresence>
                        )}
                    </div>
                </SettingsRow>
            </SettingsGroup>

            {(needsSystemSettings || permission === "denied") && (
                <div
                    className="mt-2.5"
                    data-testid="settings-push-permission-hint"
                >
                    <Alert variant="warning">
                        {permission === "denied"
                            ? "Alerts are blocked on this device. Allow notifications in browser or system settings, then reopen."
                            : "No prompt appeared? Allow notifications in your browser's site settings (or open in a browser tab), then reopen."}
                    </Alert>
                </div>
            )}
        </div>
    );
}
