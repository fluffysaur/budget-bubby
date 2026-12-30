import { render } from "@testing-library/react";
import { ChevronRight, PiggyBank } from "lucide-react";
import { describe, expect, it } from "vitest";
import { PRESET_ICONS } from "../../../../lib/categoryPresets";
import { STICKER_ART } from "../stickerArt";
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

    it("falls back to the plain icon when there is no drawing", () => {
        const { container } = render(<StickerIcon icon={ChevronRight} />);
        expect(container.querySelector("[data-sticker]")).toBeNull();
        expect(container.querySelector("svg")).not.toBeNull();
    });

    it.each(PRESET_ICONS.map(({ id, Icon }) => [id, Icon] as const))(
        "has a drawing for the %s category icon",
        (_id, Icon) => {
            expect(STICKER_ART.has(Icon)).toBe(true);
        },
    );
});
