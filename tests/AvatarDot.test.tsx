import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { AvatarDot } from "../src/components/ui/AvatarDot";

describe("AvatarDot", () => {
    it("renders a custom icon instead of Bubby", () => {
        render(
            <AvatarDot name="Joint" icon={<svg data-testid="joint-icon" />} />,
        );
        expect(screen.getByTestId("joint-icon")).toBeInTheDocument();
        expect(
            screen.getByRole("img", { name: "Joint" }),
        ).not.toHaveTextContent("J");
    });

    it("is hidden from assistive tech when decorative", () => {
        const { container } = render(<AvatarDot name="Sam" decorative />);
        expect(screen.queryByRole("img")).not.toBeInTheDocument();
        expect(container.firstElementChild).toHaveAttribute(
            "aria-hidden",
            "true",
        );
    });

    it("replaces emoji avatarUrl with Bubby and keeps accessible label and title", () => {
        render(
            <AvatarDot
                name="Sam"
                avatarUrl="👩"
                ariaLabel="Sam's avatar"
            />,
        );
        const avatar = screen.getByRole("img", { name: "Sam's avatar" });
        expect(avatar).toBeInTheDocument();
        expect(avatar).not.toHaveTextContent("👩");
        expect(avatar.querySelector("svg.bubby")).toBeInTheDocument();
        expect(avatar).toHaveAttribute("title", "Sam");
    });

    it("renders Bubby instead of initials when avatarUrl is absent", () => {
        render(<AvatarDot name="Alex" />);
        const avatar = screen.getByRole("img", { name: "Alex" });
        expect(avatar).not.toHaveTextContent("A");
        expect(avatar.querySelector("svg.bubby")).toBeInTheDocument();
    });

    it("renders image element for explicit http://, https://, or / URLs", () => {
        const { rerender } = render(
            <AvatarDot
                name="Bubby"
                avatarUrl="https://example.com/avatar.png"
            />,
        );
        const avatar = screen.getByRole("img", { name: "Bubby" });
        expect(avatar.querySelector("img")).toHaveAttribute(
            "src",
            "https://example.com/avatar.png",
        );

        rerender(
            <AvatarDot name="Bubby" avatarUrl="http://example.com/avatar.png" />,
        );
        expect(avatar.querySelector("img")).toHaveAttribute(
            "src",
            "http://example.com/avatar.png",
        );

        rerender(<AvatarDot name="Bubby" avatarUrl="/avatars/sam.png" />);
        expect(avatar.querySelector("img")).toHaveAttribute(
            "src",
            "/avatars/sam.png",
        );
    });

    it("falls back to Bubby when no name or avatar is provided", () => {
        render(<AvatarDot ariaLabel="Anonymous user" />);
        const avatar = screen.getByRole("img", { name: "Anonymous user" });
        expect(avatar).not.toHaveTextContent("👤");
        expect(avatar.querySelector("svg.bubby")).toBeInTheDocument();
    });

    it("applies correct size classes", () => {
        const { rerender } = render(<AvatarDot name="A" size="xs" />);
        expect(screen.getByRole("img")).toHaveClass("h-4", "w-4");

        rerender(<AvatarDot name="A" size="sm" />);
        expect(screen.getByRole("img")).toHaveClass("h-5", "w-5");

        rerender(<AvatarDot name="A" size="md" />);
        expect(screen.getByRole("img")).toHaveClass("h-7", "w-7");

        rerender(<AvatarDot name="A" size="lg" />);
        expect(screen.getByRole("img")).toHaveClass("h-9", "w-9");
    });

    it("applies tone classes correctly", () => {
        const { rerender } = render(<AvatarDot name="A" tone="mint" />);
        expect(screen.getByRole("img").className).toContain(
            "pastel-mint-light",
        );

        rerender(<AvatarDot name="A" tone="coral" />);
        expect(screen.getByRole("img").className).toContain(
            "pastel-coral-light",
        );
    });
});
