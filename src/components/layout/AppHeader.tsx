/**
 * Responsive Application Header
 * Features:
 * - Unified dropdown perspective switcher (all viewports): Combined + dynamic household members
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
} from "lucide-react";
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
import {
    DURATION,
    EASE_IN_FAST,
    EASE_OUT_SOFT,
    pop,
} from "../../lib/motion";
import { MonthPicker } from "../budget/MonthPicker";
import { useSpendMonthDockState } from "../../hooks/useSpendMonthDock";
import type { BandKey } from "../../lib/bubby/greeting";

export interface AppHeaderProps {
    className?: string;
    /** Home only: tint the header with the time-of-day band; the ink border
        appears once the band has scrolled under it. */
    band?: BandKey;
    onOpenQuickAdd?: () => void;
    onNavigateTab?: (tab: string) => void;
    onOpenBubbyChat?: () => void;
}

/** Shrink to slot size early so Bubby never covers the bell in flight. */
const DOCK_TRANSITION = {
    layout: { duration: 0.22, ease: [0.22, 1, 0.36, 1] as const },
};

const MEMBER_COLOR_PALETTE = [
    {
        activeBg:
            "bg-(--pastel-butter) text-(--text-on-pastel) border-2 border-(--border-ink) shadow-cute-sm font-bold",
    },
    {
        activeBg:
            "bg-(--pastel-pink) text-(--text-on-pastel) border-2 border-(--border-ink) shadow-cute-sm font-bold",
    },
    {
        activeBg:
            "bg-(--pastel-lilac) text-(--text-on-pastel) border-2 border-(--border-ink) shadow-cute-sm font-bold",
    },
    {
        activeBg:
            "bg-(--pastel-mint) text-(--text-on-pastel) border-2 border-(--border-ink) shadow-cute-sm font-bold",
    },
];

export function AppHeader({
    className = "",
    band,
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
    const bandPast = useHomeBandPast();
    const spendDock = useSpendMonthDockState();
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
                activeBg:
                    "bg-(--pastel-lilac) text-(--text-on-pastel) border-2 border-(--border-ink) shadow-cute-sm font-bold",
            },
        ];

        members.forEach((m, idx) => {
            const palette =
                MEMBER_COLOR_PALETTE[idx % MEMBER_COLOR_PALETTE.length];
            list.push({
                key: m.id,
                memberId: m.id,
                label: m.display_name,
                activeBg: palette.activeBg,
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

    return (
        <header
            data-band={band}
            className={`sticky top-0 z-40 h-14 sm:h-16 w-full border-b-2 transition-colors duration-200 motion-reduce:transition-none ${
                band
                    ? `bg-(--band-bg) ${bandPast ? "border-(--border-ink)" : "border-transparent"}`
                    : `${showSpendDock ? "border-(--border-ink) max-md:border-b-transparent max-md:bg-(--bg-card)" : "border-(--border-ink)"} bg-(--bg-card)/95 backdrop-blur-md`
            } ${className}`}
        >
            <div className="relative flex h-14 sm:h-16 w-full items-center justify-between px-4 sm:px-6">
                {/* Left: Perspective Switcher (dropdown at every viewport) */}
                <div className="flex items-center gap-3">
                    {/* Perspective Dropdown */}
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
                            aria-controls={
                                isDropdownOpen ? dropdownId : undefined
                            }
                            aria-label="Select Financial Perspective"
                            className="flex items-center gap-2.5 rounded-xl border-2 border-(--border-ink) bg-(--bg-cream) pl-3.5 pr-3 py-1.5 text-xs font-bold text-(--text-ink) shadow-cute-sm transition-press cursor-pointer"
                        >
                            <span>{currentOption.label}</span>
                            <ChevronDown
                                strokeWidth={2.5}
                                aria-hidden="true"
                                className={`h-4 w-4 text-(--text-muted) transition-transform duration-150 ${
                                    isDropdownOpen ? "rotate-180" : ""
                                }`}
                            />
                        </button>

                        <AnimatePresence>
                            {isDropdownOpen && (
                                <m.div
                                    id={dropdownId}
                                    ref={popoverRef}
                                    key="perspective-dropdown"
                                    {...pop}
                                    className="absolute left-0 mt-2 w-52 rounded-2xl border-2 border-(--border-ink) bg-(--bg-card) p-1.5 shadow-cute-lg z-50"
                                >
                                    <div
                                        id={perspectivesLabelId}
                                        className="px-2.5 py-1 text-2xs font-black uppercase tracking-wider text-(--text-muted)"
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
                                                        handleSelectPerspective(
                                                            opt.key,
                                                        )
                                                    }
                                                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                                                        isSelected
                                                            ? opt.activeBg
                                                            : "text-(--text-ink) hover:bg-(--bg-cream)"
                                                    }`}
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
                                        className="mt-2 pt-2 border-t-2 border-(--border-subtle) space-y-1 lg:hidden"
                                    >
                                        <div className="px-2.5 py-0.5 text-2xs font-black uppercase tracking-wider text-(--text-muted)">
                                            Settings &amp; Tools
                                        </div>
                                        <button
                                            type="button"
                                            data-testid="mobile-settings-btn"
                                            onClick={() => {
                                                setIsDropdownOpen(false);
                                                openSettings();
                                            }}
                                            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold text-(--text-ink) hover:bg-(--bg-cream) transition-colors cursor-pointer"
                                        >
                                            <Settings
                                                className="h-4 w-4 text-(--text-ink) dark:text-(--pastel-lilac)"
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
                                            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold text-(--text-ink) hover:bg-(--bg-cream) transition-colors cursor-pointer"
                                        >
                                            {isPrivacyMode ? (
                                                <EyeOff
                                                    className="h-4 w-4 text-(--text-ink) dark:text-(--pastel-lilac)"
                                                    strokeWidth={2.5}
                                                />
                                            ) : (
                                                <Eye
                                                    className="h-4 w-4 text-(--text-ink) dark:text-(--pastel-lilac)"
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
                                            className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-bold text-(--text-ink) hover:bg-(--bg-cream) transition-colors cursor-pointer"
                                        >
                                            <div className="flex items-center gap-2">
                                                <RotateCw
                                                    strokeWidth={2.5}
                                                    className={`h-4 w-4 ${
                                                        isRefreshing
                                                            ? "animate-spin text-purple-700 dark:text-(--pastel-lilac)"
                                                            : "text-(--text-ink) dark:text-(--pastel-lilac)"
                                                    }`}
                                                />
                                                <span>Refresh</span>
                                            </div>
                                            {isRefreshing && (
                                                <span className="text-2xs text-(--text-muted) animate-pulse font-mono-num">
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
                                            className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-bold text-(--text-ink) hover:bg-(--bg-cream) transition-colors cursor-pointer"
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
                                                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold text-emerald-900 dark:text-emerald-300 hover:bg-(--pastel-mint)/30 transition-colors cursor-pointer"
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
                                                    setIsLogoutConfirmOpen(
                                                        true,
                                                    );
                                                }}
                                                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold text-rose-800 dark:text-rose-300 hover:bg-(--pastel-coral-light) dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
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

                    {/* Desktop (md+): Spend month picker docks beside the perspective pill */}
                    <AnimatePresence>
                        {showSpendDock && spendDock.onChangeMonth && (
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

                {/* Right: Badges, Quick Add & Desktop Settings */}
                <div className="flex items-center gap-2 sm:gap-3">
                    {/* Quick Add Button (Desktop trigger) */}
                    {onOpenQuickAdd && (
                        <m.div layout={glide} className="hidden md:block">
                            <Button
                                variant="primary"
                                size="sm"
                                onClick={onOpenQuickAdd}
                                aria-label="Add Spend"
                                className="hidden md:inline-flex"
                                leftIcon={
                                    <Plus
                                        className="h-4 w-4"
                                        strokeWidth={2.5}
                                    />
                                }
                            >
                                Add Spend
                            </Button>
                        </m.div>
                    )}

                    {/* Connection Status Badge (Only shown in Demo Mode) */}
                    {isMockMode && (
                        <m.div
                            layout={glide}
                            title="Demo Mode"
                            className="flex items-center gap-1.5 rounded-xl border-2 border-(--border-ink) bg-(--pastel-butter) px-2.5 py-1 text-xs font-bold text-(--text-on-pastel) shadow-cute-sm"
                        >
                            <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse border border-(--border-ink)" />
                            <span className="hidden xs:inline">Demo Mode</span>
                            <span className="xs:hidden">Demo</span>
                        </m.div>
                    )}

                    {/* Bubby AI Assistant trigger */}
                    {onOpenBubbyChat && (
                        <m.button
                            layout={glide}
                            type="button"
                            onClick={onOpenBubbyChat}
                            aria-label="Open Bubby AI"
                            title="Bubby AI"
                            data-testid="open-bubby-chat-btn"
                            className="relative flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl after:absolute after:-inset-1.5 sm:after:-inset-1 after:content-[''] border-2 border-(--border-ink) bg-(--pastel-lilac-light) text-(--text-ink) shadow-cute-sm hover:bg-(--pastel-lilac) hover:text-(--text-on-pastel) cursor-pointer active:translate-x-0.5 active:translate-y-0.5 transition-press"
                        >
                            <Sparkles
                                className="h-4.5 w-4.5"
                                strokeWidth={2.5}
                            />
                        </m.button>
                    )}

                    {/* Live household Bubby (tap to open the sheet) */}
                    {/* Home: the slot opens only while Bubby is docked, so the
                        other buttons glide left to make room */}
                    {(!band || docked) && (
                        <m.div
                            data-testid="header-bubby-slot"
                            layoutId={
                                reduceMotion ? undefined : HOME_BUBBY_LAYOUT_ID
                            }
                            transition={DOCK_TRANSITION}
                            className="relative z-0 h-9 w-9 shrink-0 sm:h-10 sm:w-10"
                        >
                            <BubbyAvatarButton />
                        </m.div>
                    )}

                    {/* Notification Center Popover */}
                    <div className="relative z-10">
                        <NotificationCenterPopover
                            onNavigateTab={onNavigateTab}
                        />
                    </div>
                </div>
            </div>

            {/* Mobile (< md): solid shelf joined to the header (one surface, one bottom line), slid down from under it */}
            <div className="pointer-events-none absolute inset-x-0 top-full z-30 overflow-hidden md:hidden">
                <AnimatePresence>
                    {showSpendDock && spendDock.onChangeMonth && (
                        <m.div
                            key="mobile-spend-month-dock"
                            data-testid="mobile-month-dock"
                            initial={
                                reduceMotion
                                    ? { opacity: 0 }
                                    : { y: "-100%", opacity: 0 }
                            }
                            animate={{
                                y: 0,
                                opacity: 1,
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
                                          y: "-100%",
                                          opacity: 0,
                                          transition: {
                                              duration: DURATION.fast,
                                              ease: EASE_IN_FAST,
                                          },
                                      }
                            }
                            className="pointer-events-auto border-b-2 border-(--border-ink) bg-(--bg-card) px-3 py-0.5"
                        >
                            <MonthPicker
                                compact
                                absorbed
                                shortLabel={false}
                                selectedMonth={spendDock.selectedMonth}
                                onChangeMonth={spendDock.onChangeMonth}
                                className="w-full"
                            />
                        </m.div>
                    )}
                </AnimatePresence>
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
