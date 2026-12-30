/**
 * HomeAlertsCarousel: one swipeable strip of compact alerts at the top of
 * Home (category caps, card bills, piggy news, unbanked surplus, recap). Native CSS
 * scroll-snap, no auto-advance. Desktop shows two slides inside the Home
 * column (controls hide when both fit); tablet and mobile show one with a
 * peek of the next. Each slide has one line, one figure, one action and a
 * dismiss that lasts until the slide's content changes.
 *
 * Nothing renders until every source is ready (`ready`, plus the recap
 * spend while a recap is due), so slides never pop in or reorder under the
 * user. Category and bill slide ids carry the perspective, so a dismissal
 * made in one view neither hides nor revives a slide in another.
 *
 * The strip goes back to the first slide when the app returns to the
 * foreground, when a sheet opened from it (or Sort) closes, and when a new
 * alert arrives. A swipe in progress finishes first.
 *
 * Recap action: opens the full recap in a sheet, so Home never navigates away
 * just to read it. The "home:open-recap" app event (Bubby's recap quest)
 * opens the same sheet, even when the recap slide was dismissed.
 */

import {
    lazy,
    Suspense,
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import {
    AlertTriangle,
    ChevronLeft,
    ChevronRight,
    CreditCard,
    PiggyBank as PiggyBankIcon,
    Sparkles,
    X,
    type LucideIcon,
} from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import {
    collapse,
    DURATION,
    EASE_IN_FAST,
    prefersReducedMotion,
} from "../../lib/motion";
import { useExpensesQuery } from "../../hooks/finance/expenses";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { useScrollReset } from "../../hooks/useScrollReset";
import {
    clearHomeRecapRequest,
    hasPendingHomeRecap,
    onAppEvent,
} from "../../lib/appEvents";
import {
    recapMonths,
    spendBetween,
    type RecapWeek,
} from "../../lib/bubby/recap";
import { getUnpaidCardCycles } from "../../lib/creditCardCycles";
import { formatISODate, getSingaporeDate } from "../../lib/dateUtils";
import {
    addDismissal,
    buildHomeAlerts,
    filterDismissed,
    hasNewAlert,
    pruneDismissed,
    readDismissedAlerts,
    writeDismissedAlerts,
    type DismissedAlerts,
    type HomeAlert,
} from "../../lib/homeAlerts";
import { Card, type CardVariant } from "../ui/Card";
import { Button } from "../ui/Button";
import { CurrencyText } from "../ui/CurrencyText";
import { TruncatedText } from "../ui/TruncatedText";
import { AnimatedModal, ModalBody, ModalHeader } from "../ui/AnimatedModal";
import { MarkCardPaidModal } from "../accounts/MarkCardPaidModal";
import { BankSurplusModal } from "../budget/BankSurplusModal";
import type {
    CreditCard as CreditCardType,
    CreditCardStatement,
    Expense,
    MonthlyBudgetCategoryDetail,
    PiggyBank,
    PiggyCoin,
} from "../../types/finance";

// The recap card is only needed when its sheet opens
const WeeklyRecapCard = lazy(() => import("./WeeklyRecapCard"));

const NO_EXPENSES: Expense[] = [];

// The tile carries the kind, so its label is only for screen readers
const KIND_STYLE: Record<
    HomeAlert["kind"],
    { icon: LucideIcon; variant: CardVariant; tile: string; label: string }
> = {
    "cap-over": {
        icon: AlertTriangle,
        variant: "coral",
        tile: "bg-(--accent-coral)",
        label: "Over cap",
    },
    "cap-near": {
        icon: AlertTriangle,
        variant: "butter",
        tile: "bg-(--accent-butter)",
        label: "Near cap",
    },
    bill: {
        icon: CreditCard,
        variant: "lilac",
        tile: "bg-(--accent-lilac)",
        label: "Card bill",
    },
    "piggy-full": {
        icon: PiggyBankIcon,
        variant: "blush",
        tile: "bg-(--pastel-pink)",
        label: "Piggy full",
    },
    "piggy-smashed": {
        icon: PiggyBankIcon,
        variant: "blush",
        tile: "bg-(--pastel-pink)",
        label: "Piggy smashed",
    },
    surplus: {
        icon: PiggyBankIcon,
        variant: "lilac",
        tile: "bg-(--accent-lilac)",
        label: "Surplus",
    },
    recap: {
        icon: Sparkles,
        variant: "mint",
        tile: "bg-(--accent-mint)",
        label: "Weekly recap",
    },
};

export interface HomeAlertsCarouselProps {
    categories: MonthlyBudgetCategoryDetail[];
    cards: CreditCardType[];
    /** Statements already filtered for the current perspective. */
    statements: CreditCardStatement[];
    /** Restrict to one member's cards (personal view). */
    memberId?: string;
    /** Budget month, 'YYYY-MM'. */
    month: string;
    /** Perspective the data is for ("household" or a member id); scopes dismissals. */
    perspectiveKey: string;
    /**
     * Every data source (budget, cards and statements,
     * notification prefs) has settled. Nothing renders or is pruned before.
     */
    ready: boolean;
    /** Budget-warning threshold from the member's notification prefs. */
    warningPct?: number;
    /** Weekly recap due today (Mon-Wed), if any. */
    recapWeek: RecapWeek | null;
    weeklyBudget?: number | null;
    onNavigateCategory?: (categoryId: string) => void;
    onOpenPiggy?: () => void;
    onSeeSpend?: () => void;
    /** Called after a card payment is saved, to refresh queries. */
    onPaid: () => void;
    piggies?: readonly PiggyBank[];
    piggyCoins?: readonly PiggyCoin[];
    currentMemberId?: string | null;
    /** Last month's unbanked surplus, once loaded. */
    surplus?: { month: string; amount: number } | null;
    /** Called once a month's surplus is banked. */
    onSurplusBanked?: (month: string) => void;
    className?: string;
    /** Overrides "today" ('YYYY-MM-DD', Singapore time). */
    today?: string;
}

/** Last week's household spend, only fetched while a recap is due. */
function useRecapSpent(week: RecapWeek | null): {
    spent: number | null;
    settled: boolean;
} {
    const [monthA, monthB] = week ? recapMonths(week) : ["", ""];
    const enabled = week !== null;
    const a = useExpensesQuery({ month: monthA }, { enabled });
    const b = useExpensesQuery(
        { month: monthB },
        { enabled: enabled && monthB !== monthA },
    );
    return useMemo(() => {
        if (!week) return { spent: null, settled: true };
        const failed = a.isError || (monthB !== monthA && b.isError);
        if (failed || !a.data) {
            return { spent: null, settled: failed };
        }
        if (monthB !== monthA && !b.data) {
            return { spent: null, settled: false };
        }
        const all =
            monthA === monthB
                ? a.data
                : [...a.data, ...(b.data ?? NO_EXPENSES)];
        return {
            spent: spendBetween(all, week.start, week.end),
            settled: true,
        };
    }, [week, a.data, a.isError, b.data, b.isError, monthA, monthB]);
}

function AlertSlide({
    alert,
    index,
    total,
    onAction,
    onDismiss,
}: {
    alert: HomeAlert;
    index: number;
    total: number;
    onAction: (alert: HomeAlert) => void;
    onDismiss: (alert: HomeAlert) => void;
}) {
    const { icon: Icon, variant, tile, label } = KIND_STYLE[alert.kind];
    const widthClass =
        total > 1
            ? "w-[calc(100%-2.5rem)] sm:w-[calc(100%-4rem)] lg:w-[calc((100%-0.75rem)/2)]"
            : "w-full";
    return (
        <m.div
            role="group"
            aria-roledescription="slide"
            aria-label={`${index + 1} of ${total}`}
            data-testid={`home-alert-${alert.id}`}
            className={`flex ${widthClass} shrink-0 snap-start pb-1`}
            exit={{
                opacity: 0,
                transition: { duration: DURATION.fast, ease: EASE_IN_FAST },
            }}
        >
            <Card
                variant={variant}
                elevation="sm"
                padding="none"
                className="relative flex h-full w-full flex-col gap-3 p-4"
            >
                <Button
                    type="button"
                    variant="ghost"
                    size="icon-md"
                    aria-label="Dismiss"
                    data-dismiss={alert.id}
                    className="absolute top-1 right-1"
                    onClick={() => onDismiss(alert)}
                >
                    <X className="h-4 w-4" strokeWidth={2.5} />
                </Button>
                <div className="flex min-w-0 items-center gap-3 pr-10">
                    <div
                        role="img"
                        aria-label={label}
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-(--text-on-pastel) ${tile}`}
                    >
                        <Icon
                            className="h-5 w-5"
                            strokeWidth={2.5}
                            aria-hidden="true"
                        />
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col items-start">
                        <TruncatedText
                            as="p"
                            text={alert.title}
                            className="font-display text-base font-extrabold text-(--text-ink)"
                        />
                        <TruncatedText
                            as="p"
                            text={alert.meta}
                            className="text-xs font-semibold text-(--text-muted)"
                        />
                    </div>
                </div>
                <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div className="flex min-w-0 flex-wrap items-baseline gap-1.5 text-(--text-ink)">
                        {alert.figure.amount !== null ? (
                            <CurrencyText
                                amount={alert.figure.amount}
                                size="lg"
                            />
                        ) : (
                            <span className="text-lg font-black font-display">
                                Pending
                            </span>
                        )}
                        <span className="shrink-0 text-xs font-bold uppercase tracking-wider text-(--text-muted)">
                            {alert.caption}
                        </span>
                    </div>
                    <Button
                        type="button"
                        variant="primary"
                        size="md"
                        className="min-h-11 w-full shrink-0 sm:w-auto sm:min-w-36"
                        onClick={() => onAction(alert)}
                    >
                        {alert.cta}
                    </Button>
                </div>
            </Card>
        </m.div>
    );
}

export function HomeAlertsCarousel({
    categories,
    cards,
    statements,
    memberId,
    month,
    perspectiveKey,
    ready,
    warningPct,
    recapWeek,
    weeklyBudget,
    onNavigateCategory,
    onOpenPiggy,
    onSeeSpend,
    onPaid,
    piggies,
    piggyCoins,
    currentMemberId,
    surplus,
    onSurplusBanked,
    className = "",
    today,
}: HomeAlertsCarouselProps) {
    const recap = useRecapSpent(recapWeek);
    const recapSpent = recap.spent;

    const [dismissed, setDismissed] = useState<DismissedAlerts>(() =>
        readDismissedAlerts(),
    );
    const [active, setActive] = useState(0);
    const [payingCycle, setPayingCycle] = useState<
        ReturnType<typeof getUnpaidCardCycles>[number] | null
    >(null);
    // Kept after closing so the sheet can animate out with its figures
    const [banking, setBanking] = useState({ month: "", amount: 0 });
    const [bankOpen, setBankOpen] = useState(false);
    // A recap quest tapped elsewhere may have navigated here to open it
    const [recapOpen, setRecapOpen] = useState(
        () => recapWeek !== null && hasPendingHomeRecap(),
    );
    const scrollerRef = useRef<HTMLDivElement>(null);
    const regionRef = useRef<HTMLElement>(null);
    // Where focus goes once a dismissed slide has left: a slide id or "region"
    const focusTargetRef = useRef<string | null>(null);

    const show = ready && recap.settled;

    const cycles = useMemo(
        () =>
            getUnpaidCardCycles(
                cards,
                statements,
                today ?? formatISODate(getSingaporeDate()),
                memberId,
            ),
        [cards, statements, today, memberId],
    );

    const alerts = useMemo(
        () =>
            buildHomeAlerts({
                categories,
                warningPct,
                month,
                scope: perspectiveKey,
                cycles,
                recap:
                    recapWeek && recapSpent !== null
                        ? {
                              week: recapWeek,
                              spent: recapSpent,
                              weeklyBudget,
                          }
                        : null,
                piggies,
                piggyCoins,
                currentMemberId,
                today: today ?? formatISODate(getSingaporeDate()),
                surplus,
            }),
        [
            categories,
            warningPct,
            month,
            perspectiveKey,
            cycles,
            recapWeek,
            recapSpent,
            weeklyBudget,
            piggies,
            piggyCoins,
            currentMemberId,
            today,
            surplus,
        ],
    );

    const visible = useMemo(
        () => (show ? filterDismissed(alerts, dismissed) : []),
        [show, alerts, dismissed],
    );

    // Housekeeping once every source is in: cap the stored dismissals
    useEffect(() => {
        if (!show) return;
        const next = pruneDismissed(dismissed);
        if (next !== dismissed) {
            setDismissed(next);
            writeDismissedAlerts(next);
        }
    }, [show, dismissed]);

    // The recap quest asks Home to open the sheet
    useEffect(() => {
        clearHomeRecapRequest();
        if (!recapWeek) return;
        return onAppEvent("home:open-recap", () => {
            clearHomeRecapRequest();
            setRecapOpen(true);
        });
    }, [recapWeek]);

    // Two slides sit side by side on desktop, so the last start is one earlier
    const perView = useMediaQuery("(min-width: 1024px)") ? 2 : 1;
    const fits = visible.length <= perView && perView > 1;
    // Keep the active index inside the slides that remain
    const maxIndex = Math.max(0, visible.length - perView);
    if (active > maxIndex) setActive(maxIndex);
    const index = Math.min(active, maxIndex);

    // After a dismissal, move focus to the next slide's dismiss button, or to
    // the carousel region when none remain
    useEffect(() => {
        const target = focusTargetRef.current;
        if (!target) return;
        focusTargetRef.current = null;
        if (target !== "region") {
            const button = Array.from(
                scrollerRef.current?.querySelectorAll<HTMLElement>(
                    "[data-dismiss]",
                ) ?? [],
            ).find((el) => el.dataset.dismiss === target);
            if (button) {
                button.focus();
                return;
            }
        }
        regionRef.current?.focus();
    }, [visible]);

    const handleScroll = useCallback(() => {
        const el = scrollerRef.current;
        if (!el || el.clientWidth === 0) return;
        const slides = Array.from(
            el.querySelectorAll<HTMLElement>('[role="group"]'),
        );
        if (slides.length === 0) return;
        if (
            el.scrollWidth > el.clientWidth &&
            el.scrollLeft + el.clientWidth >= el.scrollWidth - 2
        ) {
            const last = Math.max(0, slides.length - perView);
            setActive((prev) => (prev === last ? prev : last));
            return;
        }
        const baseOffset = slides[0].offsetLeft;
        let closest = 0;
        let minDiff = Infinity;
        for (let i = 0; i < slides.length; i++) {
            const diff = Math.abs(
                slides[i].offsetLeft - baseOffset - el.scrollLeft,
            );
            if (diff < minDiff) {
                minDiff = diff;
                closest = i;
            }
        }
        setActive((prev) => (prev === closest ? prev : closest));
    }, [perView]);

    const goTo = useCallback((i: number, instant = false) => {
        const el = scrollerRef.current;
        setActive(Math.max(0, i));
        if (!el) return;
        const slides = Array.from(
            el.querySelectorAll<HTMLElement>('[role="group"]'),
        );
        const target = slides[i];
        if (!target || slides.length === 0) return;
        const rawLeft = target.offsetLeft - slides[0].offsetLeft;
        const maxLeft = Math.max(0, el.scrollWidth - el.clientWidth);
        const left = Math.min(Math.max(0, rawLeft), maxLeft);
        if (typeof el.scrollTo === "function") {
            el.scrollTo({
                left,
                behavior:
                    instant || prefersReducedMotion() ? "instant" : "smooth",
            });
        } else {
            el.scrollLeft = left;
        }
    }, []);

    const goToFirst = useCallback(
        (instant: boolean) => goTo(0, instant),
        [goTo],
    );
    const {
        requestReset,
        resetNow,
        noteScroll,
        handlers: swipeHandlers,
    } = useScrollReset(goToFirst);

    const onStripScroll = useCallback(() => {
        noteScroll();
        handleScroll();
    }, [noteScroll, handleScroll]);

    // Back to the first slide on return to the app and once Sort closes
    useEffect(() => {
        const onVisible = () => {
            if (document.visibilityState === "visible") resetNow();
        };
        document.addEventListener("visibilitychange", onVisible);
        const offInbox = onAppEvent("inbox:closed", requestReset);
        return () => {
            document.removeEventListener("visibilitychange", onVisible);
            offInbox();
        };
    }, [resetNow, requestReset]);

    // ...and when something new arrives
    const prevVisibleRef = useRef<HomeAlert[]>([]);
    useEffect(() => {
        const isNew = hasNewAlert(prevVisibleRef.current, visible);
        prevVisibleRef.current = visible;
        if (isNew) requestReset();
    }, [visible, requestReset]);

    const closePayment = useCallback(() => {
        setPayingCycle(null);
        requestReset();
    }, [requestReset]);

    const closeRecap = useCallback(() => {
        setRecapOpen(false);
        requestReset();
    }, [requestReset]);

    const commitDismissal = useCallback((alert: HomeAlert) => {
        setDismissed((prev) => {
            const next = addDismissal(prev, alert);
            writeDismissedAlerts(next);
            return next;
        });
    }, []);

    const dismiss = useCallback(
        (alert: HomeAlert) => {
            const at = visible.findIndex((a) => a.id === alert.id);
            const next = visible[at + 1] ?? visible[at - 1];
            focusTargetRef.current = next ? next.id : "region";
            commitDismissal(alert);
        },
        [visible, commitDismissal],
    );

    const handleAction = useCallback(
        (alert: HomeAlert) => {
            switch (alert.kind) {
                case "cap-over":
                case "cap-near":
                    if (alert.categoryId)
                        onNavigateCategory?.(alert.categoryId);
                    break;
                case "bill":
                    if (alert.cycle) setPayingCycle(alert.cycle);
                    break;
                case "surplus":
                    if (alert.month && alert.figure.amount !== null) {
                        setBanking({
                            month: alert.month,
                            amount: alert.figure.amount,
                        });
                        setBankOpen(true);
                    }
                    break;
                case "recap":
                    setRecapOpen(true);
                    break;
                case "piggy-full":
                case "piggy-smashed":
                    onOpenPiggy?.();
                    break;
            }
        },
        [onNavigateCategory, onOpenPiggy],
    );

    const handleRecapDone = useCallback(() => {
        closeRecap();
        const slide = alerts.find((a) => a.kind === "recap");
        if (slide) commitDismissal(slide);
    }, [alerts, closeRecap, commitDismissal]);

    const handleRecapSeeSpend = useCallback(() => {
        onSeeSpend?.();
    }, [onSeeSpend]);

    return (
        <>
            <AnimatePresence initial={false}>
                {visible.length > 0 && (
                    <m.section
                        key="home-alerts"
                        ref={regionRef}
                        tabIndex={-1}
                        role="region"
                        aria-roledescription="carousel"
                        aria-label="Alerts"
                        className={`outline-none ${className}`}
                        {...collapse}
                    >
                        <div className="mx-auto mb-1 flex min-h-11 w-full max-w-5xl items-center justify-between pl-1">
                            <h2 className="font-display text-base font-extrabold text-(--text-ink)">
                                Alerts
                                {visible.length > 1 && !fits && (
                                    <span
                                        data-testid="home-alerts-count"
                                        className="ml-1.5 font-num text-xs font-bold text-(--text-muted)"
                                    >
                                        {perView > 1
                                            ? `${index + 1}-${Math.min(index + perView, visible.length)}`
                                            : index + 1}
                                        /{visible.length}
                                    </span>
                                )}
                            </h2>
                            {visible.length > 1 && !fits && (
                                <div className="flex items-center">
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon-md"
                                        aria-label="Previous alert"
                                        disabled={index === 0}
                                        onClick={() => goTo(index - 1)}
                                    >
                                        <ChevronLeft
                                            className="h-5 w-5"
                                            strokeWidth={2.5}
                                        />
                                    </Button>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon-md"
                                        aria-label="Next alert"
                                        disabled={index >= maxIndex}
                                        onClick={() => goTo(index + 1)}
                                    >
                                        <ChevronRight
                                            className="h-5 w-5"
                                            strokeWidth={2.5}
                                        />
                                    </Button>
                                </div>
                            )}
                        </div>
                        <div
                            ref={scrollerRef}
                            onScroll={onStripScroll}
                            {...swipeHandlers}
                            className="-mx-4 sm:-mx-6 flex items-stretch gap-3 overflow-x-auto overscroll-x-contain snap-x snap-mandatory no-scrollbar px-4 sm:px-6 lg:mx-auto lg:max-w-5xl lg:px-0 scroll-pl-4 sm:scroll-pl-6 lg:scroll-pl-0 pb-1"
                        >
                            <AnimatePresence initial={false}>
                                {visible.map((alert, i) => (
                                    <AlertSlide
                                        key={alert.id}
                                        alert={alert}
                                        index={i}
                                        total={visible.length}
                                        onAction={handleAction}
                                        onDismiss={dismiss}
                                    />
                                ))}
                            </AnimatePresence>
                        </div>
                    </m.section>
                )}
            </AnimatePresence>

            <MarkCardPaidModal
                cycle={payingCycle}
                onClose={closePayment}
                onPaid={onPaid}
            />

            <BankSurplusModal
                isOpen={bankOpen}
                onClose={() => {
                    setBankOpen(false);
                    requestReset();
                }}
                surplusAmount={banking.amount}
                month={banking.month}
                onConfirm={() => onSurplusBanked?.(banking.month)}
            />

            {recapWeek && (
                <AnimatedModal
                    isOpen={recapOpen}
                    onClose={closeRecap}
                    maxWidth="max-w-md"
                    ariaLabel="Weekly recap"
                >
                    <ModalHeader title="Last Week" onClose={closeRecap} />
                    <ModalBody>
                        <Suspense fallback={null}>
                            <WeeklyRecapCard
                                week={recapWeek}
                                weeklyBudget={weeklyBudget}
                                onSeeSpend={handleRecapSeeSpend}
                                onAcknowledged={handleRecapDone}
                                bare
                            />
                        </Suspense>
                    </ModalBody>
                </AnimatedModal>
            )}
        </>
    );
}

export default HomeAlertsCarousel;
