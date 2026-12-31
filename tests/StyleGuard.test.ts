/**
 * Keeps the pre-0.15 look (inked outlines, hard offset shadows) and one-off
 * colours from coming back. Rules: docs/agent-ui-reference.md.
 */
import { describe, it, expect } from "vitest";

const SOURCES = import.meta.glob("../src/**/*.{ts,tsx}", {
    query: "?raw",
    import: "default",
    eager: true,
}) as Record<string, string>;

/** Artwork and saved colour presets keep their own colours. */
const HEX_EXEMPT = [
    "components/accounts/AddEditCreditCardModal.tsx",
    "components/bubby/BubbyEgg.tsx",
    "components/bubby/HatchStage.tsx",
    "components/bubby/SnackArt.tsx",
    "components/bubby/parts/",
    "components/inbox/CategoryScene.tsx",
    "components/piggy/PiggyArt.tsx",
    "components/ui/BubbyConstruction.tsx",
    "components/ui/BubbyIcon.tsx",
    "components/ui/stickers/",
    "components/whatsNew/OldBubby.tsx",
];

/** Drops comments, so issue numbers like #426 don't read as colours. */
function stripComments(src: string): string {
    return src
        .replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ""))
        .replace(/(^|\s)\/\/.*$/gm, "$1");
}

const FILES = Object.entries(SOURCES)
    .filter(([path]) => !path.includes("__tests__"))
    .map(([path, src]) => ({
        path: path.replace("../src/", ""),
        lines: stripComments(src).split("\n"),
    }));

function findMatches(
    pattern: RegExp,
    include: (path: string) => boolean = () => true,
): string[] {
    return FILES.filter((f) => include(f.path)).flatMap((f) =>
        f.lines.flatMap((line, i) =>
            pattern.test(line) ? [`${f.path}:${i + 1} ${line.trim()}`] : [],
        ),
    );
}

const isUi = (path: string) =>
    /^(components|pages)\//.test(path) || path === "App.tsx";

describe("Style guard", () => {
    it("scans the app source", () => {
        expect(FILES.filter((f) => isUi(f.path)).length).toBeGreaterThan(100);
    });

    it("draws Bubby's world without black outlines", () => {
        // BubbyConstruction is unused; eyes are the only inked lines elsewhere
        const isArt = (path: string) =>
            /^(components\/(bubby|inbox|piggy)\/|components\/ui\/BubbyIcon|lib\/bubby\/)/.test(
                path,
            );
        expect(findMatches(/#141414/, isArt)).toEqual([]);
        expect(
            findMatches(/stroke(=\{|: )INK/, isArt).filter(
                (m) =>
                    !/^components\/(bubby\/parts\/Face|ui\/BubbyIcon|piggy\/PiggyArt)\.tsx/.test(
                        m,
                    ),
            ),
        ).toEqual([]);
    });

    it("has no inked outlines or hard offset shadows", () => {
        expect(findMatches(/border-ink|shadow-cute|card-cute/)).toEqual([]);
    });

    it("has no glossy or edged buttons", () => {
        expect(findMatches(/satin/)).toEqual([]);
    });

    it("uses plain lilac, without a peony edge, for selected pills", () => {
        expect(findMatches(/border-\(--peony\) bg-\(--pastel/)).toEqual([]);
    });

    it("presses by scaling, not by shifting", () => {
        expect(findMatches(/active:-?translate-[xy]-(?!0\b(?!\.))/)).toEqual(
            [],
        );
    });

    it("has no grey or washed-out dark overrides", () => {
        expect(
            findMatches(
                /dark:(?:[a-z-]+:)*[a-z]+-(?:(?:slate|gray|zinc|neutral|stone)-|[a-z]+-950\/40)/,
            ),
        ).toEqual([]);
    });

    it("has no hardcoded hex colours outside artwork and presets", () => {
        expect(
            findMatches(
                /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b/i,
                (path) =>
                    isUi(path) &&
                    !HEX_EXEMPT.some((exempt) => path.startsWith(exempt)),
            ),
        ).toEqual([]);
    });

    it("stops at extra bold, the heaviest weight the fonts have", () => {
        expect(findMatches(/\bfont-black\b/)).toEqual([]);
    });

    it("keeps small grey text light, except capitals", () => {
        expect(
            findMatches(
                /^(?!.*uppercase)(?=.*[" ]text-\(--text-muted\))(?=.*[" ]text-(?:2xs|xs|sm)[" ])(?=.*[" ]font-bold[" ])<(?:p|span|div|dt|dd)\b/,
            ),
        ).toEqual([]);
    });

    it("has no dot separators between facts", () => {
        expect(
            findMatches(/\u00b7|&middot;|&bull;|(?:^|\s)\u2022(?:\s|$)/),
        ).toEqual([]);
    });
});
