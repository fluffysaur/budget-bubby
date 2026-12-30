/**
 * Short live status words for the Settings index rows.
 */

export function getGeneralStatus(theme: "light" | "dark"): string {
    return theme === "dark" ? "Dark" : "Light";
}

/** Blocked wins over the saved toggle: the device will not show alerts. */
export function getNotificationsStatus(
    pushEnabled: boolean,
    permission: NotificationPermission | "unsupported",
): "On" | "Off" | "Blocked" {
    if (permission === "denied") return "Blocked";
    return pushEnabled ? "On" : "Off";
}

/** "Ready" once a key is saved for the chosen provider. */
export function getAiStatus(hasKey: boolean): "Ready" | "Off" {
    return hasKey ? "Ready" : "Off";
}

/** "Active" once at least one capture token exists. */
export function getAutoCaptureStatus(tokenCount: number): "Active" | "Not set" {
    return tokenCount > 0 ? "Active" : "Not set";
}

/** Whether a status word means the group is switched on and working. */
export function isLiveStatus(status: string): boolean {
    return status === "On" || status === "Ready" || status === "Active";
}
