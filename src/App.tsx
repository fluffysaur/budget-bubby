/**
 * Budget Bubby - Main Application Shell & Routing Hub
 * Coordinates:
 * - Desktop sidebar and mobile bottom navigation
 * - Top header with perspective switcher, currency badge & theme toggle
 * - Perspective context banner
 * - Central route matching for Dashboard, Budget, Expenses, Accounts, Goals, Loans, Recurring, Fast Log
 * - Global Quick Add Expense modal
 */

import {
    useState,
    useEffect,
    useCallback,
    useMemo,
    useRef,
    lazy,
    Suspense,
} from "react";
import {
    BrowserRouter,
    MemoryRouter,
    Routes,
    Route,
    Navigate,
    useLocation,
    useNavigate,
    useNavigationType,
} from "react-router-dom";
import { LazyMotion, domMax, MotionConfig, m } from "motion/react";
import { getFadeRise } from "./lib/motion";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./lib/queryClient";
import {
    HouseholdProvider,
    useHousehold,
    useOptionalHousehold,
} from "./context/HouseholdContext";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { BubbyProvider } from "./context/BubbyContext";
import { PrivacyProvider } from "./context/PrivacyContext";
import { PinLoginScreen } from "./components/auth/PinLoginScreen";
import { isSupabaseConfigured } from "./services/supabaseClient";
import {
    OPENROUTER_CALLBACK_PATH,
    completeOpenRouterOAuthCallback,
    setPendingOpenRouterFeedback,
} from "./services/ai/openrouterAuth";
import { useCategoriesQuery } from "./hooks/finance/categories";
import { useInvalidateFinance } from "./hooks/finance/shared";
import { DesktopSidebar } from "./components/layout/DesktopSidebar";
import { AppHeader } from "./components/layout/AppHeader";
import { MobileBottomNav } from "./components/layout/MobileBottomNav";
import {
    ExpenseFormModal,
    type ExpenseFormInitialValues,
} from "./components/expenses/ExpenseFormModal";
import { useQuickAddDeepLink } from "./hooks/useQuickAddDeepLink";
import { useInboxBadge } from "./hooks/useInboxBadge";
import { useSidebarCollapsed } from "./hooks/useSidebarCollapsed";
import { usePartnerRealtimeSync } from "./hooks/usePartnerRealtimeSync";
import { ExpenseSuccessCelebration } from "./components/expenses/ExpenseSuccessCelebration";
import { OfflineBanner } from "./components/pwa/OfflineBanner";
import { PWAUpdateToast } from "./components/pwa/PWAUpdateToast";
import { WhatsNewHost } from "./components/whatsNew/WhatsNewHost";
import { PullToRefresh } from "./components/ui/PullToRefresh";
import { DelightHost } from "./components/bubby/DelightHost";
import { BubbyLoadingScreen } from "./components/bubby/BubbyLoadingScreen";
import { useSgtClock } from "./hooks/useBubby";
import { timeBandKey } from "./lib/bubby/greeting";
import { setBaseThemeColor } from "./lib/theme";
import { emitAppEvent, onAppEvent } from "./lib/appEvents";
import { resolveSection } from "./lib/sectionNav";
import {
    applyOnboardingDebugReset,
    completeOnboardingTask,
    isFirstLaunch,
    isMemberBubbyHatched,
    markOnboardingSeen,
} from "./lib/onboarding";
import { useLoggedInMember } from "./hooks/useLoggedInMember";
import { useResetPageScroll } from "./hooks/useResetPageScroll";
import { usePhoneLayout } from "./hooks/usePhoneLayout";
import { LEGAL_PATHS } from "./data/legalContent";
import { isSettingsPath, settingsPath } from "./lib/settingsRoutes";
import {
    isModalHandledPopstate,
    isModalHistoryState,
    isProgrammaticBack,
    pushHomeGuardState,
    pushTabGuardState,
} from "./lib/nativeBack";
import type { Expense } from "./types/finance";

// Route-level code-splitting for fast initial boot (<50ms first paint)
const DashboardPage = lazy(() => import("./pages/DashboardPage"));
const SpendPage = lazy(() => import("./pages/SpendPage"));
const AccountsPage = lazy(() => import("./pages/AccountsPage"));
const PlanPage = lazy(() => import("./pages/PlanPage"));
const FastLogPage = lazy(() => import("./pages/FastLogPage"));
const SectionMenu = lazy(() => import("./components/nav/SectionMenu"));
const InboxSheet = lazy(() => import("./components/inbox/InboxSheet"));
const LegalPage = lazy(() => import("./pages/LegalPage"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));
const OnboardingModal = lazy(
    () => import("./components/onboarding/OnboardingModal"),
);
const BubbyChatDrawer = lazy(() => import("./components/ai/BubbyChatDrawer"));

/**
 * Minimal Header-Only Skeleton Loader displayed during route transition / lazy bundle resolution
 * Delayed by 150ms to prevent skeleton flashes during quick cached navigations.
 */
export function RouteSkeletonLoader() {
    const [show, setShow] = useState(false);
    useEffect(() => {
        const t = setTimeout(() => setShow(true), 150);
        return () => clearTimeout(t);
    }, []);

    return (
        <div
            role="status"
            aria-label="Loading page content"
            data-testid="route-skeleton-loader"
            className="w-full h-12 flex items-center justify-between py-2"
        >
            {show && (
                <div
                    data-testid="route-skeleton-bars"
                    className="w-full flex items-center justify-between"
                >
                    <div className="h-8 bg-(--border-subtle)/60 dark:bg-slate-800 rounded-xl w-36 motion-safe:animate-pulse" />
                    <div className="h-8 bg-(--border-subtle)/60 dark:bg-slate-800 rounded-xl w-24 motion-safe:animate-pulse" />
                </div>
            )}
        </div>
    );
}

function InboxRouteOpener({ onOpen }: { onOpen: () => void }) {
    useEffect(() => {
        onOpen();
    }, [onOpen]);
    return <Navigate to="/spend?tab=expenses" replace />;
}

function AppLayoutInner() {
    const location = useLocation();
    const navigate = useNavigate();
    const navType = useNavigationType();
    const { refreshData, members } = useHousehold();
    const { me } = useLoggedInMember();
    const scrollPositions = useRef<Map<string, number>>(new Map());
    const processedOAuthCallbackRef = useRef<string | null>(null);
    const isMountedRef = useRef(true);

    // Phones open a bare section URL (/spend, /accounts, /plan) on its menu
    const isPhone = usePhoneLayout();
    const sectionLocation = useMemo(
        () => resolveSection(location.pathname, location.search),
        [location.pathname, location.search],
    );
    const menuSection =
        isPhone && sectionLocation && !sectionLocation.page
            ? sectionLocation.section
            : null;
    // The menu and its pages can share a pathname but are separate screens
    const screenKey = menuSection ? `${menuSection}-menu` : location.pathname;

    useEffect(() => {
        isMountedRef.current = true;
        return () => {
            isMountedRef.current = false;
        };
    }, []);

    // Live sync partner changes (expenses, inbox items) when Supabase is configured
    usePartnerRealtimeSync();

    // Track main scroller position
    useEffect(() => {
        const main = document.querySelector("main");
        if (!main) return;
        const handleScroll = () => {
            scrollPositions.current.set(screenKey, main.scrollTop);
        };
        main.addEventListener("scroll", handleScroll, { passive: true });
        return () => main.removeEventListener("scroll", handleScroll);
    }, [screenKey]);

    // Restore scroll position on POP or scroll to top on PUSH; focus page h1
    useEffect(() => {
        const main = document.querySelector("main");
        if (main) {
            if (navType === "POP") {
                const saved = scrollPositions.current.get(screenKey) ?? 0;
                main.scrollTop = saved;
                // In case transition animation or lazy-load sizes the container in the next frame
                requestAnimationFrame(() => {
                    main.scrollTop = saved;
                });
            } else {
                main.scrollTop = 0;
            }
        }
        const h1 = document.querySelector("h1");
        if (h1) {
            h1.setAttribute("tabIndex", "-1");
            h1.focus({ preventScroll: true });
        }
    }, [screenKey, navType]);

    // Preload lazy page chunks after first paint (browser idle only; skip during test runs)
    useEffect(() => {
        if (typeof window === "undefined" || import.meta.env.MODE === "test")
            return;
        const preload = () => {
            import("./pages/DashboardPage");
            import("./pages/SpendPage");
            import("./pages/AccountsPage");
            import("./pages/PlanPage");
            import("./pages/FastLogPage");
            import("./components/nav/SectionMenu");
            import("./components/inbox/InboxSheet");
            // So the first Bubby tap opens the sheet without a chunk fetch
            import("./components/bubby/BubbySheet");
        };
        if ("requestIdleCallback" in window) {
            const handle = (
                window as unknown as {
                    requestIdleCallback: (cb: () => void) => number;
                }
            ).requestIdleCallback(preload);
            return () => {
                if ("cancelIdleCallback" in window) {
                    (
                        window as unknown as {
                            cancelIdleCallback: (id: number) => void;
                        }
                    ).cancelIdleCallback(handle);
                }
            };
        } else {
            const timer = setTimeout(preload, 1000);
            return () => clearTimeout(timer);
        }
    }, []);

    const [isQuickAddOpen, setIsQuickAddOpen] = useState<boolean>(false);
    const [quickAddValues, setQuickAddValues] = useState<
        ExpenseFormInitialValues | undefined
    >(undefined);
    const { data: categoriesData } = useCategoriesQuery();
    const categories = categoriesData || [];

    // Settings screens carry their own slim header on mobile
    const isSettingsRoute = isSettingsPath(location.pathname);
    // Home tints the header with the greeting's time-of-day band
    const isHomeRoute =
        location.pathname === "/" || location.pathname === "/dashboard";
    const { minutes: sgtMinutes } = useSgtClock();
    const homeBand = timeBandKey(sgtMinutes);

    // Keep the mobile status bar colour matched to the active top surface
    useEffect(() => {
        const cssVar = isHomeRoute
            ? `--band-${homeBand}`
            : isSettingsRoute
              ? "--bg-canvas"
              : "--bg-card";
        setBaseThemeColor(cssVar);
    }, [isHomeRoute, isSettingsRoute, homeBand]);

    // Extract active tab id from route path
    const activeTab = useMemo(() => {
        const segment = location.pathname.replace(/^\//, "").split("/")[0];
        if (!segment || segment === "dashboard") return "dashboard";
        if (["goals", "piggy", "loans", "recurring"].includes(segment))
            return "plan";
        if (["spend", "expenses", "budget", "inbox"].includes(segment))
            return "spend";
        return segment;
    }, [location.pathname]);

    // Switching tabs: the header penguins waddle along (not on first load)
    const lastTab = useRef(activeTab);
    useEffect(() => {
        if (lastTab.current === activeTab) return;
        lastTab.current = activeTab;
        emitAppEvent("bubby:react", { kind: "waddle" });
    }, [activeTab]);

    const [isInboxOpen, setIsInboxOpen] = useState(false);
    const handleOpenInbox = useCallback(() => setIsInboxOpen(true), []);
    const handleCloseInbox = useCallback(() => {
        setIsInboxOpen(false);
        emitAppEvent("inbox:closed", {});
    }, []);

    useEffect(
        () => onAppEvent("inbox:open", handleOpenInbox),
        [handleOpenInbox],
    );

    const handleSelectTab = useCallback(
        (tabId: string) => {
            if (tabId === "inbox") {
                setIsInboxOpen(true);
            } else if (tabId === "dashboard") {
                navigate("/", { replace: true });
            } else if (tabId === "budget") {
                navigate("/spend?tab=budget", { replace: true });
            } else if (tabId === "expenses") {
                navigate("/spend?tab=expenses", { replace: true });
            } else {
                navigate(`/${tabId}`, { replace: true });
            }
        },
        [navigate],
    );

    // Native back navigation:
    // - On Home: keep a guard entry so back does nothing.
    // - On a phone page opened from a section menu: back goes to that menu.
    // - On any other navbar-visible page: back goes to Home.
    // - On Settings: preserve normal step-back (section -> index -> previous).
    const routeKindRef = useRef({
        isHome: isHomeRoute,
        isSettings: isSettingsRoute,
        menuPath: null as string | null,
    });
    const menuPath =
        isPhone && sectionLocation?.page ? `/${sectionLocation.section}` : null;
    useEffect(() => {
        routeKindRef.current = {
            isHome: isHomeRoute,
            isSettings: isSettingsRoute,
            menuPath,
        };
        if (isHomeRoute) {
            pushHomeGuardState();
        } else if (!isSettingsRoute) {
            pushTabGuardState();
        }
        // location.key: replacing the URL drops the guard, so add it again
    }, [isHomeRoute, isSettingsRoute, menuPath, location.key]);

    useEffect(() => {
        if (typeof window === "undefined") return;
        const handlePopState = () => {
            if (isProgrammaticBack()) return;
            if (isModalHandledPopstate()) return;
            if (isModalHistoryState()) return;

            const { isHome, isSettings, menuPath } = routeKindRef.current;
            if (isHome) {
                pushHomeGuardState();
                return;
            }
            if (!isSettings) {
                navigate(menuPath ?? "/", { replace: true });
            }
        };
        window.addEventListener("popstate", handlePopState);
        return () => window.removeEventListener("popstate", handlePopState);
    }, [navigate]);

    const handleOpenQuickAdd = useCallback(() => {
        setQuickAddValues(undefined);
        setIsQuickAddOpen(true);
    }, []);

    const openQuickAddWithValues = useCallback(
        (initialValues?: ExpenseFormInitialValues) => {
            setQuickAddValues(initialValues);
            setIsQuickAddOpen(true);
        },
        [],
    );

    const handleCloseQuickAdd = useCallback(() => {
        setIsQuickAddOpen(false);
        setQuickAddValues(undefined);
    }, []);

    // /expenses?action=new&amount=…&merchant=… (PWA shortcut, capture fallback)
    useQuickAddDeepLink(openQuickAddWithValues);

    // Inbox count for the Spend badges and the app icon badge
    const inboxCount = useInboxBadge();
    const { collapsed: sidebarCollapsed, toggle: toggleSidebar } =
        useSidebarCollapsed();
    const { invalidateExpenses } = useInvalidateFinance();

    const handleExpenseAdded = useCallback(
        (_newExpense: Expense) => {
            invalidateExpenses();
        },
        [invalidateExpenses],
    );

    // Allow other pages to open Quick Add via custom event
    useEffect(() => {
        const handleGlobalOpen = (e: Event) => {
            const detail = (
                e as CustomEvent<ExpenseFormInitialValues | undefined>
            ).detail;
            setQuickAddValues(
                detail && typeof detail === "object" ? detail : undefined,
            );
            setIsQuickAddOpen(true);
        };
        window.addEventListener("openQuickAdd", handleGlobalOpen);
        return () =>
            window.removeEventListener("openQuickAdd", handleGlobalOpen);
    }, []);

    // First-launch and on-demand onboarding guide
    const [isOnboardingOpen, setIsOnboardingOpen] = useState<boolean>(() => {
        applyOnboardingDebugReset();
        return isFirstLaunch();
    });
    const [isBubbyChatOpen, setIsBubbyChatOpen] = useState(false);

    const handleCloseOnboarding = useCallback(() => {
        markOnboardingSeen();
        setIsOnboardingOpen(false);
    }, []);
    useEffect(
        () => onAppEvent("onboarding:open", () => setIsOnboardingOpen(true)),
        [],
    );

    // Handle OpenRouter OAuth PKCE redirect callback once per search payload
    useEffect(() => {
        if (location.pathname !== OPENROUTER_CALLBACK_PATH) return;
        const callbackKey = `${location.pathname}${location.search}`;
        if (processedOAuthCallbackRef.current === callbackKey) return;
        processedOAuthCallbackRef.current = callbackKey;

        void (async () => {
            const result = await completeOpenRouterOAuthCallback(
                location.search,
            );
            setPendingOpenRouterFeedback({
                target: result.returnTo,
                variant: result.ok ? "success" : "danger",
                message: result.ok
                    ? "OpenRouter connected on this device."
                    : result.error || "Failed to connect OpenRouter.",
            });
            if (!isMountedRef.current) return;
            // Settings returns land on the Bubby AI screen they started from
            const target =
                result.returnTo === "settings"
                    ? isSettingsPath(result.returnPath)
                        ? result.returnPath
                        : settingsPath("ai")
                    : result.returnPath;
            navigate(target, { replace: true });
            if (result.returnTo === "chat") {
                setIsBubbyChatOpen(true);
            }
        })();
    }, [location.pathname, location.search, navigate]);

    // Auto-complete visit-based starter quests per member as user explores Budget / Plan
    const meId = me?.id;
    useEffect(() => {
        const path = location.pathname;
        const params = new URLSearchParams(location.search);
        if (
            path === "/budget" ||
            (path === "/spend" && params.get("tab") === "budget")
        ) {
            completeOnboardingTask("budget", meId);
        } else if (
            ["/plan", "/goals", "/piggy", "/loans", "/recurring"].includes(path)
        ) {
            completeOnboardingTask("plan", meId);
        }
    }, [location.pathname, location.search, meId]);

    return (
        <div className="flex h-full bg-(--bg-canvas) text-(--text-ink) overflow-hidden font-sans">
            {/* Desktop Navigation Sidebar */}
            <DesktopSidebar
                activeTab={activeTab}
                onSelectTab={handleSelectTab}
                spendBadgeCount={inboxCount}
                collapsed={sidebarCollapsed}
                onToggle={toggleSidebar}
            />

            {/* Main Application Column */}
            <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
                {/* Offline Status Connectivity Banner */}
                <OfflineBanner />

                {/* Responsive Header */}
                <AppHeader
                    className={isSettingsRoute ? "max-md:hidden" : ""}
                    band={isHomeRoute ? homeBand : undefined}
                    onOpenQuickAdd={handleOpenQuickAdd}
                    onNavigateTab={handleSelectTab}
                    onOpenBubbyChat={() => setIsBubbyChatOpen(true)}
                />

                {/* Scrollable Viewport / Route Container with Mobile Swipe-Down-To-Refresh */}
                <PullToRefresh
                    as="main"
                    band={isHomeRoute ? homeBand : undefined}
                    onRefresh={refreshData}
                    className={`px-4 sm:px-6 py-6 md:pb-10 ${
                        isSettingsRoute ? "pb-10" : "pb-24"
                    }`}
                >
                    <div
                        className={
                            isHomeRoute ? "w-full" : "mx-auto w-full max-w-5xl"
                        }
                    >
                        <Suspense fallback={<RouteSkeletonLoader />}>
                            <m.div
                                key={screenKey}
                                data-testid="route-wrapper"
                                {...getFadeRise()}
                                className="w-full"
                            >
                                <Routes>
                                    <Route
                                        path="/"
                                        element={
                                            <DashboardPage
                                                onNavigateTab={handleSelectTab}
                                            />
                                        }
                                    />
                                    <Route
                                        path="/dashboard"
                                        element={
                                            <DashboardPage
                                                onNavigateTab={handleSelectTab}
                                            />
                                        }
                                    />
                                    <Route
                                        path="/spend"
                                        element={
                                            menuSection ? (
                                                <SectionMenu section="spend" />
                                            ) : (
                                                <SpendPage
                                                    onNavigateTab={handleSelectTab}
                                                />
                                            )
                                        }
                                    />
                                    <Route
                                        path="/budget"
                                        element={
                                            <SpendPage
                                                initialTab="budget"
                                                onNavigateTab={handleSelectTab}
                                            />
                                        }
                                    />
                                    <Route
                                        path="/expenses"
                                        element={
                                            <SpendPage
                                                initialTab="expenses"
                                                onNavigateTab={handleSelectTab}
                                            />
                                        }
                                    />
                                    <Route
                                        path="/fast-log"
                                        element={
                                            <FastLogPage
                                                onOpenQuickAdd={
                                                    handleOpenQuickAdd
                                                }
                                            />
                                        }
                                    />
                                    <Route
                                        path="/inbox"
                                        element={
                                            <InboxRouteOpener
                                                onOpen={handleOpenInbox}
                                            />
                                        }
                                    />
                                    <Route
                                        path="/accounts"
                                        element={
                                            menuSection ? (
                                                <SectionMenu section="accounts" />
                                            ) : (
                                                <AccountsPage />
                                            )
                                        }
                                    />
                                    <Route
                                        path="/goals"
                                        element={
                                            <PlanPage
                                                initialTab="goals"
                                                onNavigateTab={handleSelectTab}
                                            />
                                        }
                                    />
                                    <Route
                                        path="/piggy"
                                        element={
                                            <PlanPage
                                                initialTab="piggy"
                                                onNavigateTab={handleSelectTab}
                                            />
                                        }
                                    />
                                    <Route
                                        path="/loans"
                                        element={
                                            <PlanPage
                                                initialTab="loans"
                                                onNavigateTab={handleSelectTab}
                                            />
                                        }
                                    />
                                    <Route
                                        path="/recurring"
                                        element={
                                            <PlanPage
                                                initialTab="recurring"
                                                onNavigateTab={handleSelectTab}
                                            />
                                        }
                                    />
                                    <Route
                                        path="/plan"
                                        element={
                                            menuSection ? (
                                                <SectionMenu section="plan" />
                                            ) : (
                                                <PlanPage
                                                    onNavigateTab={handleSelectTab}
                                                />
                                            )
                                        }
                                    />
                                    <Route
                                        path="/settings/*"
                                        element={<SettingsPage />}
                                    />
                                    <Route
                                        path={OPENROUTER_CALLBACK_PATH}
                                        element={<RouteSkeletonLoader />}
                                    />
                                    <Route
                                        path="*"
                                        element={<Navigate to="/" replace />}
                                    />
                                </Routes>
                            </m.div>
                        </Suspense>
                    </div>
                </PullToRefresh>
            </div>

            {/* Mobile Fixed Bottom Navigation */}
            {!isSettingsRoute && (
                <MobileBottomNav
                    activeTab={activeTab}
                    onSelectTab={handleSelectTab}
                    onQuickAdd={handleOpenQuickAdd}
                    spendBadgeCount={inboxCount}
                />
            )}

            {/* Global Quick Add Expense Modal */}
            <ExpenseFormModal
                isOpen={isQuickAddOpen}
                onClose={handleCloseQuickAdd}
                initialValues={quickAddValues}
                onExpenseAdded={handleExpenseAdded}
                categories={categories}
                members={members}
            />

            {/* Fun Celebratory Feedback on adding expense */}
            <ExpenseSuccessCelebration />

            {/* Bubby reactions, honest check-ins, milestones and the Bubby sheet */}
            <DelightHost />

            {/* Global Inbox ("To sort") Sheet */}
            <Suspense fallback={null}>
                <InboxSheet
                    isOpen={isInboxOpen}
                    onClose={handleCloseInbox}
                />
            </Suspense>

            {/* Bubby AI conversational assistant drawer */}
            <Suspense fallback={null}>
                <BubbyChatDrawer
                    isOpen={isBubbyChatOpen}
                    onClose={() => setIsBubbyChatOpen(false)}
                />
            </Suspense>

            {/* First-launch and on-demand onboarding guide */}
            <Suspense fallback={null}>
                <OnboardingModal
                    isOpen={isOnboardingOpen}
                    onClose={handleCloseOnboarding}
                    hatched={isMemberBubbyHatched(me?.id, me?.bubby_hatched_at)}
                />
            </Suspense>

            {/* Friendly release notes, once per device after an update */}
            <WhatsNewHost blocked={isOnboardingOpen} />

            {/* PWA Update & Offline Ready Toast */}
            <PWAUpdateToast />
        </div>
    );
}

/**
 * AppShell provides layout content, wrapping with HouseholdProvider if not already present.
 * Shows PinLoginScreen if Supabase is configured and user is not authenticated.
 */
export function AppShell() {
    const { isAuthenticated, authLoading, signedInEmail } = useAuth();
    const optionalContext = useOptionalHousehold();

    // If live Supabase is configured and we are still verifying the session
    if (isSupabaseConfigured() && authLoading) {
        return <BubbyLoadingScreen />;
    }

    // If live Supabase is configured and user is not authenticated, show PIN Lock Screen
    if (isSupabaseConfigured() && !isAuthenticated) {
        return <PinLoginScreen />;
    }

    // After sign-in, open on the signed-in member's own view
    const followCurrentMember = Boolean(signedInEmail);

    if (!optionalContext) {
        return (
            <HouseholdProvider followCurrentMember={followCurrentMember}>
                <PrivacyProvider>
                    <BubbyProvider>
                        <AppLayoutInner />
                    </BubbyProvider>
                </PrivacyProvider>
            </HouseholdProvider>
        );
    }
    return (
        <PrivacyProvider>
            <BubbyProvider>
                <AppLayoutInner />
            </BubbyProvider>
        </PrivacyProvider>
    );
}

/**
 * Public legal pages bypass the auth gate so they work logged out and in demo mode.
 */
export function PublicRoutes() {
    const { pathname } = useLocation();
    const normalized = pathname.replace(/\/+$/, "");
    if (normalized === LEGAL_PATHS.privacy) {
        return (
            <Suspense fallback={<RouteSkeletonLoader />}>
                <LegalPage doc="privacy" />
            </Suspense>
        );
    }
    if (normalized === LEGAL_PATHS.terms) {
        return (
            <Suspense fallback={<RouteSkeletonLoader />}>
                <LegalPage doc="terms" />
            </Suspense>
        );
    }
    return <AppShell />;
}

export interface AppProps {
    initialEntries?: string[];
    initialAuthenticated?: boolean;
}

/**
 * Root App component.
 * Uses MemoryRouter when initialEntries is provided (ideal for testing),
 * otherwise defaults to BrowserRouter for production web apps.
 */
export function App({ initialEntries, initialAuthenticated }: AppProps = {}) {
    useResetPageScroll();
    const RouterComponent = initialEntries ? MemoryRouter : BrowserRouter;
    const routerProps = initialEntries ? { initialEntries } : {};

    return (
        <LazyMotion features={domMax} strict>
            <MotionConfig reducedMotion="user">
                <QueryClientProvider client={queryClient}>
                    <AuthProvider initialAuthenticated={initialAuthenticated}>
                        <RouterComponent {...routerProps}>
                            <PublicRoutes />
                        </RouterComponent>
                    </AuthProvider>
                </QueryClientProvider>
            </MotionConfig>
        </LazyMotion>
    );
}

export default App;
