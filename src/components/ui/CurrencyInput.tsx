/**
 * CurrencyInput: the money version of NumberField.
 * Adds the currency symbol and the right decimals. Pick `entry="cents"` for
 * money that has moved (payments, balances) and leave it out for planned
 * amounts (goals, budgets). Values stay plain number strings.
 */

import { forwardRef } from "react";
import { getCurrencySymbol } from "../../lib/currency";
import { isZeroDecimalCurrency } from "../../lib/currencyConverter";
import { getHouseholdCurrency } from "../../lib/householdLocale";
import { NumberField, type NumberFieldProps } from "./NumberField";

export interface CurrencyInputProps extends Omit<
    NumberFieldProps,
    "prefix" | "suffix" | "decimals"
> {
    /** Defaults to the household currency. */
    currency?: string;
    /** Overrides the symbol shown before the number. */
    currencySymbol?: string;
    /** Hide the symbol where a label or column already shows it. */
    hideSymbol?: boolean;
}

export const CurrencyInput = forwardRef<HTMLInputElement, CurrencyInputProps>(
    (
        {
            currency = getHouseholdCurrency(),
            currencySymbol,
            hideSymbol = false,
            ...props
        },
        ref,
    ) => (
        <NumberField
            ref={ref}
            decimals={isZeroDecimalCurrency(currency) ? 0 : 2}
            prefix={
                hideSymbol
                    ? undefined
                    : (currencySymbol ?? getCurrencySymbol(currency))
            }
            {...props}
        />
    ),
);

CurrencyInput.displayName = "CurrencyInput";
export default CurrencyInput;
