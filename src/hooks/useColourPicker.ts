/**
 * The colours the person in front of the screen can pick: My Bubby (saved for
 * the whole household) and App Theme (this phone only). Every pick applies and
 * saves straight away. Keep the hook in the part that outlives the picker, so
 * a save that fails after `active` turns false is still reported.
 */

import { useEffect, useRef } from "react";
import { useHousehold } from "../context/HouseholdContext";
import { emitAppEvent } from "../lib/appEvents";
import { profileColourFor, type ProfileColour } from "../lib/personalColours";
import type { HouseholdMember } from "../types/finance";
import {
    useSetProfileColourMutation,
    type SetProfileColourInput,
} from "./finance/household";

export const COLOUR_SAVE_FAILED = "Couldn't save your colour";

export interface ColourPicker {
    members: HouseholdMember[];
    /** Null while nobody is signed in to a member yet. */
    me: HouseholdMember | null;
    partners: HouseholdMember[];
    mine: ProfileColour;
    failed: boolean;
    pick: (colour: ProfileColour) => void;
    retry: () => void;
    clearError: () => void;
}

export function useColourPicker(active: boolean): ColourPicker {
    const { members, currentMember } = useHousehold();
    const save = useSetProfileColourMutation();
    const activeRef = useRef(active);
    useEffect(() => {
        activeRef.current = active;
    }, [active]);

    const me = currentMember ?? (members.length === 1 ? members[0] : null);
    const saveColour = (input: SetProfileColourInput) =>
        save.mutate(input, {
            onError: () => {
                // Closed before the save failed: say so outside the picker
                if (!activeRef.current)
                    emitAppEvent("app:error", { title: COLOUR_SAVE_FAILED });
            },
        });

    return {
        members,
        me,
        partners: members.filter((member) => member.id !== me?.id),
        mine: profileColourFor(me, members),
        failed: save.isError,
        pick: (colour) => {
            if (me) saveColour({ memberId: me.id, colour });
        },
        retry: () => {
            if (save.variables) saveColour(save.variables);
        },
        clearError: () => {
            if (save.isError) save.reset();
        },
    };
}
