import { describe, it, expect, vi, beforeAll } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
    handleCapture,
    createSupabaseCaptureDeps,
    resolveCapturedAt,
    deriveChannel,
    shouldReplaceMerchant,
    type CaptureDeps,
    type CaptureRequest,
    type RecentCaptureRow,
} from "../src/server/captureExpense";
import { generateCaptureToken } from "../src/lib/capture/token";

const NOW = new Date("2026-11-05T04:00:00Z");
let token: string;
let hash: string;

beforeAll(async () => {
    ({ token, hash } = await generateCaptureToken());
});

function makeDeps(overrides: Partial<CaptureDeps> = {}) {
    const deps = {
        findToken: vi.fn(async (h: string) =>
            h === hash
                ? { id: "tok-1", member_id: "m1", household_id: "hh" }
                : null,
        ),
        countRecentByToken: vi.fn(async () => 0),
        findRule: vi.fn(async () => null),
        findLikelyDuplicate: vi.fn(async () => null),
        findRecentCaptures: vi.fn(async (): Promise<RecentCaptureRow[]> => []),
        updateCapturedItem: vi.fn(async () => {}),
        insertItem: vi.fn(async () => ({ id: "item-1" })),
        findByIdempotencyKey: vi.fn(async () => null),
        countPending: vi.fn(async () => 3),
        touchToken: vi.fn(async () => {}),
        now: () => NOW,
        ...overrides,
    };
    return deps;
}

function req(
    body: unknown,
    over: Partial<CaptureRequest> = {},
): CaptureRequest {
    return {
        method: "POST",
        authorization: `Bearer ${token}`,
        bodyText: typeof body === "string" ? body : JSON.stringify(body),
        ...over,
    };
}

const valid = {
    amount: "S$12.50",
    merchant: "GRAB*FOOD 8812",
    card: "DBS Altitude",
    timestamp: "2026-11-05T12:00:00+08:00",
};

describe("handleCapture", () => {
    it("rejects non-POST methods", async () => {
        const deps = makeDeps();
        expect(
            (await handleCapture(deps, req(valid, { method: "GET" }))).status,
        ).toBe(405);
        expect(
            (await handleCapture(deps, req(valid, { method: "OPTIONS" })))
                .status,
        ).toBe(405);
    });

    it("401s malformed tokens without a DB hit, and unknown/revoked tokens identically", async () => {
        const deps = makeDeps();
        const bad = await handleCapture(
            deps,
            req(valid, { authorization: "Bearer nope" }),
        );
        expect(bad).toEqual({ status: 401, body: { error: "unauthorized" } });
        expect(deps.findToken).not.toHaveBeenCalled();

        const other = await generateCaptureToken();
        const unknown = await handleCapture(
            deps,
            req(valid, { authorization: `Bearer ${other.token}` }),
        );
        expect(unknown).toEqual(bad);
    });

    it("413s oversized bodies", async () => {
        const res = await handleCapture(
            makeDeps(),
            req({ ...valid, pad: "x".repeat(5000) }),
        );
        expect(res.status).toBe(413);
    });

    it("rate limits per minute and per day", async () => {
        const minute = makeDeps({ countRecentByToken: vi.fn(async () => 10) });
        expect(await handleCapture(minute, req(valid))).toEqual({
            status: 429,
            body: { error: "rate_limited", retry_after: 60 },
        });
        const day = makeDeps({
            countRecentByToken: vi.fn(async (_id: string, since: string) =>
                since > new Date(NOW.getTime() - 120_000).toISOString()
                    ? 1
                    : 150,
            ),
        });
        expect((await handleCapture(day, req(valid))).body).toEqual({
            error: "rate_limited",
            retry_after: 3600,
        });
    });

    it("400s per field", async () => {
        const deps = makeDeps();
        expect((await handleCapture(deps, req("{not json"))).body).toEqual({
            error: "invalid_json",
        });
        expect((await handleCapture(deps, req("[1]"))).body).toEqual({
            error: "invalid_json",
        });
        expect(
            (await handleCapture(deps, req({ ...valid, amount: "abc" }))).body,
        ).toEqual({ error: "invalid_amount" });
        expect(
            (await handleCapture(deps, req({ ...valid, merchant: "  " }))).body,
        ).toEqual({ error: "invalid_merchant" });
        expect(deps.insertItem).not.toHaveBeenCalled();
    });

    it("ignores refunds and ignore-rule merchants", async () => {
        const deps = makeDeps({
            findRule: vi.fn(async () => ({
                action: "ignore" as const,
                category_id: null,
            })),
        });
        expect(await handleCapture(deps, req(valid))).toEqual({
            status: 200,
            body: { status: "ignored" },
        });
        expect(
            await handleCapture(makeDeps(), req({ ...valid, amount: "-5.00" })),
        ).toEqual({
            status: 200,
            body: { status: "ignored" },
        });
        expect(deps.insertItem).not.toHaveBeenCalled();
    });

    it("captures with the right row and touches the token", async () => {
        const deps = makeDeps({
            findRule: vi.fn(async () => ({
                action: "categorise" as const,
                category_id: "cat-food",
            })),
            findLikelyDuplicate: vi.fn(async () => "exp-9"),
        });
        const res = await handleCapture(
            deps,
            req({ ...valid, source: "Wallet" }),
        );
        expect(res).toEqual({
            status: 201,
            body: { status: "captured", id: "item-1", inboxCount: 3 },
        });
        // Counts the token owner's pending items, not the household's
        expect(deps.countPending).toHaveBeenCalledWith("m1");
        const row = vi.mocked(deps.insertItem).mock.calls[0][0];
        expect(row).toMatchObject({
            household_id: "hh",
            member_id: "m1",
            token_id: "tok-1",
            source: "wallet",
            merchant: "Grab*Food 8812",
            merchant_key: "grab food",
            amount: 12.5,
            currency: "SGD",
            raw_amount: "S$12.50",
            card_name: "DBS Altitude",
            captured_at: "2026-11-05T04:00:00.000Z",
            suggested_category_id: "cat-food",
            likely_duplicate_of: "exp-9",
        });
        expect(row.idempotency_key).toMatch(/^[0-9a-f]{64}$/);
        expect(deps.findLikelyDuplicate).toHaveBeenCalledWith({
            memberId: "m1",
            amount: 12.5,
            currency: "SGD",
            dateFrom: "2026-11-04",
            dateTo: "2026-11-06",
        });
        expect(deps.touchToken).toHaveBeenCalledWith(
            "tok-1",
            NOW.toISOString(),
        );
    });

    it("accepts the generic Android-style body (number amount, occurred_at)", async () => {
        const deps = makeDeps();
        const res = await handleCapture(
            deps,
            req({
                amount: 4.99,
                currency: "usd",
                merchant: "Steam",
                occurred_at: "2026-11-05T03:30:00Z",
                source: "android",
            }),
        );
        expect(res.status).toBe(201);
        expect(vi.mocked(deps.insertItem).mock.calls[0][0]).toMatchObject({
            amount: 4.99,
            currency: "USD",
            raw_amount: null,
            source: "android",
            captured_at: "2026-11-05T03:30:00.000Z",
        });
    });

    it("returns duplicate when the idempotent insert conflicts", async () => {
        const deps = makeDeps({
            insertItem: vi.fn(async () => null),
            findByIdempotencyKey: vi.fn(async () => ({ id: "item-0" })),
        });
        expect(await handleCapture(deps, req(valid))).toEqual({
            status: 200,
            body: { status: "duplicate", id: "item-0" },
        });
    });

    it("503s before the migration and 500s on other errors", async () => {
        const missing = makeDeps({
            findToken: vi.fn(async () => {
                throw { code: "42P01" };
            }),
        });
        expect(await handleCapture(missing, req(valid))).toEqual({
            status: 503,
            body: { error: "not_ready" },
        });
        const spy = vi.spyOn(console, "error").mockImplementation(() => {});
        const broken = makeDeps({
            insertItem: vi.fn(async () => {
                throw new Error("boom");
            }),
        });
        expect(await handleCapture(broken, req(valid))).toEqual({
            status: 500,
            body: { error: "server_error" },
        });
        expect(JSON.stringify(spy.mock.calls)).not.toContain(token);
        spy.mockRestore();
    });
});

describe("handleCapture with raw_text", () => {
    const sms =
        "Your DBS card ending 1234 was used for SGD12.50 on 05 Nov 11:58 at GRAB*FOOD. If unauthorised, call 1800 111 1111.";

    it("captures amount, merchant, time and bank from the alert", async () => {
        const deps = makeDeps();
        const res = await handleCapture(
            deps,
            req({ raw_text: sms, source: "sms" }),
        );
        expect(res.status).toBe(201);
        expect(vi.mocked(deps.insertItem).mock.calls[0][0]).toMatchObject({
            source: "sms",
            merchant: "Grab*Food",
            merchant_key: "grab food",
            amount: 12.5,
            currency: "SGD",
            raw_amount: "SGD12.50",
            card_name: "DBS ••1234",
            captured_at: "2026-11-05T03:58:00.000Z",
        });
    });

    it("lets explicit fields win over the parsed text", async () => {
        const deps = makeDeps();
        await handleCapture(
            deps,
            req({
                raw_text: sms,
                merchant: "Grab Food",
                card: "DBS Altitude",
                occurred_at: "2026-11-05T03:59:30Z",
            }),
        );
        expect(vi.mocked(deps.insertItem).mock.calls[0][0]).toMatchObject({
            merchant: "Grab Food",
            card_name: "DBS Altitude",
            captured_at: "2026-11-05T03:59:30.000Z",
        });
    });

    it("falls back to a bank label when no merchant is named", async () => {
        const deps = makeDeps();
        await handleCapture(
            deps,
            req({ raw_text: "OCBC: SGD 6.00 was debited from your account." }),
        );
        expect(vi.mocked(deps.insertItem).mock.calls[0][0].merchant).toBe(
            "OCBC alert",
        );
    });

    it("ignores OTPs, declined charges and incoming transfers without inserting", async () => {
        const deps = makeDeps();
        for (const [text, reason] of [
            ["Your OTP for SGD 12.50 at GRAB*FOOD is 123456.", "otp"],
            ["Your card transaction of SGD 8.00 was declined.", "declined"],
            ["You have received SGD 25.00 via PayNow.", "incoming"],
        ]) {
            expect(
                await handleCapture(
                    deps,
                    req({ raw_text: text, amount: "SGD 1.00", merchant: "x" }),
                ),
            ).toEqual({ status: 200, body: { status: "ignored", reason } });
        }
        expect(deps.insertItem).not.toHaveBeenCalled();
    });

    it("ignores text that is not a charge", async () => {
        const res = await handleCapture(
            makeDeps(),
            req({ raw_text: "Your statement is ready." }),
        );
        expect(res.body).toEqual({ status: "ignored", reason: "not_a_charge" });
    });

    it("merges cross-channel alerts 1-to-1 when amount and card last-4 match within 2 min", async () => {
        const deps = makeDeps({
            findRecentCaptures: vi.fn(async () => [
                {
                    id: "item-wallet",
                    source: "wallet",
                    merchant: "Citibank alert",
                    card_name: "Citi Rewards ••1234",
                    status: "pending",
                },
            ]),
        });
        const citiSms =
            "There was a charge of SGD12.50 on your Card ending 1234 by SAMPLE CAFE*132767545 Singapore SGP on 05/11/26 11:58.";
        const res = await handleCapture(
            deps,
            req({
                raw_text: citiSms,
                app: "Google Messages",
                sender: "CitibankSG",
                source: "android",
            }),
        );
        expect(res).toEqual({
            status: 200,
            body: { status: "duplicate", id: "item-wallet" },
        });
        expect(deps.findRecentCaptures).toHaveBeenCalledWith({
            memberId: "m1",
            amount: 12.5,
            currency: "SGD",
            fromIso: "2026-11-05T03:56:00.000Z",
            toIso: "2026-11-05T04:00:00.000Z",
        });
        expect(deps.updateCapturedItem).toHaveBeenCalledWith(
            "item-wallet",
            "m1",
            {
                source: "messages_wallet",
                merchant: "Sample Cafe",
                merchant_key: "sample cafe",
            },
        );
        expect(deps.insertItem).not.toHaveBeenCalled();
        expect(deps.touchToken).toHaveBeenCalled();
    });

    it("derives channel from app (wallet / messages / bank), ignoring source", async () => {
        expect(deriveChannel("Google Wallet", "", "android")).toBe("wallet");
        expect(
            deriveChannel("com.google.android.apps.walletnfcrel", "", "api"),
        ).toBe("wallet");
        expect(deriveChannel("Google Messages", "", "android")).toBe(
            "messages",
        );
        expect(deriveChannel("Citibank SG", "", "android")).toBe("bank");
        expect(deriveChannel("", "CitibankSG", "android")).toBe("messages");
        expect(deriveChannel("", "", "Wallet")).toBe("wallet");

        const deps = makeDeps();
        const res = await handleCapture(
            deps,
            req({
                raw_text: "$12.50 with Citi Rewards ••1234",
                title: "SAMPLE CAFE",
                app: "Google Wallet",
                source: "macro",
            }),
        );
        expect(res.status).toBe(201);
        expect(vi.mocked(deps.insertItem).mock.calls[0][0]).toMatchObject({
            source: "wallet",
            merchant: "Sample Cafe",
            amount: 12.5,
            currency: "SGD",
            card_name: "Citi Rewards ••1234",
        });
    });

    it("never merges same-channel alerts except a byte-identical repeat of raw_text", async () => {
        const uobSms1 =
            "A transaction of SGD 12.50 was made with your UOB Card ending 1234 on 05/11/26 at DEMO CAFE. Ref 111.";
        const uobSms2 =
            "A transaction of SGD 12.50 was made with your UOB Card ending 1234 on 05/11/26 at DEMO CAFE. Ref 222.";

        // Different wording on same channel -> kept as separate item even though
        // a recent messages capture with same amount & card last-4 exists
        const depsDifferent = makeDeps({
            findRecentCaptures: vi.fn(async () => [
                {
                    id: "item-sms-1",
                    source: "messages",
                    merchant: "Demo Cafe",
                    card_name: "UOB ••1234",
                    status: "pending",
                },
            ]),
        });
        const res2 = await handleCapture(
            depsDifferent,
            req({ raw_text: uobSms2, app: "Messages", source: "macro" }),
        );
        expect(res2.status).toBe(201);
        expect(depsDifferent.insertItem).toHaveBeenCalledTimes(1);

        // Byte-identical repeat on same channel -> deduped via idempotency_key
        const depsRepeat = makeDeps({
            findByIdempotencyKey: vi.fn(async () => ({ id: "item-sms-1" })),
        });
        const resRepeat = await handleCapture(
            depsRepeat,
            req({ raw_text: uobSms1, app: "Messages", source: "macro" }),
        );
        expect(resRepeat).toEqual({
            status: 200,
            body: { status: "duplicate", id: "item-sms-1" },
        });
        expect(depsRepeat.insertItem).not.toHaveBeenCalled();
    });

    it("enforces at most one merge per channel (second alert on an already-merged channel is kept)", async () => {
        const deps = makeDeps({
            findRecentCaptures: vi.fn(async () => [
                {
                    id: "item-merged",
                    source: "bank_wallet",
                    merchant: "Sample Cafe",
                    card_name: "Citi Rewards ••1234",
                    status: "pending",
                },
            ]),
        });
        const citiApp2 =
            "There was a charge of SGD12.50 on your Card ending 1234 by SAMPLE CAFE Singapore SGP on 05/11/26 11:59.";
        const res = await handleCapture(
            deps,
            req({
                raw_text: citiApp2,
                app: "Citibank SG",
                source: "macro",
            }),
        );
        expect(res.status).toBe(201);
        expect(deps.insertItem).toHaveBeenCalledTimes(1);
        expect(deps.updateCapturedItem).not.toHaveBeenCalled();
    });

    it("keeps alerts with no card digits and flags them as possible duplicates", async () => {
        const deps = makeDeps({
            findRecentCaptures: vi.fn(async () => [
                {
                    id: "item-wallet",
                    source: "wallet",
                    merchant: "Sample Cafe",
                    card_name: "DBS ••1234",
                    status: "pending",
                },
            ]),
        });
        const res = await handleCapture(
            deps,
            req({
                raw_text: "DBS: SGD 12.50 was debited from your account.",
                app: "digibank",
                source: "macro",
            }),
        );
        expect(res).toEqual({
            status: 201,
            body: {
                status: "captured",
                id: "item-1",
                inboxCount: 3,
                possibleDuplicateOf: "item-wallet",
            },
        });
        expect(deps.insertItem).toHaveBeenCalledTimes(1);
        expect(deps.updateCapturedItem).not.toHaveBeenCalled();
    });

    it("applies best-name-wins only on pending items and never modifies confirmed items", async () => {
        expect(shouldReplaceMerchant("Citibank alert", "Sample Cafe")).toBe(
            true,
        );
        expect(shouldReplaceMerchant("Sample", "Sample Cafe")).toBe(true);
        expect(shouldReplaceMerchant("Sample Cafe", "Sample")).toBe(false);
        expect(shouldReplaceMerchant("Sample Cafe", "Other Place")).toBe(false);
        expect(shouldReplaceMerchant("Sample Cafe", "Citibank alert")).toBe(
            false,
        );

        // Longer prefix replaces pending merchant
        const pendingDeps = makeDeps({
            findRecentCaptures: vi.fn(async () => [
                {
                    id: "item-1",
                    source: "wallet",
                    merchant: "Sample",
                    card_name: "Citi Rewards ••1234",
                    status: "pending",
                },
            ]),
        });
        await handleCapture(
            pendingDeps,
            req({
                raw_text:
                    "There was a charge of SGD12.50 on your Card ending 1234 by SAMPLE CAFE Singapore SGP on 05/11/26 11:58.",
                app: "Citibank SG",
            }),
        );
        expect(pendingDeps.updateCapturedItem).toHaveBeenCalledWith(
            "item-1",
            "m1",
            {
                source: "bank_wallet",
                merchant: "Sample Cafe",
                merchant_key: "sample cafe",
            },
        );

        // Confirmed item is never updated
        const confirmedDeps = makeDeps({
            findRecentCaptures: vi.fn(async () => [
                {
                    id: "item-confirmed",
                    source: "wallet",
                    merchant: "Citibank alert",
                    card_name: "Citi Rewards ••1234",
                    status: "confirmed",
                },
            ]),
        });
        const confirmedRes = await handleCapture(
            confirmedDeps,
            req({
                raw_text:
                    "There was a charge of SGD12.50 on your Card ending 1234 by SAMPLE CAFE Singapore SGP on 05/11/26 11:58.",
                app: "Citibank SG",
            }),
        );
        expect(confirmedRes).toEqual({
            status: 200,
            body: { status: "duplicate", id: "item-confirmed" },
        });
        expect(confirmedDeps.updateCapturedItem).not.toHaveBeenCalled();
    });

    it("accepts multi-line MacroDroid JSON and uses title/app/sender context", async () => {
        const deps = makeDeps();
        const rawJsonWithLiteralNewlines =
            '{\n  "raw_text": "Amount: SGD 18.00\nTo: CASEY PLACEHOLDER",\n  "title": "Payment Alert",\n  "app": "digibank",\n  "source": "bank"\n}';
        const res = await handleCapture(
            deps,
            req(rawJsonWithLiteralNewlines),
        );
        expect(res.status).toBe(201);
        expect(vi.mocked(deps.insertItem).mock.calls[0][0]).toMatchObject({
            source: "bank",
            merchant: "Casey Placeholder",
            amount: 18,
            currency: "SGD",
            card_name: "DBS",
        });
    });
});

describe("resolveCapturedAt", () => {
    it("falls back to now for missing, bad or out-of-window stamps", () => {
        expect(resolveCapturedAt(undefined, NOW)).toBe(NOW);
        expect(resolveCapturedAt("garbage", NOW)).toBe(NOW);
        expect(resolveCapturedAt("2026-10-01T00:00:00Z", NOW)).toBe(NOW);
        expect(resolveCapturedAt("2026-11-05T05:00:00Z", NOW)).toBe(NOW);
        expect(
            resolveCapturedAt("2026-11-05T04:05:00Z", NOW).toISOString(),
        ).toBe("2026-11-05T04:05:00.000Z");
    });
});

describe("createSupabaseCaptureDeps", () => {
    it("exposes only the scoped methods and touches only capture tables", async () => {
        const tables: string[] = [];
        const builder: Record<string, unknown> = {};
        for (const m of [
            "select",
            "eq",
            "neq",
            "is",
            "gte",
            "lte",
            "limit",
            "upsert",
            "update",
            "maybeSingle",
        ]) {
            builder[m] = () => builder;
        }
        builder.then = (resolve: (v: unknown) => unknown) =>
            Promise.resolve({ data: null, error: null, count: 0 }).then(
                resolve,
            );
        const client = {
            from: (t: string) => {
                tables.push(t);
                return builder;
            },
        } as unknown as SupabaseClient;

        const deps = createSupabaseCaptureDeps(client);
        expect(Object.keys(deps).sort()).toEqual(
            [
                "countPending",
                "countRecentByToken",
                "findByIdempotencyKey",
                "findLikelyDuplicate",
                "findRecentCaptures",
                "findRule",
                "findToken",
                "insertItem",
                "now",
                "touchToken",
                "updateCapturedItem",
            ].sort(),
        );

        await deps.findToken("x");
        await deps.countRecentByToken("t", "s");
        await deps.findRule("h", "k");
        await deps.findLikelyDuplicate({
            memberId: "m",
            amount: 1,
            currency: "SGD",
            dateFrom: "a",
            dateTo: "b",
        });
        await deps.findRecentCaptures({
            memberId: "m",
            amount: 1,
            currency: "SGD",
            fromIso: "a",
            toIso: "b",
        });
        await deps.updateCapturedItem("id-1", "m", { source: "bank_wallet" });
        await deps.insertItem({} as never);
        await deps.findByIdempotencyKey("m", "k");
        await deps.countPending("m");
        await deps.touchToken("t", "n");
        expect(new Set(tables)).toEqual(
            new Set([
                "capture_tokens",
                "inbox_items",
                "merchant_rules",
                "expenses",
            ]),
        );
    });
});

describe("handleCapture card payments (#426)", () => {
    const payerAlert = {
        raw_text:
            "We transferred SGD 1,234.56 from your 360 Account to My Citi Rewards (-001234).",
        app: "OCBC",
    };
    const cardAlert = {
        raw_text:
            "We have received a payment of SGD1,234.56 to your Citi Rewards Card ending 1234. Thank you.",
        app: "Citi Mobile",
    };

    it("inserts a pending card payment on the payer channel without spend checks", async () => {
        const deps = makeDeps();
        const res = await handleCapture(deps, req(payerAlert));
        expect(res.status).toBe(201);
        expect(deps.findRule).not.toHaveBeenCalled();
        expect(deps.findLikelyDuplicate).not.toHaveBeenCalled();
        expect(deps.insertItem).toHaveBeenCalledWith(
            expect.objectContaining({
                kind: "card_payment",
                source: "payer",
                merchant: "Citi Rewards",
                card_name: "Citi Rewards ••1234",
                amount: 1234.56,
                likely_duplicate_of: null,
                suggested_category_id: null,
            }),
        );
    });

    it("looks for the other side within 10 minutes", async () => {
        const deps = makeDeps();
        await handleCapture(deps, req(cardAlert));
        expect(deps.findRecentCaptures).toHaveBeenCalledWith(
            expect.objectContaining({
                fromIso: "2026-11-05T03:50:00.000Z",
                toIso: "2026-11-05T04:10:00.000Z",
            }),
        );
        expect(deps.insertItem).toHaveBeenCalledWith(
            expect.objectContaining({ source: "card", merchant: "Citibank card" }),
        );
    });

    it("merges a card-side alert into the payer side and keeps the payer's name", async () => {
        const deps = makeDeps({
            findRecentCaptures: vi.fn(async () => [
                {
                    id: "item-payer",
                    source: "payer",
                    merchant: "Citi Rewards",
                    card_name: "Citi Rewards ••1234",
                    status: "pending",
                    kind: "card_payment",
                },
            ]),
        });
        const res = await handleCapture(deps, req(cardAlert));
        expect(res).toEqual({
            status: 200,
            body: { status: "duplicate", id: "item-payer" },
        });
        expect(deps.updateCapturedItem).toHaveBeenCalledWith(
            "item-payer",
            "m1",
            { source: "card_payer" },
        );
        expect(deps.insertItem).not.toHaveBeenCalled();
    });

    it("merges a payer side with no digits by bank and adds the card's last 4", async () => {
        const deps = makeDeps({
            findRecentCaptures: vi.fn(async () => [
                {
                    id: "item-card",
                    source: "card",
                    merchant: "Citibank card",
                    card_name: "Citibank ••1234",
                    status: "pending",
                    kind: "card_payment",
                },
            ]),
        });
        await handleCapture(
            deps,
            req({
                raw_text:
                    "OCBC: You have transferred SGD 1,234.56 to Citi Rewards card.",
            }),
        );
        expect(deps.updateCapturedItem).toHaveBeenCalledWith(
            "item-card",
            "m1",
            {
                source: "card_payer",
                merchant: "Citi Rewards card",
                merchant_key: "citi rewards card",
                card_name: "Citi Rewards card ••1234",
            },
        );
    });

    it("never merges two alerts from the same side, a different card, or an expense", async () => {
        const deps = makeDeps({
            findRecentCaptures: vi.fn(async () => [
                {
                    id: "same-side",
                    source: "card",
                    merchant: "Citibank card",
                    card_name: "Citibank ••1234",
                    status: "pending",
                    kind: "card_payment",
                },
                {
                    id: "other-card",
                    source: "payer",
                    merchant: "Citi PremierMiles",
                    card_name: "Citi PremierMiles ••5678",
                    status: "pending",
                    kind: "card_payment",
                },
                {
                    id: "expense",
                    source: "wallet",
                    merchant: "Sample Shop",
                    card_name: "Citi Rewards ••1234",
                    status: "pending",
                },
            ]),
        });
        const res = await handleCapture(deps, req(cardAlert));
        expect(res.status).toBe(201);
        expect(deps.updateCapturedItem).not.toHaveBeenCalled();
        expect(deps.insertItem).toHaveBeenCalled();
    });

    it("never merges a charge into a card payment", async () => {
        const deps = makeDeps({
            findRecentCaptures: vi.fn(async () => [
                {
                    id: "payment",
                    source: "payer",
                    merchant: "Citi Rewards",
                    card_name: "Citi Rewards ••1234",
                    status: "pending",
                    kind: "card_payment",
                },
            ]),
        });
        const res = await handleCapture(
            deps,
            req({
                raw_text:
                    "There was a charge of SGD12.50 on your Card ending 1234 by SAMPLE CAFE on 05/11/26 11:58.",
                app: "Google Wallet",
            }),
        );
        expect(res.status).toBe(201);
        expect(deps.updateCapturedItem).not.toHaveBeenCalled();
        expect(deps.insertItem).toHaveBeenCalledWith(
            expect.not.objectContaining({ kind: "card_payment" }),
        );
    });
});
