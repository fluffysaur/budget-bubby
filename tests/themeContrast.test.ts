import { describe, it, expect } from "vitest";
import {
    COLOUR_IDS,
    SCARF_COLOURS,
    type ColourId,
} from "../src/lib/personalColours";
// @ts-expect-error node:fs is available in vitest environment
import { readFileSync } from "node:fs";

const env = globalThis as unknown as { process: { cwd: () => string } };
const indexCss: string = readFileSync(
    `${env.process.cwd()}/src/index.css`,
    "utf8",
);

type Theme = Record<string, string>;

function readBlock(selector: string): Theme {
    const start = indexCss.search(new RegExp(`^${selector} \\{`, "m"));
    expect(start, `${selector} block`).toBeGreaterThanOrEqual(0);
    const end = indexCss.indexOf("\n}", start);
    const tokens: Theme = {};
    for (const m of indexCss
        .slice(start, end)
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .matchAll(/(--[\w-]+):\s*([^;]+);/g)) {
        tokens[m[1]] = m[2].trim();
    }
    return tokens;
}

const light = readBlock(":root");
const dark = { ...light, ...readBlock("\\.dark") };

function resolve(theme: Theme, name: string): string {
    let value = theme[name];
    for (let i = 0; value?.startsWith("var(") && i < 5; i++) {
        value = theme[value.slice(4, -1).trim()];
    }
    expect(value, `${name} resolves to a hex colour`).toMatch(
        /^#[0-9a-f]{6}$/i,
    );
    return value;
}

function luminance(hex: string): number {
    const [r, g, b] = [1, 3, 5].map((i) => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(theme: Theme, fg: string, bg: string): number {
    const [a, b] = [
        luminance(resolve(theme, fg)),
        luminance(resolve(theme, bg)),
    ];
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

const PASTEL_FILLS = [
    "--pastel-lilac",
    "--pastel-lilac-dark",
    "--pastel-butter",
    "--pastel-mint",
    "--pastel-mint-dark",
    "--pastel-pink",
    "--pastel-coral",
    "--accent-lilac",
    "--accent-butter",
    "--accent-mint",
    "--accent-pink",
];

describe("theme contrast tokens", () => {
    it.each(PASTEL_FILLS)(
        "on-pastel ink reaches 4.5:1 on %s in both themes",
        (fill) => {
            expect(
                contrast(light, "--text-on-pastel", fill),
            ).toBeGreaterThanOrEqual(4.5);
            expect(
                contrast(dark, "--text-on-pastel", fill),
            ).toBeGreaterThanOrEqual(4.5);
        },
    );

    it.each(["--pastel-lilac", "--pastel-butter", "--pastel-mint", "--pastel-pink"])(
        "muted on-pastel ink reaches 4.5:1 on %s in dark mode",
        (fill) => {
            expect(
                contrast(dark, "--text-on-pastel-muted", fill),
            ).toBeGreaterThanOrEqual(4.5);
        },
    );

    it.each([
        ["--text-ink", "--bg-card"],
        ["--text-ink", "--pill-home"],
        ["--text-ink", "--pill-spend"],
        ["--text-ink", "--pill-accounts"],
        ["--text-ink", "--pill-plan"],
        ["--text-muted", "--bg-cream"],
        ["--text-muted", "--bg-card"],
        ["--text-faint", "--bg-cream"],
        ["--text-faint", "--bg-card"],
        ["--text-on-pastel", "--peony"],
        ["--text-ink", "--tab-on"],
        ["--text-on-pastel", "--button-main"],
        ["--button-danger-ink", "--button-danger"],
        ["--text-ink", "--oat"],
        ["--text-muted", "--oat"],
        ["--tone-ok-text", "--tone-ok-bg"],
        ["--tone-near-text", "--tone-near-bg"],
        ["--tone-over-text", "--tone-over-bg"],
    ])("%s reaches 4.5:1 on %s in both themes", (fg, bg) => {
        expect(contrast(light, fg, bg)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(dark, fg, bg)).toBeGreaterThanOrEqual(4.5);
    });

    it.each(["--bg-card", "--bg-cream"])(
        "form field edges reach 3:1 on %s in both themes",
        (bg) => {
            expect(contrast(light, "--border-field", bg)).toBeGreaterThanOrEqual(3);
            expect(contrast(dark, "--border-field", bg)).toBeGreaterThanOrEqual(3);
        },
    );

    it("keeps on-pastel ink in step with light mode text", () => {
        expect(resolve(light, "--text-on-pastel")).toBe(
            resolve(light, "--text-ink"),
        );
        expect(resolve(light, "--text-on-pastel-muted")).toBe(
            resolve(light, "--text-muted"),
        );
    });

    it("declares a colour scheme per theme so native picker icons follow it", () => {
        expect(indexCss).toMatch(/:root \{[^}]*color-scheme: light;/);
        expect(indexCss).toMatch(/\.dark \{[^}]*color-scheme: dark;/);
    });
});

/** Every token on the page with this App Theme picked. */
function withAccent(id: ColourId, mode: "light" | "dark"): Theme {
    const base = mode === "light" ? light : dark;
    if (id === "peony") return base;
    return {
        ...base,
        ...readBlock(`\\[data-accent="${id}"\\]`),
        ...(mode === "dark"
            ? readBlock(`\\.dark \\[data-accent="${id}"\\]`)
            : {}),
    };
}

const BANDS = ["morning", "afternoon", "evening", "night"];

describe.each(COLOUR_IDS)("App Theme %s", (id) => {
    describe.each(["light", "dark"] as const)("in %s mode", (mode) => {
        const theme = withAccent(id, mode);

        it("keeps text readable on buttons and selected states", () => {
            for (const [fg, bg] of [
                ["--text-on-pastel", "--button-main"],
                ["--text-on-pastel", "--selected"],
                ["--text-on-pastel", "--peony"],
                ["--text-ink", "--selected-light"],
                ["--text-muted", "--selected-light"],
                ["--text-ink", "--pill-home"],
            ]) {
                expect(
                    contrast(theme, fg, bg),
                    `${fg} on ${bg}`,
                ).toBeGreaterThanOrEqual(4.5);
            }
        });

        it("keeps focus rings and dots visible on cards", () => {
            expect(
                contrast(theme, "--peony", "--bg-card"),
            ).toBeGreaterThanOrEqual(3);
        });

        it.each(BANDS)("keeps text readable on the %s sky", (band) => {
            for (const stop of [1, 2, 3]) {
                for (const fg of ["--text-ink", "--text-muted"]) {
                    const bg = `--sky-${band}-${stop}`;
                    expect(
                        contrast(theme, fg, bg),
                        `${fg} on ${bg}`,
                    ).toBeGreaterThanOrEqual(4.5);
                }
            }
        });
    });

    it("uses its main colour for the scarf", () => {
        expect(SCARF_COLOURS[id]).toBe(
            resolve(withAccent(id, "light"), "--button-main"),
        );
    });
});

it("shows the Peony swatch in the default theme's own colours", () => {
    const swatches = [
        [light, readBlock('\\[data-accent="peony"\\]')],
        [dark, readBlock('\\.dark \\[data-accent="peony"\\]')],
    ];
    for (const [theme, swatch] of swatches) {
        expect(swatch["--button-main"]).toBe(theme["--button-main"]);
        expect(swatch["--selected"]).toBe(theme["--selected"]);
    }
});
