import { describe, it, expect } from "vitest";
import { SECTIONS } from "../src/lib/sectionNav";
import {
    goalPath,
    redirectOldLink,
    resolveSection,
    sectionPagePath,
    type SectionId,
} from "../src/lib/sectionPaths";

describe("resolveSection", () => {
    it.each<[string, SectionId, string | null]>([
        ["/spend", "spend", null],
        ["/plan/", "plan", null],
        ["/spend/budget", "spend", "budget"],
        ["/accounts/balances", "accounts", "accounts"],
        ["/accounts/cards", "accounts", "credit_cards"],
        ["/accounts/miles/", "accounts", "miles"],
        ["/plan/goals", "plan", "goals"],
    ])("%s", (path, section, page) => {
        expect(resolveSection(path)).toEqual({ section, page });
    });

    it.each(["/", "/dashboard", "/settings/ai", "/inbox", "/budget", "/spending"])(
        "ignores %s",
        (path) => expect(resolveSection(path)).toBeNull(),
    );

    it("round-trips every page's link, with no redirect", () => {
        for (const id of Object.keys(SECTIONS) as SectionId[]) {
            for (const page of SECTIONS[id].pages) {
                const path = sectionPagePath(id, page.id as never);
                expect(resolveSection(path)).toEqual({
                    section: id,
                    page: page.id,
                });
                expect(redirectOldLink(path, "?read=a")).toBeNull();
            }
        }
    });
});

describe("goalPath", () => {
    it("links to Goals, or to one goal", () => {
        expect(goalPath()).toBe("/plan/goals");
        expect(goalPath("g 1")).toBe("/plan/goals?goalId=g%201");
    });
});

describe("redirectOldLink", () => {
    it.each([
        ["/expenses", "/spend/expenses"],
        ["/budget", "/spend/budget"],
        ["/goals", "/plan/goals"],
        ["/piggy", "/plan/piggy"],
        ["/recurring", "/plan/recurring"],
        ["/loans/", "/plan"],
        ["/plan/loans", "/plan"],
        ["/spend?tab=expenses", "/spend/expenses"],
        ["/spend?tab=budget", "/spend/budget"],
        ["/accounts?tab=accounts", "/accounts/balances"],
        ["/accounts?tab=credit_cards", "/accounts/cards"],
        ["/accounts?tab=miles&read=a", "/accounts/miles?read=a"],
        ["/plan?tab=bonus", "/plan/bonus"],
        // Other params survive
        ["/budget?read=a%2Cb", "/spend/budget?read=a%2Cb"],
        ["/goals?goalId=g1&read=a", "/plan/goals?goalId=g1&read=a"],
        [
            "/expenses?action=new&amount=12.50&merchant=Grab",
            "/spend/expenses?action=new&amount=12.50&merchant=Grab",
        ],
        // A goal link wins over ?tab=, which wins over the path
        ["/plan?goalId=g1&tab=bonus", "/plan/goals?goalId=g1"],
        ["/recurring?tab=bonus", "/plan/bonus"],
        // Unknown pages open their section
        ["/spend/nope?read=a", "/spend?read=a"],
    ])("%s → %s", (from, to) => {
        const url = new URL(from, "https://app.test");
        const target = redirectOldLink(url.pathname, url.search);
        expect(`${target?.pathname}${target?.search}`).toBe(to);
    });

    it.each(["/spend", "/plan/", "/spend?tab=nope", "/", "/settings/ai", "/constructor"])(
        "leaves %s alone",
        (from) => {
            const url = new URL(from, "https://app.test");
            expect(redirectOldLink(url.pathname, url.search)).toBeNull();
        },
    );
});
