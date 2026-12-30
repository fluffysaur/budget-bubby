// TEMP #470: removed before the PR
import { test, expect, type Page } from "@playwright/test";

type W = Window & { __drags: string[] };

async function drag(page: Page, dx: number) {
    const box = await page.getByTestId("inbox-card").boundingBox();
    if (!box) throw new Error("No inbox card");
    const y = box.y + box.height * 0.2;
    const x = box.x + box.width / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(x + (dx * i) / 10, y);
    await page.mouse.up();
}

test.describe("diag 470", () => {
    test.use({ viewport: { width: 390, height: 844 } });
    test("second swipe", async ({ page }, info) => {
        await page.addInitScript(() => {
            const drags: string[] = [];
            (window as unknown as { __drags: string[] }).__drags = drags;
            const name = (n: Node | null) => {
                const el = (n instanceof Element ? n : n?.parentElement) ?? null;
                return `${n?.nodeName} in ${el?.closest('[role="group"],[role="dialog"],#root')?.getAttribute("aria-label") ?? el?.closest("#root")?.id ?? "-"} (${(el?.getAttribute("class") ?? "").slice(0, 30)})`;
            };
            window.addEventListener("dragstart", (e) => {
                const s = getSelection();
                const r = s?.rangeCount ? s.getRangeAt(0) : null;
                drags.push(
                    `prevented=${e.defaultPrevented} sel=${s?.type} from=${name(r?.startContainer ?? null)}.${r?.startOffset} to=${name(r?.endContainer ?? null)}.${r?.endOffset}`,
                );
            });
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
        const drags = await page.evaluate(
            () => (window as unknown as W).__drags,
        );
        console.log(
            `DIAG ${ok ? "PASS" : "FAIL"} #${info.repeatEachIndex} drags=${drags.length} ${drags.join(" || ")}`,
        );
        expect(ok).toBe(true);
    });
});
