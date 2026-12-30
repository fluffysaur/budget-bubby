// TEMP #470 diagnostics: removed before the PR
import { test, expect, type Page } from "@playwright/test";

type W = Window & { __swipeLog: string[] };

async function drag(page: Page, dx: number) {
    const box = await page.getByTestId("inbox-card").boundingBox();
    if (!box) throw new Error("No inbox card");
    const y = box.y + box.height * 0.2;
    const x = box.x + box.width / 2;
    await page.evaluate(
        ([bx, by, w, d]) =>
            (window as unknown as W).__swipeLog.push(
                `${Math.round(performance.now())} TEST drag ${d} box=${bx},${by},${w}`,
            ),
        [box.x, box.y, box.width, dx],
    );
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(x + (dx * i) / 10, y);
    await page.mouse.up();
}

test.describe("diag 470", () => {
    test.use({ viewport: { width: 390, height: 844 } });
    test("second swipe", async ({ page }, info) => {
        await page.addInitScript(() => {
            const log: string[] = [];
            (window as unknown as { __swipeLog: string[] }).__swipeLog = log;
            for (const type of [
                "pointerdown",
                "pointermove",
                "pointerup",
                "pointerover",
                "pointerout",
                "resize",
                "dragend",
                "contextmenu",
                "pointercancel",
                "gotpointercapture",
                "lostpointercapture",
                "mousedown",
                "mousemove",
                "mouseup",
                "dragstart",
                "selectstart",
                "touchstart",
                "touchend",
                "blur",
                "scroll",
            ])
                window.addEventListener(
                    type,
                    (ev) => {
                        const e = ev as PointerEvent;
                        const el = e.target as Element;
                        const card = el.closest?.('[role="group"]');
                        log.push(
                            `${Math.round(performance.now())} ${type} x=${e.clientX} y=${e.clientY} b=${e.buttons} btn=${e.button} id=${e.pointerId} pt=${e.pointerType} ts=${Math.round(e.timeStamp)} trusted=${e.isTrusted} mv=${e.movementX} on=${el.tagName ?? "?"}/${card?.getAttribute("aria-label") ?? "-"}`,
                        );
                    },
                    true,
                );
        });
        await page.goto("/");
        await page.evaluate(() =>
            localStorage.removeItem("budget_bubby_mock_inbox_v1"),
        );
        await page.goto("/inbox");
        await expect(page.getByTestId("inbox-card")).toBeVisible();
        await expect(page.getByText("3 to sort")).toBeVisible();
        await drag(page, 300);
        await expect(page.getByText("2 to sort")).toBeVisible();
        await drag(page, -300);
        const ok = await page
            .getByText("1 to sort")
            .waitFor({ timeout: 5000 })
            .then(
                () => true,
                () => false,
            );
        const log = await page.evaluate(
            () => (window as unknown as W).__swipeLog,
        );
        const transform = await page
            .getByTestId("inbox-card")
            .getAttribute("style");
        if (!ok || info.repeatEachIndex === 0)
            console.log(
                `=== DIAG ${ok ? "PASS" : "FAIL"} #${info.repeatEachIndex} style=${transform}\n${log.join("\n")}\n=== END`,
            );
        expect(ok).toBe(true);
    });
});
