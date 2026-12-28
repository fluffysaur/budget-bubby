import { describe, it, expect } from "vitest";
import {
    SECTIONS,
    resolveSection,
    sectionPagePath,
    type SectionId,
} from "../src/lib/sectionNav";

describe("resolveSection", () => {
    it.each<[string, string, SectionId, string | null]>([
        ["/spend", "", "spend", null],
        ["/accounts", "", "accounts", null],
        ["/plan/", "", "plan", null],
        ["/spend", "?tab=nope", "spend", null],
        ["/spend", "?tab=budget", "spend", "budget"],
        ["/budget", "", "spend", "budget"],
        ["/expenses", "?action=new", "spend", "expenses"],
        ["/accounts", "?tab=miles&read=a", "accounts", "miles"],
        ["/goals", "?goalId=g1", "plan", "goals"],
        ["/plan", "?goalId=g1&tab=bonus", "plan", "goals"],
        ["/recurring", "", "plan", "recurring"],
        ["/recurring", "?tab=bonus", "plan", "bonus"],
    ])("%s%s", (path, search, section, page) => {
        expect(resolveSection(path, search)).toEqual({ section, page });
    });

    it.each(["/", "/dashboard", "/settings/ai", "/inbox"])(
        "ignores %s",
        (path) => expect(resolveSection(path)).toBeNull(),
    );

    it("round-trips every page's link", () => {
        for (const id of Object.keys(SECTIONS) as SectionId[]) {
            for (const page of SECTIONS[id].pages) {
                const url = new URL(
                    sectionPagePath(id, page.id),
                    "https://app.test",
                );
                expect(resolveSection(url.pathname, url.search)).toEqual({
                    section: id,
                    page: page.id,
                });
            }
        }
    });
});
