/**
 * Responsive Application Header
 * Features:
 * - Unified dropdown perspective switcher (all viewports): Combined + dynamic household members
 * - Phone inner pages (Expenses, Miles, Goals...): back link with the page
 *   name, the docked month pill and the small perspective pill
 * - Floats over the page: content scrolls under a soft veil (HeaderVeil)
 * - Aligned horizontal spacing (px-4 sm:px-6)
 * - Connection status: Demo Mock vs Live Supabase
 * - Theme toggle: Light / Dark mode
 */

import {
    useState,
    useRef,
    useEffect,
    useMemo,
    useCallback,
    useId,
    type KeyboardEvent as ReactKeyboardEvent,
    type FocusEvent,
} from "react";
import {
    Sun,
    Moon,
    Plus,
    ChevronDown,
    Check,
    LogOut,
    Download,
    RotateCw,
    Settings,
    Eye,
    EyeOff,
    Sparkles,
    ChevronLeft,
    Users,
} from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import {
    useHousehold,
    type PerspectiveType,
} from "../../context/HouseholdContext";
import { useAuth } from "../../context/AuthContext";
import { useLazyMockDefaults } from "../../hooks/useLazyMockDefaults";
import { usePWAInstall } from "../../hooks/usePWAInstall";
import { IOSInstallModal } from "../pwa/IOSInstallModal";
import { NotificationCenterPopover } from "./NotificationCenterPopover";
import { useSettings } from "../../hooks/useSettings";
import { usePrivacy } from "../../context/PrivacyContext";
import { Button } from "../ui/Button";
import { BubbyAvatarButton } from "../bubby/BubbyAvatarButton";
import { SignOutConfirm } from "../auth/SignOutConfirm";
import { m, AnimatePresence, useReducedMotion } from "motion/react";
import {
    HOME_BUBBY_LAYOUT_ID,
    useHomeBandPast,
    useHomeBubbyDocked,
} from "../../hooks/useHomeBubbyDock";
import { useBubbyAway } from "../../lib/bubby/away";
import { DURATION, EASE_IN_FAST, EASE_OUT_SOFT, pop } from "../../lib/motion";
import { MonthPicker } from "../budget/MonthPicker";
import { useMainScrolled } from "../../hooks/useMainScrolled";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { HeaderVeil, type VeilSurface } from "./HeaderVeil";
import { useSpendMonthDockState } from "../../hooks/useSpendMonthDock";
import { initialOf } from "../../lib/members";
import { scarfFor } from "../../lib/personalColours";
import type { BandKey } from "../../lib/bubby/greeting";
import { usePhoneLayout } from "../../hooks/usePhoneLayout";
import { SECTIONS } from "../../lib/sectionNav";
import { resolveSection, type SectionId } from "../../lib/sectionPaths";

export interface AppHeaderProps {
    className?: string;
    /** Home only: the scroll veil starts in the time-of-day band's tint, then
        turns to the page colour once the band has scrolled under it. */
    band?: BandKey;
    /** Spend, Accounts and Plan: the veil starts in the section's colour. */
    section?: SectionId;
    onOpenQuickAdd?: () => void;
    onNavigateTab?: (tab: string) => void;
    onOpenBubbyChat?: () => void;
}

/** Shrink to slot size early so Bubby never covers the bell in flight. */
const DOCK_TRANSITION = {
    layout: { duration: 0.22, ease: [0.22, 1, 0.36, 1] as const },
};

/** By here the section sky has faded into the page behind the header. */
const SKY_PAST_PX = 80;

/** Round chrome buttons: 34px to look at, 44px to tap. */
const ROUND_BTN =
    "relative flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full transition-press active:scale-[0.94] md:h-10 md:w-10";

export function AppHeader({
    className = "",
    band,
    section,
    onOpenQuickAdd,
    onNavigateTab,
    onOpenBubbyChat,
}: AppHeaderProps) {
    const {
        perspective,
        setPerspective,
        members: ctxMembers,
        activeMember,
        theme,
        toggleTheme,
        isMockMode,
        refreshData,
    } = useHousehold();
    const { isAuthenticated } = useAuth();
    const {
        canInstall,
        isInstalled,
        showIOSModal,
        setShowIOSModal,
        promptInstall,
    } = usePWAInstall();

    const { members: mockMembers } = useLazyMockDefaults(
        isMockMode && !(ctxMembers && ctxMembers.length > 0),
    );
    const members = useMemo(
        () =>
            ctxMembers && ctxMembers.length > 0
                ? ctxMembers
                : isMockMode
                  ? mockMembers
                  : [],
        [ctxMembers, isMockMode, mockMembers],
    );

    const docked = useHomeBubbyDocked();
    const bubbyAway = useBubbyAway();
    const bandPast = useHomeBandPast();
    const scrolled = useMainScrolled();
    const skyPast = useMainScrolled(SKY_PAST_PX);
    const veil: VeilSurface = !scrolled
        ? "none"
        : (band && !bandPast) || (section && !skyPast)
          ? "band"
          : "page";
    const isDesktop = useMediaQuery("(min-width: 768px)");
    const spendDock = useSpendMonthDockState();
    // Phones: a section's inner page gets one slim row (back, dock, avatar)
    const isPhone = usePhoneLayout();
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const route = isPhone ? resolveSection(pathname) : null;
    const inner = route?.page
        ? {
              section: route.section,
              back: `Back to ${SECTIONS[route.section].title}`,
              title: SECTIONS[route.section].pages.find(
                  (page) => page.id === route.page,
              )?.label,
          }
        : null;
    const showSpendDock =
        spendDock.active &&
        spendDock.docked &&
        Boolean(spendDock.selectedMonth) &&
        Boolean(spendDock.onChangeMonth);
    const reduceMotion = useReducedMotion();
    // Siblings glide when the Bubby slot opens or closes; instant if reduced
    const glide = reduceMotion ? false : "position";
    const dropdownId = useId();
    const perspectivesLabelId = `${dropdownId}-perspectives`;
    const [isDropdownOpen, setIsDropdownOpen] = useState(false);
    const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);
    const { openSettings } = useSettings();
    const { isPrivacyMode, togglePrivacy } = usePrivacy();
    const [isRefreshing, setIsRefreshing] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const popoverRef = useRef<HTMLDivElement>(null);
    const pendingFocusRef = useRef<"first" | "last" | "selected" | null>(null);

    const handleManualRefresh = useCallback(async () => {
        if (isRefreshing) return;
        setIsRefreshing(true);
        const startTime = Date.now();
        try {
            await refreshData();
        } finally {
            // Ensure animation spins for at least 500ms for tactile feedback
            const elapsed = Date.now() - startTime;
            const remaining = Math.max(0, 500 - elapsed);
            setTimeout(() => {
                setIsRefreshing(false);
            }, remaining);
        }
    }, [refreshData, isRefreshing]);

    const getDropdownItems = useCallback((): HTMLButtonElement[] => {
        if (!popoverRef.current) return [];
        const isDesktop =
            typeof window !== "undefined" &&
            window.matchMedia?.("(min-width: 1024px)")?.matches;
        return Array.from(
            popoverRef.current.querySelectorAll<HTMLButtonElement>(
                "button:not([disabled])",
            ),
        ).filter((el) => {
            if (isDesktop && el.closest(".lg\\:hidden")) {
                return false;
            }
            const style = window.getComputedStyle(el);
            return style.display !== "none" && style.visibility !== "hidden";
        });
    }, []);

    // Close dropdown when clicking outside or pressing Escape
    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (
                dropdownRef.current &&
                !dropdownRef.current.contains(event.target as Node)
            ) {
                setIsDropdownOpen(false);
            }
        }
        function handleKeyDown(event: KeyboardEvent) {
            if (event.key === "Escape") {
                event.preventDefault();
                setIsDropdownOpen(false);
                triggerRef.current?.focus();
            }
        }
        if (isDropdownOpen) {
            document.addEventListener("mousedown", handleClickOutside);
            document.addEventListener("keydown", handleKeyDown);
        }
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [isDropdownOpen]);

    // Move focus into the dropdown when opened via keyboard
    useEffect(() => {
        if (!isDropdownOpen || !pendingFocusRef.current) return;
        const mode = pendingFocusRef.current;
        pendingFocusRef.current = null;
        const items = getDropdownItems();
        if (items.length === 0) return;
        if (mode === "last") {
            items[items.length - 1].focus();
        } else if (mode === "selected") {
            const selected = items.find(
                (el) => el.getAttribute("aria-selected") === "true",
            );
            (selected ?? items[0]).focus();
        } else {
            items[0].focus();
        }
    }, [isDropdownOpen, getDropdownItems]);

    const handleDropdownKeyDown = (
        event: ReactKeyboardEvent<HTMLDivElement>,
    ) => {
        if (event.key === "ArrowDown") {
            event.preventDefault();
            if (!isDropdownOpen) {
                pendingFocusRef.current = "selected";
                setIsDropdownOpen(true);
                return;
            }
            const items = getDropdownItems();
            if (items.length === 0) return;
            const currentIndex = items.indexOf(
                document.activeElement as HTMLButtonElement,
            );
            const nextIndex =
                currentIndex < 0 ? 0 : (currentIndex + 1) % items.length;
            items[nextIndex].focus();
        } else if (event.key === "ArrowUp") {
            event.preventDefault();
            if (!isDropdownOpen) {
                pendingFocusRef.current = "last";
                setIsDropdownOpen(true);
                return;
            }
            const items = getDropdownItems();
            if (items.length === 0) return;
            const currentIndex = items.indexOf(
                document.activeElement as HTMLButtonElement,
            );
            const prevIndex =
                currentIndex <= 0 ? items.length - 1 : currentIndex - 1;
            items[prevIndex].focus();
        } else if (isDropdownOpen && event.key === "Home") {
            event.preventDefault();
            getDropdownItems()[0]?.focus();
        } else if (isDropdownOpen && event.key === "End") {
            event.preventDefault();
            const items = getDropdownItems();
            items[items.length - 1]?.focus();
        }
    };

    const handleDropdownBlur = (event: FocusEvent<HTMLDivElement>) => {
        if (
            isDropdownOpen &&
            event.relatedTarget &&
            dropdownRef.current &&
            !dropdownRef.current.contains(event.relatedTarget as Node)
        ) {
            setIsDropdownOpen(false);
        }
    };

    // Close confirmation modal on ESC
    useEffect(() => {
        if (!isLogoutConfirmOpen) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                setIsLogoutConfirmOpen(false);
            }
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [isLogoutConfirmOpen]);

    const perspectiveOptions = useMemo(() => {
        const list = [
            {
                key: "household" as PerspectiveType,
                memberId: null as string | null,
                label: "Combined",
                fill: "var(--selected)",
                ink: "var(--text-on-pastel)",
            },
        ];

        members.forEach((m) => {
            const scarf = scarfFor(m, members);
            list.push({
                key: m.id,
                memberId: m.id,
                label: m.display_name,
                // No scarf: a plain oat initial
                fill: scarf ?? "var(--oat)",
                ink: scarf ? "var(--text-on-pastel)" : "var(--text-ink)",
            });
        });

        return list;
    }, [members]);

    const currentOption = useMemo(() => {
        if (perspective === "household") return perspectiveOptions[0];
        return (
            perspectiveOptions.find(
                (opt) =>
                    opt.key === perspective ||
                    (activeMember && opt.memberId === activeMember.id),
            ) || perspectiveOptions[0]
        );
    }, [perspective, activeMember, perspectiveOptions]);

    const handleSelectPerspective = (p: PerspectiveType) => {
        setPerspective(p);
        setIsDropdownOpen(false);
    };

    // A full pill on desktop. Phones get a small one, left on tabs and right on
    // inner pages. It shows an icon or initial, never a penguin: Bubby is quests.
    const perspectiveSwitcher = (
        <div
            className="relative"
            ref={dropdownRef}
            onKeyDown={handleDropdownKeyDown}
            onBlur={handleDropdownBlur}
        >
            <button
                ref={triggerRef}
                type="button"
                onClick={() => setIsDropdownOpen((prev) => !prev)}
                aria-haspopup="true"
                aria-expanded={isDropdownOpen}
                aria-controls={isDropdownOpen ? dropdownId : undefined}
                aria-label={
                    isPhone
                        ? `Select Financial Perspective, now ${currentOption.label}`
                        : "Select Financial Perspective"
                }
                className={
                    isPhone
                        ? "relative flex min-h-11 shrink-0 cursor-pointer items-center gap-1 rounded-full bg-(--control) px-2.5 text-(--text-ink) transition-press active:scale-[0.95]"
                        : "flex items-center relative min-h-10 gap-2 rounded-full bg-(--control) pl-4 pr-3 text-sm font-bold text-(--text-ink) transition-press active:scale-[0.95] cursor-pointer"
                }
            >
                {isPhone ? (
                    currentOption.memberId ? (
                        <span
                            aria-hidden="true"
                            data-testid="perspective-initial"
                            className="flex h-5.5 w-5.5 items-center justify-center rounded-full text-xs font-bold"
                            style={{
                                backgroundColor: currentOption.fill,
                                color: currentOption.ink,
                            }}
                        >
                            {initialOf(currentOption.label)}
                        </span>
                    ) : (
                        <Users
                            aria-hidden="true"
                            className="mx-0.5 h-4.5 w-4.5"
                            strokeWidth={2.5}
                        />
                    )
                ) : (
                    <span>{currentOption.label}</span>
                )}
                <ChevronDown
                    strokeWidth={2.5}
                    aria-hidden="true"
                    className={`text-(--text-muted) transition-transform duration-150 ${
                        isPhone ? "h-3.5 w-3.5" : "h-4 w-4"
                    } ${isDropdownOpen ? "rotate-180" : ""}`}
                />
            </button>

            <AnimatePresence>
                {isDropdownOpen && (
                    <m.div
                        id={dropdownId}
                        ref={popoverRef}
                        key="perspective-dropdown"
                        {...pop}
                        className={`absolute top-full ${inner ? "right-0" : "left-0"} mt-2 w-52 rounded-[22px] border border-(--border-subtle) bg-(--bg-card) p-1.5 shadow-dock z-50`}
                    >
                        <div
                            id={perspectivesLabelId}
                            className="px-2.5 py-1 text-2xs font-bold uppercase tracking-wider text-(--text-muted)"
                        >
                            Perspectives
                        </div>
                        <div
                            role="listbox"
                            aria-labelledby={perspectivesLabelId}
                            className="space-y-0.5"
                        >
                            {perspectiveOptions.map((opt) => {
                                const isSelected =
                                    currentOption.key === opt.key;
                                return (
                                    <button
                                        key={opt.key}
                                        type="button"
                                        role="option"
                                        aria-selected={isSelected}
                                        onClick={() =>
                                            handleSelectPerspective(opt.key)
                                        }
                                        className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                                            isSelected
                                                ? ""
                                                : "text-(--text-ink) hover:bg-(--bg-cream)"
                                        }`}
                                        style={
                                            isSelected
                                                ? {
                                                      backgroundColor: opt.fill,
                                                      color: opt.ink,
                                                  }
                                                : undefined
                                        }
                                    >
                                        <span className="truncate">
                                            {opt.label}
                                        </span>
                                        {isSelected && (
                                            <Check
                                                aria-hidden="true"
                                                className="h-3.5 w-3.5 shrink-0 stroke-3"
                                            />
                                        )}
                                    </button>
                                );
                            })}
                        </div>

                        {/* Mobile Settings & Utilities section */}
                        <div
                            role="group"
                            aria-label="Settings & Tools"
                            className="mt-2 pt-2 border-t border-(--border-subtle) space-y-1 lg:hidden"
                        >
                            <div className="px-2.5 py-0.5 text-2xs font-bold uppercase tracking-wider text-(--text-muted)">
                                Settings &amp; Tools
                            </div>
                            <button
                                type="button"
                                data-testid="mobile-settings-btn"
                                onClick={() => {
                                    setIsDropdownOpen(false);
                                    openSettings();
                                }}
                                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-(--text-ink) hover:bg-(--bg-cream) transition-colors cursor-pointer"
                            >
                                <Settings
                                    className="h-4 w-4 text-(--text-ink) dark:text-(--selected)"
                                    strokeWidth={2.5}
                                />
                                <span>Settings</span>
                            </button>

                            <button
                                type="button"
                                data-testid="mobile-privacy-btn"
                                aria-pressed={isPrivacyMode}
                                onClick={() => {
                                    togglePrivacy();
                                    setIsDropdownOpen(false);
                                }}
                                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-(--text-ink) hover:bg-(--bg-cream) transition-colors cursor-pointer"
                            >
                                {isPrivacyMode ? (
                                    <EyeOff
                                        className="h-4 w-4 text-(--text-ink) dark:text-(--selected)"
                                        strokeWidth={2.5}
                                    />
                                ) : (
                                    <Eye
                                        className="h-4 w-4 text-(--text-ink) dark:text-(--selected)"
                                        strokeWidth={2.5}
                                    />
                                )}
                                <span>
                                    {isPrivacyMode
                                        ? "Show Amounts"
                                        : "Hide Amounts"}
                                </span>
                            </button>

                            <button
                                type="button"
                                data-testid="mobile-refresh-btn"
                                onClick={() => {
                                    setIsDropdownOpen(false);
                                    handleManualRefresh();
                                }}
                                className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold text-(--text-ink) hover:bg-(--bg-cream) transition-colors cursor-pointer"
                            >
                                <div className="flex items-center gap-2">
                                    <RotateCw
                                        strokeWidth={2.5}
                                        className={`h-4 w-4 ${
                                            isRefreshing
                                                ? "animate-spin text-purple-700 dark:text-(--pastel-lilac)"
                                                : "text-(--text-ink) dark:text-(--selected)"
                                        }`}
                                    />
                                    <span>Refresh</span>
                                </div>
                                {isRefreshing && (
                                    <span className="text-2xs text-(--text-muted) animate-pulse font-num">
                                        Refreshing...
                                    </span>
                                )}
                            </button>

                            <button
                                type="button"
                                onClick={() => {
                                    toggleTheme();
                                    setIsDropdownOpen(false);
                                }}
                                className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold text-(--text-ink) hover:bg-(--bg-cream) transition-colors cursor-pointer"
                            >
                                <div className="flex items-center gap-2">
                                    {theme === "dark" ? (
                                        <Sun
                                            className="h-4 w-4 text-(--pastel-butter)"
                                            strokeWidth={2.5}
                                        />
                                    ) : (
                                        <Moon
                                            className="h-4 w-4 text-(--text-ink)"
                                            strokeWidth={2.5}
                                        />
                                    )}
                                    <span>
                                        {theme === "dark"
                                            ? "Light Mode"
                                            : "Dark Mode"}
                                    </span>
                                </div>
                            </button>

                            {!isInstalled && canInstall && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        promptInstall();
                                        setIsDropdownOpen(false);
                                    }}
                                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-emerald-900 dark:text-emerald-300 hover:bg-(--pastel-mint)/30 transition-colors cursor-pointer"
                                >
                                    <Download
                                        className="h-4 w-4"
                                        strokeWidth={2.5}
                                    />
                                    <span>Install App</span>
                                </button>
                            )}

                            {(!isMockMode || isAuthenticated) && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setIsDropdownOpen(false);
                                        setIsLogoutConfirmOpen(true);
                                    }}
                                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-(--accent-coral-ink) hover:bg-(--accent-coral-subtle) transition-colors cursor-pointer"
                                >
                                    <LogOut
                                        className="h-4 w-4"
                                        strokeWidth={2.5}
                                    />
                                    <span>Sign Out</span>
                                </button>
                            )}
                        </div>
                    </m.div>
                )}
            </AnimatePresence>
        </div>
    );

    return (
        <header
            data-band={band}
            data-over-band={band && !bandPast ? "" : undefined}
            data-section={section}
            className={`absolute inset-x-0 top-0 z-40 h-(--header-h) ${className}`}
        >
            <HeaderVeil surface={veil} />
            <div className="relative flex h-full w-full items-center justify-between gap-3 px-4 sm:px-6">
                {/* Left: Perspective Switcher (dropdown at every viewport) */}
                <div className="flex items-center gap-3">
                    {!inner && perspectiveSwitcher}
                    {inner && (
                        // The h1 names the page; the button over it goes back
                        <div className="relative flex min-h-11 items-center gap-1 whitespace-nowrap text-(--text-ink)">
                            <ChevronLeft
                                aria-hidden="true"
                                className="-ml-1 h-5 w-5 shrink-0"
                                strokeWidth={2.5}
                            />
                            <h1 className="font-display text-base font-extrabold outline-none">
                                {inner.title}
                            </h1>
                            <button
                                type="button"
                                aria-label={inner.back}
                                onClick={() =>
                                    navigate(`/${inner.section}`, {
                                        replace: true,
                                    })
                                }
                                className="absolute inset-y-0 -inset-x-2 cursor-pointer rounded-full transition-press active:scale-[0.97] active:bg-(--text-ink)/5"
                            />
                        </div>
                    )}

                    {/* Desktop (md+): Spend month picker docks beside the perspective pill */}
                    <AnimatePresence>
                        {!isPhone &&
                            showSpendDock &&
                            spendDock.onChangeMonth && (
                                <m.div
                                    key="desktop-spend-month-dock"
                                    data-testid="header-month-dock"
                                    initial={
                                        reduceMotion
                                            ? { opacity: 0 }
                                            : { opacity: 0, y: 14 }
                                    }
                                    animate={{
                                        opacity: 1,
                                        y: 0,
                                        transition: {
                                            duration: DURATION.base,
                                            ease: EASE_OUT_SOFT,
                                        },
                                    }}
                                    exit={
                                        reduceMotion
                                            ? {
                                                  opacity: 0,
                                                  transition: {
                                                      duration: DURATION.fast,
                                                  },
                                              }
                                            : {
                                                  opacity: 0,
                                                  y: 14,
                                                  transition: {
                                                      duration: DURATION.fast,
                                                      ease: EASE_IN_FAST,
                                                  },
                                              }
                                    }
                                    className="hidden md:flex items-center"
                                >
                                    <MonthPicker
                                        compact
                                        selectedMonth={spendDock.selectedMonth}
                                        onChangeMonth={spendDock.onChangeMonth}
                                    />
                                </m.div>
                            )}
                    </AnimatePresence>
                </div>

                {/* Phones: the month pill docks between page name and avatar */}
                {inner && (
                    <div className="flex min-w-0 flex-1 justify-end">
                        <AnimatePresence>
                            {showSpendDock && spendDock.onChangeMonth && (
                                <m.div
                                    key="mobile-spend-month-dock"
                                    data-testid="mobile-month-dock"
                                    initial={
                                        reduceMotion
                                            ? { opacity: 0 }
                                            : { y: 8, opacity: 0 }
                                    }
                                    animate={{
                                        y: 0,
                                        opacity: 1,
                                        transition: {
                                            duration: DURATION.base,
                                            ease: EASE_OUT_SOFT,
                                        },
                                    }}
                                    exit={{
                                        opacity: 0,
                                        transition: {
                                            duration: DURATION.fast,
                                            ease: EASE_IN_FAST,
                                        },
                                    }}
                                >
                                    <MonthPicker
                                        pill
                                        selectedMonth={spendDock.selectedMonth}
                                        onChangeMonth={spendDock.onChangeMonth}
                                    />
                                </m.div>
                            )}
                        </AnimatePresence>
                    </div>
                )}

                {/* Right: Badges, Quick Add & Desktop Settings */}
                <div className="flex items-center gap-2 sm:gap-3">
                    {/* Quick Add Button (Desktop trigger) */}
                    {onOpenQuickAdd && (
                        <m.div layout={glide} className="hidden md:block">
                            <Button
                                variant="primary"
                                size="sm"
                                onClick={onOpenQuickAdd}
                                aria-label="Add Expense"
                                className="hidden md:inline-flex"
                                leftIcon={
                                    <Plus
                                        className="h-4 w-4"
                                        strokeWidth={2.5}
                                    />
                                }
                            >
                                Add Expense
                            </Button>
                        </m.div>
                    )}

                    {/* Connection Status Badge (Only shown in Demo Mode) */}
                    {isMockMode && !(inner && showSpendDock) && (
                        <m.div
                            layout={glide}
                            title="Demo Mode"
                            className="flex items-center gap-1.5 rounded-full bg-(--bg-card) px-2.5 py-1 text-xs font-semibold text-(--text-ink)"
                        >
                            <span className="h-2 w-2 rounded-full bg-(--tone-near) animate-pulse" />
                            <span className="hidden xs:inline">Demo Mode</span>
                            <span className="xs:hidden">Demo</span>
                        </m.div>
                    )}

                    {/* Bubby AI Assistant trigger */}
                    {onOpenBubbyChat && !inner && (
                        <m.button
                            layout={glide}
                            type="button"
                            onClick={onOpenBubbyChat}
                            aria-label="Open Bubby AI"
                            title="Bubby AI"
                            data-testid="open-bubby-chat-btn"
                            className={`${ROUND_BTN} bg-(--control) text-(--text-ink) hover:bg-(--pill-home)`}
                        >
                            <Sparkles
                                className="h-4.5 w-4.5"
                                strokeWidth={2.5}
                            />
                        </m.button>
                    )}

                    {/* Live household Bubby (tap to open the sheet) */}
                    {/* Home on phones: the slot opens only while Bubby is
                        docked, so the other buttons glide left to make room */}
                    {!inner && !bubbyAway && (!band || isDesktop || docked) && (
                        <m.div
                            data-testid="header-bubby-slot"
                            layoutId={
                                reduceMotion || isDesktop
                                    ? undefined
                                    : HOME_BUBBY_LAYOUT_ID
                            }
                            transition={DOCK_TRANSITION}
                            className="relative z-0 h-11 w-11 shrink-0 md:h-10 md:w-10"
                        >
                            <BubbyAvatarButton />
                        </m.div>
                    )}

                    {/* Stays mounted when hidden: it sends due reminders,
                        keeps push subscribed and marks tapped pushes read */}
                    <div className={inner ? "hidden" : "relative z-10"}>
                        <NotificationCenterPopover
                            onNavigateTab={onNavigateTab}
                        />
                    </div>

                    {inner && perspectiveSwitcher}
                </div>
            </div>

            {/* Logout Confirmation Modal */}
            <SignOutConfirm
                isOpen={isLogoutConfirmOpen}
                onClose={() => setIsLogoutConfirmOpen(false)}
            />

            {/* iOS install modal when prompt triggered from menu */}
            <IOSInstallModal
                isOpen={showIOSModal}
                onClose={() => setShowIOSModal(false)}
            />
        </header>
    );
}

export default AppHeader;
