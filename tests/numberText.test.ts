import { describe, expect, it } from "vitest";
import {
    applyNumberEdit,
    caretFromEnd,
    formatNumberText,
    parseNumberText,
    stepNumber,
    type NumberRules,
} from "../src/lib/numberText";

const CENTS: NumberRules = { entry: "cents", decimals: 2 };
const BALANCE: NumberRules = { ...CENTS, allowNegative: true };
const YEN: NumberRules = { entry: "cents", decimals: 0 };
const PLAIN: NumberRules = { entry: "plain", decimals: 2 };
const COUNT: NumberRules = { entry: "plain", decimals: 0 };

/** Presses keys at the end of the field, as a phone keypad would. */
function press(keys: string, rules: NumberRules, start = "") {
    let value = start;
    let negative = start.startsWith("-");
    for (const key of keys) {
        const previous = formatNumberText(value, rules);
        const raw = key === "<" ? previous.slice(0, -1) : previous + key;
        const result = applyNumberEdit(
            {
                raw,
                caret: raw.length,
                inputType: key === "<" ? "deleteContentBackward" : "insertText",
                data: key === "<" ? null : key,
                previous,
                wasNegative: negative,
            },
            rules,
        );
        value = result.value;
        negative = result.negative;
    }
    return value;
}

/** Selects everything, then presses one key. */
function replaceAll(key: string, value: string, rules: NumberRules) {
    return applyNumberEdit(
        {
            raw: key,
            caret: 1,
            inputType: "insertText",
            data: key,
            previous: formatNumberText(value, rules),
            wasNegative: value.startsWith("-"),
        },
        rules,
    ).value;
}

describe("cents entry", () => {
    it("fills from the right", () => {
        expect(press("1", CENTS)).toBe("0.01");
        expect(press("1250", CENTS)).toBe("12.50");
        expect(press("123456789", CENTS)).toBe("1234567.89");
    });

    it("shifts right on backspace, then empties", () => {
        expect(press("<", CENTS, "12.50")).toBe("1.25");
        expect(press("<", CENTS, "0.05")).toBe("");
        expect(press("<", CENTS, "0")).toBe("");
    });

    it("keeps a typed 0 as 0, not blank", () => {
        expect(press("0", CENTS)).toBe("0.00");
        expect(press("05", CENTS)).toBe("0.05");
    });

    it("has no decimals for currencies without cents", () => {
        expect(press("1250", YEN)).toBe("1250");
        expect(formatNumberText("1250", YEN)).toBe("1,250");
        expect(press("0", YEN)).toBe("0");
    });

    it("starts again when typing over a selected amount", () => {
        expect(replaceAll("5", "842.50", CENTS)).toBe("0.05");
    });

    it("stops growing at the longest amount", () => {
        const value = press("9".repeat(30), CENTS);
        expect(value).toBe("999999999999.99");
    });
});

describe("plain entry", () => {
    it("types normally", () => {
        expect(press("1250", PLAIN)).toBe("1250");
        expect(press("1250.5", PLAIN)).toBe("1250.5");
        expect(press(".5", PLAIN)).toBe("0.5");
        expect(press("007", PLAIN)).toBe("7");
    });

    it("allows one dot and the set decimals", () => {
        expect(press("1.234", PLAIN)).toBe("1.23");
        expect(press("1.2.3", PLAIN)).toBe("1.23");
        expect(press("12.5", COUNT)).toBe("125");
    });

    it("reads a comma key as a dot", () => {
        expect(press("1250,5", PLAIN)).toBe("1250.5");
    });

    it("keeps a half-typed decimal on screen", () => {
        expect(formatNumberText("1234.", PLAIN)).toBe("1,234.");
        expect(formatNumberText("0.50", PLAIN)).toBe("0.50");
    });

    it("empties to blank", () => {
        expect(press("<", PLAIN, "5")).toBe("");
    });

    it("deletes the digit when backspacing over a comma", () => {
        const result = applyNumberEdit(
            {
                raw: "1234",
                caret: 1,
                inputType: "deleteContentBackward",
                data: null,
                previous: "1,234",
                wasNegative: false,
            },
            PLAIN,
        );
        expect(result.value).toBe("234");
        expect(result.caretFromEnd).toBe(3);
    });

    it("keeps the caret in place when a comma appears", () => {
        // 1|234 -> type 9 -> 19|234
        const result = applyNumberEdit(
            {
                raw: "19,234",
                caret: 2,
                inputType: "insertText",
                data: "9",
                previous: "1,234",
                wasNegative: false,
            },
            PLAIN,
        );
        expect(result.value).toBe("19234");
        expect(caretFromEnd("19,234", result.caretFromEnd)).toBe(3);
    });
});

describe("negatives", () => {
    it("keeps the minus when typing over a negative balance", () => {
        expect(replaceAll("5", "-15200", BALANCE)).toBe("-0.05");
        expect(press("5", BALANCE, "-1.00")).toBe("-10.05");
    });

    it("drops the minus when it is deleted", () => {
        const result = applyNumberEdit(
            {
                raw: "20.00",
                caret: 0,
                inputType: "deleteContentBackward",
                data: null,
                previous: "-20.00",
                wasNegative: true,
            },
            BALANCE,
        );
        expect(result.value).toBe("20.00");
    });

    it("accepts a typed minus only where negatives are allowed", () => {
        expect(press("-20", BALANCE)).toBe("-0.20");
        expect(press("-20", PLAIN)).toBe("20");
    });

    it("never saves a negative zero", () => {
        expect(press("-0", BALANCE)).toBe("0.00");
        expect(parseNumberText("-0", BALANCE)).toBe("0.00");
    });
});

describe("pasted and scripted text", () => {
    it("reads a finished amount as written", () => {
        expect(parseNumberText("S$1,234.56", CENTS)).toBe("1234.56");
        expect(parseNumberText("850", CENTS)).toBe("850.00");
        expect(parseNumberText("1,250", PLAIN)).toBe("1250");
        expect(parseNumberText("-S$40.10", BALANCE)).toBe("-40.10");
        expect(parseNumberText("-40", CENTS)).toBe("40.00");
        expect(parseNumberText("12.7", COUNT)).toBe("13");
    });

    it("ignores text without a number", () => {
        expect(parseNumberText("abc", CENTS)).toBe("");
        expect(parseNumberText("", CENTS)).toBe("");
    });

    it("treats a whole-field replacement as a finished amount", () => {
        const edit = { caret: 3, previous: "", wasNegative: false };
        expect(applyNumberEdit({ ...edit, raw: "850" }, CENTS).value).toBe(
            "850.00",
        );
        expect(
            applyNumberEdit(
                { ...edit, raw: "850", inputType: "insertText", data: "850" },
                CENTS,
            ).value,
        ).toBe("850.00");
    });
});

describe("display", () => {
    it("groups thousands and pads cents", () => {
        expect(formatNumberText("1234567.5", CENTS)).toBe("1,234,567.50");
        expect(formatNumberText("-15200", BALANCE)).toBe("-15,200.00");
        expect(formatNumberText("208000", COUNT)).toBe("208,000");
    });

    it("shows blank for blank or broken values", () => {
        expect(formatNumberText("", CENTS)).toBe("");
        expect(formatNumberText("abc", PLAIN)).toBe("");
    });

    it("always gives callers text that parseFloat reads in full", () => {
        expect(parseFloat(press("125000", CENTS))).toBe(1250);
        expect(parseFloat(press("1250", PLAIN))).toBe(1250);
    });
});

describe("stepNumber", () => {
    it("moves to the next multiple inside the limits", () => {
        expect(stepNumber(453, 1, { step: 10 })).toBe(460);
        expect(stepNumber(453, -1, { step: 10 })).toBe(450);
        expect(stepNumber(0, -1, { step: 10 })).toBe(0);
        expect(stepNumber(31, 1, { step: 1, min: 1, max: 31 })).toBe(31);
    });
});
