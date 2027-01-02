import { describe, it, expect } from "vitest";
import {
    applyNotificationLog,
    buildNotifications,
    type NotificationInputs,
} from "../notifications";
import {
    checkBudgetLimitReminders,
    checkCreditCardDueReminders,
    type AppReminder,
} from "../reminders/rules";
import type {
    CreditCardStatement,
    MonthlyBudgetDetail,
    NotificationLogEntry,
} from "../../types/finance";

const MEMBER = "mem-1";
const TODAY = "2026-11-12";

const reminder = (
    type: AppReminder["type"],
    extra: Partial<AppReminder> = {},
): AppReminder => ({
    id: `reminder-${type}`,
    type,
    title: type,
    message: "",
    severity: "info",
    actionLabel: "Go",
    actionType: "view_budget",
    ...extra,
});

const bill = (cardId: string, daysUntilDue: number) =>
    reminder("credit_card_due", {
        id: `bill-${cardId}`,
        data: { cardId, month: "2026-10", daysUntilDue },
    });

const build = (input: Partial<NotificationInputs> = {}) =>
    buildNotifications({
        memberId: MEMBER,
        today: TODAY,
        reminders: [],
        ...input,
    });

const inbox = (pendingCount: number) => ({
    available: true,
    pendingCount,
    pendingTotalSgd: 68.45,
    oldestCapturedAt: null,
});

describe("buildNotifications", () => {
    it("puts To sort first, then bills due now, overspends and later bills", () => {
        const ids = build({
            inbox: inbox(3),
            reminders: [
                reminder("goal_pacing"),
                reminder("budget_limit", { id: "near", severity: "warning" }),
                bill("later", 6),
                reminder("budget_limit", {
                    id: "over-small",
                    severity: "alert",
                    data: { over: 5 },
                }),
                reminder("budget_limit", {
                    id: "over-big",
                    severity: "alert",
                    data: { over: 50 },
                }),
                bill("tomorrow", 1),
                bill("overdue", -9),
            ],
        }).map((n) => n.id);
        expect(ids).toEqual([
            `to-sort-${MEMBER}-${TODAY}`,
            "bill-overdue",
            "bill-tomorrow",
            "over-big",
            "over-small",
            "bill-later",
            "near",
            "reminder-goal_pacing",
        ]);
    });

    it("keeps To sort until everything is sorted", () => {
        const [toSort] = build({ inbox: inbox(3) });
        expect(toSort).toMatchObject({
            title: "3 to sort",
            meta: "S$68.45 waiting",
            canDismiss: false,
            action: { kind: "sort" },
        });
        expect(build({ inbox: inbox(0) })).toEqual([]);
        expect(build({ inbox: { ...inbox(3), available: false } })).toEqual([]);
    });

    it("lists captures once, not again as a reminder", () => {
        const rows = build({
            inbox: inbox(3),
            reminders: [reminder("inbox_pending")],
        });
        expect(rows).toHaveLength(1);
    });

    it("leaves out a card's statement reminder when its bill is listed", () => {
        const statement = (cardId: string) =>
            reminder("credit_card_missing_stmt", {
                id: `stmt-${cardId}`,
                data: { cardId, month: "2026-10" },
            });
        const ids = build({
            reminders: [bill("a", 3), statement("a"), statement("b")],
        }).map((n) => n.id);
        expect(ids).toEqual(["bill-a", "stmt-b"]);
    });

    it("groups what asks for something apart from news", () => {
        const groups = Object.fromEntries(
            build({
                reminders: [
                    reminder("settlement_due", {
                        id: "i-owe",
                        actionLabel: "Settle",
                    }),
                    reminder("settlement_due", {
                        id: "owed-to-me",
                        actionLabel: "View",
                    }),
                ],
                surplus: { month: "2026-10", amount: 120 },
                recap: {
                    week: { start: "2026-11-02", end: "2026-11-08" },
                    spent: 72.75,
                },
            }).map((n) => [n.id, n.group]),
        );
        expect(groups).toEqual({
            "i-owe": "needs",
            [`surplus-${MEMBER}-2026-10`]: "needs",
            "owed-to-me": "updates",
            [`recap-${MEMBER}-2026-11-02`]: "updates",
        });
    });

    it("tells a member about a shared piggy their partner smashed, for two weeks", () => {
        const piggy = (smashed_at: string, smashed_by: string) => ({
            id: "p1",
            household_id: "hh",
            owner_id: null,
            name: "Staycay",
            target_amount: 300,
            smashed_at,
            smashed_by,
            created_at: "2026-09-01T00:00:00Z",
        });
        const count = (at: string, by: string) =>
            build({ piggies: [piggy(at, by)] }).length;
        expect(count("2026-11-10T04:00:00Z", "mem-2")).toBe(1);
        expect(count("2026-11-10T04:00:00Z", MEMBER)).toBe(0);
        expect(count("2026-10-20T04:00:00Z", "mem-2")).toBe(0);
    });
});

describe("applyNotificationLog", () => {
    const entry = (
        reminder_key: string,
        extra: Partial<NotificationLogEntry>,
    ): NotificationLogEntry => ({ reminder_key, type: "x", ...extra });

    it("hides what was dismissed and counts only what wasn't read", () => {
        const rows = build({
            inbox: inbox(1),
            reminders: [bill("a", 0), bill("b", 0), bill("c", 0)],
        });
        const { visible, unreadIds } = applyNotificationLog(rows, [
            entry("bill-a", { dismissed_at: "2026-11-12T00:00:00Z" }),
            entry("bill-b", { read_at: "2026-11-12T00:00:00Z" }),
        ]);
        expect(visible.map((n) => n.id)).toEqual([
            `to-sort-${MEMBER}-${TODAY}`,
            "bill-b",
            "bill-c",
        ]);
        expect([...unreadIds]).toEqual([
            `to-sort-${MEMBER}-${TODAY}`,
            "bill-c",
        ]);
    });

    it("never hides To sort", () => {
        const rows = build({ inbox: inbox(1) });
        const { visible } = applyNotificationLog(rows, [
            entry(rows[0].id, { dismissed_at: "2026-11-12T00:00:00Z" }),
        ]);
        expect(visible).toHaveLength(1);
    });
});

describe("when a dismissed notification comes back", () => {
    const statement = (
        extra: Partial<CreditCardStatement> = {},
    ): CreditCardStatement => ({
        id: "s1",
        household_id: "hh",
        card_id: "c1",
        month: "2026-10",
        statement_amount: 842.5,
        due_date: "2026-11-10",
        is_paid: false,
        card: {
            id: "c1",
            household_id: "hh",
            owner_id: MEMBER,
            name: "Daily Card",
            bank: "DBS",
            billing_day: 15,
            due_day: 10,
            color: "#000000",
            is_active: true,
        },
        ...extra,
    });
    const dueOn = (date: string, stmt = statement()) =>
        checkCreditCardDueReminders(
            [stmt],
            date,
            [7, 3, 1],
            MEMBER,
        );

    it("keeps one overdue bill listed until it is paid", () => {
        const [dayAfter] = dueOn("2026-11-11");
        const [weeksLater] = dueOn("2026-12-08");
        expect(dayAfter.row).toEqual({
            title: "Daily Card",
            meta: "S$842.50 overdue",
            cta: "Pay",
        });
        // Same id, so a dismissal sticks
        expect(weeksLater.id).toBe(dayAfter.id);
        expect(dueOn("2026-11-10")[0].id).not.toBe(dayAfter.id);
        expect(dueOn("2026-12-08", statement({ is_paid: true }))).toEqual([]);
    });

    it("keeps reminding about a closed card's bill until it is paid", () => {
        const card = {
            ...statement().card!,
            is_active: false,
            closed_at: "2026-11-01",
        };
        expect(dueOn("2026-11-07", statement({ card }))).toHaveLength(1);
        expect(dueOn("2026-11-11", statement({ card }))[0].row?.meta).toBe(
            "S$842.50 overdue",
        );
        expect(
            dueOn("2026-11-11", statement({ card, is_paid: true })),
        ).toEqual([]);
    });

    it("returns when a category goes from near its budget to over it", () => {
        const idAt = (spent: number) =>
            checkBudgetLimitReminders(
                {
                    budget: { month: "2026-11" },
                    categories: [
                        {
                            id: "b1",
                            monthly_budget_id: "b",
                            category_id: "food",
                            percentage: 1,
                            allocated_amount: 100,
                            actualSpent: spent,
                            remaining: 100 - spent,
                            category: {
                                id: "food",
                                household_id: "hh",
                                name: "Food",
                                group: "spendable",
                                color: "#000000",
                                icon: "utensils",
                                is_system: true,
                            },
                        },
                    ],
                } as unknown as MonthlyBudgetDetail,
                undefined,
                MEMBER,
            )[0]?.id;
        expect(idAt(95)).toBe(idAt(97));
        expect(idAt(120)).not.toBe(idAt(95));
    });
});
