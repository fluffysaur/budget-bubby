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

export default defineConfig({
    testDir: "./e2e",
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 2 : 0,
    reporter: [["list"], ["html", { open: "never" }]],
    use: {
        baseURL: E2E_URL,
        trace: "on-first-retry",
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
            use: { ...devices["Desktop Chrome"] },
        },
        {
            name: "Mobile Safari",
            use: { ...devices["iPhone 12"] },
        },
    ],
    webServer: {
        command: `pnpm exec vite --port ${E2E_PORT} --strictPort`,
        url: E2E_URL,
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
