import { render } from "@testing-library/react";
import { ChevronRight, Gift, PiggyBank } from "lucide-react";
import { describe, expect, it } from "vitest";
import { PRESET_ICONS } from "../../../../lib/categoryPresets";
import { STICKER_PAINT, STICKER_ART, STICKER_TINT_PART } from "../stickerArt";
import { StickerIcon } from "../StickerIcon";

describe("StickerIcon", () => {
    it("draws the sticker, hidden from screen readers", () => {
        const { container } = render(<StickerIcon icon={PiggyBank} />);
        const svg = container.querySelector("svg");
        expect(svg).toHaveAttribute("data-sticker", "sticker");
        expect(svg).toHaveAttribute("aria-hidden", "true");
    });

    it("draws the same shapes as a plain outline", () => {
        const { container } = render(
            <StickerIcon icon={PiggyBank} variant="line" />,
        );
        const svg = container.querySelector("svg");
        expect(svg).toHaveAttribute("data-sticker", "line");
        expect(svg).toHaveAttribute("stroke", "currentColor");
        expect(svg?.children).toHaveLength(STICKER_ART.get(PiggyBank)!.length);
    });

    it("paints only the main part in the category's colour, softened", () => {
        const { container } = render(
            <StickerIcon icon={Gift} tint="#10B981" />,
        );
        const tinted = container.querySelectorAll('[fill*="#10B981"]');
        expect(tinted.length).toBeGreaterThan(0);
        expect(tinted[0]).toHaveAttribute(
            "fill",
            "color-mix(in srgb, #10B981 55%, white)",
        );
        expect(
            container.querySelector(`[fill="${STICKER_PAINT.butter}"]`),
        ).not.toBeNull();
    });

    it("falls back to the plain icon when there is no drawing", () => {
        const { container } = render(<StickerIcon icon={ChevronRight} />);
        expect(container.querySelector("[data-sticker]")).toBeNull();
        expect(container.querySelector("svg")).not.toBeNull();
    });

    it.each(PRESET_ICONS.map(({ id, Icon }) => [id, Icon] as const))(
        "has a drawing with a part to tint for the %s category icon",
        (_id, Icon) => {
            const part = STICKER_TINT_PART.get(Icon);
            expect(part).toBeDefined();
            expect(STICKER_ART.get(Icon)?.some((s) => s.fill === part)).toBe(
                true,
            );
        },
    );
});
