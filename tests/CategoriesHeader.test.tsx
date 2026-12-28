import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { CategoriesHeader } from "../src/components/budget/CategoriesHeader";

describe("CategoriesHeader", () => {
    it("shows the group's name and whole-dollar total", () => {
        render(<CategoriesHeader title="Set Aside" allocated={1400.4} />);
        const heading = screen.getByRole("heading", { name: "Set Aside" });
        expect(heading.nextElementSibling).toHaveTextContent(/^S\$1,400$/);
    });
});
