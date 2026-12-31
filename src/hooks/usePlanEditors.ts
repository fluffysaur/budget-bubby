/**
 * Editing one category's share for one or more people, straight from its card.
 * Buffer takes the difference. Shared by the spend and set-aside sheets.
 */

import { useMemo, useRef, useState } from "react";
import { useSaveBudgetPlan } from "./finance/budgetPlan";
import { feedback } from "../lib/delight/feedback";
import { filterCategoriesForMember } from "../lib/financialFormulas";
import {
    buildPlanAllocations,
    changeAllocation,
    changeShare,
    getAllocationPlan,
    getPlanPool,
    type AllocationChange,
    type AllocationPlan,
} from "../lib/budgetPlan";
import type {
    BaseBudgetProfile,
    BaseProfileAllocation,
    Category,
    HouseholdMember,
    RecurringItem,
} from "../types/finance";

export interface UsePlanEditorsInput {
    categoryId: string;
    members: readonly HouseholdMember[];
    categories: Category[];
    profiles: BaseBudgetProfile[];
    allocations: BaseProfileAllocation[];
    recurringItems: RecurringItem[];
    selectedMonth: string;
}

/** A typed amount, or a share set with the slider. */
type Edit = { text: string } | { percent: number };

export interface PlanEditor {
    member: HouseholdMember;
    plan: AllocationPlan;
    change: AllocationChange;
    /** Text for the S$ box. */
    text: string;
    /** 0-100. */
    percent: number;
    amount: number;
    initial: number;
    isChanged: boolean;
    /** Changed to more than Buffer can cover. */
    isTooHigh: boolean;
}

const amountText = (amount: number) => String(Math.round(amount * 100) / 100);

export function usePlanEditors({
    categoryId,
    members,
    categories,
    profiles,
    allocations,
    recurringItems,
    selectedMonth,
}: UsePlanEditorsInput) {
    const savePlan = useSaveBudgetPlan();
    const [edits, setEdits] = useState<Record<string, Edit>>({});
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    // Shares already saved this time, so a retry skips them
    const savedRef = useRef<Record<string, number>>({});

    const people = useMemo(
        () =>
            members.flatMap((member) => {
                const profile = profiles.find((p) => p.owner_id === member.id);
                const own = allocations.filter(
                    (a) => a.profile_id === profile?.id,
                );
                const scoped = filterCategoriesForMember(categories, member.id);
                // No saved plan yet: only the full editor can create one
                if (
                    !profile ||
                    own.length === 0 ||
                    !scoped.some((c) => c.id === categoryId)
                ) {
                    return [];
                }
                const { pool, taxes, insurance } = getPlanPool(
                    profile,
                    recurringItems,
                    selectedMonth,
                );
                const plan = getAllocationPlan(pool, scoped, own);
                return [
                    { member, profile, own, scoped, taxes, insurance, plan },
                ];
            }),
        [
            members,
            profiles,
            allocations,
            categories,
            categoryId,
            recurringItems,
            selectedMonth,
        ],
    );

    const rows = people
        .filter((p) => p.plan.bufferId)
        .map((person) => {
            const { plan, member } = person;
            const start = plan.fractions[categoryId] || 0;
            const initial = Math.round(plan.pool * start * 100) / 100;
            const edit = edits[member.id];
            let change: AllocationChange;
            let isChanged = false;
            if (!edit) {
                change = changeShare(plan, categoryId, start * 100);
            } else if ("percent" in edit) {
                change = changeShare(plan, categoryId, edit.percent);
                isChanged =
                    Math.abs(change.fractions[categoryId] - start) > 1e-7;
            } else {
                const typed =
                    Math.round(Math.max(0, parseFloat(edit.text) || 0) * 100) /
                    100;
                change = changeAllocation(plan, categoryId, typed);
                isChanged = typed !== initial;
            }
            return {
                ...person,
                change,
                text:
                    edit && "text" in edit
                        ? edit.text
                        : amountText(change.amount),
                percent: change.fractions[categoryId] * 100,
                amount: change.amount,
                initial,
                isChanged,
                isTooHigh: isChanged && change.exceeds,
            };
        });

    const setEdit = (memberId: string, edit: Edit) => {
        setError(null);
        setEdits((prev) => ({ ...prev, [memberId]: edit }));
    };

    /** Saves whoever changed. False when it failed; `error` says why. */
    const save = async (): Promise<boolean> => {
        const pending = rows.filter(
            (p) =>
                p.isChanged &&
                savedRef.current[p.member.id] !==
                    p.change.fractions[categoryId],
        );
        if (pending.length === 0) return true;
        setIsSaving(true);
        setError(null);
        try {
            for (const p of pending) {
                await savePlan({
                    profile: p.profile,
                    allocations: buildPlanAllocations(
                        p.profile.id,
                        p.scoped,
                        p.own,
                        (id) => p.change.fractions[id] ?? 0,
                    ),
                    taxes: p.taxes,
                    insurance: p.insurance,
                    selectedMonth,
                });
                savedRef.current[p.member.id] = p.change.fractions[categoryId];
            }
            feedback.routine("save");
            return true;
        } catch (err: unknown) {
            console.error("Failed to save allocation:", err);
            setError(
                err instanceof Error && err.message
                    ? err.message
                    : "Please try again.",
            );
            return false;
        } finally {
            setIsSaving(false);
        }
    };

    const editors: PlanEditor[] = rows;
    return {
        /** People whose plan includes this category, with or without a Buffer. */
        people,
        editors,
        setText: (memberId: string, text: string) =>
            setEdit(memberId, { text }),
        setPercent: (memberId: string, percent: number) =>
            setEdit(memberId, { percent }),
        save,
        isSaving,
        error,
        isDirty: editors.some((e) => e.isChanged),
        isInvalid: editors.some((e) => e.isTooHigh),
    };
}
