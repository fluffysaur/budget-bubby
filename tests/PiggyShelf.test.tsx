import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
    PiggyShelf,
    type PiggyShelfItem,
} from "../src/components/piggy/PiggyShelf";

function makeItems(count: number): PiggyShelfItem[] {
    return Array.from({ length: count }, (_, index) => ({
        piggy: {
            id: `piggy-${index + 1}`,
            household_id: "hh-1",
            owner_id: null,
            name: `Piggy ${index + 1}`,
            target_amount: 10000,
            smashed_at: null,
            smashed_by: null,
            created_at: "2026-01-01T00:00:00Z",
        },
        fill: 0.4,
        isFull: false,
    }));
}

function configureScroller(
    scroller: HTMLElement,
    {
        clientWidth,
        scrollWidth,
        scrollLeft = 0,
    }: {
        clientWidth: number;
        scrollWidth: number;
        scrollLeft?: number;
    },
) {
    Object.defineProperty(scroller, "clientWidth", {
        configurable: true,
        value: clientWidth,
    });
    Object.defineProperty(scroller, "scrollWidth", {
        configurable: true,
        value: scrollWidth,
    });
    Object.defineProperty(scroller, "scrollLeft", {
        configurable: true,
        writable: true,
        value: scrollLeft,
    });

    const scrollByMock = vi.fn();
    scroller.scrollBy = scrollByMock;
    fireEvent.scroll(scroller);

    return scrollByMock;
}

describe("PiggyShelf", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("hides both chevrons when shelf does not overflow", () => {
        render(
            <PiggyShelf
                items={makeItems(3)}
                selectedId="piggy-1"
                onSelect={vi.fn()}
            />,
        );

        const scroller = screen.getByRole("tablist", { name: "Piggies" });
        configureScroller(scroller, {
            clientWidth: 360,
            scrollWidth: 360,
            scrollLeft: 0,
        });

        expect(screen.queryByTestId("piggy-shelf-prev")).toBeNull();
        expect(screen.queryByTestId("piggy-shelf-more")).toBeNull();
    });

    it("toggles left and right chevrons across start, middle, and end scroll positions", () => {
        render(
            <PiggyShelf
                items={makeItems(8)}
                selectedId="piggy-1"
                onSelect={vi.fn()}
            />,
        );

        const scroller = screen.getByRole("tablist", { name: "Piggies" });
        configureScroller(scroller, {
            clientWidth: 320,
            scrollWidth: 720,
            scrollLeft: 0,
        });

        expect(screen.queryByTestId("piggy-shelf-prev")).toBeNull();
        expect(screen.getByTestId("piggy-shelf-more")).toBeInTheDocument();

        // Scrolled into the middle: both chevrons visible
        scroller.scrollLeft = 160;
        fireEvent.scroll(scroller);
        expect(screen.getByTestId("piggy-shelf-prev")).toBeInTheDocument();
        expect(screen.getByTestId("piggy-shelf-more")).toBeInTheDocument();

        // Scrolled to the end: only left chevron visible
        scroller.scrollLeft = 400;
        fireEvent.scroll(scroller);
        expect(screen.getByTestId("piggy-shelf-prev")).toBeInTheDocument();
        expect(screen.queryByTestId("piggy-shelf-more")).toBeNull();
    });

    it("scrolls left and right when chevron buttons are clicked and honors reduced motion", () => {
        const matchMediaSpy = vi
            .spyOn(window, "matchMedia")
            .mockImplementation((query: string) => ({
                matches: false,
                media: query,
                onchange: null,
                addListener: vi.fn(),
                removeListener: vi.fn(),
                addEventListener: vi.fn(),
                removeEventListener: vi.fn(),
                dispatchEvent: vi.fn(),
            }));

        render(
            <PiggyShelf
                items={makeItems(8)}
                selectedId="piggy-1"
                onSelect={vi.fn()}
            />,
        );

        const scroller = screen.getByRole("tablist", { name: "Piggies" });
        const scrollByMock = configureScroller(scroller, {
            clientWidth: 320,
            scrollWidth: 720,
            scrollLeft: 120,
        });

        fireEvent.click(screen.getByTestId("piggy-shelf-more"));
        expect(scrollByMock).toHaveBeenCalledWith({
            left: 240,
            behavior: "smooth",
        });

        fireEvent.click(screen.getByTestId("piggy-shelf-prev"));
        expect(scrollByMock).toHaveBeenCalledWith({
            left: -240,
            behavior: "smooth",
        });

        matchMediaSpy.mockImplementation((query: string) => ({
            matches: query === "(prefers-reduced-motion: reduce)",
            media: query,
            onchange: null,
            addListener: vi.fn(),
            removeListener: vi.fn(),
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            dispatchEvent: vi.fn(),
        }));

        fireEvent.click(screen.getByTestId("piggy-shelf-more"));
        expect(scrollByMock).toHaveBeenLastCalledWith({
            left: 240,
            behavior: "auto",
        });
    });
});
