import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";
import pkg from "./package.json";

// Pure `.test.ts` files that rely on browser globals (`window`, `document`,
// `navigator`, `CustomEvent`, etc.) and therefore run in the `jsdom` project.
const JSDOM_TS_TESTS = [
    "src/hooks/__tests__/useFieldErrors.test.ts",
    "src/hooks/__tests__/useNotificationPermission.test.ts",
    "src/hooks/__tests__/useResetPageScroll.test.ts",
    "src/hooks/__tests__/useScrollReset.test.ts",
    "src/lib/__tests__/householdLocale.test.ts",
    "src/lib/__tests__/pushSubscription.test.ts",
    "src/lib/__tests__/queryPersistence.test.ts",
    "src/lib/__tests__/releaseNotes.test.ts",
    "src/lib/__tests__/soundEffects.test.ts",
    "src/lib/schemas/__tests__/boundaries.test.ts",
    "src/services/ai/__tests__/openrouterAuth.test.ts",
    "src/services/ai/providers/__tests__/providers.test.ts",
    "tests/BulkAddPartialFailure.test.ts",
    "tests/MemberCategoriesAndSplitOverrides.test.ts",
    "tests/bankDeepLinks.test.ts",
    "tests/bubbyActivity.test.ts",
    "tests/bubbyMoods.test.ts",
    "tests/currencyConverter.test.ts",
    "tests/delightFeedback.test.ts",
    "tests/haptics.test.ts",
    "tests/homeAlerts.test.ts",
    "tests/inboxEvents.test.ts",
    "tests/inboxUndo.test.ts",
    "tests/recurringSpendTotals.test.ts",
    "tests/sendReminders.test.ts",
    "tests/soundEffects.test.ts",
    "tests/tapFeedback.test.ts",
];

export default defineConfig({
    define: {
        __APP_VERSION__: JSON.stringify(pkg.version),
        __GIT_SHA__: JSON.stringify("test"),
    },
    plugins: [react()],
    test: {
        globals: true,
        testTimeout: 25000,
        maxWorkers: 4,
        projects: [
            {
                extends: true,
                test: {
                    name: "node",
                    environment: "node",
                    setupFiles: ["./tests/setup-node.ts"],
                    include: [
                        "tests/**/*.{test,spec}.ts",
                        "src/**/*.{test,spec}.ts",
                    ],
                    exclude: JSDOM_TS_TESTS,
                },
            },
            {
                extends: true,
                test: {
                    name: "jsdom",
                    environment: "jsdom",
                    setupFiles: ["./tests/setup.ts"],
                    include: [
                        "tests/**/*.{test,spec}.tsx",
                        "src/**/*.{test,spec}.tsx",
                        ...JSDOM_TS_TESTS,
                    ],
                },
            },
        ],
    },
    resolve: {
        alias: {
            "@": path.resolve(__dirname, "./src"),
            "virtual:pwa-register/react": path.resolve(
                __dirname,
                "./tests/mocks/pwa-register.ts",
            ),
        },
    },
});
