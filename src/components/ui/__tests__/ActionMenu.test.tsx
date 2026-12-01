import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ActionMenu } from "../ActionMenu";

function setup() {
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    render(
        <div>
            <button type="button">Outside</button>
            <ActionMenu
                ariaLabel="Food actions"
                items={[
                    { id: "edit", label: "Edit", onSelect: onEdit },
                    {
                        id: "delete",
                        label: "Delete",
                        destructive: true,
                        onSelect: onDelete,
                    },
                ]}
            />
        </div>,
    );
    return { onEdit, onDelete };
}

describe("ActionMenu", () => {
    it("opens a menu with menuitems from the trigger", () => {
        setup();
        const trigger = screen.getByRole("button", { name: "Food actions" });
        expect(trigger).toHaveAttribute("aria-haspopup", "menu");
        expect(screen.queryByRole("menu")).not.toBeInTheDocument();

        fireEvent.click(trigger);

        expect(screen.getByRole("menu")).toBeInTheDocument();
        expect(
            screen.getAllByRole("menuitem").map((i) => i.textContent),
        ).toEqual(["Edit", "Delete"]);
    });

    it("runs the item action and closes on click", () => {
        const { onEdit, onDelete } = setup();
        fireEvent.click(screen.getByRole("button", { name: "Food actions" }));
        fireEvent.click(screen.getByRole("menuitem", { name: "Edit" }));

        expect(onEdit).toHaveBeenCalledTimes(1);
        expect(onDelete).not.toHaveBeenCalled();
        expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    });

    it("styles destructive items", () => {
        setup();
        fireEvent.click(screen.getByRole("button", { name: "Food actions" }));
        expect(
            screen.getByRole("menuitem", { name: "Delete" }).className,
        ).toMatch(/tone-over-text/);
        expect(
            screen.getByRole("menuitem", { name: "Edit" }).className,
        ).not.toMatch(/tone-over-text/);
    });

    it("moves with arrow keys, picks with Enter", () => {
        const { onDelete } = setup();
        fireEvent.click(screen.getByRole("button", { name: "Food actions" }));
        const menu = screen.getByRole("menu");

        fireEvent.keyDown(menu, { key: "ArrowDown" });
        expect(menu).toHaveAttribute(
            "aria-activedescendant",
            screen.getByRole("menuitem", { name: "Delete" }).id,
        );
        fireEvent.keyDown(menu, { key: "Enter" });

        expect(onDelete).toHaveBeenCalledTimes(1);
        expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    });

    it("closes on Escape without running an action", () => {
        const { onEdit, onDelete } = setup();
        fireEvent.click(screen.getByRole("button", { name: "Food actions" }));
        fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });

        expect(screen.queryByRole("menu")).not.toBeInTheDocument();
        expect(onEdit).not.toHaveBeenCalled();
        expect(onDelete).not.toHaveBeenCalled();
    });

    it("closes on outside click", () => {
        setup();
        fireEvent.click(screen.getByRole("button", { name: "Food actions" }));
        expect(screen.getByRole("menu")).toBeInTheDocument();

        fireEvent.pointerDown(screen.getByRole("button", { name: "Outside" }));
        fireEvent.mouseDown(screen.getByRole("button", { name: "Outside" }));
        fireEvent.click(screen.getByRole("button", { name: "Outside" }));

        expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    });
});
