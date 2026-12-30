import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, act, fireEvent } from "@testing-library/react";
import { useRef } from "react";
import { MemoryRouter } from "react-router-dom";
import { LazyMotion, domMax } from "motion/react";
import { HouseholdProvider } from "../src/context/HouseholdContext";
import { AuthProvider } from "../src/context/AuthContext";
import { AppHeader } from "../src/components/layout/AppHeader";
import {
    setHomeBandVisible,
    setHomePenguinVisible,
    useHomeBubbyDocked,
    useObserveHomePenguin,
} from "../src/hooks/useHomeBubbyDock";

type IOCallback = (entries: { isIntersecting: boolean }[]) => void;
let observers: { cb: IOCallback; options: IntersectionObserverInit }[] = [];
const disconnect = vi.fn();

class MockIO {
    constructor(cb: IOCallback, options: IntersectionObserverInit) {
        observers.push({ cb, options });
    }
    observe() {}
    unobserve() {}
    disconnect = disconnect;
}

function fire(isIntersecting: boolean) {
    act(() => observers[observers.length - 1].cb([{ isIntersecting }]));
}

function Probe() {
    const ref = useRef<HTMLDivElement>(null);
    useObserveHomePenguin(ref);
    const docked = useHomeBubbyDocked();
    return <div ref={ref} data-testid="probe" data-docked={String(docked)} />;
}

describe("home Bubby dock state", () => {
    beforeEach(() => {
        observers = [];
        disconnect.mockClear();
        setHomePenguinVisible(true);
        vi.stubGlobal("IntersectionObserver", MockIO);
    });
    afterEach(() => vi.unstubAllGlobals());

    it("starts undocked and follows the penguin's visibility", () => {
        render(<Probe />);
        const probe = screen.getByTestId("probe");
        expect(probe).toHaveAttribute("data-docked", "false");
        fire(false);
        expect(probe).toHaveAttribute("data-docked", "true");
        fire(true);
        expect(probe).toHaveAttribute("data-docked", "false");
    });

    it("offsets the observer by the sticky header height", () => {
        render(<Probe />);
        expect(observers[0].options.rootMargin).toMatch(/^-\d+px 0px 0px 0px$/);
    });

    it("resets to visible and disconnects on unmount", () => {
        const { unmount } = render(<Probe />);
        fire(false);
        unmount();
        expect(disconnect).toHaveBeenCalled();
        render(<Probe />);
        expect(screen.getByTestId("probe")).toHaveAttribute(
            "data-docked",
            "false",
        );
    });

    it("stays undocked without IntersectionObserver", () => {
        vi.stubGlobal("IntersectionObserver", undefined);
        render(<Probe />);
        expect(screen.getByTestId("probe")).toHaveAttribute(
            "data-docked",
            "false",
        );
    });
});

describe("header avatar on Home", () => {
    function renderHeader(band?: "afternoon") {
        return render(
            <LazyMotion features={domMax}>
                <MemoryRouter>
                    <AuthProvider initialAuthenticated>
                        <HouseholdProvider>
                            <AppHeader band={band} />
                        </HouseholdProvider>
                    </AuthProvider>
                </MemoryRouter>
            </LazyMotion>,
        );
    }

    beforeEach(() => {
        setHomePenguinVisible(true);
        setHomeBandVisible(true);
    });

    it("veils in the band's tint on scroll, then the page colour past the band", () => {
        const main = document.createElement("main");
        document.body.appendChild(main);
        renderHeader("afternoon");
        const veil = screen.getByTestId("header-veil");
        expect(veil).toHaveAttribute("data-surface", "none");

        main.scrollTop = 40;
        fireEvent.scroll(main);
        expect(veil).toHaveAttribute("data-surface", "band");
        act(() => setHomeBandVisible(false));
        expect(veil).toHaveAttribute("data-surface", "page");

        main.scrollTop = 0;
        fireEvent.scroll(main);
        expect(veil).toHaveAttribute("data-surface", "none");
        main.remove();
    });

    it("always shows on desktop Home, whether or not the penguin is visible", () => {
        vi.stubGlobal("matchMedia", (query: string) => ({
            matches: query === "(min-width: 768px)",
            addEventListener: () => {},
            removeEventListener: () => {},
        }));
        renderHeader("afternoon");
        expect(screen.getByTestId("bubby-avatar")).toBeInTheDocument();
        act(() => setHomePenguinVisible(false));
        expect(screen.getByTestId("bubby-avatar")).toBeInTheDocument();
        vi.unstubAllGlobals();
    });

    it("collapses its slot while the greeting penguin is visible", () => {
        renderHeader("afternoon");
        expect(screen.queryByTestId("bubby-avatar")).toBeNull();
        expect(screen.queryByTestId("header-bubby-slot")).toBeNull();
    });

    it("appears once the penguin has scrolled under the header", () => {
        renderHeader("afternoon");
        act(() => setHomePenguinVisible(false));
        expect(screen.getByTestId("bubby-avatar")).toBeInTheDocument();
        act(() => setHomePenguinVisible(true));
        expect(screen.queryByTestId("bubby-avatar")).toBeNull();
    });

    it("is always shown on non-Home routes", () => {
        renderHeader(undefined);
        expect(screen.getByTestId("bubby-avatar")).toBeInTheDocument();
        act(() => setHomePenguinVisible(false));
        expect(screen.getByTestId("bubby-avatar")).toBeInTheDocument();
    });
});
