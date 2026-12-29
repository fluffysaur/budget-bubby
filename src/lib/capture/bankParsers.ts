/**
 * Reads a raw bank notification or SMS alert ("Your DBS card ending 1234 was
 * used for SGD12.50 on 11 Nov 14:32 at GRAB*FOOD.") into a capture.
 *
 * Tuned for the usual wording of Singapore banks (DBS/POSB, OCBC, UOB,
 * Standard Chartered, Citibank, HSBC) and generic card SMS. Bank wording
 * changes, so the extraction is keyword based rather than one strict pattern
 * per bank: find the amount, then the merchant or payee after "at"/"to",
 * then an optional date and time read as Singapore time.
 *
 * Pure: shared by the capture-expense Edge Function and tests.
 */

import { parseCapturedAmount } from "./parseAmount";

export const MAX_RAW_TEXT_LENGTH = 1000;

export type IgnoreReason = "otp" | "declined" | "incoming" | "not_a_charge";

export interface BankAlertContext {
    title?: string | null;
    sender?: string | null;
    app?: string | null;
}

export type BankAlert =
    | {
          kind: "charge";
          amount: number;
          currency: string;
          /** The amount as written, e.g. "SGD 12.50". */
          rawAmount: string;
          /** Merchant or payee as written, or null when none is named. */
          merchant: string | null;
          /** Only set when the alert names a time, or a day other than today. */
          occurredAt: Date | null;
          bank: string | null;
          /** Card name when explicitly named (e.g. Google Wallet), or null. */
          cardName: string | null;
          /** Last 4 digits of the card when present in the alert, or null. */
          cardLast4: string | null;
      }
    | {
          /** A credit card bill payment: never spend (#426). */
          kind: "card_payment";
          amount: number;
          currency: string;
          rawAmount: string;
          occurredAt: Date | null;
          /** The card's bank (Citibank for an OCBC transfer to a Citi card). */
          bank: string | null;
          /** The card as the paying bank names it ("Citi Rewards"), or null. */
          cardName: string | null;
          cardLast4: string | null;
          /** "payer": the paying bank or AXS. "card": the card's own bank. */
          side: "payer" | "card";
      }
    | { kind: "ignore"; reason: IgnoreReason };

// Checked in order: an OTP for a purchase also names an amount and merchant.
const OTP =
    /\b(?:otp|one[- ]time (?:password|passcode|pin|code)|verification code|security code|authentication code|2fa)\b/i;
const DECLINED =
    /\b(?:declined|unsuccessful|failed|rejected|not approved|not processed|cancelled|canceled|voided)\b/i;
const INCOMING =
    /\b(?:received|credited|incoming|deposited|refund(?:ed)?|cashback|salary|reversed|reversal)\b/i;
const OUTBOUND =
    /\b(?:used|charged|charge of|spent|spend|transaction|purchase|paid|payment|debited|deducted|transfer(?:red)?|sent|withdrawn|withdrawal)\b|\bamount\s*:/i;

const BANKS: readonly [RegExp, string][] = [
    [/\bposb\b/i, "POSB"],
    [/\b(?:dbs|paylah|digibank)\b/i, "DBS"],
    [/\bocbc\b/i, "OCBC"],
    [/\buob\b/i, "UOB"],
    [/\b(?:scb|standard chartered|stanchart)\b/i, "Standard Chartered"],
    [/\bciti(?:bank(?:sg)?)?\b/i, "Citibank"],
    [/\bhsbc\b/i, "HSBC"],
    [/^trust\b|\btrust\s+(?:bank|card)\b/i, "Trust"],
    [/\bgxs\b/i, "GXS"],
    [/\bmaribank\b/i, "MariBank"],
    [/\byoutrip\b/i, "YouTrip"],
    [/\brevolut\b/i, "Revolut"],
    [/^wise\b|\bwise\s+(?:card|account)\b/i, "Wise"],
    [/\bmaybank\b/i, "Maybank"],
    // Last: "DBS Altitude American Express" is a DBS card
    [/\b(?:amex|american express)\b/i, "American Express"],
];

const CODES =
    "SGD|USD|EUR|GBP|JPY|CNY|RMB|HKD|TWD|AUD|NZD|MYR|IDR|KRW|THB|VND|PHP|INR|CHF|CAD";
const NUM = String.raw`\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?`;
// A currency is required next to the number, so card digits and phone
// numbers are never read as the amount.
const AMOUNT = new RegExp(
    String.raw`(?:\b(?:${CODES})\s?|(?:\b[A-Z]{1,2})?\$\s?|\bRM\s?|[€£¥₩฿₫₱]\s?)(?:${NUM})(?!\d)|(?:${NUM})\s?(?:${CODES})\b`,
    "i",
);

const AMOUNT_PREFIX = new RegExp(
    String.raw`^(?:${AMOUNT.source})(?:\s|$)`,
    "i",
);

// Google Wallet notification body: "$12.50 with Citi Rewards ••1234"
const GOOGLE_WALLET_BODY = new RegExp(
    String.raw`^\s*(${AMOUNT.source})\s+with\s+(.+?)\s*(?:•{2,}|\*{2,}|[xX]{2,})\s*(\d{4})\b`,
    "i",
);

const CARD_LAST4_PATTERNS: readonly RegExp[] = [
    /\b(?:card|visa|mastercard|amex)\b[^.,;\n]{0,24}?\bending(?:\s+(?:in|with))?\s+(?:[•*xX]+\s*)?(\d{4})\b/i,
    /(?:•{2,}|\*{2,}|[xX]{4,})\s*(\d{4})\b/,
    /\bcard\s+(?:no\.?\s*)?(?:[•*xX]+\s*)?(\d{4})\b/i,
];
// Where a merchant or payee starts, and where it ends.
const MERCHANT_START = /\b(?:(?:at|to)\b\s*:?|(?:merchant|payee)\s*:)\s*/gi;
const MERCHANT_END =
    /\s+on\s+(?:\d|your\b|card\b)|\.(?:\s|$)|[;!?]|\s+if\b|\s+not you\b|\s+(?:was|is|has|have|were|using|via|with|from|ref)\b|$/i;
const NOT_A_MERCHANT =
    /^(?:your|you|the|my|card|be|view|call|approve)\b|^\d{1,2}[:.]\d{2}/i;
// "to Acc ending 5678 (JORDAN TEST)" -> "JORDAN TEST"
const ACCOUNT_WITH_NAME =
    /^(?:acc(?:ount)?|a\/c|mobile|nric|uen|card)\b[^(]*\(([^)]+)\)/i;

const MONTHS = [
    "jan",
    "feb",
    "mar",
    "apr",
    "may",
    "jun",
    "jul",
    "aug",
    "sep",
    "oct",
    "nov",
    "dec",
];
const MONTH_NAME =
    "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
const TIME = String.raw`(?:\s*(?:at|,|-)?\s*(\d{1,2})[:.](\d{2})(?:\s?([ap])\.?m\.?)?(?!\d))?`;
// "11 Nov 14:32", "11NOV26", "11 November 2026 2:10PM"
const DATE_DMY = new RegExp(
    String.raw`\b(\d{1,2})\s?(${MONTH_NAME})(?![a-z])\s?(\d{4}|\d{2})?(?![\d:])${TIME}`,
    "i",
);
// "11/11/26", "11/11/2026 13:15" (day first, as in Singapore)
const DATE_SLASH = new RegExp(
    String.raw`\b(\d{1,2})/(\d{1,2})/(\d{4}|\d{2})(?!\d)${TIME}`,
    "i",
);

const SGT_OFFSET_MS = 8 * 3_600_000;
const DAY_MS = 86_400_000;

function normalizeText(raw: string): string {
    return (
        raw
            .slice(0, MAX_RAW_TEXT_LENGTH)
            // Line breaks separate fields ("To: X\nDate: Y")
            .replace(/\s*[\r\n]+\s*/g, ". ")
            // eslint-disable-next-line no-control-regex
            .replace(/[\u0000-\u001f\u007f]/g, " ")
            .replace(/\s+/g, " ")
            .trim()
    );
}

const CARD_LAST4_IN_NAME = /(?:•{2,}|\*{2,}|[xX]{2,}|ending\s+)\s*(\d{4})\b/i;

/** Last 4 digits in a stored card name ("Citi Rewards ••1234"), or null. */
export function extractCardLast4(
    cardName: string | null | undefined,
): string | null {
    if (!cardName) return null;
    return cardName.match(CARD_LAST4_IN_NAME)?.[1] ?? null;
}

/** Canonical bank name found in free text ("Citi Rewards" -> "Citibank"). */
export function detectBank(text: string): string | null {
    for (const [pattern, name] of BANKS) {
        if (pattern.test(text)) return name;
    }
    return null;
}

function findCardLast4(text: string): string | null {
    for (const pattern of CARD_LAST4_PATTERNS) {
        const match = text.match(pattern);
        if (match?.[1]) return match[1];
    }
    return null;
}

// Citi: "a charge of SGD4.50 on your Card ending 1234 by Sample Cafe* 00123456789-AB1C
// Singapore SGP on 11/11/26 14:32." The merchant follows "by", and Citi adds a
// reference number (either space-separated or attached with "*") and
// "city + country code" to it.
const CITI_MERCHANT =
    /\b(?:charge|transaction) of\b(?:[^.]|\.\d)*?\bby\s+(.+?)(?=\s+on\s+\d|\.(?:\s|$)|$)/i;
const CITI_ATTACHED_REFERENCE = /\*\s*\d{6,}(?:-[a-z0-9]+)?\b/gi;
const CITI_REFERENCE = /^\d{6,}(?:-[a-z0-9]+)?$/i;
const CITI_LOCATION = /\s+(?:singapore|sg|sgp|sin)(?:\s+(?:sg|sgp))?$/i;

function trimMerchantTail(raw: string): string {
    return raw.replace(/[\s,*&:]+$/, "").trim();
}

function findCitiMerchant(text: string): string | null {
    const raw = text.match(CITI_MERCHANT)?.[1];
    if (!raw) return null;
    const words = raw
        .replace(CITI_LOCATION, "")
        .replace(CITI_ATTACHED_REFERENCE, "")
        .split(" ")
        .filter((word) => word && !CITI_REFERENCE.test(word));
    // "Sample Cafe*" -> "Sample Cafe", "SIMBATELECOM*132767545" -> "SIMBATELECOM", "Cafe &" -> "Cafe"
    const name = trimMerchantTail(words.join(" "));
    return name || null;
}

function findMerchant(text: string): string | null {
    return findAtOrToMerchant(text) ?? findCitiMerchant(text);
}

function findAtOrToMerchant(text: string): string | null {
    for (const start of text.matchAll(MERCHANT_START)) {
        const rest = text.slice((start.index ?? 0) + start[0].length);
        const end = rest.search(MERCHANT_END);
        let candidate = trimMerchantTail(
            rest
                .slice(0, end === -1 ? undefined : end)
                .replace(CITI_ATTACHED_REFERENCE, ""),
        );
        if (
            !candidate ||
            NOT_A_MERCHANT.test(candidate) ||
            AMOUNT_PREFIX.test(candidate)
        ) {
            continue;
        }
        const named = candidate.match(ACCOUNT_WITH_NAME);
        if (named) candidate = trimMerchantTail(named[1]);
        if (candidate) return candidate;
    }
    return null;
}

function sgtYear(now: Date): number {
    return new Date(now.getTime() + SGT_OFFSET_MS).getUTCFullYear();
}

function sgtDayStart(now: Date): number {
    const shifted = now.getTime() + SGT_OFFSET_MS;
    return shifted - (shifted % DAY_MS) - SGT_OFFSET_MS;
}

function buildDate(
    day: number,
    month: number,
    yearText: string | undefined,
    hourText: string | undefined,
    minuteText: string | undefined,
    meridiem: string | undefined,
    now: Date,
): Date | null {
    if (month < 0 || month > 11 || day < 1) return null;

    let hour = 0;
    let minute = 0;
    const hasTime = hourText !== undefined && minuteText !== undefined;
    if (hasTime) {
        hour = Number(hourText);
        minute = Number(minuteText);
        if (meridiem) {
            if (hour < 1 || hour > 12) return null;
            hour = (hour % 12) + (meridiem.toLowerCase() === "p" ? 12 : 0);
        }
        if (hour > 23 || minute > 59) return null;
    }

    const make = (year: number) => {
        if (day > new Date(Date.UTC(year, month + 1, 0)).getUTCDate())
            return null;
        // Noon when only a day is given, so it lands on the right SGT date
        const ms =
            Date.UTC(year, month, day, hasTime ? hour : 12, minute) -
            SGT_OFFSET_MS;
        return ms;
    };

    let ms: number | null;
    if (yearText) {
        const year = Number(yearText);
        ms = make(yearText.length === 2 ? 2000 + year : year);
    } else {
        const year = sgtYear(now);
        ms = make(year);
        // "31 Dec" read on 1 Jan is last year's
        if (ms !== null && ms > now.getTime() + DAY_MS) ms = make(year - 1);
    }
    if (ms === null) return null;

    if (!hasTime) {
        // Today's date alone adds nothing over "now"
        const today = sgtDayStart(now);
        if (ms >= today && ms < today + DAY_MS) return null;
    }
    return new Date(ms);
}

function findDate(text: string, now: Date): Date | null {
    const dmy = text.match(DATE_DMY);
    if (dmy) {
        const month = MONTHS.indexOf(dmy[2].slice(0, 3).toLowerCase());
        return buildDate(
            Number(dmy[1]),
            month,
            dmy[3],
            dmy[4],
            dmy[5],
            dmy[6],
            now,
        );
    }
    const slash = text.match(DATE_SLASH);
    if (slash) {
        return buildDate(
            Number(slash[1]),
            Number(slash[2]) - 1,
            slash[3],
            slash[4],
            slash[5],
            slash[6],
            now,
        );
    }
    return null;
}

// Card bill payments (#426) --------------------------------------------------
// Words that mark a payee as a credit card rather than a person or account.
const CARD_HINT =
    /\b(?:cards?|credit|visa|mastercard|amex|american express|rewards?|miles|premiermiles|cashback|cash\s?back|platinum|signature|infinite|prestige|krisflyer|altitude)\b/i;
// Card side: "We have received a payment of SGD1,234.56 to your ... Card ending 1234"
const CARD_SIDE_PAYMENT =
    /\b(?:received|credited|posted)\b(?:[^.]|\.\d){0,40}\bpayment\b|\bpayment\b(?:[^.]|\.\d){0,60}\b(?:received|credited|posted)\b/i;
// The card must be where the money goes: "to / for / on your ... card", not
// "with / by / from your card" (a purchase or a shop's receipt).
const TO_A_CARD =
    /\b(?:to|for|on|towards)\s+(?:(?!\b(?:to|for|on|with|by|using|via|from|at)\b)[^.]){0,50}?\bcard\b(?!\s+(?:payment|transaction|purchase))/i;
const NOT_A_BILL_PAYMENT = /\b(?:refund(?:ed)?|cashback|reversal|reversed|rebate)\b/i;
const AXS = /\baxs\b/i;
const PAYING_VERB = /\b(?:transfer(?:red)?|paid|payment|bill|sent|giro)\b/i;
// "SGD 500.00 to your credit card": no bank is named, so it is the sender's own.
const TO_OWN_CARD = new RegExp(
    String.raw`(?:${AMOUNT.source})\s+to\s+(?:your|my)\s+credit\s+cards?\b`,
    "i",
);
// "charged to your DBS card ending 1234 at SHOP" is a purchase, not a bill payment.
const CARD_PURCHASE = /\b(?:used|charged|charge of|spent|purchase)\b/i;
const PAYEE_START = /\bto\b\s*:?\s*/gi;
const PAYEE_END =
    /\.(?:\s|$)|[;!?]|\s+on\s+\d|\s+(?:was|is|has|have|were|successful|via|from|ref|using|with|by|at)\b|$/i;
const PAYEE_OWNER = /^(?:my|your|the)\s+/i;
const PAYEE_ACCOUNT_TAIL =
    /\s*(?:\([^)]*\)|\b(?:acc(?:oun)?t|a\/c|card)?\s*(?:no\.?\s*)?ending\s+(?:in\s+)?\d{4}\b)\s*$/i;
// "(-001234)", "(Acct ending 1234)", "(xxxx-1234)": the last 4 digits.
const PAYEE_DIGITS = /\(([^)]*\d{4}[^)]*)\)|\bending\s+(?:in\s+)?(?:[•*xX]+\s*)?(\d{4})\b/i;

/** The payee after "to" when it names a bank's credit card, or null. */
function findCardPayee(
    text: string,
): { name: string; bank: string; last4: string | null } | null {
    for (const start of text.matchAll(PAYEE_START)) {
        const rest = text.slice((start.index ?? 0) + start[0].length);
        const end = rest.search(PAYEE_END);
        const raw = rest.slice(0, end === -1 ? undefined : end).trim();
        const bank = detectBank(raw);
        if (!raw || !bank || !CARD_HINT.test(raw)) continue;
        const digits = raw.match(PAYEE_DIGITS);
        const allDigits = (digits?.[1] ?? digits?.[2] ?? "").replace(/\D/g, "");
        const name = trimMerchantTail(
            raw.replace(PAYEE_OWNER, "").replace(PAYEE_ACCOUNT_TAIL, ""),
        );
        return {
            name: name || bank,
            bank,
            last4: allDigits.length >= 4 ? allDigits.slice(-4) : null,
        };
    }
    return null;
}

function readAmount(text: string, title: string) {
    const match = text.match(AMOUNT) ?? title.match(AMOUNT);
    if (!match) return null;
    const rawAmount = match[0].trim();
    const amount = parseCapturedAmount(rawAmount);
    return amount.ok ? { ...amount, rawAmount } : null;
}

function findCardPayment(
    text: string,
    title: string,
    context: string[],
    now: Date,
): BankAlert | null {
    const combined = [title, text].filter(Boolean).join(". ");
    if (NOT_A_BILL_PAYMENT.test(combined)) return null;

    let side: "payer" | "card";
    let payee: ReturnType<typeof findCardPayee> = null;
    if (CARD_SIDE_PAYMENT.test(combined) && TO_A_CARD.test(combined)) {
        side = "card";
    } else if (
        (PAYING_VERB.test(combined) || AXS.test(combined)) &&
        !CARD_PURCHASE.test(combined)
    ) {
        payee = findCardPayee(text) ?? findCardPayee(title);
        if (!payee && !TO_OWN_CARD.test(combined)) return null;
        side = "payer";
    } else {
        return null;
    }

    const amount = readAmount(text, title);
    if (!amount) return null;
    return {
        kind: "card_payment",
        amount: amount.amount,
        currency: amount.currency,
        rawAmount: amount.rawAmount,
        occurredAt: findDate(text, now) ?? findDate(title, now),
        bank:
            payee?.bank ??
            [text, title, ...context].map(detectBank).find(Boolean) ??
            null,
        cardName: payee?.name ?? null,
        cardLast4:
            payee?.last4 ?? findCardLast4(text) ?? findCardLast4(title),
        side,
    };
}

export function parseBankAlert(
    raw: string,
    now: Date,
    context?: BankAlertContext,
): BankAlert {
    const text = normalizeText(raw);
    const title = context?.title ? normalizeText(context.title) : "";
    const app = context?.app ? normalizeText(context.app) : "";
    const sender = context?.sender ? normalizeText(context.sender) : "";
    const combined = [title, text].filter(Boolean).join(". ");

    if (OTP.test(combined)) return { kind: "ignore", reason: "otp" };
    if (DECLINED.test(combined)) return { kind: "ignore", reason: "declined" };
    const cardPayment = findCardPayment(text, title, [app, sender], now);
    if (cardPayment) return cardPayment;
    if (INCOMING.test(combined)) return { kind: "ignore", reason: "incoming" };

    const walletMatch = text.match(GOOGLE_WALLET_BODY);
    if (walletMatch) {
        const rawAmount = walletMatch[1].trim();
        const amount = parseCapturedAmount(rawAmount);
        if (!amount.ok) return { kind: "ignore", reason: "not_a_charge" };
        const cardName = walletMatch[2].trim() || null;
        const cardLast4 = walletMatch[3] ?? null;
        const merchant = title ? trimMerchantTail(title) || null : null;
        return {
            kind: "charge",
            amount: amount.amount,
            currency: amount.currency,
            rawAmount,
            merchant,
            occurredAt: findDate(text, now) ?? findDate(title, now),
            bank:
                (cardName ? detectBank(cardName) : null) ??
                detectBank(text) ??
                detectBank(title) ??
                detectBank(app) ??
                detectBank(sender),
            cardName,
            cardLast4,
        };
    }

    if (!OUTBOUND.test(combined)) {
        return { kind: "ignore", reason: "not_a_charge" };
    }

    const amountMatch = text.match(AMOUNT) ?? title.match(AMOUNT);
    if (!amountMatch) return { kind: "ignore", reason: "not_a_charge" };
    const rawAmount = amountMatch[0].trim();
    const amount = parseCapturedAmount(rawAmount);
    if (!amount.ok) return { kind: "ignore", reason: "not_a_charge" };

    return {
        kind: "charge",
        amount: amount.amount,
        currency: amount.currency,
        rawAmount,
        merchant: findMerchant(text) ?? findMerchant(title),
        occurredAt: findDate(text, now) ?? findDate(title, now),
        bank:
            detectBank(text) ??
            detectBank(title) ??
            detectBank(app) ??
            detectBank(sender),
        cardName: null,
        cardLast4: findCardLast4(text) ?? findCardLast4(title),
    };
}
