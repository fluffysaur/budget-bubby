import { useCallback } from "react";
import {
    financeService,
    isMockModeActive,
} from "../../services/financeService";
import { getCurrentMonth } from "../../lib/dateUtils";
import { calculateCPFAndNetPay } from "../../lib/financialFormulas";
import { isValidUuid } from "../../lib/uuid";
import type {
    BaseBudgetProfile,
    BaseProfileAllocation,
} from "../../types/finance";
import {
    useUpdateBaseProfileMutation,
    useUpdateMonthlyBudgetMutation,
} from "./budget";

export interface SaveBudgetPlanInput {
    profile: BaseBudgetProfile;
    /** The member's full set: categories left out are removed from the plan. */
    allocations: BaseProfileAllocation[];
    taxes: number;
    insurance: number;
    selectedMonth?: string;
    /** Looked up from `selectedMonth` when missing. */
    monthlyBudgetId?: string;
}

/**
 * The one way to save a member's budget plan. The service applies it to every
 * unlocked month from this one on; past months are never touched.
 */
export function useSaveBudgetPlan() {
    const { mutateAsync: updateBaseProfile } = useUpdateBaseProfileMutation();
    const { mutateAsync: updateMonthlyBudget } =
        useUpdateMonthlyBudgetMutation();

    return useCallback(
        async ({
            profile,
            allocations,
            taxes,
            insurance,
            selectedMonth,
            monthlyBudgetId,
        }: SaveBudgetPlanInput) => {
            await updateBaseProfile({
                profile: { ...profile, updated_at: new Date().toISOString() },
                allocations,
            });

            if (selectedMonth && selectedMonth < getCurrentMonth()) return;

            let targetBudgetId = monthlyBudgetId;
            if (!targetBudgetId && selectedMonth) {
                try {
                    const monthDetail = await financeService.getMonthlyBudget(
                        selectedMonth,
                        profile.owner_id,
                    );
                    targetBudgetId = monthDetail?.budget?.id;
                } catch {
                    // ignore if lookup fails
                }
            }
            if (
                !targetBudgetId ||
                (!isMockModeActive() && !isValidUuid(targetBudgetId))
            ) {
                return;
            }
            await updateMonthlyBudget({
                id: targetBudgetId,
                gross_salary: profile.gross_salary,
                cpf_deduction: calculateCPFAndNetPay(
                    profile.gross_salary,
                    profile.cpf_employee_rate,
                ).cpfDeduction,
                taxes_deduction: taxes,
                insurance_deduction: insurance,
            });
        },
        [updateBaseProfile, updateMonthlyBudget],
    );
}
