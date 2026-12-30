import { fireEvent, screen, waitFor } from "@testing-library/react";

/** Opens a page's detail sheet from its button and returns the dialog. */
export async function openSheet(
    button: RegExp | string,
    title: string,
): Promise<HTMLElement> {
    fireEvent.click(await screen.findByRole("button", { name: button }));
    return screen.findByRole("dialog", { name: title });
}

/** Opens the Expenses filter sheet (search, sort and filters). */
export function openFilters(): HTMLElement {
    fireEvent.click(screen.getByRole("button", { name: /^Filter(, \d+ on)?$/ }));
    return screen.getByRole("dialog", { name: "Filter" });
}

export async function closeSheet(title: string): Promise<void> {
    fireEvent.click(screen.getByRole("button", { name: `Close ${title}` }));
    await waitFor(() =>
        screen.queryByRole("dialog", { name: title }) === null
            ? undefined
            : Promise.reject(new Error(`${title} is still open`)),
    );
}
