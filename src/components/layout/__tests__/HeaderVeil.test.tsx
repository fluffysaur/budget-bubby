import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { HeaderVeil } from "../HeaderVeil";

describe("HeaderVeil", () => {
    it.each(["none", "band", "page"] as const)(
        "is two plain gradient layers on %s",
        (surface) => {
            render(<HeaderVeil surface={surface} />);
            const veil = screen.getByTestId("header-veil");
            expect(veil.children).toHaveLength(2);
            expect(veil.textContent).toBe("");
        },
    );
});
