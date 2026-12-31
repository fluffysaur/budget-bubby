/**
 * SetAsideHost: opens the set-aside sheet for any tile and shows Undo after a
 * one-tap log. Mounted once in App: Home's card leaves when its last item is
 * done, and Undo has to outlive it.
 */

import { useCallback, useEffect, useState } from "react";
import {
    useAddExpenseMutation,
    useDeleteExpenseMutation,
} from "../../hooks/finance/expenses";
import { emitAppEvent, onAppEvent } from "../../lib/appEvents";
import { feedback } from "../../lib/delight/feedback";
import type { SetAsideTarget } from "../../lib/openSetAside";
import { expensesPath } from "../../lib/sectionPaths";
import { buildSetAsidePrefill } from "../../lib/setAside";
import type { Category, HouseholdMember } from "../../types/finance";
import { CurrencyText } from "../ui/CurrencyText";
import { UndoToast, type UndoToastData } from "../ui/UndoToast";
import { SetAsideSheet } from "./SetAsideSheet";

export interface SetAsideHostProps {
    members: readonly HouseholdMember[];
    categories: Category[];
    onOpenPath: (path: string) => void;
}

export function SetAsideHost({
    members,
    categories,
    onOpenPath,
}: SetAsideHostProps) {
    // The target stays set while the sheet animates out; n remounts it fresh
    const [sheet, setSheet] = useState<{
        target: SetAsideTarget;
        isOpen: boolean;
        n: number;
    } | null>(null);
    const [toast, setToast] = useState<UndoToastData | null>(null);
    const addExpense = useAddExpenseMutation();
    const deleteExpense = useDeleteExpenseMutation();

    useEffect(
        () =>
            onAppEvent("setAside:open", (target) => {
                setToast(null);
                setSheet((prev) => ({
                    target,
                    isOpen: true,
                    n: (prev?.n ?? 0) + 1,
                }));
            }),
        [],
    );

    const close = useCallback(
        () => setSheet((prev) => prev && { ...prev, isOpen: false }),
        [],
    );
    const dismissToast = useCallback(() => setToast(null), []);

    const handleLog = async ({ item, ownerId, month }: SetAsideTarget) => {
        const created = await addExpense.mutateAsync(
            buildSetAsidePrefill(item, ownerId, month),
        );
        emitAppEvent("expenseAdded", { ...created, source: "set-aside" });
        feedback.routine("add");
        setToast({
            id: created.id,
            title: (
                <>
                    Logged <CurrencyText amount={item.remaining} />
                </>
            ),
            subtitle: item.name,
        });
    };

    const handleUndo = async (id: string) => {
        try {
            await deleteExpense.mutateAsync(id);
        } catch (err: unknown) {
            emitAppEvent("app:error", {
                title: "Couldn't undo",
                subtitle:
                    err instanceof Error && err.message
                        ? err.message
                        : "Please try again.",
            });
        }
    };

    return (
        <>
            {sheet && (
                <SetAsideSheet
                    key={sheet.n}
                    isOpen={sheet.isOpen}
                    target={sheet.target}
                    members={members}
                    categories={categories}
                    onClose={close}
                    onLog={handleLog}
                    onOtherAmount={({ item, ownerId, month }) => {
                        close();
                        window.dispatchEvent(
                            new CustomEvent("openQuickAdd", {
                                // The amount is theirs to type
                                detail: {
                                    ...buildSetAsidePrefill(
                                        item,
                                        ownerId,
                                        month,
                                    ),
                                    amount: 0,
                                },
                            }),
                        );
                    }}
                    onSeeEntries={({ item, month }) => {
                        close();
                        onOpenPath(
                            expensesPath({
                                categoryId: item.categoryId,
                                month,
                            }),
                        );
                    }}
                />
            )}
            <UndoToast
                data-testid="set-aside-undo"
                toast={toast}
                onUndo={handleUndo}
                onDismiss={dismissToast}
            />
        </>
    );
}

export default SetAsideHost;
