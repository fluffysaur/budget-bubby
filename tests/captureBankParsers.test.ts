import { describe, it, expect } from "vitest";
import { parseBankAlert } from "../src/lib/capture/bankParsers";

// 2026-11-11 15:00 SGT. All sample alerts below are made up: fake merchants,
// fake payees and placeholder card digits.
const NOW = new Date("2026-11-11T07:00:00Z");

function charge(text: string) {
    const res = parseBankAlert(text, NOW);
    if (res.kind !== "charge") {
        throw new Error(`expected a charge, got ${res.kind === "ignore" ? res.reason : res.kind}`);
    }
    return res;
}

describe("parseBankAlert: outbound card charges", () => {
    it.each([
        {
            bank: "DBS",
            text: "Transaction Alert: Your DBS card ending 1234 was used for SGD12.50 on 11 Nov 14:32 at GRAB*FOOD. If unauthorised, call 1800 111 1111.",
            merchant: "GRAB*FOOD",
            amount: 12.5,
            at: "2026-11-11T06:32:00.000Z",
        },
        {
            bank: "POSB",
            text: "POSB: Your card ending 1234 was used for SGD 4.20 on 11 Nov 08:05 at TOAST CAFE SINGAPORE SG. Not you? Call 1800 111 1111.",
            merchant: "TOAST CAFE SINGAPORE SG",
            amount: 4.2,
            at: "2026-11-11T00:05:00.000Z",
        },
        {
            bank: "OCBC",
            text: "Your OCBC card ending 1234 was used for SGD32.00 at SAMPLE MART on 11/11/2026 13:15. If unauthorised, call 6363 3333.",
            merchant: "SAMPLE MART",
            amount: 32,
            at: "2026-11-11T05:15:00.000Z",
        },
        {
            bank: "UOB",
            text: "A transaction of SGD 58.90 was made with your UOB Card ending 1234 on 11/11/26 at DEMO BOOKS. If unauthorised, call 24/7 Fraud Hotline now",
            merchant: "DEMO BOOKS",
            amount: 58.9,
            at: null,
        },
        {
            bank: "Standard Chartered",
            text: "SCB: Transaction alert: SGD 7.80 was charged to your card ending 1234 at EXAMPLE NOODLES on 11 Nov 26 12:01.",
            merchant: "EXAMPLE NOODLES",
            amount: 7.8,
            at: "2026-11-11T04:01:00.000Z",
        },
        {
            bank: "Citibank",
            text: "Citi Alert: A SGD 120.00 transaction was made on your Citi card ending 1234 at FAKE ELECTRONICS on 11/11/26.",
            merchant: "FAKE ELECTRONICS",
            amount: 120,
            at: null,
        },
        {
            bank: "HSBC",
            text: "HSBC: Your card ending 1234 has been charged SGD 15.40 at PLACEHOLDER PIZZA on 11NOV26 at 2:10PM.",
            merchant: "PLACEHOLDER PIZZA",
            amount: 15.4,
            at: "2026-11-11T06:10:00.000Z",
        },
    ])("$bank", ({ bank, text, merchant, amount, at }) => {
        const res = charge(text);
        expect(res.bank).toBe(bank);
        expect(res.merchant).toBe(merchant);
        expect(res.amount).toBe(amount);
        expect(res.currency).toBe("SGD");
        expect(res.occurredAt?.toISOString() ?? null).toBe(at);
    });

    it("reads a Citi credit card alert that names the merchant after 'by'", () => {
        const res = parseBankAlert(
            "There was a charge of SGD4.50 on your Card ending 1234 by Sample Cafe* 00123456789-AB1C Singapore SGP on 11/11/26 14:32. If unauthorized, call our hotline.",
            NOW,
            {
                title: "Citi Alerts - Credit Card/ Ready Credit Transaction",
                app: "Citibank SG",
            },
        );
        expect(res).toMatchObject({
            kind: "charge",
            bank: "Citibank",
            amount: 4.5,
            currency: "SGD",
            rawAmount: "SGD4.50",
            merchant: "Sample Cafe",
        });
        expect(res.kind === "charge" && res.occurredAt?.toISOString()).toBe(
            "2026-11-11T06:32:00.000Z",
        );
    });

    it("keeps a Citi merchant name that has no reference number", () => {
        const res = charge(
            "There was a charge of SGD12.00 on your Card ending 1234 by FAKE CAFE Singapore SGP on 11/11/26 09:00.",
        );
        expect(res.merchant).toBe("FAKE CAFE");
        expect(res.cardLast4).toBe("1234");
    });

    it("strips attached Citi reference numbers, trims trailing &, and detects CitibankSG sender", () => {
        const refRes = parseBankAlert(
            "There was a charge of SGD10.00 on your Card ending 1234 by SIMBATELECOM*132767545 Singapore SGP on 11/11/26 10:15.",
            NOW,
            { sender: "CitibankSG" },
        );
        expect(refRes).toMatchObject({
            kind: "charge",
            bank: "Citibank",
            amount: 10,
            merchant: "SIMBATELECOM",
            cardLast4: "1234",
        });

        const ampRes = parseBankAlert(
            "There was a charge of SGD18.50 on your Card ending 1234 by SAMPLE BAKERY & Singapore SGP on 11/11/26 11:00.",
            NOW,
            { sender: "CitibankSG" },
        );
        expect(ampRes).toMatchObject({
            kind: "charge",
            bank: "Citibank",
            merchant: "SAMPLE BAKERY",
            cardLast4: "1234",
        });
    });

    it("does not treat an amount after 'to' as an HSBC merchant name", () => {
        const noMerchant = charge(
            "HSBC: A card transaction amounting to SGD1.00 was charged on your card ending 1234 on 11/11/26.",
        );
        expect(noMerchant).toMatchObject({
            bank: "HSBC",
            amount: 1,
            merchant: null,
            cardLast4: "1234",
        });

        const withMerchant = charge(
            "HSBC: A card transaction amounting to SGD1.00 at SAMPLE COFFEE on your card ending 1234 on 11/11/26.",
        );
        expect(withMerchant).toMatchObject({
            bank: "HSBC",
            amount: 1,
            merchant: "SAMPLE COFFEE",
            cardLast4: "1234",
        });
    });

    it("parses Google Wallet notifications (title = merchant, body '$X with <card> ••1234')", () => {
        const res = parseBankAlert(
            "$12.50 with Citi Rewards ••1234",
            NOW,
            {
                title: "SAMPLE CAFE",
                app: "Google Wallet",
            },
        );
        expect(res).toMatchObject({
            kind: "charge",
            amount: 12.5,
            currency: "SGD",
            rawAmount: "$12.50",
            merchant: "SAMPLE CAFE",
            bank: "Citibank",
            cardName: "Citi Rewards",
            cardLast4: "1234",
        });
    });

    it("reads foreign currency charges", () => {
        const res = charge(
            "Your DBS card ending 1234 was used for USD9.99 on 10 Nov 23:40 at STREAMCO.COM.",
        );
        expect(res).toMatchObject({
            amount: 9.99,
            currency: "USD",
            merchant: "STREAMCO.COM",
            rawAmount: "USD9.99",
        });
        expect(res.occurredAt?.toISOString()).toBe("2026-11-10T15:40:00.000Z");
    });

    it("reads generic card SMS and symbol amounts", () => {
        const res = charge(
            "Card ending 1234: S$3.50 spent at KOPI CORNER on 11 Nov.",
        );
        expect(res).toMatchObject({
            bank: null,
            amount: 3.5,
            currency: "SGD",
            merchant: "KOPI CORNER",
        });
    });

    it("reads amounts with thousands separators", () => {
        expect(
            charge(
                "Your UOB Card ending 1234 was charged SGD 1,250.00 at SAMPLE TRAVEL.",
            ).amount,
        ).toBe(1250);
    });

    it("returns a null merchant when none is named", () => {
        const res = charge("DBS: SGD 6.00 was debited from your account.");
        expect(res.merchant).toBeNull();
        expect(res.amount).toBe(6);
    });
});

describe("parseBankAlert: outbound transfers", () => {
    it.each([
        {
            text: "DBS: You made a PayNow transfer of SGD 20.00 to ALEX DEMO on 11 Nov 14:00. If unauthorised, call 1800 111 1111.",
            payee: "ALEX DEMO",
            amount: 20,
            bank: "DBS",
        },
        {
            text: "OCBC: You have sent SGD 45.00 via PayNow to SAM SAMPLE on 11/11/2026 09:30.",
            payee: "SAM SAMPLE",
            amount: 45,
            bank: "OCBC",
        },
        {
            text: "UOB: FAST transfer of SGD 300.00 to Acc ending 5678 (JORDAN TEST) was successful.",
            payee: "JORDAN TEST",
            amount: 300,
            bank: "UOB",
        },
        {
            text: "Amount: SGD 18.00\nTo: CASEY PLACEHOLDER\nDate: 11 Nov 2026 10:12",
            payee: "CASEY PLACEHOLDER",
            amount: 18,
            bank: null,
        },
    ])("$text", ({ text, payee, amount, bank }) => {
        const res = charge(text);
        expect(res.merchant).toBe(payee);
        expect(res.amount).toBe(amount);
        expect(res.bank).toBe(bank);
    });
});

describe("parseBankAlert: ignored messages", () => {
    it.each([
        [
            "otp",
            "DBS: Your OTP for the transaction of SGD 12.50 at GRAB*FOOD is 123456. Do not share it with anyone.",
        ],
        [
            "otp",
            "123456 is your One-Time Password for OCBC card ending 1234. Never share this code.",
        ],
        [
            "otp",
            "UOB: Use verification code 654321 to approve SGD 50.00 at DEMO STORE.",
        ],
        [
            "declined",
            "Your DBS card ending 1234 transaction of SGD 80.00 at SAMPLE SHOP was declined.",
        ],
        [
            "declined",
            "Citi Alert: Transaction of SGD 9.00 at FAKE APP was unsuccessful.",
        ],
        [
            "incoming",
            "You have received SGD 25.00 from ALEX DEMO via PayNow on 11 Nov 12:00.",
        ],
        [
            "incoming",
            "OCBC: SGD 3,000.00 was credited to your account ending 1234 (SALARY).",
        ],
        [
            "incoming",
            "DBS: Incoming PayNow of SGD 10.00 from SAM SAMPLE to your account.",
        ],
        [
            "incoming",
            "Refund of SGD 12.00 from SAMPLE SHOP has been processed to your card ending 1234.",
        ],
        ["not_a_charge", "DBS: Your statement for Nov is ready to view."],
        ["not_a_charge", "Your card ending 1234 is now active."],
        ["not_a_charge", ""],
    ])("%s: %s", (reason, text) => {
        expect(parseBankAlert(text, NOW)).toEqual({ kind: "ignore", reason });
    });
});

describe("parseBankAlert: dates", () => {
    it("rolls a yearless date into last year when it would be in the future", () => {
        const jan = new Date("2027-01-01T01:00:00Z");
        const res = parseBankAlert(
            "Your DBS card ending 1234 was used for SGD5.00 on 31 Dec 23:50 at SAMPLE BAR.",
            jan,
        );
        expect(res.kind === "charge" && res.occurredAt?.toISOString()).toBe(
            "2026-12-31T15:50:00.000Z",
        );
    });

    it("ignores impossible dates", () => {
        const res = charge(
            "Your DBS card ending 1234 was used for SGD5.00 on 32 Foo 25:99 at SAMPLE BAR.",
        );
        expect(res.occurredAt).toBeNull();
    });
});

describe("parseBankAlert: digital banks and notification context", () => {
    it.each([
        {
            bank: "DBS",
            text: "digibank: You paid SGD 4.50 to KOPI CORNER.",
        },
        {
            bank: "Trust",
            text: "Trust Bank: You spent S$9.20 at SAMPLE GROCER.",
        },
        {
            bank: "GXS",
            text: "GXS: Payment of SGD 15.00 to DEMO SHOP was completed.",
        },
        {
            bank: "MariBank",
            text: "MariBank: You transferred SGD 20.00 to ALEX DEMO.",
        },
        {
            bank: "YouTrip",
            text: "YouTrip: You spent USD 14.99 at ONLINE STORE.",
        },
        {
            bank: "Revolut",
            text: "Revolut: Paid EUR 8.50 at BAKERY SAMPLE.",
        },
        {
            bank: "Wise",
            text: "Wise: You spent GBP 12.00 at LONDON CAFE.",
        },
    ])("detects $bank", ({ bank, text }) => {
        expect(charge(text).bank).toBe(bank);
    });

    it("uses title, app, and sender as context without trusting phone numbers", () => {
        const fromApp = parseBankAlert(
            "You spent S$6.80 at DEMO BAKERY.",
            NOW,
            { title: "Card Transaction", app: "digibank" },
        );
        expect(fromApp).toMatchObject({
            kind: "charge",
            bank: "DBS",
            amount: 6.8,
            merchant: "DEMO BAKERY",
        });

        const fromTitleSplit = parseBankAlert("at SAMPLE CAFE", NOW, {
            title: "Paid SGD 5.20",
            app: "Trust",
        });
        expect(fromTitleSplit).toMatchObject({
            kind: "charge",
            bank: "Trust",
            amount: 5.2,
            merchant: "SAMPLE CAFE",
        });

        const fromPhoneSender = parseBankAlert(
            "Card ending 1234: S$3.50 spent at KOPI CORNER.",
            NOW,
            { sender: "+6591234567" },
        );
        expect(fromPhoneSender).toMatchObject({
            kind: "charge",
            bank: null,
        });
    });

    it("checks ignore keywords in the notification title", () => {
        expect(
            parseBankAlert("123456 for SGD 12.50 at GRAB*FOOD.", NOW, {
                title: "One-Time Password",
                app: "digibank",
            }),
        ).toEqual({ kind: "ignore", reason: "otp" });
    });

    it("does not false-match Trust or Wise inside a sentence", () => {
        const res = charge(
            "Card ending 1234: SGD 10.00 spent at STREETWISE CAFE. Do not trust unsolicited calls.",
        );
        expect(res.bank).toBeNull();
    });
});

describe("parseBankAlert: credit card bill payments (#426)", () => {
    function cardPayment(text: string, context?: { title?: string; app?: string }) {
        const res = parseBankAlert(text, NOW, context);
        if (res.kind !== "card_payment") {
            throw new Error(`expected a card payment, got ${JSON.stringify(res)}`);
        }
        return res;
    }

    it("reads a bank transfer to a card as the payer side, with the card's bank", () => {
        const res = cardPayment(
            "We transferred SGD 1,234.56 from your 360 Account to My Citi Rewards (-001234) on 11 Nov 2026 at 09:42 SGT.",
            { app: "OCBC" },
        );
        expect(res).toMatchObject({
            amount: 1234.56,
            currency: "SGD",
            bank: "Citibank",
            cardName: "Citi Rewards",
            cardLast4: "1234",
            side: "payer",
        });
    });

    it("reads an AXS bill payment to a card", () => {
        const res = cardPayment(
            "AXS: Payment of SGD 642.10 to Citibank Credit Card (Acct ending 9012) is successful. Receipt no 00000000.",
        );
        expect(res).toMatchObject({
            amount: 642.1,
            bank: "Citibank",
            cardName: "Citibank Credit Card",
            cardLast4: "9012",
            side: "payer",
        });
    });

    it("reads a card's payment received alert as the card side", () => {
        const res = cardPayment(
            "We have received a payment of SGD1,234.56 to your Citi Rewards Card ending 1234. Thank you.",
        );
        expect(res).toMatchObject({
            amount: 1234.56,
            bank: "Citibank",
            cardName: null,
            cardLast4: "1234",
            side: "card",
        });
    });

    it("takes the card side's bank from the app when the text names none", () => {
        const res = cardPayment(
            "Payment of SGD 300.00 received for your card ending 5678.",
            { app: "UOB TMRW" },
        );
        expect(res).toMatchObject({ bank: "UOB", cardLast4: "5678", side: "card" });
    });

    it.each([
        "DBS: Your payment of SGD 800.00 has been credited to your card ending 4128.",
        "UOB: Thank you. We received your payment of SGD 300.00 on your UOB One Card ending 8832.",
        "Citi Alert: SGD1,234.56 payment received on 10 Nov 2026 for Citi Rewards Card ending 1234",
    ])("reads other payment received wordings: %s", (text) => {
        expect(cardPayment(text).side).toBe("card");
    });

    it.each([
        ["DBS: Your bill payment of SGD 500.00 to UOB CARDS is successful.", "UOB"],
        ["DBS: SGD 500.00 was deducted from your account ending 5678 for GIRO to DBS CARDS.", "DBS"],
        ["UOB: You have paid SGD 500.00 to AMERICAN EXPRESS.", "American Express"],
        ["OCBC: You have transferred SGD 500.00 to MAYBANK CREDIT CARD.", "Maybank"],
    ])("reads other card payees: %s", (text, bank) => {
        expect(cardPayment(text)).toMatchObject({ bank, side: "payer" });
    });

    it("reads a payment to your own credit card, named only by its digits", () => {
        expect(
            cardPayment("DBS: You have paid SGD 500.00 to your credit card ending 4128."),
        ).toMatchObject({ bank: "DBS", cardLast4: "4128", side: "payer" });
    });

    // Could also be a loan or a savings account, so the app asks
    it.each([
        ["DBS: You have transferred SGD 500.00 to CITIBANK NA via FAST on 11 Nov 14:32.", "CITIBANK NA"],
        ["OCBC: You have sent SGD 500.00 to CITIBANK (Acct ending 1234) via FAST.", "CITIBANK (Acct ending 1234)"],
        ["AXS: Payment of SGD 500.00 to Standard Chartered is successful.", "Standard Chartered"],
    ])("leaves a transfer to a bank as a charge: %s", (text, merchant) => {
        expect(parseBankAlert(text, NOW)).toMatchObject({ kind: "charge", merchant });
    });

    it("leaves last 4 empty when the payee has no digits", () => {
        const res = cardPayment(
            "OCBC: You have transferred SGD 50.00 to DBS Altitude card.",
        );
        expect(res).toMatchObject({ bank: "DBS", cardLast4: null, side: "payer" });
    });

    it.each([
        "DBS: SGD 5.00 was charged to your DBS card ending 1234 at SAMPLE SHOP.",
        "Your OCBC card ending 1234 was used for SGD32.00 at SAMPLE MART on 11/11/2026 13:15.",
        "DBS: You made a PayNow transfer of SGD 20.00 to ALEX DEMO on 11 Nov 14:00.",
        "UOB: FAST transfer of SGD 300.00 to Acc ending 5678 (JORDAN TEST) was successful.",
        "Your payment of SGD 12.50 to SAMPLE CAFE with your DBS card ending 1234 is complete.",
        "Your card payment of SGD 30.00 at SAMPLE MART has been posted. DBS card ending 1234",
        "DBS: SGD 12.50 was debited to your DBS card ending 1234 at SAMPLE SHOP.",
    ])("keeps charges and person transfers as charges: %s", (text) => {
        expect(parseBankAlert(text, NOW).kind).toBe("charge");
    });

    it.each([
        "Refund of SGD 12.00 from SAMPLE SHOP has been processed to your card ending 1234.",
        "You have received SGD 25.00 from ALEX DEMO via PayNow on 11 Nov 12:00.",
        "Cashback of SGD 5.00 has been credited to your card ending 1234 as a payment rebate.",
        "We have received your payment of SGD 45.00 by card ending 1234. Thank you, SAMPLE CLINIC.",
        "Payment received: SGD 20.00 from Visa card ending 1234 for SAMPLE SHOP.",
        "We received SGD 45.00. Thank you for your card payment, SAMPLE CLINIC.",
    ])("keeps other incoming credits ignored: %s", (text) => {
        expect(parseBankAlert(text, NOW)).toEqual({ kind: "ignore", reason: "incoming" });
    });
});
