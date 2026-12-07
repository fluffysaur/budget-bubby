/**
 * Constants and helpers for the Auto Capture setup wizard (iPhone Shortcuts &
 * Android MacroDroid).
 */

export type CapturePlatform = "android" | "ios";

export const FALLBACK_CAPTURE_ENDPOINT =
    "https://<project-ref>.supabase.co/functions/v1/capture-expense";

export const ANDROID_MACRO_BODY = `{
  "raw_text": "{notification}",
  "title": "{not_title}",
  "app": "{not_app_name}"
}`;

export const ANDROID_AMOUNT_REGEX =
    "(?s).*(\\$|SGD|USD|EUR|GBP|MYR|RM|€|£|¥)\\s*\\d.*";

/** Detects phone platform from the browser user agent, defaulting to iOS. */
export function detectCapturePlatform(): CapturePlatform {
    if (typeof navigator === "undefined") return "ios";
    return /android/i.test(navigator.userAgent || "") ? "android" : "ios";
}

/** Builds the explicit Apple Intelligence "Describe a shortcut" prompt. */
export function buildIosShortcutPrompt(
    endpoint: string | null,
    token?: string | null,
): string {
    const url = endpoint ?? FALLBACK_CAPTURE_ENDPOINT;
    const bearer = token ? `Bearer ${token}` : "Bearer YOUR_TOKEN";
    return [
        'Create a personal automation shortcut with two triggers joined by "or": Wallet (Any Card) or Notification from my bank apps. Turn Automation on and Notify off.',
        `If triggered by Wallet, use Get Contents of URL with Method POST to ${url}, Header Authorization set to "${bearer}", and Request Body JSON with fields: amount = Wallet Amount, merchant = Wallet Merchant, card = Wallet Card, source = "wallet".`,
        `Otherwise (bank Notification), use Get Contents of URL with Method POST to ${url}, Header Authorization set to "${bearer}", and Request Body JSON with fields: raw_text = Notification Body, title = Notification Title, app = Notification App.`,
        "Do not add Format Date or occurred_at.",
    ].join("\n\n");
}
