import { fireEvent, render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { CreditCardHero } from "../src/components/accounts/CreditCardHero";
import { MilesHero } from "../src/components/accounts/miles/MilesHero";
import { NetWorthHeader } from "../src/components/accounts/NetWorthHeader";

vi.mock("../src/context/PrivacyContext", () => ({
    PRIVACY_MASK: "S$••••",
    usePrivacy: () => ({ isPrivacyMode: false }),
}));

const sitsOnPage = (testId: string) =>
    expect(screen.getByTestId(testId).className).not.toContain("shadow-slab");

describe("Page heroes", () => {
    it("Net worth sits on the page and still opens its history", () => {
        const onOpen = vi.fn();
        render(
            <NetWorthHeader
                summary={{
                    status: "ready",
                    amount: 1000,
                    cardDebt: 0,
                    points: [],
                }}
                onOpen={onOpen}
            />,
        );
        sitsOnPage("net-worth-header");
        const button = screen.getByRole("button", {
            name: "Net worth history",
        });
        expect(button.className).toContain("min-h-11");
        expect(button.className).toContain("focus-visible:after:ring-2");
        fireEvent.click(button);
        expect(onOpen).toHaveBeenCalled();
    });

    it("Credit Cards sits on the page", () => {
        render(
            <CreditCardHero
                billed={100}
                paid={40}
                unpaid={60}
                cardCount={2}
                label="Unpaid"
            />,
        );
        sitsOnPage("credit-card-hero");
    });

    it("Miles puts only the airline row in a slab", () => {
        render(
            <MilesHero
                best={
                    {
                        airlineCode: "KF",
                        totalMiles: 142500,
                    } as Parameters<typeof MilesHero>[0]["best"]
                }
                freshness={null}
                isCombined={false}
                airlineCount={2}
                onShowAirlines={() => {}}
                onAddPool={() => {}}
                onUpdate={() => {}}
            />,
        );
        sitsOnPage("miles-hero");
        const figure = screen.getByTestId("miles-hero-figure");
        expect(figure.className).toContain("font-num");
        expect(
            screen.getByRole("button", { name: /All airlines/ }).parentElement
                ?.className,
        ).toContain("shadow-slab");
    });
});
