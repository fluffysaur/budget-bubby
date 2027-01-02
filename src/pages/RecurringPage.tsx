/**
 * RecurringPage Component
 * Recurring items (insurance, tax, subscriptions, bills, other) & renewal calendar:
 * - Hero (as of today): monthly outflow, with the annual figure
 * - Perspective filtering (Combined Household vs each member)
 * - Four-month renewal strip with the next renewal; RenewalCalendar and
 *   upcoming changes open in sheets
 * - RecurringTable with search, type filters, and a detail sheet
 * - AddRecurringModal integration
 */

import { useState, useMemo } from "react";
import { ChevronRight, Plus } from "lucide-react";
import { useHousehold } from "../context/HouseholdContext";
import {
    PageHeader,
    Button,
    Badge,
    CurrencyText,
    DetailSheet,
    MetaList,
    TooltipPopover,
    RecurringContentSkeleton,
    TruncatedText,
    QueryErrorAlert,
} from "../components/ui";
import {
    useRecurringItemsQuery,
    useAddRecurringItemMutation,
    useUpdateRecurringItemMutation,
    useDeleteRecurringItemMutation,
    useSpendLinkSupportQuery,
} from "../hooks/finance/budget";
import { useCategoriesQuery } from "../hooks/finance/categories";
import { useGoalsQuery } from "../hooks/finance/goals";
import { useInvalidateFinance } from "../hooks/finance/shared";
import { financeService } from "../services/financeService";
import { emitAppEvent } from "../lib/appEvents";
import { ExpenseFormModal } from "../components/expenses/ExpenseFormModal";
import {
    findNextRenewal,
    getRecurringItemStatus,
    getRecurringMonthlyShare,
    isDeductionType,
    isJointRecurringItem,
    isRecurringItemOwnedBy,
} from "../lib/recurringItems";
import {
    formatMonth,
    getSingaporeDate,
    getTodayDateString,
    MONTH_NAMES_SHORT,
} from "../lib/dateUtils";
import { RecurringTable } from "../components/recurring/RecurringTable";
import { RenewalCalendar } from "../components/recurring/RenewalCalendar";
import { RenewalStrip } from "../components/recurring/RenewalStrip";
import { UpcomingChanges } from "../components/recurring/UpcomingChanges";
import { upcomingRecurringChanges } from "../lib/recurringUpcoming";
import { endItemOn } from "../lib/recurringLinks";
import { AddRecurringModal } from "../components/recurring/AddRecurringModal";
import { DeleteRecurringModal } from "../components/recurring/DeleteRecurringModal";
import type {
    CreateRecurringItemInput,
    Expense,
    RecurringItem,
    RecurringPayment,
} from "../types/finance";
import { feedback } from "../lib/delight/feedback";

export interface RecurringPageProps {
    className?: string;
    embedded?: boolean;
}

export function RecurringPage({
    className = "",
    embedded = false,
}: RecurringPageProps) {
    const { perspective, activeMember } = useHousehold();
    const addRecurringMutation = useAddRecurringItemMutation();
    const updateRecurringMutation = useUpdateRecurringItemMutation();
    const deleteRecurringMutation = useDeleteRecurringItemMutation();

    // Cached Recurring Items Query
    const {
        data: recurringItemsData,
        isLoading: recurringItemsLoading,
        isError: recurringItemsIsError,
        error: recurringItemsError,
        refetch: refetchRecurringItems,
    } = useRecurringItemsQuery();
    const recurringItems = useMemo(
        () => recurringItemsData || [],
        [recurringItemsData],
    );
    const { data: categoriesData } = useCategoriesQuery();
    const categories = useMemo(() => categoriesData || [], [categoriesData]);
    const { data: goalsData } = useGoalsQuery();
    const goals = useMemo(() => goalsData || [], [goalsData]);
    const isLoading = recurringItemsLoading && !recurringItemsData;
    const [deletingItem, setDeletingItem] = useState<RecurringItem | null>(
        null,
    );

    // Sheet and modal states
    const [openSheet, setOpenSheet] = useState<"calendar" | "upcoming" | null>(
        null,
    );
    const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
    const [editingItem, setEditingItem] = useState<RecurringItem | null>(null);

    const canLink = useSpendLinkSupportQuery().data === true;
    const { invalidateExpenses } = useInvalidateFinance();
    /** The spend behind a past payment. */
    const [openSpend, setOpenSpend] = useState<Expense | null>(null);

    // Perspective filtering: resolve member ID via activeMember from HouseholdContext
    // rather than hard-coded member names or fallback IDs.
    const ownerScopeId =
        perspective === "household" ? "household" : activeMember?.id;

    const inScopeItems = useMemo(() => {
        return recurringItems.filter((recurringItem) => {
            if (perspective === "household") {
                return true;
            }
            if (!activeMember) {
                return false;
            }
            return isRecurringItemOwnedBy(recurringItem, activeMember.id);
        });
    }, [recurringItems, perspective, activeMember]);

    // Summary cards describe today, independent of the calendar's year
    const { totalAnnualOutflow, monthlyAmortizedOutflow, nextRenewal } =
        useMemo(() => {
            const today = getSingaporeDate();
            const thisMonth = formatMonth(today);
            const activeDeductions = inScopeItems.filter(
                (p) =>
                    isDeductionType(p.type) &&
                    getRecurringItemStatus(p, thisMonth) === "active",
            );
            return {
                totalAnnualOutflow: activeDeductions.reduce((sum, p) => {
                    const annualAmt =
                        p.frequency === "monthly" ? p.amount * 12 : p.amount;
                    const shareFactor =
                        ownerScopeId &&
                        ownerScopeId !== "household" &&
                        isJointRecurringItem(p)
                            ? 0.5
                            : 1;
                    return sum + annualAmt * shareFactor;
                }, 0),
                monthlyAmortizedOutflow: activeDeductions.reduce(
                    (sum, p) => sum + getRecurringMonthlyShare(p, ownerScopeId),
                    0,
                ),
                nextRenewal: findNextRenewal(inScopeItems, today),
            };
        }, [inScopeItems, ownerScopeId]);

    const upcomingChanges = useMemo(
        () =>
            upcomingRecurringChanges(inScopeItems, getTodayDateString(), goals),
        [inScopeItems, goals],
    );

    const nextRenewalDate = nextRenewal
        ? `${MONTH_NAMES_SHORT[nextRenewal.date.getMonth()]}${
              nextRenewal.date.getFullYear() !==
              getSingaporeDate().getFullYear()
                  ? ` '${String(nextRenewal.date.getFullYear()).slice(2)}`
                  : ""
          }`
        : null;

    // Handlers
    const handleOpenAddModal = () => {
        setEditingItem(null);
        setIsModalOpen(true);
    };

    const handleEditItem = (recurringItem: RecurringItem) => {
        setEditingItem(recurringItem);
        setIsModalOpen(true);
    };

    // A failure is shown in the confirmation, which stays open
    const handleConfirmDelete = async () => {
        if (!deletingItem) return;
        await deleteRecurringMutation.mutateAsync(deletingItem.id);
        feedback.routine("delete");
        setDeletingItem(null);
    };

    const handleEndItem = async () => {
        if (!deletingItem) return;
        await updateRecurringMutation.mutateAsync({
            id: deletingItem.id,
            end_date: endItemOn(deletingItem),
        });
        feedback.routine("edit");
        setDeletingItem(null);
    };

    const handleOpenPayment = async (payment: RecurringPayment) => {
        try {
            const month = formatMonth(payment.date);
            const spends = await financeService.getExpenses({
                startMonth: month,
                endMonth: month,
            });
            const spend = spends.find((e) => e.id === payment.expense_id);
            if (!spend) throw new Error("It may have been deleted.");
            setOpenSpend(spend);
        } catch (err) {
            emitAppEvent("app:error", {
                title: "Couldn't open the spend",
                subtitle: err instanceof Error ? err.message : "Try again.",
            });
        }
    };

    const handleSaveItem = async (
        payload: CreateRecurringItemInput & { id?: string },
    ) => {
        if (payload.id) {
            await updateRecurringMutation.mutateAsync({
                ...payload,
                id: payload.id,
            });
        } else {
            await addRecurringMutation.mutateAsync(payload);
        }
    };

    const showsContent = !recurringItemsIsError || Boolean(recurringItemsData);
    // The figure leads; without it the button stays at the top
    const hasHero = showsContent && !isLoading;
    const addButton = (
        <div className="flex items-center justify-end w-full">
            <Button
                variant="primary"
                leftIcon={<Plus className="w-3.5 h-3.5" strokeWidth={2.5} />}
                onClick={handleOpenAddModal}
            >
                Add Recurring
            </Button>
        </div>
    );

    return (
        <div
            className={`space-y-5 ${!embedded ? "pb-20 md:pb-12" : ""} ${className}`.trim()}
        >
            {/* Page Title & Actions (Compact if embedded) */}
            {!embedded ? (
                <PageHeader
                    title="Recurring"
                    actions={
                        <Button
                            variant="primary"
                            size="lg"
                            className="w-full sm:w-auto"
                            leftIcon={
                                <Plus className="w-4 h-4" strokeWidth={2.5} />
                            }
                            onClick={handleOpenAddModal}
                        >
                            Add Recurring
                        </Button>
                    }
                />
            ) : (
                !hasHero && addButton
            )}

            {/* Error Banners */}
            {recurringItemsIsError && (
                <QueryErrorAlert
                    error={recurringItemsError}
                    onRetry={() => void refetchRecurringItems()}
                />
            )}

            {showsContent &&
                (isLoading ? (
                    <RecurringContentSkeleton />
                ) : (
                    <>
                        {/* Totals as of today */}
                        <div
                            data-testid="recurring-hero"
                            className="px-0.5 py-1"
                        >
                            <div className="@container text-(--text-ink)">
                                <CurrencyText
                                    amount={monthlyAmortizedOutflow}
                                    size="page"
                                />
                            </div>
                            <div className="mt-0.5 flex items-center gap-1">
                                <span className="text-sm font-medium text-(--text-muted)">
                                    a month
                                </span>
                                <TooltipPopover
                                    title="Outflow"
                                    ariaLabel="Outflow info"
                                    align="left"
                                >
                                    Insurance and tax active today.
                                </TooltipPopover>
                            </div>
                            <p className="text-sm text-(--text-muted)">
                                Annual Outflow{" "}
                                <CurrencyText
                                    amount={totalAnnualOutflow}
                                    className="text-(--text-ink)"
                                />
                            </p>
                        </div>

                        {embedded && addButton}

                        <RenewalStrip
                            recurringItems={inScopeItems}
                            goals={goals}
                            onOpen={() => setOpenSheet("calendar")}
                        >
                            <div className="flex min-h-14 items-center gap-3 py-2 text-sm">
                                <span className="min-w-0 flex-1">
                                    <span className="block text-xs font-bold uppercase tracking-wider text-(--text-muted)">
                                        Next Renewal
                                    </span>
                                    <TruncatedText
                                        text={nextRenewal?.item.name ?? "None"}
                                        className="font-semibold text-(--text-ink)"
                                    />
                                </span>
                                {nextRenewal && (
                                    <MetaList
                                        nowrap
                                        className="shrink-0 text-xs text-(--text-muted)"
                                        items={[
                                            nextRenewalDate,
                                            <CurrencyText
                                                amount={nextRenewal.item.amount}
                                                className="text-(--text-ink)"
                                            />,
                                        ]}
                                    />
                                )}
                            </div>
                            {upcomingChanges.length > 0 && (
                                <button
                                    type="button"
                                    aria-haspopup="dialog"
                                    onClick={() => setOpenSheet("upcoming")}
                                    className="flex min-h-14 w-full cursor-pointer items-center gap-3 text-left text-(--text-ink) transition-press active:scale-[0.99]"
                                >
                                    <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                                        Upcoming Changes
                                    </span>
                                    <Badge variant="slate" className="shrink-0">
                                        {upcomingChanges.length}
                                    </Badge>
                                    <ChevronRight
                                        aria-hidden="true"
                                        className="h-4 w-4 shrink-0 text-(--text-muted)"
                                        strokeWidth={2.5}
                                    />
                                </button>
                            )}
                        </RenewalStrip>

                        <RecurringTable
                            title="All Recurring"
                            recurringItems={inScopeItems}
                            goals={goals}
                            onEdit={handleEditItem}
                            onDelete={setDeletingItem}
                            canLink={canLink}
                            onOpenPayment={handleOpenPayment}
                            onAdd={handleOpenAddModal}
                        />

                        <DetailSheet
                            isOpen={openSheet === "calendar"}
                            onClose={() => setOpenSheet(null)}
                            title="Calendar"
                        >
                            <RenewalCalendar
                                recurringItems={inScopeItems}
                                goals={goals}
                            />
                        </DetailSheet>
                        <DetailSheet
                            isOpen={
                                openSheet === "upcoming" &&
                                upcomingChanges.length > 0
                            }
                            onClose={() => setOpenSheet(null)}
                            title="Upcoming Changes"
                        >
                            <UpcomingChanges changes={upcomingChanges} />
                        </DetailSheet>
                    </>
                ))}

            <DeleteRecurringModal
                item={deletingItem}
                onClose={() => setDeletingItem(null)}
                onEnd={handleEndItem}
                onDelete={handleConfirmDelete}
            />

            {openSpend && (
                <ExpenseFormModal
                    isOpen
                    expense={openSpend}
                    onClose={() => setOpenSpend(null)}
                    onExpenseUpdated={() => {
                        invalidateExpenses();
                        setOpenSpend(null);
                    }}
                />
            )}

            {/* Add / Edit Recurring Modal */}
            <AddRecurringModal
                isOpen={isModalOpen}
                initialItem={editingItem}
                categories={categories}
                goals={goals}
                onClose={() => setIsModalOpen(false)}
                onSave={handleSaveItem}
            />
        </div>
    );
}

export default RecurringPage;
