/**
 * Runtime household locale settings (currency and IANA timezone).
 * Defaults to SGD and Asia/Singapore; updated when household data loads.
 */

export const DEFAULT_HOUSEHOLD_CURRENCY = "SGD";
export const DEFAULT_HOUSEHOLD_TIMEZONE = "Asia/Singapore";

export interface HouseholdLocaleSettings {
    currency: string;
    timezone: string;
}

let currentLocale: HouseholdLocaleSettings = {
    currency: DEFAULT_HOUSEHOLD_CURRENCY,
    timezone: DEFAULT_HOUSEHOLD_TIMEZONE,
};

function isValidCurrencyCode(code: string): boolean {
    if (!/^[A-Z]{3}$/.test(code)) return false;
    try {
        new Intl.NumberFormat("en", { style: "currency", currency: code });
        return true;
    } catch {
        return false;
    }
}

function isValidTimezone(timeZone: string): boolean {
    try {
        new Intl.DateTimeFormat("en-US", { timeZone });
        return true;
    } catch {
        return false;
    }
}

export function getHouseholdCurrency(): string {
    return currentLocale.currency;
}

export function getHouseholdTimezone(): string {
    return currentLocale.timezone;
}

export function setHouseholdLocale(
    settings: Partial<HouseholdLocaleSettings>,
): void {
    if (typeof settings.currency === "string") {
        const normalized = settings.currency.trim().toUpperCase();
        if (normalized && isValidCurrencyCode(normalized)) {
            currentLocale = { ...currentLocale, currency: normalized };
        }
    }
    if (typeof settings.timezone === "string") {
        const trimmed = settings.timezone.trim();
        if (trimmed && isValidTimezone(trimmed)) {
            currentLocale = { ...currentLocale, timezone: trimmed };
        }
    }
}

export function resetHouseholdLocale(): void {
    currentLocale = {
        currency: DEFAULT_HOUSEHOLD_CURRENCY,
        timezone: DEFAULT_HOUSEHOLD_TIMEZONE,
    };
}
