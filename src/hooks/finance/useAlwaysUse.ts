/**
 * "Always use for Hobbies", the switch under My Category (#514): how a
 * remembered choice is changed or cleared.
 */

import {
    useDeleteSharedCategoryRuleMutation,
    useSetSharedCategoryRuleMutation,
    useSharedCategoryRulesQuery,
} from "./sharedHalves";
import { useLoggedInMember } from "../useLoggedInMember";
import { hasCategory, supportsYourHalf } from "../../lib/inbox/yourHalf";
import type { ExpenseFormDraft } from "../../lib/expenseFormDraft";
import type { Category, Expense, HouseholdMember } from "../../types/finance";

export interface AlwaysUse {
    /** The spend's category, which the member doesn't have. */
    source: string;
    checked: boolean;
    /** Nothing is picked, so there is nothing to remember. */
    disabled: boolean;
    /** Saving will clear the remembered choice. */
    forgets: boolean;
    /** Sets or clears the choice, as the switch says. Call when saving. */
    save: () => void;
}

export function useAlwaysUse({
    expense,
    draft,
    categories,
    members,
    enabled,
}: {
    /** The spend being edited. */
    expense: Expense | null | undefined;
    draft: ExpenseFormDraft;
    categories: readonly Category[];
    members: HouseholdMember[];
    enabled: boolean;
}): AlwaysUse | null {
    const { me } = useLoggedInMember(members);
    const source = categories.find((c) => c.id === draft.categoryId);
    const applies = Boolean(
        enabled &&
        expense &&
        supportsYourHalf(me) &&
        draft.isShared &&
        !draft.isGoalSpend &&
        draft.payerId &&
        draft.payerId !== me.id &&
        source &&
        !hasCategory(source.id, me.id, draft.date.slice(0, 7), categories),
    );
    const { data: rules } = useSharedCategoryRulesQuery({ enabled: applies });
    const { mutate: setRule } = useSetSharedCategoryRuleMutation();
    const { mutate: deleteRule } = useDeleteSharedCategoryRuleMutation();

    if (!applies || !expense || !me || !source) return null;
    const rule = rules?.find((r) => r.source_category_id === source.id);
    const picked = draft.partnerCategoryId || "";
    const isRulePicked = Boolean(picked) && rule?.category_id === picked;
    const checked = Boolean(picked) && (draft.alwaysUse ?? isRulePicked);
    // Off by hand, or on when the form opened. Editing an old spend that was
    // filed somewhere else leaves the remembered choice alone.
    const wasOn = rule?.category_id === expense.partner_category_id;
    const forgets =
        Boolean(rule) && !checked && (draft.alwaysUse === false || wasOn);

    return {
        source: source.name,
        checked,
        disabled: !picked,
        forgets,
        save: () => {
            const key = {
                member_id: me.id,
                source_category_id: source.id,
            };
            if (checked) {
                if (!isRulePicked) setRule({ ...key, category_id: picked });
            } else if (forgets) {
                deleteRule(key);
            }
        },
    };
}
