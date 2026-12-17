import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    DEFAULT_HOUSEHOLD_CURRENCY,
    DEFAULT_HOUSEHOLD_TIMEZONE,
    getHouseholdCurrency,
    getHouseholdTimezone,
    resetHouseholdLocale,
    setHouseholdLocale,
} from "../householdLocale";
import {
    formatSGD,
    formatSGDCompact,
    formatSGDEstimate,
    formatSGDTarget,
    maskSGDText,
    parseSGD,
} from "../currency";
import {
    buildExpenseFxFields,
    convertToSGD,
    formatForeignAmount,
    getCachedRates,
    getDefaultRate,
    getRateStatus,
    refreshExchangeRates,
} from "../currencyConverter";
import { toSgtDateTime } from "../capture/sgTime";
import {
    extractTimeFromISO,
    getCurrentMonth,
    getCurrentSingaporeTime,
    getSingaporeDate,
    getTodayDateString,
    msUntilNextMonth,
    toSingaporeMonth,
} from "../dateUtils";
import { sgtMinutesOfDay, toSgtDateString } from "../bubby/dates";

describe("householdLocale", () => {
    afterEach(() => {
        resetHouseholdLocale();
    });

    it("defaults to SGD and Asia/Singapore", () => {
        expect(getHouseholdCurrency()).toBe(DEFAULT_HOUSEHOLD_CURRENCY);
        expect(getHouseholdTimezone()).toBe(DEFAULT_HOUSEHOLD_TIMEZONE);
    });

    it("updates currency and timezone partially and ignores invalid values", () => {
        setHouseholdLocale({ currency: " usd " });
        expect(getHouseholdCurrency()).toBe("USD");
        expect(getHouseholdTimezone()).toBe("Asia/Singapore");

        setHouseholdLocale({ timezone: "America/New_York" });
        expect(getHouseholdCurrency()).toBe("USD");
        expect(getHouseholdTimezone()).toBe("America/New_York");

        setHouseholdLocale({
            currency: "INVALID_CURRENCY",
            timezone: "Not/A_Timezone",
        });
        expect(getHouseholdCurrency()).toBe("USD");
        expect(getHouseholdTimezone()).toBe("America/New_York");

        resetHouseholdLocale();
        expect(getHouseholdCurrency()).toBe("SGD");
        expect(getHouseholdTimezone()).toBe("Asia/Singapore");
    });
});

describe("currency utilities with household currency", () => {
    afterEach(() => {
        resetHouseholdLocale();
    });

    it("preserves exact S$ / en-SG formatting for SGD", () => {
        expect(formatSGD(1234.5)).toBe("S$1,234.50");
        expect(formatSGD(-50)).toBe("-S$50.00");
        expect(formatSGDEstimate(1234.5)).toBe("S$1,235");
        expect(formatSGDTarget(55000)).toBe("S$55,000");
        expect(formatSGDTarget(5000.5)).toBe("S$5,000.50");
        expect(formatSGDCompact(1_950)).toBe("S$2k");
        expect(maskSGDText("Spent S$12.50 today")).toBe("Spent •••• today");
        expect(parseSGD("S$1,234.50")).toBe(1234.5);
    });

    it("formats, parses, and masks non-SGD currencies from household settings", () => {
        setHouseholdLocale({ currency: "USD" });
        expect(formatSGD(1234.5)).toBe("$1,234.50");
        expect(formatSGD(-50)).toBe("-$50.00");
        expect(formatSGD(-0.004)).toBe("$0.00");
        expect(formatSGDEstimate(1234.5)).toBe("$1,235");
        expect(formatSGDEstimate(-0.2)).toBe("$0");
        expect(formatSGDTarget(55000)).toBe("$55,000");
        expect(formatSGDTarget(5000.5)).toBe("$5,000.50");
        expect(formatSGDCompact(1_950)).toBe("$2k");
        expect(formatSGDCompact(-999_950)).toBe("-$1M");
        expect(parseSGD("$1,234.50")).toBe(1234.5);
        expect(parseSGD("USD 99.25")).toBe(99.25);
        expect(maskSGDText("Spent $12.50 and -$50.00")).toBe(
            "Spent •••• and ••••",
        );

        // Zero-decimal currency via explicit override
        expect(formatSGD(1234.6, "JPY")).toBe("¥1,235");
        expect(formatSGDTarget(1234, "JPY")).toBe("¥1,234");
        expect(formatSGDCompact(2_500, "EUR")).toBe("€2.5k");
    });
});

describe("currencyConverter with household base currency", () => {
    beforeEach(() => {
        localStorage.clear();
        resetHouseholdLocale();
    });

    afterEach(() => {
        resetHouseholdLocale();
        vi.unstubAllGlobals();
    });

    it("uses USD as base currency when configured", async () => {
        setHouseholdLocale({ currency: "USD" });

        expect(getDefaultRate("USD")).toBe(1);
        expect(getCachedRates().USD).toBe(1);
        expect(convertToSGD(50, "USD")).toEqual({
            amountInSGD: 50,
            exchangeRate: 1,
        });
        expect(buildExpenseFxFields(50, "USD")).toEqual({
            amount: 50,
            original_amount: null,
            original_currency: "USD",
            exchange_rate: null,
        });
        expect(buildExpenseFxFields(1500, "JPY", 150)).toEqual({
            amount: 10,
            original_amount: 1500,
            original_currency: "JPY",
            exchange_rate: 150,
        });
        expect(formatForeignAmount(100, "")).toBe("$100.00");

        const fetchMock = vi.fn().mockResolvedValue({
            ok: true,
            json: async () => ({
                time_last_update_unix: 1793750400,
                rates: { SGD: 1.32, JPY: 152.4 },
            }),
        });
        vi.stubGlobal("fetch", fetchMock);

        const rates = await refreshExchangeRates();
        expect(fetchMock).toHaveBeenCalledWith(
            "https://open.er-api.com/v6/latest/USD",
        );
        expect(rates.SGD).toBe(1.32);
        expect(rates.JPY).toBe(152.4);
        expect(getRateStatus().source).toBe("live");
    });

    it("rounds zero-decimal base currencies cleanly", () => {
        setHouseholdLocale({ currency: "JPY" });
        // 1 JPY = 0.00665 USD -> 10 USD = 1503.759... -> rounds to 1504 JPY
        expect(convertToSGD(10, "USD", 0.00665)).toEqual({
            amountInSGD: 1504,
            exchangeRate: 0.00665,
        });
    });
});

describe("timezone utilities with household timezone", () => {
    afterEach(() => {
        resetHouseholdLocale();
        vi.useRealTimers();
    });

    it("keeps SGD/SGT parity by default", () => {
        // 2026-10-29T16:30:00.000Z = 2026-10-30 00:30 SGT
        const instant = new Date("2026-10-29T16:30:00.000Z");
        expect(toSgtDateTime(instant)).toEqual({
            date: "2026-10-30",
            time: "00:30",
        });
        expect(toSgtDateString(instant)).toBe("2026-10-30");
        expect(sgtMinutesOfDay(instant)).toBe(30);
        expect(toSingaporeMonth("2026-10-31T16:30:00.000Z")).toBe("2026-11");
        expect(extractTimeFromISO("2026-10-29T06:30:00.000Z")).toBe("14:30");

        // 2026-10-31T15:59:59.000Z is 1 second before 2026-11-01 00:00:00 SGT
        expect(msUntilNextMonth(new Date("2026-10-31T15:59:59.000Z"))).toBe(
            1000,
        );
    });

    it("adapts sgTime, dateUtils, and bubby dates for non-SGT timezones", () => {
        // 2026-10-29T16:30:00.000Z = 2026-10-29 12:30 EDT (UTC-4)
        const instant = new Date("2026-10-29T16:30:00.000Z");
        setHouseholdLocale({ timezone: "America/New_York" });

        expect(toSgtDateTime(instant)).toEqual({
            date: "2026-10-29",
            time: "12:30",
        });
        expect(toSgtDateString(instant)).toBe("2026-10-29");
        expect(sgtMinutesOfDay(instant)).toBe(12 * 60 + 30);
        expect(toSingaporeMonth("2026-10-31T16:30:00.000Z")).toBe("2026-10");
        expect(extractTimeFromISO("2026-10-29T06:30:00.000Z")).toBe("02:30");

        // 2026-11-01 00:00:00 in America/New_York is EDT (UTC-4) = 04:00:00Z
        expect(msUntilNextMonth(new Date("2026-11-01T03:59:59.000Z"))).toBe(
            1000,
        );

        vi.useFakeTimers();
        vi.setSystemTime(new Date("2026-11-01T03:30:00.000Z")); // 2026-10-31 23:30 EDT
        expect(getCurrentMonth()).toBe("2026-10");
        expect(getTodayDateString()).toBe("2026-10-31");
        expect(getCurrentSingaporeTime()).toBe("23:30");
        expect(getSingaporeDate().getDate()).toBe(31);
    });
});
