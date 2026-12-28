import { describe, it, expect, beforeEach, vi } from "vitest";
import {
    DISMISSED_STORAGE_KEY,
    MAX_CATEGORY_ALERTS,
    MAX_DISMISSED_ENTRIES,
    addDismissal,
    buildHomeAlerts,
    filterDismissed,
    hasNewAlert,
    pruneDismissed,
    ratchetInboxDismissal,
    readDismissedAlerts,
    sortHomeAlerts,
    writeDismissedAlerts,
    type HomeAlert,
    type HomeAlertsInput,
} from "../src/lib/homeAlerts";
import type { CardCycle } from "../src/lib/creditCardCycles";
import type { MonthlyBudgetCategoryDetail } from "../src/types/finance";

function cat(
    id: string,
    allocated: number,
    spent: number,
): MonthlyBudgetCategoryDetail {
    return {
        id: `mbc-${id}`,
        monthly_budget_id: "mb-01",
        category_id: id,
        percentage: 0.1,
        allocated_amount: allocated,
        actualSpent: spent,
        remaining: allocated - spent,
        category: {
            id,
            household_id: "hh-01",
            name: `Cat ${id}`,
            color: "#10B981",
            icon: "utensils",
            is_system: true,
            group: "spendable",
        },
    };
}

function cycle(
    key: string,
    dueDate: string,
    amount: number | null,
    daysUntilDue = 5,
): CardCycle {
    return {
        key,
        card: { id: key.split(":")[0], name: `Card ${key}` } as never,
        month: "2026-11",
        statementDate: "2026-11-10",
        dueDate,
        statement: null,
        amount,
        status: amount === null ? "pending" : "unpaid",
        daysUntilDue,
    };
}

const base: HomeAlertsInput = {
    categories: [],
    month: "2026-11",
    scope: "household",
    cycles: [],
    inboxPending: 0,
    recap: null,
};

describe("buildHomeAlerts", () => {
    it("orders inbox, over-cap, bills, near-cap, recap", () => {
        const alerts = buildHomeAlerts({
            ...base,
            categories: [cat("near", 100, 90), cat("over", 100, 150)],
            cycles: [cycle("c1:2026-11", "2026-11-20", 50)],
            inboxPending: 2,
            recap: {
                week: { start: "2026-11-16", end: "2026-11-22" },
                spent: 120,
                weeklyBudget: 200,
            },
        });
        expect(alerts.map((a) => a.kind)).toEqual([
            "inbox",
            "cap-over",
            "bill",
            "cap-near",
            "recap",
        ]);
    });

    it("sorts over-cap by size and bills by soonest due", () => {
        const alerts = buildHomeAlerts({
            ...base,
            categories: [cat("a", 100, 120), cat("b", 100, 300)],
            cycles: [
                cycle("c2:2026-11", "2026-11-25", 10),
                cycle("c1:2026-11", "2026-11-18", 20),
            ],
        });
        expect(alerts.map((a) => a.id)).toEqual([
            "cap:household:b",
            "cap:household:a",
            "bill:household:c2:2026-11",
            "bill:household:c1:2026-11",
        ]);
    });

    it("keeps the caller's bill order (already soonest due first)", () => {
        const alerts = buildHomeAlerts({
            ...base,
            cycles: [
                cycle("c1:2026-11", "2026-11-18", 20),
                cycle("c2:2026-11", "2026-11-25", 10),
            ],
        });
        expect(alerts.map((a) => a.id)).toEqual([
            "bill:household:c1:2026-11",
            "bill:household:c2:2026-11",
        ]);
    });

    it("limits category slides to 5, most urgent first", () => {
        const categories = [
            ...Array.from({ length: 4 }, (_, i) => cat(`o${i}`, 100, 200 + i)),
            ...Array.from({ length: 4 }, (_, i) => cat(`n${i}`, 100, 85 + i)),
        ];
        const alerts = buildHomeAlerts({ ...base, categories });
        expect(alerts).toHaveLength(MAX_CATEGORY_ALERTS);
        expect(alerts.filter((a) => a.kind === "cap-over")).toHaveLength(4);
        expect(alerts[4].id).toBe("cap:household:n3");
    });

    it("gives each slide a name as its title and one line of context", () => {
        const alerts = buildHomeAlerts({
            ...base,
            categories: [cat("near", 100, 90), cat("over", 100, 150)],
            cycles: [
                cycle("c1:2026-11", "2026-11-20", 50),
                cycle("c2:2026-11", "2026-11-05", 80, -3),
            ],
            inboxPending: 2,
            recap: {
                week: { start: "2026-11-16", end: "2026-11-22" },
                spent: 120,
                weeklyBudget: 200,
            },
        });
        expect(alerts.map((a) => [a.title, a.meta])).toEqual([
            ["Auto-logged", "Captures waiting in Inbox"],
            ["Cat over", "Over its monthly cap"],
            ["Card c1:2026-11", expect.stringMatching(/^Due \S/)],
            ["Card c2:2026-11", expect.stringMatching(/^Was due \S/)],
            ["Cat near", "90% of cap used"],
            ["Last week", "60% of weekly budget"],
        ]);
    });

    it("skips inbox with nothing pending and recap when none is due", () => {
        expect(buildHomeAlerts(base)).toEqual([]);
    });

    it("builds signatures from the content that matters", () => {
        const [over] = buildHomeAlerts({
            ...base,
            categories: [cat("x", 100, 150)],
        });
        const [near] = buildHomeAlerts({
            ...base,
            categories: [cat("x", 100, 90)],
        });
        expect(over.id).toBe(near.id);
        expect(over.signature).not.toBe(near.signature);

        const [nextMonth] = buildHomeAlerts({
            ...base,
            month: "2026-12",
            categories: [cat("x", 100, 150)],
        });
        expect(nextMonth.signature).not.toBe(over.signature);

        const [billA] = buildHomeAlerts({
            ...base,
            cycles: [cycle("c1:2026-11", "2026-11-20", 50)],
        });
        const [billB] = buildHomeAlerts({
            ...base,
            cycles: [cycle("c1:2026-11", "2026-11-20", 75)],
        });
        expect(billA.id).toBe(billB.id);
        expect(billA.signature).not.toBe(billB.signature);

        const [due] = buildHomeAlerts({
            ...base,
            cycles: [cycle("c1:2026-11", "2026-11-20", 50, 1)],
        });
        const [overdue] = buildHomeAlerts({
            ...base,
            cycles: [cycle("c1:2026-11", "2026-11-20", 50, -1)],
        });
        expect(due.id).toBe(overdue.id);
        expect(due.signature).not.toBe(overdue.signature);

        const [i2] = buildHomeAlerts({ ...base, inboxPending: 2 });
        const [i3] = buildHomeAlerts({ ...base, inboxPending: 3 });
        expect(i2.signature).not.toBe(i3.signature);
    });

    it("scopes category and bill ids by perspective", () => {
        const input = {
            ...base,
            categories: [cat("x", 100, 150)],
            cycles: [cycle("c1:2026-11", "2026-11-20", 50)],
        };
        const household = buildHomeAlerts(input).map((a) => a.id);
        const personal = buildHomeAlerts({ ...input, scope: "mem-1" }).map(
            (a) => a.id,
        );
        expect(household).toEqual([
            "cap:household:x",
            "bill:household:c1:2026-11",
        ]);
        expect(personal).toEqual(["cap:mem-1:x", "bill:mem-1:c1:2026-11"]);
    });
});

describe("sortHomeAlerts", () => {
    it("is stable within a kind", () => {
        const mk = (id: string, kind: HomeAlert["kind"]): HomeAlert => ({
            id,
            kind,
            signature: id,
            title: id,
            meta: "",
            figure: { kind: "count", value: 1 },
            caption: "",
            cta: "",
        });
        const sorted = sortHomeAlerts([
            mk("r", "recap"),
            mk("b2", "bill"),
            mk("b1", "bill"),
            mk("o", "cap-over"),
        ]);
        expect(sorted.map((a) => a.id)).toEqual(["o", "b2", "b1", "r"]);
    });
});

describe("dismissal", () => {
    const alerts = buildHomeAlerts({
        ...base,
        categories: [cat("x", 100, 150)],
        inboxPending: 2,
    });

    it("hides alerts dismissed at their current signature only", () => {
        const capAlert = alerts.find((a) => a.id === "cap:household:x")!;
        const dismissed = {
            "cap:household:x": capAlert.signature,
            inbox: "1",
        };
        const visible = filterDismissed(alerts, dismissed);
        expect(visible.map((a) => a.id)).toEqual(["inbox"]);
    });

    it("keeps the inbox hidden while pending is at or below the dismissed count, and shows it when it goes up", () => {
        const at = (pending: number) =>
            filterDismissed(
                buildHomeAlerts({ ...base, inboxPending: pending }),
                {
                    inbox: "3",
                },
            );
        expect(at(3)).toEqual([]);
        expect(at(1)).toEqual([]);
        expect(at(4).map((a) => a.id)).toEqual(["inbox"]);
    });

    it("ratchets the dismissed inbox count down so new captures reappear", () => {
        const lowered = ratchetInboxDismissal({ inbox: "3" }, 1);
        expect(lowered).toEqual({ inbox: "1" });
        expect(
            filterDismissed(
                buildHomeAlerts({ ...base, inboxPending: 2 }),
                lowered,
            ).map((a) => a.id),
        ).toEqual(["inbox"]);
        const same = { inbox: "3" };
        expect(ratchetInboxDismissal(same, 5)).toBe(same);
        expect(ratchetInboxDismissal({}, 1)).toEqual({});
    });

    it("does not drop entries whose signature differs, only caps by last update", () => {
        const stale = { "cap:household:x": "stale", inbox: "2" };
        expect(pruneDismissed(stale)).toBe(stale);

        const many = Object.fromEntries(
            Array.from({ length: MAX_DISMISSED_ENTRIES }, (_, i) => [
                `id${i}`,
                "s",
            ]),
        );
        // Re-dismissing the oldest entry makes it the newest
        const touched = addDismissal(many, { ...alerts[0], id: "id0" });
        const added = addDismissal(touched, { ...alerts[0], id: "fresh" });
        expect(Object.keys(added)).toHaveLength(MAX_DISMISSED_ENTRIES);
        expect(added.id0).toBeDefined();
        expect(added.id1).toBeUndefined();
        expect(added.fresh).toBe(alerts[0].signature);
    });
});

describe("dismissal storage", () => {
    beforeEach(() => {
        localStorage.clear();
        vi.restoreAllMocks();
    });

    it("round-trips and ignores malformed data", () => {
        writeDismissedAlerts({ a: "1" });
        expect(readDismissedAlerts()).toEqual({ a: "1" });
        localStorage.setItem(DISMISSED_STORAGE_KEY, "not json");
        expect(readDismissedAlerts()).toEqual({});
        localStorage.setItem(DISMISSED_STORAGE_KEY, JSON.stringify([1]));
        expect(readDismissedAlerts()).toEqual({});
        localStorage.setItem(
            DISMISSED_STORAGE_KEY,
            JSON.stringify({ a: "1", b: 2 }),
        );
        expect(readDismissedAlerts()).toEqual({ a: "1" });
    });

    it("never throws when storage fails", () => {
        vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
            throw new Error("denied");
        });
        vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new Error("full");
        });
        expect(readDismissedAlerts()).toEqual({});
        expect(() => writeDismissedAlerts({ a: "1" })).not.toThrow();
    });
});

describe("hasNewAlert", () => {
    const base = (over: Partial<HomeAlertsInput> = {}) =>
        buildHomeAlerts({
            categories: [],
            month: "2026-11",
            scope: "household",
            cycles: [],
            inboxPending: 0,
            recap: null,
            ...over,
        });
    const near = base({ categories: [cat("food", 100, 90)] });

    it("is false on first load and when nothing changed", () => {
        expect(hasNewAlert([], near)).toBe(false);
        expect(hasNewAlert(near, near)).toBe(false);
    });

    it("is true for a new alert or changed content", () => {
        expect(
            hasNewAlert(
                near,
                base({ categories: [cat("food", 100, 90)], inboxPending: 1 }),
            ),
        ).toBe(true);
        expect(
            hasNewAlert(near, base({ categories: [cat("food", 100, 120)] })),
        ).toBe(true);
    });

    it("counts more captures as new, but not fewer", () => {
        const two = base({ inboxPending: 2 });
        expect(hasNewAlert(two, base({ inboxPending: 3 }))).toBe(true);
        expect(hasNewAlert(two, base({ inboxPending: 1 }))).toBe(false);
    });

    it("is false when an alert leaves", () => {
        const both = base({
            categories: [cat("food", 100, 90)],
            inboxPending: 1,
        });
        expect(hasNewAlert(both, near)).toBe(false);
    });
});
