import { describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { z } from "zod";
import { useFieldErrors } from "../useFieldErrors";

const schema = z
    .object({
        name: z.string().min(1, "Name is required."),
        amount: z.string().min(1, "Amount is required."),
        owner: z.literal(true, { error: "Choose an owner." }),
    })
    .refine(() => false, { message: "Form-level problem." });

function failedParse() {
    const result = schema.safeParse({ name: "", amount: "", owner: false });
    if (result.success) throw new Error("expected failure");
    return result.error;
}

describe("useFieldErrors", () => {
    it("maps issues to fields and routes the rest to formError", () => {
        const { result } = renderHook(() => useFieldErrors(["name", "amount"]));
        act(() => result.current.report(failedParse()));

        expect(result.current.errors.name).toBe("Name is required.");
        expect(result.current.errors.amount).toBe("Amount is required.");
        expect(result.current.formError).toBe("Choose an owner.");
    });

    it("clears only the edited fields", () => {
        const { result } = renderHook(() =>
            useFieldErrors(["name", "amount", "owner"]),
        );
        act(() => result.current.report(failedParse()));
        act(() => result.current.clear("name"));

        expect(result.current.errors.name).toBeUndefined();
        expect(result.current.errors.amount).toBe("Amount is required.");
    });

    it("keeps state identity when clearing a field without an error", () => {
        const { result } = renderHook(() => useFieldErrors(["name"]));
        const before = result.current.errors;
        act(() => result.current.clear("name"));
        expect(result.current.errors).toBe(before);
    });

    it("reset empties everything", () => {
        const { result } = renderHook(() => useFieldErrors([]));
        act(() => result.current.report(failedParse()));
        act(() => result.current.reset());
        expect(result.current.errors).toEqual({});
        expect(result.current.formError).toBeNull();
    });

    it("focuses the first invalid field in the form", () => {
        vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
            cb(0);
            return 0;
        });
        const form = document.createElement("form");
        form.innerHTML =
            '<input id="a" /><input id="b" aria-invalid="true" /><input id="c" aria-invalid="true" />';
        document.body.appendChild(form);

        const { result } = renderHook(() => useFieldErrors(["name"]));
        act(() => result.current.report(failedParse(), form));

        expect(document.activeElement?.id).toBe("b");
        form.remove();
        vi.restoreAllMocks();
    });
});
