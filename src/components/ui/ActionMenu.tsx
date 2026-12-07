import { useCallback, useMemo, type ReactNode } from "react";
import { MoreHorizontal } from "lucide-react";
import { DropdownSurface } from "./dropdown/DropdownSurface";
import { useDropdown } from "./dropdown/useDropdown";
import type { SelectOption } from "./dropdown/types";

export interface ActionMenuItem {
    id: string;
    label: string;
    icon?: ReactNode;
    /** Styles the item as a destructive action. */
    destructive?: boolean;
    disabled?: boolean;
    onSelect: () => void;
}

export interface ActionMenuProps {
    items: readonly ActionMenuItem[];
    /** Accessible name of the trigger, and the mobile sheet title. */
    ariaLabel: string;
    /** Custom trigger content. Defaults to a horizontal ellipsis icon. */
    children?: ReactNode;
    disabled?: boolean;
    className?: string;
    "data-testid"?: string;
}

/**
 * Compact "more actions" menu. Anchored popover on desktop, bottom sheet on
 * mobile (shared DropdownSurface). Arrow keys move, Enter or Space picks,
 * Escape and outside clicks close.
 */
export function ActionMenu({
    items,
    ariaLabel,
    children,
    disabled = false,
    className = "",
    "data-testid": dataTestId,
}: ActionMenuProps) {
    const options = useMemo<SelectOption[]>(
        () =>
            items.map((item) => ({
                value: item.id,
                label: item.label,
                disabled: item.disabled,
            })),
        [items],
    );
    const isSelected = useCallback(() => false, []);
    const onPick = useCallback(
        (option: SelectOption) => {
            items.find((item) => item.id === option.value)?.onSelect();
        },
        [items],
    );

    const dropdown = useDropdown({
        items: options,
        isSelected,
        onPick,
        closeOnPick: true,
        searchable: false,
        disabled,
        "aria-label": ariaLabel,
    });

    const triggerProps = dropdown.getTriggerProps();
    const { activeIndex, ids, setTriggerRef } = dropdown;

    return (
        <>
            <button
                ref={setTriggerRef}
                {...triggerProps}
                type="button"
                role={undefined}
                aria-haspopup="menu"
                data-testid={dataTestId}
                disabled={disabled}
                className={`relative inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl text-(--text-muted) transition-colors hover:bg-(--bg-cream) hover:text-(--text-ink) cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
            >
                {children ?? (
                    <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                )}
            </button>
            <DropdownSurface dropdown={dropdown} title={ariaLabel}>
                <div
                    {...dropdown.getListboxProps()}
                    role="menu"
                    aria-orientation="vertical"
                    className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5 focus:outline-none"
                >
                    {items.map((item, index) => (
                        <div
                            key={item.id}
                            id={ids.optionId(index)}
                            role="menuitem"
                            aria-disabled={item.disabled || undefined}
                            data-active={activeIndex === index || undefined}
                            data-testid={
                                dataTestId
                                    ? `${dataTestId}-${item.id}`
                                    : undefined
                            }
                            onClick={() => {
                                if (item.disabled) return;
                                item.onSelect();
                                dropdown.setOpen(false);
                            }}
                            onMouseMove={() => {
                                if (!item.disabled && activeIndex !== index) {
                                    dropdown.setActiveIndex(index);
                                }
                            }}
                            className={`flex min-h-11 select-none items-center gap-2.5 rounded-xl px-3 py-2 text-base font-semibold transition-colors sm:text-sm ${
                                item.disabled
                                    ? "cursor-not-allowed opacity-50"
                                    : "cursor-pointer"
                            } ${
                                item.destructive
                                    ? "text-(--tone-over-text)"
                                    : "text-(--text-ink)"
                            } ${
                                activeIndex === index
                                    ? item.destructive
                                        ? "bg-(--pastel-coral-light)"
                                        : "bg-(--bg-cream)"
                                    : ""
                            }`}
                        >
                            {item.icon && (
                                <span
                                    className="flex shrink-0 items-center"
                                    aria-hidden="true"
                                >
                                    {item.icon}
                                </span>
                            )}
                            <span className="min-w-0 flex-1 truncate">
                                {item.label}
                            </span>
                        </div>
                    ))}
                </div>
            </DropdownSurface>
        </>
    );
}

export default ActionMenu;
