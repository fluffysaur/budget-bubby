import { describe, it, expect } from "vitest";
import {
    BOLD_THEMES,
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
        ...(BOLD_THEMES.includes(id) ? { "--button-main-ink": "#ffffff" } : {}),
        ...readBlock(`\\[data-accent="${id}"\\]`),
        ...(mode === "dark"
            ? readBlock(`\\.dark \\[data-accent="${id}"\\]`)
            : {}),
    };
}

/** Bold themes put white on a deep button. */
const BUTTON_INK: Partial<Record<ColourId, string>> = Object.fromEntries(
    BOLD_THEMES.map((id) => [id, "--button-main-ink"]),
);

const BANDS = ["morning", "afternoon", "evening", "night"];

describe.each(COLOUR_IDS)("App Theme %s", (id) => {
    describe.each(["light", "dark"] as const)("in %s mode", (mode) => {
        const theme = withAccent(id, mode);

        it("keeps text readable on buttons and selected states", () => {
            for (const [fg, bg] of [
                [BUTTON_INK[id] ?? "--text-on-pastel", "--button-main"],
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

        it("keeps text readable on the page, cards and tints", () => {
            for (const [fg, bg] of [
                ["--text-ink", "--bg-card"],
                ["--text-muted", "--bg-cream"],
                ["--text-muted", "--bg-card"],
                ["--text-faint", "--bg-cream"],
                ["--text-faint", "--bg-card"],
                ["--text-ink", "--tab-on"],
                ["--text-muted", "--oat"],
                ["--text-ink", "--pastel-lilac-light"],
                ["--text-muted", "--pastel-lilac-light"],
                ["--text-ink", "--pastel-pink-light"],
                ["--text-muted", "--pastel-pink-light"],
                ["--text-on-pastel", "--pastel-lilac"],
                ["--text-on-pastel", "--pastel-pink"],
                ["--text-ink", "--pill-spend"],
                ["--text-muted", "--pill-spend"],
                ["--tone-over-text", "--tone-over-bg"],
            ]) {
                expect(
                    contrast(theme, fg, bg),
                    `${fg} on ${bg}`,
                ).toBeGreaterThanOrEqual(4.5);
            }
            if (id !== "peony") {
                for (const bg of ["--pastel-lilac-light", "--pastel-pink-light"])
                    expect(
                        contrast(theme, "--color-purple-900", bg),
                        `label on ${bg}`,
                    ).toBeGreaterThanOrEqual(4.5);
            }
        });

        it("keeps form field edges visible", () => {
            for (const bg of ["--bg-card", "--bg-cream"])
                expect(
                    contrast(theme, "--border-field", bg),
                    bg,
                ).toBeGreaterThanOrEqual(3);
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

    // Bold themes have deep buttons, so their scarf keeps its own pale colour
    it.skipIf(BOLD_THEMES.includes(id))(
        "uses its main colour for the scarf",
        () => {
            expect(SCARF_COLOURS[id]).toBe(
                resolve(withAccent(id, "light"), "--button-main"),
            );
        },
    );

    // html carries both, and a light block comes after .dark
    it("gives every light colour a dark one", () => {
        if (id === "peony") return;
        const darkBlock = readBlock(`\\.dark \\[data-accent="${id}"\\]`);
        const lightOnly = Object.keys(
            readBlock(`\\[data-accent="${id}"\\]`),
        ).filter((name) => !(name in darkBlock));
        expect(lightOnly).toEqual([]);
    });
});

describe("bold App Themes", () => {
    const BOLD_RULE = `:is(${BOLD_THEMES.map((id) => `[data-accent="${id}"]`).join(", ")})`;

    it("lists the same themes in the variant and the shared rules", () => {
        expect(indexCss).toContain(
            `@custom-variant bold (&:where(${BOLD_THEMES.map((id) => `[data-accent="${id}"] *`).join(", ")}));`,
        );
        expect(indexCss).toContain(`${BOLD_RULE} {`);
    });

    it("keeps text on the Home block readable", () => {
        const start = indexCss.indexOf("& .on-home-block {");
        const rule = indexCss.slice(start, indexCss.indexOf("}", start));
        const onBlock = Object.fromEntries(
            [...rule.matchAll(/(--text-[\w-]+): (#\w{6});/g)].map((m) => [
                m[1],
                m[2],
            ]),
        );
        expect(Object.keys(onBlock)).toHaveLength(3);
        for (const id of BOLD_THEMES)
            for (const mode of ["light", "dark"] as const)
                for (const fg of Object.keys(onBlock))
                    expect(
                        contrast(
                            { ...withAccent(id, mode), ...onBlock },
                            fg,
                            "--home-block",
                        ),
                        `${fg} on ${id} ${mode}`,
                    ).toBeGreaterThanOrEqual(4.5);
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
