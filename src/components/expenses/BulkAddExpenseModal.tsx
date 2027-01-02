/**
 * Bulk Add Expense Modal
 * Catch up on a few days of missed expenses:
 * - Rows sit in day groups, newest first. Tap a heading to move the group
 *   to another day; "Another day" starts a new group.
 * - Rows: amount, description, auto-guessed category (tap to change)
 * - ⋯ per row: time, split, foreign currency, tags
 * - Phone: every row is a line until tapped, so nothing opens a keyboard by
 *   itself; the tapped one gets inputs. Desktop: a borderless table with
 *   day subtotals.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CalendarPlus, ListPlus, Plus, Undo2 } from "lucide-react";
import { AnimatedModal, ModalHeader, ModalBody } from "../ui/AnimatedModal";
import { Alert } from "../ui/Alert";
import { Select, memberToSelectOption } from "../ui/dropdown";
import {
    financeService,
    isMockModeActive,
} from "../../services/financeService";
import { useOptionalHousehold } from "../../context/HouseholdContext";
import { useAuth } from "../../context/AuthContext";
import { useFxRates } from "../../hooks/useFxRates";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { useLazyMockDefaults } from "../../hooks/useLazyMockDefaults";
import {
    MAX_BULK_ROWS,
    dayGroupLabel,
    parseAmount,
    summarise,
    type BulkSummary,
} from "../../lib/bulkAddRows";
import { getTodayDateString } from "../../lib/dateUtils";
import { isTouchDevice } from "../../lib/keypad";
import { formatSGD } from "../../lib/currency";
import { DateButton } from "../ui/DateButton";
import { generateUuid } from "../../lib/uuid";
import type {
    Expense,
    Category,
    HouseholdMember,
    SavingsGoal,
} from "../../types/finance";
import { BulkRowCard } from "./bulk-add/BulkRowCard";
import { BulkRowLine } from "./bulk-add/BulkRowLine";
import { BulkRowTableRow } from "./bulk-add/BulkRowTableRow";
import { DayGroupHeading } from "./bulk-add/DayGroupHeading";
import { RowDetailsSheet } from "./bulk-add/RowDetailsSheet";
import type { RowField } from "./bulk-add/RowInputs";
import { BulkAddFooterBar } from "./bulk-add/BulkAddFooterBar";
import { useBulkAddRows } from "./bulk-add/useBulkAddRows";
import { useBulkAddSubmit } from "./bulk-add/useBulkAddSubmit";
import { findCurrentMember } from "../../lib/members";
import { filterCategoriesForMember } from "../../lib/financialFormulas";
import { emitAppEvent } from "../../lib/appEvents";

export interface BulkAddExpenseModalProps {
    isOpen: boolean;
    onClose: () => void;
    onExpensesAdded?: (expenses: Expense[]) => void;
    categories?: Category[];
    members?: HouseholdMember[];
    goals?: SavingsGoal[];
    defaultPayerId?: string;
    defaultShared?: boolean;
}

type TextField = "amount" | "item";

// Phones type the amount first; the desktop table reads left to right.
const PHONE_ORDER: readonly TextField[] = ["amount", "item"];
const DESKTOP_ORDER: readonly TextField[] = ["item", "amount"];

const ADD_LINK =
    "flex min-h-11 items-center gap-1 rounded-xl px-1 text-sm font-semibold text-(--text-muted) hover:text-(--text-ink) focus:outline-none focus-visible:ring-2 focus-visible:ring-(--selected) disabled:opacity-50";

export function BulkAddExpenseModal({
    isOpen,
    onClose,
    onExpensesAdded,
    categories: propCategories,
    members: propMembers,
    goals: propGoals,
    defaultPayerId,
    defaultShared,
}: BulkAddExpenseModalProps) {
    const household = useOptionalHousehold();
    const { memberIdentity } = useAuth();
    const isMockMode = household?.isMockMode ?? isMockModeActive();
    const ctxMembers = household?.members;
    const needsMockFallback =
        isMockMode &&
        (!(propCategories && propCategories.length > 0) ||
            (!(propMembers && propMembers.length > 0) &&
                !(ctxMembers && ctxMembers.length > 0)));
    const { categories: mockCategories, members: mockMembers } =
        useLazyMockDefaults(needsMockFallback);

    const allCategories = useMemo(
        () =>
            propCategories && propCategories.length > 0
                ? propCategories
                : isMockMode
                  ? mockCategories
                  : [],
        [propCategories, isMockMode, mockCategories],
    );
    const members = useMemo(
        () =>
            propMembers && propMembers.length > 0
                ? propMembers
                : ctxMembers && ctxMembers.length > 0
                  ? ctxMembers
                  : isMockMode
                    ? mockMembers
                    : [],
        [propMembers, ctxMembers, isMockMode, mockMembers],
    );

    const perspective = household?.perspective ?? "household";
    const activeMember = household?.activeMember ?? null;

    // 50/50 in combined view, Solo in member view
    const isSharedDefault = useMemo(() => {
        if (defaultShared !== undefined) return defaultShared;
        return perspective === "household";
    }, [defaultShared, perspective]);

    // Active member on member view, else the member using this device
    const resolvedDefaultPayerId = useMemo(() => {
        if (defaultPayerId) return defaultPayerId;
        if (activeMember) return activeMember.id;
        return findCurrentMember(members, memberIdentity)?.id ?? "";
    }, [defaultPayerId, activeMember, members, memberIdentity]);

    const [activeGoals, setActiveGoals] = useState<SavingsGoal[]>(
        propGoals || [],
    );
    useEffect(() => {
        if (propGoals && propGoals.length > 0) {
            setActiveGoals(propGoals);
            return;
        }
        if (!isOpen) return;
        let isMounted = true;
        financeService
            .getGoals()
            .then((g) => {
                if (isMounted && g) setActiveGoals(g);
            })
            .catch((err: unknown) => {
                if (!isMounted) return;
                emitAppEvent("app:error", {
                    title: "Couldn't load goals",
                    subtitle:
                        err instanceof Error && err.message
                            ? err.message
                            : "Savings goals unavailable.",
                });
            });
        return () => {
            isMounted = false;
        };
    }, [propGoals, isOpen]);

    const {
        state,
        dispatch,
        summary,
        groups,
        orderedRows,
        filledCount,
        isDirty,
        foreignCurrencies,
    } = useBulkAddRows({
        isOpen,
        resolvedPayerId: resolvedDefaultPayerId,
        isSharedDefault,
        defaultPayerId,
        defaultShared,
    });
    useFxRates(foreignCurrencies.length > 0);

    const isDesktop = useMediaQuery("(min-width: 640px)");
    const fieldOrder = isDesktop ? DESKTOP_ORDER : PHONE_ORDER;
    const today = getTodayDateString();

    const [localError, setLocalError] = useState<string | null>(null);
    // Phone: the one row with inputs, none until a row is tapped
    const [activeRowId, setActiveRowId] = useState<string | null>(null);
    // ⋯ details: a sheet on phones, an inline panel on desktop
    const [detailsRowId, setDetailsRowId] = useState<string | null>(null);

    const activeId =
        activeRowId && state.rows.some((r) => r.id === activeRowId)
            ? activeRowId
            : null;
    const indexById = useMemo(
        () => new Map(orderedRows.map((r, i) => [r.id, i])),
        [orderedRows],
    );
    const detailsRow = orderedRows.find((r) => r.id === detailsRowId) ?? null;

    /* ---------------- focus management ---------------- */
    const inputRefs = useRef(
        new Map<string, Partial<Record<RowField, HTMLElement | null>>>(),
    );
    const pendingFocusRef = useRef<{
        rowId: string;
        field: RowField;
    } | null>(null);
    const rowsRef = useRef(state.rows);
    useEffect(() => {
        rowsRef.current = state.rows;
    }, [state.rows]);

    const registerRef = useCallback(
        (rowId: string, field: RowField, el: HTMLElement | null) => {
            const entry = inputRefs.current.get(rowId) ?? {};
            entry[field] = el;
            inputRefs.current.set(rowId, entry);
        },
        [],
    );

    const tryFocus = useCallback((rowId: string, field: RowField) => {
        const el = inputRefs.current.get(rowId)?.[field];
        if (!el || !el.isConnected) return false;
        el.focus({ preventScroll: true });
        window.requestAnimationFrame(() =>
            el.scrollIntoView?.({ block: "nearest" }),
        );
        return true;
    }, []);

    /** Focus a field, opening its row first if it is folded (phone). */
    const focusField = useCallback(
        (rowId: string, field: RowField) => {
            setActiveRowId(rowId);
            if (!tryFocus(rowId, field)) {
                pendingFocusRef.current = { rowId, field };
            }
        },
        [tryFocus],
    );

    // Open: the desktop table starts in its first field; phones start calm
    const firstRowId = state.rows[0]?.id;
    useEffect(() => {
        if (isOpen && firstRowId) {
            setActiveRowId(null);
            setDetailsRowId(null);
            pendingFocusRef.current =
                isDesktop && !isTouchDevice()
                    ? { rowId: firstRowId, field: fieldOrder[0] }
                    : null;
        }
        // fieldOrder and isDesktop only matter at open time
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, firstRowId]);

    useEffect(() => {
        const pending = pendingFocusRef.current;
        if (pending && tryFocus(pending.rowId, pending.field)) {
            pendingFocusRef.current = null;
        }
    }, [state.rows, activeId, isDesktop, tryFocus]);

    /* ---------------- row actions ---------------- */
    const addRow = useCallback(
        (date: string) => {
            if (rowsRef.current.length >= MAX_BULK_ROWS) return;
            const id = generateUuid();
            pendingFocusRef.current = { rowId: id, field: fieldOrder[0] };
            setActiveRowId(id);
            setLocalError(null);
            dispatch({ type: "addRow", id, date, isShared: isSharedDefault });
        },
        [dispatch, isSharedDefault, fieldOrder],
    );

    const onEnter = useCallback(
        (rowId: string, field: TextField) => {
            // Phones: the keypad's Next goes amount to amount, so the phone
            // keyboard only opens when a description is tapped
            if (field === "amount" && isTouchDevice()) {
                const all = rowsRef.current;
                const after = all[all.findIndex((r) => r.id === rowId) + 1];
                if (after) focusField(after.id, "amount");
                return;
            }
            const next = fieldOrder[fieldOrder.indexOf(field) + 1];
            if (next) {
                focusField(rowId, next);
                return;
            }
            const rows = rowsRef.current;
            const row = rows.find((r) => r.id === rowId);
            if (!row) return;
            const sameDay = rows.filter((r) => r.date === row.date);
            const idx = sameDay.findIndex((r) => r.id === rowId);
            if (idx < sameDay.length - 1) {
                focusField(sameDay[idx + 1].id, fieldOrder[0]);
                return;
            }
            if (parseAmount(row.amount) > 0 && row.item.trim()) {
                addRow(row.date);
            } else {
                dispatch({ type: "touch", id: rowId, field: "amount" });
                dispatch({ type: "touch", id: rowId, field: "item" });
            }
        },
        [addRow, dispatch, focusField, fieldOrder],
    );

    const onRemove = useCallback(
        (rowId: string) => {
            setDetailsRowId(null);
            dispatch({
                type: "removeRow",
                id: rowId,
                isShared: isSharedDefault,
                today: getTodayDateString(),
            });
        },
        [dispatch, isSharedDefault],
    );

    const onMoveDay = useCallback(
        (from: string, to: string) =>
            dispatch({
                type: "moveDay",
                from,
                to,
                today: getTodayDateString(),
            }),
        [dispatch],
    );

    const onToggleDetails = useCallback(
        (rowId: string) =>
            setDetailsRowId((open) => (open === rowId ? null : rowId)),
        [],
    );
    const closeDetails = useCallback(() => setDetailsRowId(null), []);
    const activateRow = useCallback(
        (rowId: string) => focusField(rowId, fieldOrder[0]),
        [focusField, fieldOrder],
    );

    // Undo strip lasts 4 seconds
    useEffect(() => {
        if (!state.removed) return;
        const t = window.setTimeout(
            () => dispatch({ type: "dismissUndo" }),
            4000,
        );
        return () => window.clearTimeout(t);
    }, [state.removed, dispatch]);

    // Without what the payer archived, but a row keeps what it already has
    const rowCategoryIds = state.rows.map((row) => row.categoryId).join(",");
    const categories = useMemo(() => {
        const used = rowCategoryIds.split(",");
        const usable = filterCategoriesForMember(allCategories, state.payerId);
        return allCategories.filter(
            (c) => usable.includes(c) || used.includes(c.id),
        );
    }, [allCategories, state.payerId, rowCategoryIds]);

    /* ---------------- save ---------------- */
    const handleSaved = useCallback(
        (created: Expense[]) => {
            onExpensesAdded?.(created);
            onClose();
        },
        [onExpensesAdded, onClose],
    );

    const handleInvalid = useCallback(
        (target: BulkSummary["firstInvalid"]) => {
            if (!target) {
                setLocalError("Add at least one expense.");
                return;
            }
            setLocalError(null);
            if (target.field === "rate") {
                setActiveRowId(target.rowId);
                setDetailsRowId(target.rowId);
                return;
            }
            focusField(target.rowId, target.field);
        },
        [focusField],
    );

    const { submit, isSubmitting, errorMessage, clearError } = useBulkAddSubmit(
        {
            state,
            summary,
            dispatch,
            onSaved: handleSaved,
            onInvalid: handleInvalid,
        },
    );

    const handleSave = useCallback(() => {
        setLocalError(null);
        clearError();
        void submit();
    }, [submit, clearError]);

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            handleSave();
        }
    };

    const memberOptions = useMemo(
        () => members.map(memberToSelectOption),
        [members],
    );

    const subtotals = useMemo(
        () =>
            new Map(
                groups.map((g) => [
                    g.date,
                    summarise(g.rows, state.rateOverrides).totalSGD,
                ]),
            ),
        [groups, state.rateOverrides],
    );

    const alertMessage = errorMessage ?? localError;
    const canAddRow = state.rows.length < MAX_BULK_ROWS && !isSubmitting;

    const rowProps = {
        categories,
        goals: activeGoals,
        rateOverrides: state.rateOverrides,
        showErrors: state.showErrors,
        dispatch,
        registerRef,
        onEnter,
        disabled: isSubmitting,
    };

    const addLink = (date: string) => (
        <button
            type="button"
            disabled={!canAddRow}
            onClick={() => addRow(date)}
            aria-label={`Add to ${dayGroupLabel(date, today)}`}
            className={ADD_LINK}
        >
            <Plus className="h-4 w-4" strokeWidth={2.5} />
            Add
        </button>
    );

    const heading = (date: string, withSubtotal: boolean) => {
        const subtotal = subtotals.get(date) ?? 0;
        return (
            <DayGroupHeading
                date={date}
                today={today}
                onMove={(to) => onMoveDay(date, to)}
                subtotal={
                    withSubtotal && subtotal > 0
                        ? formatSGD(subtotal)
                        : undefined
                }
                disabled={isSubmitting}
            />
        );
    };

    return (
        <AnimatedModal
            isOpen={isOpen}
            onClose={onClose}
            maxWidth="max-w-4xl"
            isDrawerOnMobile
            isDirty={isDirty}
            discardTitle={`Discard ${filledCount} ${filledCount === 1 ? "row" : "rows"}?`}
            discardMessage="They haven't been added yet."
        >
            <div
                className="flex min-h-0 flex-1 flex-col overflow-hidden"
                onKeyDown={handleKeyDown}
            >
                <ModalHeader
                    title="Bulk Add"
                    icon={
                        <ListPlus className="h-4.5 w-4.5" strokeWidth={2.5} />
                    }
                    iconBgColor="bg-(--pastel-lilac-light)"
                    onClose={onClose}
                    actions={
                        members.length > 1 ? (
                            <Select
                                aria-label="Payer for all expenses"
                                value={state.payerId}
                                options={memberOptions}
                                variant="pill"
                                sizeVariant="sm"
                                containerClassName="max-w-36 sm:max-w-48"
                                className="min-h-11"
                                disabled={isSubmitting}
                                onValueChange={(v) =>
                                    dispatch({
                                        type: "setPayer",
                                        payerId: v,
                                    })
                                }
                            />
                        ) : undefined
                    }
                />

                <ModalBody className="space-y-4">
                    {alertMessage && (
                        <Alert variant="danger">{alertMessage}</Alert>
                    )}

                    {isDesktop ? (
                        <table className="w-full table-fixed text-sm">
                            <colgroup>
                                <col className="w-60" />
                                <col />
                                <col className="w-32" />
                                <col className="w-12" />
                            </colgroup>
                            <thead className="sr-only">
                                <tr>
                                    <th>Category</th>
                                    <th>Description</th>
                                    <th>Amount</th>
                                    <th>More</th>
                                </tr>
                            </thead>
                            {groups.map((group) => (
                                <tbody key={group.date}>
                                    <tr>
                                        <th
                                            colSpan={4}
                                            scope="rowgroup"
                                            className="pb-1 pt-3 text-left font-normal"
                                        >
                                            {heading(group.date, true)}
                                        </th>
                                    </tr>
                                    {group.rows.map((row) => (
                                        <BulkRowTableRow
                                            key={row.id}
                                            row={row}
                                            index={indexById.get(row.id) ?? 0}
                                            detailsOpen={
                                                detailsRowId === row.id
                                            }
                                            onToggleDetails={onToggleDetails}
                                            onRemove={onRemove}
                                            {...rowProps}
                                        />
                                    ))}
                                    <tr>
                                        <td colSpan={4}>
                                            {addLink(group.date)}
                                        </td>
                                    </tr>
                                </tbody>
                            ))}
                        </table>
                    ) : (
                        groups.map((group) => (
                            <section
                                key={group.date}
                                aria-label={dayGroupLabel(group.date, today)}
                            >
                                {heading(group.date, true)}
                                <ol
                                    data-tap-list
                                    className="mt-1 divide-y divide-(--border-subtle) overflow-hidden rounded-[22px] border border-(--border-slab) bg-(--bg-card) shadow-slab"
                                >
                                    {group.rows.map((row) =>
                                        row.id === activeId ? (
                                            <BulkRowCard
                                                key={row.id}
                                                row={row}
                                                index={
                                                    indexById.get(row.id) ?? 0
                                                }
                                                onOpenDetails={setDetailsRowId}
                                                hasNext={
                                                    (indexById.get(row.id) ??
                                                        0) <
                                                    orderedRows.length - 1
                                                }
                                                {...rowProps}
                                            />
                                        ) : (
                                            <BulkRowLine
                                                key={row.id}
                                                row={row}
                                                index={
                                                    indexById.get(row.id) ?? 0
                                                }
                                                categories={categories}
                                                goals={activeGoals}
                                                rateOverrides={
                                                    state.rateOverrides
                                                }
                                                onActivate={activateRow}
                                                disabled={isSubmitting}
                                            />
                                        ),
                                    )}
                                </ol>
                                {addLink(group.date)}
                            </section>
                        ))
                    )}

                    <DateButton
                        value=""
                        max={today}
                        onChange={addRow}
                        disabled={!canAddRow}
                        aria-label="Another day"
                        className="flex min-h-11 items-center gap-2 rounded-xl border border-dashed border-(--border-field) px-3 text-sm font-semibold text-(--text-muted) hover:border-(--peony) hover:text-(--text-ink) focus:outline-none focus-visible:ring-2 focus-visible:ring-(--selected) disabled:opacity-50"
                    >
                        <CalendarPlus className="h-4 w-4" strokeWidth={2.5} />
                        Another day
                    </DateButton>

                    {state.removed && (
                        <div
                            role="status"
                            className="flex items-center justify-between gap-2 rounded-xl bg-(--tone-near-bg) px-3 py-1.5 text-sm font-semibold text-(--text-ink)"
                        >
                            <span>Row removed</span>
                            <button
                                type="button"
                                onClick={() => dispatch({ type: "undoRemove" })}
                                className="flex min-h-11 shrink-0 items-center gap-1 px-2"
                            >
                                <Undo2 className="h-4 w-4" strokeWidth={2.5} />
                                Undo
                            </button>
                        </div>
                    )}
                </ModalBody>

                <BulkAddFooterBar
                    summary={summary}
                    isSubmitting={isSubmitting}
                    isDesktop={isDesktop}
                    onClose={onClose}
                    onSave={handleSave}
                />
            </div>

            {!isDesktop && (
                <RowDetailsSheet
                    row={detailsRow}
                    index={detailsRow ? (indexById.get(detailsRow.id) ?? 0) : 0}
                    categories={categories}
                    goals={activeGoals}
                    rateOverrides={state.rateOverrides}
                    dispatch={dispatch}
                    onRemove={onRemove}
                    onClose={closeDetails}
                />
            )}
        </AnimatedModal>
    );
}
