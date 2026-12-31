/** household member hooks. */

import { useMutation } from "@tanstack/react-query";
import { financeService } from "../../services/financeService";
import { createOptimisticMutation } from "../../lib/optimisticMutation";
import type { ProfileColour } from "../../lib/personalColours";
import { keys } from "../../lib/queryKeys";
import type { HouseholdOverview } from "../../types/finance";
import { useSafeQueryClient } from "./shared";

const PROFILE_COLOUR_KEY = ["set-profile-colour"] as const;

export interface SetProfileColourInput {
    memberId: string;
    colour: ProfileColour;
}

/**
 * Saves a member's My Bubby colour. The new scarf shows at once and goes back
 * if the save fails. Quick taps save one after another, so the last one wins.
 */
export function useSetProfileColourMutation() {
    const queryClient = useSafeQueryClient();
    return useMutation(
        {
            ...createOptimisticMutation<void, SetProfileColourInput>(
                queryClient,
                {
                    mutationFn: ({ memberId, colour }) =>
                        financeService.setMemberProfileColour(memberId, colour),
                    keys: () => [keys.overview.all],
                    apply: (qc, { memberId, colour }) => {
                        qc.setQueryData<HouseholdOverview>(
                            keys.overview.all,
                            (old) =>
                                old && {
                                    ...old,
                                    members: old.members.map((m) =>
                                        m.id === memberId
                                            ? { ...m, profile_colour: colour }
                                            : m,
                                    ),
                                },
                        );
                    },
                    settle: () => {
                        // Refetching between taps would flash the older colour
                        const saving = queryClient.isMutating({
                            mutationKey: PROFILE_COLOUR_KEY,
                        });
                        if (saving > 1) return;
                        void queryClient.invalidateQueries({
                            queryKey: keys.overview.all,
                        });
                    },
                },
            ),
            mutationKey: PROFILE_COLOUR_KEY,
            // The colour sheet shows its own error, with a Retry
            meta: { skipErrorToast: true },
            scope: { id: PROFILE_COLOUR_KEY[0] },
        },
        queryClient,
    );
}
