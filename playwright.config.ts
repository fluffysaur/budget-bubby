import { execFileSync } from "node:child_process";
import { defineConfig, devices } from "@playwright/test";

/** Asks the OS for an unused port (synchronously, as the config must be). */
function findFreePort(): string {
    const script = `const server = require("node:net").createServer();
        server.listen(0, () => {
            process.stdout.write(String(server.address().port));
            server.close();
        });`;
    return execFileSync(process.execPath, ["-e", script], {
        encoding: "utf8",
    });
}

// Local runs each take a free port, so checkouts can run e2e side by side.
// Workers reload this file and inherit the env var, so they agree on it.
if (!process.env.CI) process.env.E2E_PORT ||= findFreePort();
// Never 5173, so e2e can't reuse an unrelated dev server.
const E2E_PORT = Number(process.env.E2E_PORT || 5199);
const E2E_URL = `http://localhost:${E2E_PORT}`;

// Functional / desktop-only specs that don't test WebKit-specific behaviour.
const CHROMIUM_ONLY_SPECS = [
    "**/ai-settings-and-chat.spec.ts",
    "**/app.spec.ts",
    "**/bonus-log.spec.ts",
    "**/cold-start-cache.spec.ts",
    "**/credit-card-sync.spec.ts",
    "**/custom-select.spec.ts",
    "**/delight.spec.ts",
    "**/inbox-card-payment.spec.ts",
    "**/miles.spec.ts",
    "**/multi-select-category-filter.spec.ts",
    "**/navigation.spec.ts",
    "**/number-fields.spec.ts",
    "**/offline-queue.spec.ts",
    "**/onboarding.spec.ts",
    "**/quick-add-expense.spec.ts",
    "**/set-aside-home.spec.ts",
    "**/sidebar-collapse.spec.ts",
    "**/snapshot-history.spec.ts",
    "**/whats-new.spec.ts",
];

// Phone-viewport layout & touch specs that only need Mobile Safari (WebKit).
const MOBILE_SAFARI_ONLY_SPECS = [
    "**/account-rows.spec.ts",
    "**/budget-rows.spec.ts",
    "**/goal-rows.spec.ts",
    "**/inbox-triage.spec.ts",
    "**/mobile-drawer-scroll.spec.ts",
    "**/mobile-header-layout.spec.ts",
    "**/mobile-viewport.spec.ts",
    "**/set-aside.spec.ts",
];

export default defineConfig({
    testDir: "./e2e",
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 2 : 0,
    reporter: [["list"], ["html", { open: "never" }]],
    use: {
        baseURL: E2E_URL,
        trace: "on-first-retry",
        serviceWorkers: "block",
        storageState: {
            cookies: [],
            origins: [
                {
                    origin: E2E_URL,
                    localStorage: [
                        {
                            name: "bb_onboarding_v1",
                            value: JSON.stringify({
                                seen: true,
                                hatched: true,
                            }),
                        },
                        // Keep the "What's new" popup out of unrelated specs.
                        { name: "bb_whats_new_v1", value: "999.0.0" },
                    ],
                },
            ],
        },
    },
    projects: [
        {
            name: "chromium",
            testIgnore: MOBILE_SAFARI_ONLY_SPECS,
            use: { ...devices["Desktop Chrome"] },
        },
        {
            name: "Mobile Safari",
            testIgnore: CHROMIUM_ONLY_SPECS,
            use: { ...devices["iPhone 12"] },
        },
    ],
    webServer: {
        // CI builds once and serves pre-bundled static chunks via vite preview
        // to avoid repeated on-the-fly ESM transforms across workers.
        command: process.env.CI
            ? `pnpm exec vite build && pnpm exec vite preview --port ${E2E_PORT} --strictPort`
            : `pnpm exec vite --port ${E2E_PORT} --strictPort`,
        url: E2E_URL,
        timeout: 120_000,
        reuseExistingServer: false,
        // Empty Supabase vars override any .env file, forcing mock data mode.
        env: {
            VITE_SUPABASE_URL: "",
            VITE_SUPABASE_ANON_KEY: "",
            // Worktrees may share node_modules; keep their Vite caches apart.
            E2E_ISOLATED_CACHE: process.env.CI ? "" : "1",
        },
    },
});
