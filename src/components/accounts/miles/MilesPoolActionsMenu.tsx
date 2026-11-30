import { useCallback, useMemo } from "react";
import { useMergeRefs } from "@floating-ui/react";
import { ArrowRightLeft, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import type { MilesPool } from "../../../types/finance";
import {
    DropdownSurface,
    type DropdownState,
    OptionList,
    useDropdown,
    type SelectOption,
} from "../../ui";

export interface MilesPoolActionsMenuProps {
    pool: MilesPool;
    onTransfer: (pool: MilesPool) => void;
    onEdit: (pool: MilesPool) => void;
    onDelete: (pool: MilesPool) => void;
}

function MenuTrigger({
    dropdown,
    pool,
}: {
    dropdown: DropdownState;
    pool: MilesPool;
}) {
    const { floating } = dropdown;
    const ref = useMergeRefs([floating.refs.setReference]);
    return (
        <button
            ref={ref}
            type="button"
            {...dropdown.getTriggerProps()}
            role="button"
            aria-label={`More actions for ${pool.name}`}
            data-testid={`miles-pool-menu-${pool.id}`}
            className="flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl text-(--text-muted) transition-colors hover:bg-(--bg-cream) hover:text-(--text-ink) focus:outline-none focus:ring-2 focus:ring-(--pastel-lilac)"
        >
            <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
        </button>
    );
}

const NOT_SELECTED = () => false;

/** Row "more" menu built on the shared dropdown (popover, sheet on mobile). */
export function MilesPoolActionsMenu({
    pool,
    onTransfer,
    onEdit,
    onDelete,
}: MilesPoolActionsMenuProps) {
    const canTransfer =
        pool.kind === "bank_points" && pool.conversion_rules.length > 0;

    const items = useMemo<SelectOption[]>(() => {
        const list: SelectOption[] = [];
        if (canTransfer) {
            list.push({
                value: "transfer",
                label: "Transfer",
                icon: <ArrowRightLeft className="h-4 w-4" />,
            });
        }
        list.push(
            {
                value: "edit",
                label: "Edit",
                icon: <Pencil className="h-4 w-4" />,
            },
            {
                value: "delete",
                label: "Delete",
                icon: <Trash2 className="h-4 w-4" />,
            },
        );
        return list;
    }, [canTransfer]);

    const onPick = useCallback(
        (option: SelectOption) => {
            if (option.value === "transfer") onTransfer(pool);
            else if (option.value === "edit") onEdit(pool);
            else if (option.value === "delete") onDelete(pool);
        },
        [pool, onTransfer, onEdit, onDelete],
    );

    const dropdown = useDropdown({
        items,
        isSelected: NOT_SELECTED,
        onPick,
        closeOnPick: true,
        searchable: false,
        "aria-label": `Actions for ${pool.name}`,
    });

    return (
        <>
            <MenuTrigger dropdown={dropdown} pool={pool} />
            <DropdownSurface dropdown={dropdown} title={pool.name}>
                <OptionList dropdown={dropdown} />
            </DropdownSurface>
        </>
    );
}
