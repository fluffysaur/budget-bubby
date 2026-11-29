import { describe, it, expect, vi, afterEach } from "vitest";

function setWebdriver(value: boolean): void {
    Object.defineProperty(navigator, "webdriver", {
        value,
        configurable: true,
    });
}

describe("soundEffects under browser automation", () => {
    afterEach(() => {
        delete (navigator as { webdriver?: boolean }).webdriver;
        vi.unstubAllGlobals();
        vi.resetModules();
    });

    it("creates no AudioContext when navigator.webdriver is true", async () => {
        const ctor = vi.fn();
        vi.stubGlobal("AudioContext", ctor);
        setWebdriver(true);

        const { playChaChingSound, playSuccessSound } =
            await import("../soundEffects");
        playChaChingSound();
        playSuccessSound();

        expect(ctor).not.toHaveBeenCalled();
    });

    it("creates an AudioContext for real users", async () => {
        const ctor = vi.fn(function (this: Record<string, unknown>) {
            this.state = "running";
            this.currentTime = 0;
        });
        vi.stubGlobal("AudioContext", ctor);
        setWebdriver(false);

        const { playChaChingSound } = await import("../soundEffects");
        playChaChingSound();

        expect(ctor).toHaveBeenCalledTimes(1);
    });
});
