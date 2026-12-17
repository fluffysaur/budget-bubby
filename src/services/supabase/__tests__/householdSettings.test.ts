import { afterEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SupabaseContext } from "../context";
import { SupabaseFinanceServiceImpl } from "../../supabaseFinanceService";
import { mockFinanceService } from "../../mockFinanceService";
import {
    getHouseholdCurrency,
    getHouseholdTimezone,
    resetHouseholdLocale,
} from "../../../lib/householdLocale";

function createHouseholdsQueryMock(
    handlers: Array<{
        selectColumns: string;
        result: {
            data: unknown;
            error: { code?: string; message?: string } | null;
        };
    }>,
) {
    const selectCalls: string[] = [];
    let callIdx = 0;

    const client = {
        from: vi.fn((table: string) => {
            if (table !== "households") {
                throw new Error(`Unexpected table: ${table}`);
            }
            return {
                select: vi.fn((cols: string) => {
                    selectCalls.push(cols);
                    const handler = handlers[callIdx++];
                    return {
                        limit: vi.fn(() => ({
                            maybeSingle: vi.fn(async () => {
                                if (!handler) {
                                    throw new Error(
                                        `Unexpected extra query for ${cols}`,
                                    );
                                }
                                expect(cols).toBe(handler.selectColumns);
                                return handler.result;
                            }),
                        })),
                    };
                }),
            };
        }),
    } as unknown as SupabaseClient;

    return { client, selectCalls };
}

describe("Household settings & Supabase timezone fallback", () => {
    afterEach(() => {
        resetHouseholdLocale();
        mockFinanceService.resetData();
    });

    it("loads currency and timezone from households and updates householdLocale", async () => {
        const { client } = createHouseholdsQueryMock([
            {
                selectColumns: "currency, timezone",
                result: {
                    data: { currency: "usd", timezone: "America/New_York" },
                    error: null,
                },
            },
        ]);

        const service = new SupabaseFinanceServiceImpl(client);
        const settings = await service.getHouseholdSettings();

        expect(settings).toEqual({
            currency: "USD",
            timezone: "America/New_York",
        });
        expect(getHouseholdCurrency()).toBe("USD");
        expect(getHouseholdTimezone()).toBe("America/New_York");
    });

    it.each([
        {
            name: "Postgres 42703",
            error: {
                code: "42703",
                message: "column households.timezone does not exist",
            },
        },
        {
            name: "PostgREST PGRST204",
            error: {
                code: "PGRST204",
                message:
                    "Could not find the 'timezone' column of 'households' in the schema cache",
            },
        },
        {
            name: "message mentioning timezone",
            error: {
                message: "column households.timezone does not exist",
            },
        },
    ])(
        "falls back gracefully to Asia/Singapore when timezone column is absent ($name)",
        async ({ error }) => {
            const { client, selectCalls } = createHouseholdsQueryMock([
                {
                    selectColumns: "currency, timezone",
                    result: { data: null, error },
                },
                {
                    selectColumns: "currency",
                    result: { data: { currency: "MYR" }, error: null },
                },
                {
                    selectColumns: "currency",
                    result: { data: { currency: "MYR" }, error: null },
                },
            ]);

            const ctx = new SupabaseContext(client);
            const first = await ctx.getHouseholdSettings();
            expect(first).toEqual({
                currency: "MYR",
                timezone: "Asia/Singapore",
            });
            expect(ctx.householdTimezoneColumnAvailable).toBe(false);
            expect(getHouseholdCurrency()).toBe("MYR");
            expect(getHouseholdTimezone()).toBe("Asia/Singapore");

            // Subsequent read skips probing the missing timezone column
            const second = await ctx.getHouseholdSettings();
            expect(second).toEqual({
                currency: "MYR",
                timezone: "Asia/Singapore",
            });
            expect(selectCalls).toEqual([
                "currency, timezone",
                "currency",
                "currency",
            ]);
        },
    );

    it("propagates non-missing-column errors", async () => {
        const { client } = createHouseholdsQueryMock([
            {
                selectColumns: "currency, timezone",
                result: {
                    data: null,
                    error: { code: "42501", message: "permission denied" },
                },
            },
        ]);

        const ctx = new SupabaseContext(client);
        await expect(ctx.getHouseholdSettings()).rejects.toMatchObject({
            code: "42501",
        });
    });

    it("exposes getHouseholdSettings on MockFinanceService", async () => {
        mockFinanceService.state.household.currency = "EUR";
        mockFinanceService.state.household.timezone = "Europe/London";

        const settings = await mockFinanceService.getHouseholdSettings();
        expect(settings).toEqual({
            currency: "EUR",
            timezone: "Europe/London",
        });
        expect(getHouseholdCurrency()).toBe("EUR");
        expect(getHouseholdTimezone()).toBe("Europe/London");
    });
});
