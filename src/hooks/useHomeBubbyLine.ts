/**
 * The persistent Bubby line on Home: the best current line from
 * `pickGreeting`, always shown (no cooldown or fade, unlike the old
 * app-open bubble). Also returns the time-of-day word for the headline.
 * `line` is null until Bubby's inputs and the inbox summary have settled,
 * so the line never flips from a placeholder to the real one.
 */

import { useMemo } from "react";
import { useInboxSummary } from "./finance/inbox";
import {
    pickGreeting,
    timeOfDayGreeting,
    type GreetingLine,
} from "../lib/bubby/greeting";
import type { BubbyMood } from "../lib/bubby/body";

export interface HomeBubbyLineInput {
    isReady: boolean;
    mood: BubbyMood;
    fedToday: ReadonlySet<string>;
    meId?: string;
    memberIds: readonly string[];
    minutes: number;
    checkinMinutes: number;
}

export interface HomeBubbyLine {
    line: GreetingLine | null;
    timeOfDay: "Morning" | "Afternoon" | "Evening";
}

export function useHomeBubbyLine({
    isReady,
    mood,
    fedToday,
    meId,
    memberIds,
    minutes,
    checkinMinutes,
}: HomeBubbyLineInput): HomeBubbyLine {
    const { data: inbox, isPending: inboxPending_ } = useInboxSummary();
    const inboxPending = inbox?.available ? (inbox.pendingCount ?? 0) : 0;
    const loggedToday = Boolean(meId && fedToday.has(meId));
    const bothFedToday =
        memberIds.length >= 2 && memberIds.every((id) => fedToday.has(id));
    const settled = isReady && !inboxPending_;

    return useMemo(
        () => ({
            line: settled
                ? pickGreeting({
                      inboxPending,
                      mood,
                      loggedToday,
                      bothFedToday,
                      minutes,
                      checkinMinutes,
                  })
                : null,
            timeOfDay: timeOfDayGreeting(minutes),
        }),
        [
            settled,
            inboxPending,
            mood,
            loggedToday,
            bothFedToday,
            minutes,
            checkinMinutes,
        ],
    );
}
