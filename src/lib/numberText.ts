/**
 * Typing rules for every number field.
 * Callers always hold a plain number string ("1250.5", "-20", ""); the grouped
 * text ("1,250.50") exists only on screen, because parseFloat("1,250") is 1.
 *
 * - cents: digits fill from the right (1250 -> 12.50), for money that has moved.
 * - plain: normal typing, for planned amounts, percentages and counts.
 */

export type NumberEntry = "cents" | "plain";

export interface NumberRules {
    entry: NumberEntry;
    /** Decimal places allowed. 0 for counts and currencies without cents. */
    decimals: number;
    allowNegative?: boolean;
}

/** Longest whole part, so a stuck key can't build a number we can't hold. */
const MAX_WHOLE_DIGITS = 12;

const group = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");

const trimLeadingZeros = (digits: string) => digits.replace(/^0+(?=\d)/, "");

const digitsOnly = (text: string) => text.replace(/\D/g, "");

/** Text shown in the field for a caller's value. Blank stays blank. */
export function formatNumberText(value: string, rules: NumberRules): string {
    const text = value.trim();
    if (text === "" || !Number.isFinite(Number(text))) return "";
    const negative = text.startsWith("-");
    if (rules.entry === "cents") {
        const fixed = Math.abs(Number(text)).toFixed(rules.decimals);
        const [whole, decimals] = fixed.split(".");
        const grouped = decimals ? `${group(whole)}.${decimals}` : group(whole);
        return negative ? `-${grouped}` : grouped;
    }
    // Keep what was typed ("12." or "0.50") rather than tidying mid-entry.
    const [whole, decimals] = text.replace("-", "").split(".");
    const grouped =
        decimals === undefined ? group(whole) : `${group(whole)}.${decimals}`;
    return negative ? `-${grouped}` : grouped;
}

/** A whole number written out by a person or an app: "S$1,234.56" -> "1234.56". */
export function parseNumberText(text: string, rules: NumberRules): string {
    const cleaned = text.replace(/[^\d.\-−]/g, "").replace("−", "-");
    const amount = parseFloat(cleaned.replace(/-/g, ""));
    if (!Number.isFinite(amount)) return "";
    const rounded = amount.toFixed(rules.decimals);
    if (digitsOnly(rounded.split(".")[0]).length > MAX_WHOLE_DIGITS) return "";
    const plain =
        rules.entry === "cents" ? rounded : String(parseFloat(rounded));
    const negative =
        rules.allowNegative && cleaned.startsWith("-") && amount !== 0;
    return negative ? `-${plain}` : plain;
}

export interface NumberEdit {
    /** Text now in the input, after the browser applied the edit. */
    raw: string;
    /** Caret position in `raw`. */
    caret: number;
    /** `inputType` and `data` of the input event; missing for scripted changes. */
    inputType?: string;
    data?: string | null;
    /** What the field showed before the edit. */
    previous: string;
    /** The field was negative, or +/− was pressed while it was empty. */
    wasNegative: boolean;
}

export interface NumberEditResult {
    /** Plain value for the caller. */
    value: string;
    negative: boolean;
    /** Characters to keep to the right of the caret. */
    caretFromEnd: number;
}

function resolveSign(edit: NumberEdit, rules: NumberRules): boolean {
    if (!rules.allowNegative) return false;
    if (/[-−]/.test(edit.raw)) return true;
    // Typing over a selected negative keeps its sign: the iPhone keypad has no
    // minus key. Deleting the minus itself clears it.
    return edit.wasNegative && Boolean(edit.inputType?.startsWith("insert"));
}

const withSign = (value: string, negative: boolean) =>
    negative && Number(value) !== 0 ? `-${value}` : value;

/** Works out the new value after one edit. */
export function applyNumberEdit(
    edit: NumberEdit,
    rules: NumberRules,
): NumberEditResult {
    const { inputType, data } = edit;
    // Autofill, tests and dictation replace the whole field with a finished
    // number, so read it as written instead of as keypad digits.
    const replacedWhole =
        !inputType ||
        inputType === "insertReplacementText" ||
        (inputType === "insertText" &&
            (data?.length ?? 0) > 1 &&
            data === edit.raw);
    if (replacedWhole) {
        const value = parseNumberText(edit.raw, rules);
        return { value, negative: value.startsWith("-"), caretFromEnd: 0 };
    }

    const negative = resolveSign(edit, rules);
    const isDelete = inputType.startsWith("delete");

    if (rules.entry === "cents") {
        const digits = trimLeadingZeros(digitsOnly(edit.raw)).slice(
            0,
            MAX_WHOLE_DIGITS + rules.decimals,
        );
        // Deleting back to nothing empties the field; typing 0 is a real 0.
        if (digits === "" || (isDelete && Number(digits) === 0)) {
            return { value: "", negative, caretFromEnd: 0 };
        }
        const padded = digits.padStart(rules.decimals + 1, "0");
        const split = padded.length - rules.decimals;
        const value = rules.decimals
            ? `${padded.slice(0, split)}.${padded.slice(split)}`
            : padded;
        return { value: withSign(value, negative), negative, caretFromEnd: 0 };
    }

    let raw = edit.raw;
    let caret = edit.caret;
    // Some keypads only offer a comma for the decimal point.
    if (inputType === "insertText" && data === "," && caret > 0) {
        raw = `${raw.slice(0, caret - 1)}.${raw.slice(caret)}`;
    }
    // Deleting only a thousands comma would do nothing, so take the digit too.
    if (
        inputType === "deleteContentBackward" &&
        caret > 0 &&
        raw.length === edit.previous.length - 1 &&
        edit.previous[caret] === ","
    ) {
        raw = raw.slice(0, caret - 1) + raw.slice(caret);
        caret -= 1;
    }

    const keep = (text: string) => text.replace(/[^\d.]/g, "");
    const cleaned = keep(raw);
    const dot = rules.decimals > 0 ? cleaned.indexOf(".") : -1;
    const wholeRaw = dot === -1 ? cleaned.replace(/\./g, "") : cleaned.slice(0, dot);
    const whole = trimLeadingZeros(wholeRaw).slice(0, MAX_WHOLE_DIGITS);
    const value =
        dot === -1
            ? whole
            : `${whole || "0"}.${digitsOnly(cleaned.slice(dot + 1)).slice(0, rules.decimals)}`;
    return {
        value: withSign(value, negative),
        negative,
        caretFromEnd: keep(raw.slice(caret)).length,
    };
}

/** Caret index that leaves `count` digits or dots to its right. */
export function caretFromEnd(text: string, count: number): number {
    let index = text.length;
    let left = count;
    while (index > 0 && left > 0) {
        index -= 1;
        if (text[index] !== ",") left -= 1;
    }
    return index;
}

/** Next multiple of `step` above or below `value`, kept inside the limits. */
export function stepNumber(
    value: number,
    direction: 1 | -1,
    { step, min = 0, max = Infinity }: { step: number; min?: number; max?: number },
): number {
    const next =
        direction === 1
            ? (Math.floor(value / step) + 1) * step
            : (Math.ceil(value / step) - 1) * step;
    return Math.min(max, Math.max(min, next));
}

/** − / + limits for a day of the month. */
export const DAY_STEPPER = { step: 1, min: 1, max: 31 };
