/**
 * FilterChip: toggleable pill for filter rows (account types, tags, etc.).
 * Selected = lilac fill; idle = card + subtle edge.
 */

import React from "react";
import { CHIP_CLASS, CHIP_OFF, CHIP_ON } from "./chipStyles";

export interface FilterChipProps extends Omit<
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    "type"
> {
    selected: boolean;
    icon?: React.ReactNode;
}

export function FilterChip({
    selected,
    icon,
    className = "",
    children,
    ...props
}: FilterChipProps) {
    return (
        <button
            type="button"
            aria-pressed={selected}
            className={`${CHIP_CLASS} shrink-0 ${selected ? CHIP_ON : CHIP_OFF} ${className}`}
            {...props}
        >
            {icon}
            {children}
        </button>
    );
}

export default FilterChip;
