import { test, expect } from "@playwright/test";

test.describe("Legal pages", () => {
    for (const [path, title] of [
        ["/privacy", "Privacy Policy"],
        ["/terms", "Terms of Use"],
    ] as const) {
        test(`${path} is public and shows no draft notice`, async ({
            page,
        }) => {
            await page.goto(path);
            await expect(
                page.getByRole("heading", { level: 1, name: title }),
            ).toBeVisible();
            await expect(page.getByText(/Not yet reviewed/i)).toHaveCount(0);
        });

        test(`${path} scrolls inside a page that stays put`, async ({
            page,
        }) => {
            await page.goto(path);
            const screen = page.getByTestId(`legal-page-${path.slice(1)}`);
            await expect(screen).toBeVisible();

            // Mobile WebKit has no mouse wheel, so check what makes it scroll.
            expect(
                await screen.evaluate((el) => [
                    getComputedStyle(el).overflowY,
                    el.scrollHeight > el.clientHeight,
                ]),
            ).toEqual(["auto", true]);
            expect(
                await page.evaluate(() => [
                    window.scrollY,
                    document.documentElement.scrollHeight - window.innerHeight,
                ]),
            ).toEqual([0, 0]);
        });
    }
});
