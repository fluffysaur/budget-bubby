/**
 * The persistent Bubby line on Home: the best current line from
 * `pickGreeting`, always shown (no cooldown or fade, unlike the old
 * app-open bubble). Also returns the time-band word for the headline.
 * `line` is null until Bubby's inputs have settled,
 * so the line never flips from a placeholder to the real one.
 */

import { useMemo } from "react";
import {
    pickGreeting,
    timeOfDayGreeting,
    type GreetingLine,
    type TimeBand,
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
    timeOfDay: TimeBand;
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
    const loggedToday = Boolean(meId && fedToday.has(meId));
    const bothFedToday =
        memberIds.length >= 2 && memberIds.every((id) => fedToday.has(id));
    const settled = isReady;

    return useMemo(
        () => ({
            line: settled
                ? pickGreeting({
                      mood,
                      loggedToday,
                      bothFedToday,
                      minutes,
                      checkinMinutes,
                  })
                : null,
            timeOfDay: timeOfDayGreeting(minutes),
        }),
        [settled, mood, loggedToday, bothFedToday, minutes, checkinMinutes],
    );
}
