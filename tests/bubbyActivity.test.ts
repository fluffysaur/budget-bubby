import { describe, it, expect, beforeEach, vi } from "vitest";
import { queryClient } from "../src/lib/queryClient";
import { keys } from "../src/lib/queryKeys";
import { financeService } from "../src/services/financeService";
import {
    recordActivityCheckin,
    resetActivityCheckinState,
} from "../src/lib/bubby/activity";
import { onAppEvent, type AppEventMap } from "../src/lib/appEvents";
import type { DailyCheckin } from "../src/types/finance";

function checkin(member_id: string, checkin_date: string): DailyCheckin {
    return {
        id: `${member_id}-${checkin_date}`,
        household_id: "hh",
        member_id,
        checkin_date,
        type: "expense",
    };
}

describe("recordActivityCheckin", () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        queryClient.clear();
        resetActivityCheckinState();
    });

    it("checks in the logger for today, optimistically, and reports a first log", () => {
        const record = vi
            .spyOn(financeService, "recordDailyCheckin")
            .mockResolvedValue(checkin("mem-p2", "2026-11-05"));
        // Alex logged a dinner Sam paid for on Monday: server checked in Sam on Monday
        queryClient.setQueryData(keys.dailyCheckins.list(), [
            checkin("mem-p2", "2026-11-02"),
        ]);

        const events: AppEventMap["day:logged"][] = [];
        const off = onAppEvent("day:logged", (d) => events.push(d));
        const result = recordActivityCheckin("mem-p1", "expense", "2026-11-05");
        off();

        expect(result).toEqual({ firstForDate: true });
        expect(record).toHaveBeenCalledWith("mem-p1", "2026-11-05", "expense");
        const cached = queryClient.getQueryData<DailyCheckin[]>(
            keys.dailyCheckins.list(),
        );
        expect(
            cached?.some(
                (c) =>
                    c.member_id === "mem-p1" && c.checkin_date === "2026-11-05",
            ),
        ).toBe(true);
        expect(events).toEqual([
            {
                memberId: "mem-p1",
                date: "2026-11-05",
                source: "expense",
                firstForDate: true,
            },
        ]);
    });

    it("skips the network when today is already logged", () => {
        const record = vi.spyOn(financeService, "recordDailyCheckin");
        queryClient.setQueryData(keys.dailyCheckins.list(), [
            checkin("mem-p1", "2026-11-05"),
        ]);

        expect(
            recordActivityCheckin("mem-p1", "expense", "2026-11-05"),
        ).toEqual({ firstForDate: false });
        expect(record).not.toHaveBeenCalled();
    });

    it("records once per member per day even before the cache refetches", () => {
        const record = vi
            .spyOn(financeService, "recordDailyCheckin")
            .mockResolvedValue(checkin("mem-p1", "2026-11-05"));
        recordActivityCheckin("mem-p1", "inbox", "2026-11-05");
        recordActivityCheckin("mem-p1", "inbox", "2026-11-05");
        expect(record).toHaveBeenCalledTimes(1);
    });

    it("does nothing without a member", () => {
        const record = vi.spyOn(financeService, "recordDailyCheckin");
        expect(recordActivityCheckin(null)).toBeNull();
        expect(record).not.toHaveBeenCalled();
    });
});
