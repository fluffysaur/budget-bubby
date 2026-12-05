import { describe, expect, it } from "vitest";
import {
    historyNewestFirst,
    isBackdated,
    latestSnapshot,
    liveBalanceAfterChange,
} from "../accountSnapshots";

const snap = (id: string, snapshot_date: string, balance: number) => ({
    id,
    account_id: "a",
    snapshot_date,
    balance,
});

const history = [
    snap("1", "2026-09-30", 100),
    snap("2", "2026-11-30", 300),
    snap("3", "2026-10-31", 200),
];

describe("latestSnapshot", () => {
    it("picks the newest date regardless of order", () => {
        expect(latestSnapshot(history)?.id).toBe("2");
    });

    it("returns null for no snapshots", () => {
        expect(latestSnapshot([])).toBeNull();
    });
});

describe("isBackdated", () => {
    it("is true only before the newest snapshot date", () => {
        expect(isBackdated("2026-10-31", history)).toBe(true);
        expect(isBackdated("2026-11-30", history)).toBe(false);
        expect(isBackdated("2026-12-01", history)).toBe(false);
    });

    it("is false when there is no history", () => {
        expect(isBackdated("2020-01-01", [])).toBe(false);
    });
});

describe("liveBalanceAfterChange", () => {
    it("ignores edits to an older snapshot", () => {
        const after = history.map((s) =>
            s.id === "1" ? { ...s, balance: 999 } : s,
        );
        expect(liveBalanceAfterChange(history, after)).toBeNull();
    });

    it("syncs when the newest snapshot's balance changes", () => {
        const after = history.map((s) =>
            s.id === "2" ? { ...s, balance: 350 } : s,
        );
        expect(liveBalanceAfterChange(history, after)).toBe(350);
    });

    it("falls back to the next newest when the newest is deleted", () => {
        const after = history.filter((s) => s.id !== "2");
        expect(liveBalanceAfterChange(history, after)).toBe(200);
    });

    it("syncs when an older snapshot is moved past the newest date", () => {
        const after = history.map((s) =>
            s.id === "1" ? { ...s, snapshot_date: "2026-12-01" } : s,
        );
        expect(liveBalanceAfterChange(history, after)).toBe(100);
    });

    it("keeps the live balance when no snapshots remain", () => {
        expect(liveBalanceAfterChange(history, [])).toBeNull();
    });
});

describe("historyNewestFirst", () => {
    it("filters to the account and sorts newest first", () => {
        const mixed = [
            ...history,
            { ...snap("x", "2026-12-01", 1), account_id: "b" },
        ];
        expect(historyNewestFirst(mixed, "a").map((s) => s.id)).toEqual([
            "2",
            "3",
            "1",
        ]);
    });
});
