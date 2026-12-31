import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, useNavigate } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emitAppEvent } from "../../../lib/appEvents";
import { useBubbyAway } from "../../../lib/bubby/away";
import {
    WHATS_NEW_STORAGE_KEY,
    type ReleaseNote,
} from "../../../lib/releaseNotes";
import { WhatsNewHost } from "../WhatsNewHost";

vi.mock("../../../data/releaseNotes", async () => {
    const { Sparkles } = await import("lucide-react");
    const items = (prefix: string, count: number) =>
        Array.from({ length: count }, (_, i) => ({
            icon: Sparkles,
            tag: "new" as const,
            title: `${prefix} ${i + 1}`,
            text: `About ${prefix} ${i + 1}`,
            to: "/inbox",
        }));
    const RELEASE_NOTES: ReleaseNote[] = [
        {
            version: "9.17.0",
            date: "2027-03-01",
            headline: "Small Things",
            items: items("Small", 5),
        },
        {
            version: "9.16.0",
            date: "2027-02-01",
            headline: "Major Things",
            presents: 2,
            items: items("Major", 3),
        },
        {
            version: "0.15.0",
            date: "2027-01-01",
            headline: "The Big Refresh",
            presents: 3,
            items: items("Refresh", 4),
        },
    ];
    return { RELEASE_NOTES };
});

const bubby = vi.hoisted(() => ({ hatched: true, name: "Alex" }));
vi.mock("../../../hooks/useBubby", () => ({
    useBubby: () => ({
        me: { id: "m-alex", display_name: bubby.name },
        penguins: [
            {
                isMe: true,
                body: "regular",
                scarf: "lilac",
                reaction: null,
            },
        ],
        hatched: bubby.hatched,
        onboardingQuests: [],
        minutes: 600,
        isMemberLoading: false,
    }),
}));

const picker = vi.hoisted(() => ({ clearError: vi.fn() }));
vi.mock("../../../hooks/useColourPicker", () => ({
    useColourPicker: () => picker,
}));
vi.mock("../../bubby/ColourRows", () => ({
    ColourRows: () => <div data-testid="colour-rows" />,
}));

const NEWEST = "9.17.0";
const seen = () => localStorage.getItem(WHATS_NEW_STORAGE_KEY);

function Probe() {
    const navigate = useNavigate();
    return (
        <>
            <span data-testid="away">{String(useBubbyAway())}</span>
            <button onClick={() => navigate("/plan")}>To Plan</button>
            <button onClick={() => navigate("/")}>To Home</button>
        </>
    );
}

function renderHost({
    lastSeen,
    blocked = false,
    path = "/",
}: {
    lastSeen: string | null;
    blocked?: boolean;
    path?: string;
}) {
    if (lastSeen) localStorage.setItem(WHATS_NEW_STORAGE_KEY, lastSeen);
    return render(
        <MemoryRouter initialEntries={[path]}>
            <Probe />
            <WhatsNewHost blocked={blocked} />
        </MemoryRouter>,
    );
}

const wait = (ms = 1300) =>
    act(async () => {
        await vi.advanceTimersByTimeAsync(ms);
    });
const button = (name: string | RegExp) => screen.getByRole("button", { name });

describe("WhatsNewHost", () => {
    beforeEach(async () => {
        localStorage.clear();
        bubby.hatched = true;
        bubby.name = "Alex";
        // Loaded up front: fake timers don't wait for a lazy import
        await import("../BigWelcome");
        await import("../WhatsNewHistory");
        vi.useFakeTimers({ shouldAdvanceTime: true });
    });
    afterEach(() => vi.useRealTimers());

    describe("the welcome", () => {
        const unwrap = async () => {
            for (let i = 0; i < 3; i++)
                fireEvent.click(screen.getByTestId("unwrap-bubby"));
            await wait(0);
        };

        it("covers the screen at once and walks through all three steps", async () => {
            renderHost({ lastSeen: "0.14.0" });
            await wait(0);
            expect(screen.getByRole("status")).toHaveTextContent(
                "Psst, Alex. Tap me!",
            );
            expect(seen()).toBe("0.14.0");

            fireEvent.click(screen.getByTestId("unwrap-bubby"));
            expect(screen.getByRole("status")).toHaveTextContent(
                "Ooh, that tickles",
            );
            fireEvent.click(screen.getByTestId("unwrap-bubby"));
            expect(screen.getByRole("status")).toHaveTextContent("One more!");
            fireEvent.click(screen.getByTestId("unwrap-bubby"));

            expect(screen.getByTestId("colour-rows")).toBeInTheDocument();
            fireEvent.click(button("Looks good"));

            expect(
                screen.getAllByRole("button", { name: /^Open present/ }),
            ).toHaveLength(3);
            fireEvent.click(button("Open present 2 of 3"));
            expect(screen.getByText("About Refresh 2")).toBeInTheDocument();
            expect(screen.queryByText("About Refresh 1")).toBeNull();

            fireEvent.click(button("Let's go"));
            await wait();
            expect(screen.queryByTestId("big-welcome")).toBeNull();
            expect(seen()).toBe(NEWEST);
        });

        it("counts as seen when skipped, with no second popup after it", async () => {
            renderHost({ lastSeen: "0.14.0" });
            await wait(0);
            fireEvent.click(button("Skip"));
            await wait(5000);
            expect(seen()).toBe(NEWEST);
            expect(screen.queryByTestId("big-welcome")).toBeNull();
            expect(screen.queryByTestId("presents-sheet")).toBeNull();
            expect(screen.queryByTestId("update-nudge")).toBeNull();
        });

        it("starts over when it was left halfway", async () => {
            const { unmount } = renderHost({ lastSeen: "0.14.0" });
            await wait(0);
            await unwrap();
            unmount();
            renderHost({ lastSeen: null });
            await wait(0);
            expect(seen()).toBe("0.14.0");
            expect(screen.getByTestId("welcome-unwrap")).toBeInTheDocument();
        });

        it("speaks about the egg before Bubby hatches", async () => {
            bubby.hatched = false;
            bubby.name = "";
            renderHost({ lastSeen: "0.14.0" });
            await wait(0);
            expect(screen.getByRole("status")).toHaveTextContent(
                "Psst! Tap the egg!",
            );
        });

        it("leads on to every change", async () => {
            renderHost({ lastSeen: "0.14.0" });
            await wait(0);
            await unwrap();
            fireEvent.click(button("Looks good"));
            fireEvent.click(button("See all changes"));
            await wait();
            expect(screen.getByTestId("whats-new-history")).toBeInTheDocument();
            expect(screen.queryByTestId("big-welcome")).toBeNull();
            expect(seen()).toBe(NEWEST);
        });

        it("is never shown to someone starting with the Welcome Guide", async () => {
            const { rerender } = renderHost({ lastSeen: null, blocked: true });
            expect(seen()).toBe(NEWEST);
            rerender(
                <MemoryRouter>
                    <WhatsNewHost />
                </MemoryRouter>,
            );
            await wait(5000);
            expect(screen.queryByTestId("big-welcome")).toBeNull();
            expect(screen.queryByTestId("update-nudge")).toBeNull();
        });
    });

    describe("a major release", () => {
        it("brings its presents in a sheet, once", async () => {
            renderHost({ lastSeen: "0.15.0" });
            expect(screen.queryByTestId("presents-sheet")).toBeNull();
            await wait();
            const sheet = within(screen.getByTestId("presents-sheet"));
            fireEvent.click(
                sheet.getByRole("button", { name: "Open present 1 of 2" }),
            );
            expect(sheet.getByText("Major 1")).toBeInTheDocument();
            fireEvent.click(sheet.getByRole("button", { name: "Got it" }));
            await wait(5000);
            expect(screen.queryByTestId("presents-sheet")).toBeNull();
            expect(seen()).toBe(NEWEST);
        });
    });

    describe("a regular update", () => {
        const away = () => screen.getByTestId("away").textContent;

        it("has Bubby wait on Home until it is opened", async () => {
            renderHost({ lastSeen: "9.16.0" });
            expect(away()).toBe("false");
            await wait();
            expect(away()).toBe("true");
            expect(
                screen.getByText("Psst, I brought you something"),
            ).toBeInTheDocument();
            expect(seen()).toBe("9.16.0");

            // Leaving Home takes Bubby along, coming back brings Bubby back
            fireEvent.click(button("To Plan"));
            expect(screen.queryByTestId("update-nudge")).toBeNull();
            expect(away()).toBe("false");
            fireEvent.click(button("To Home"));
            await wait();
            expect(screen.getByTestId("update-nudge")).toBeInTheDocument();

            fireEvent.click(button("Open What's New"));
            expect(seen()).toBe(NEWEST);
            const list = within(screen.getByRole("dialog"));
            expect(list.getAllByRole("listitem")).toHaveLength(3);
            expect(
                list.getByText("And 2 more in See all changes"),
            ).toBeInTheDocument();
            expect(away()).toBe("true");

            fireEvent.click(list.getByRole("button", { name: "Got it" }));
            expect(screen.queryByTestId("update-nudge")).toBeNull();
            expect(away()).toBe("false");
        });

        it("goes away for good with the X", async () => {
            renderHost({ lastSeen: "9.16.0" });
            await wait();
            fireEvent.click(button("Close"));
            expect(seen()).toBe(NEWEST);
            expect(away()).toBe("false");
            await wait(5000);
            expect(screen.queryByTestId("update-nudge")).toBeNull();
        });

        it("keeps quiet on other pages", async () => {
            renderHost({ lastSeen: "9.16.0", path: "/plan" });
            await wait(5000);
            expect(screen.queryByTestId("update-nudge")).toBeNull();
            expect(seen()).toBe("9.16.0");
        });
    });

    it("stays silent when everything is seen, even after a rollback", async () => {
        renderHost({ lastSeen: "999.0.0" });
        await wait(5000);
        expect(screen.queryByTestId("update-nudge")).toBeNull();
        expect(seen()).toBe("999.0.0");
    });

    it("opens the whole history on request and replays the welcome", async () => {
        renderHost({ lastSeen: "999.0.0" });
        act(() => emitAppEvent("whats-new:open", {}));
        await wait(0);
        const history = within(screen.getByTestId("whats-new-history"));
        const newest = history.getByRole("button", { name: /Small Things/ });
        const refresh = history.getByRole("button", {
            name: /The Big Refresh/,
        });
        expect(newest).toHaveAttribute("aria-expanded", "true");
        expect(refresh).toHaveAttribute("aria-expanded", "false");
        fireEvent.click(refresh);
        fireEvent.click(
            history.getByRole("button", { name: "Replay welcome" }),
        );
        await wait();
        expect(screen.getByTestId("welcome-unwrap")).toBeInTheDocument();
        fireEvent.click(button("Skip"));
        await wait();
        expect(screen.queryByTestId("big-welcome")).toBeNull();
        expect(seen()).toBe("999.0.0");
    });
});
