import { beforeEach, describe, expect, it } from "vitest";
import {
    ACCENT_STORAGE_KEY,
    getAccent,
    initAccent,
    setAccent,
} from "../accent";

const root = document.documentElement;

describe("accent", () => {
    beforeEach(() => {
        localStorage.clear();
        initAccent();
    });

    it("defaults to Peony with no attribute on the page", () => {
        expect(getAccent()).toBe("peony");
        expect(root).not.toHaveAttribute("data-accent");
    });

    it("applies and remembers a pick on this device", () => {
        setAccent("ocean");
        expect(root).toHaveAttribute("data-accent", "ocean");
        expect(localStorage.getItem(ACCENT_STORAGE_KEY)).toBe("ocean");

        root.removeAttribute("data-accent");
        initAccent();
        expect(getAccent()).toBe("ocean");
        expect(root).toHaveAttribute("data-accent", "ocean");
    });

    it("goes back to the plain page for Peony", () => {
        setAccent("pine");
        setAccent("peony");
        expect(root).not.toHaveAttribute("data-accent");
    });

    it("ignores a stored value it doesn't know", () => {
        localStorage.setItem(ACCENT_STORAGE_KEY, "tangerine");
        initAccent();
        expect(getAccent()).toBe("peony");
        expect(root).not.toHaveAttribute("data-accent");
    });
});
