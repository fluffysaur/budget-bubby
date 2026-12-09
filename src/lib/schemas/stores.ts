/**
 * Schemas for multi-field localStorage stores. Each field falls back to
 * absent on its own (`opt`), so one bad value never wipes the whole store.
 * Unknown keys pass through (`looseObject`) so a newer build's data survives
 * a write from an older one.
 */

import { z } from "zod";

/** An optional field that reads as absent when it fails its schema. */
function opt<T extends z.ZodType>(schema: T) {
    return schema.optional().catch(undefined);
}

const stringList = z.array(z.string());
const stringListByKey = z.record(z.string(), stringList);

/** Strings only; other entries are dropped. */
export const stringsOnlySchema = z
    .array(z.unknown())
    .transform((xs) => xs.filter((x): x is string => typeof x === "string"));

/** Record of string values; other entries are dropped. */
export const stringRecordSchema = z
    .record(z.string(), z.unknown())
    .transform((rec) => {
        const out: Record<string, string> = {};
        for (const [key, value] of Object.entries(rec)) {
            if (typeof value === "string") out[key] = value;
        }
        return out;
    });

const snackSchema = z.looseObject({
    id: z.string(),
    week: z.string(),
    earnedAt: z.string().optional(),
    quests: stringList.optional(),
    earnedBy: z.string().optional(),
});

/** `bb_bubby_v2`: see src/lib/bubby/storage.ts for what each field holds. */
export const bubbyStoreSchema = z.looseObject({
    petDays: opt(stringListByKey),
    petTargets: opt(stringListByKey),
    exercise: opt(stringListByKey),
    exerciseBy: opt(z.record(z.string(), stringListByKey)),
    snacks: opt(z.array(snackSchema)),
    lastBody: opt(z.string()),
    lastBodies: opt(z.record(z.string(), z.string())),
    lastMood: opt(z.string()),
    lastGreetingAt: opt(z.number()),
    recapSeenWeek: opt(z.string()),
    celebrated: opt(stringList),
    snapshot: opt(z.object({ body: z.string(), mood: z.string() })),
    roster: opt(z.array(z.string().nullable())),
});

const onboardingTaskId = z.enum(["budget", "account", "expense", "plan"]);

/** Onboarding progress: see src/lib/onboarding.ts. */
export const onboardingStoreSchema = z.looseObject({
    seen: opt(z.boolean()),
    completedTasks: opt(z.array(onboardingTaskId)),
    completedTasksByMember: opt(
        z.record(z.string(), z.array(onboardingTaskId)),
    ),
    hatched: opt(z.boolean()),
    hatchedByMember: opt(z.record(z.string(), z.string())),
    rewarded: opt(z.boolean()),
});

const optBool = opt(z.boolean());
const optNumber = opt(z.number());
const optString = opt(z.string());

/**
 * Cached notification prefs (`bb_notif_prefs_<memberId>`). A bad field is
 * dropped, and the caller lays what is left over the defaults.
 */
export const notificationPrefsCacheSchema = z
    .looseObject({
        id: optString,
        household_id: optString,
        member_id: optString,
        push_enabled: optBool,
        sound_enabled: optBool,
        haptics_enabled: optBool,
        cc_payment_due: optBool,
        cc_missing_statement: optBool,
        streak_and_logging: optBool,
        monthly_balance_updates: optBool,
        partner_shared_spend: optBool,
        budget_limit_alerts: optBool,
        recurring_bills_due: optBool,
        goal_pacing_alerts: optBool,
        monthly_budget_review: optBool,
        allocation_funding_alerts: optBool,
        cc_due_days_before: optNumber,
        cc_due_reminder_days: opt(z.array(z.number())),
        budget_warning_pct: optNumber,
        settlement_threshold_sgd: optNumber,
        checkin_time: optString,
        quiet_hours_start: optString,
        quiet_hours_end: optString,
        payday_day: optNumber,
        funding_nudge_offset_days: optNumber,
        updated_at: optString,
    })
    .transform((prefs) =>
        Object.fromEntries(
            Object.entries(prefs).filter(([, value]) => value !== undefined),
        ),
    );

/** One device-local notification log entry. */
const notificationLogEntrySchema = z.object({
    reminder_key: z.string(),
    type: z.string(),
    sent_at: z.string().nullish(),
    read_at: z.string().nullish(),
    dismissed_at: z.string().nullish(),
    created_at: z.string().optional(),
});

/** `bb_notif_log_<memberId>`: reminder key -> entry. Bad entries are dropped. */
export const notificationLogSchema = z
    .record(z.string(), z.unknown())
    .transform((rec) => {
        const out: Record<string, z.output<typeof notificationLogEntrySchema>> =
            {};
        for (const [key, value] of Object.entries(rec)) {
            const entry = notificationLogEntrySchema.safeParse(value);
            if (entry.success) out[key] = entry.data;
        }
        return out;
    });

/** The parts of cached notification prefs that device-local helpers peek at. */
export const notifPrefsPeekSchema = z.looseObject({
    checkin_time: opt(z.string().nullable()),
    haptics_enabled: opt(z.boolean()),
    sound_enabled: opt(z.boolean()),
});
