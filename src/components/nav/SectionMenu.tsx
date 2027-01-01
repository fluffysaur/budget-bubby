/**
 * Phone landing menu for Spend, Accounts or Plan: one card with a row per
 * page (icon, name, one figure, and a status pill only when something needs
 * the user). Spend and Plan lead with one figure for the whole section.
 * Desktop keeps the tabs instead.
 */

import { ChevronRight, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import {
    useAccountsFigures,
    usePlanFigures,
    useSpendFigures,
    type SectionFigure,
    type SectionPill,
    type SectionPills,
    type SpendLeft,
} from "../../hooks/useSectionFigures";
import { useToday } from "../../hooks/useCurrentMonth";
import {
    useGoalsFunded,
    type GoalsFundedState,
} from "../../hooks/useGoalsFunded";
import { useRoadmap } from "../../hooks/useRoadmap";
import { ceilToDollar, formatSGDEstimate } from "../../lib/currency";
import { feedback } from "../../lib/delight/feedback";
import { MONEY_BASE_CLASSES } from "../../lib/moneyStyles";
import { SECTIONS } from "../../lib/sectionNav";
import { sectionPagePath, type SectionId } from "../../lib/sectionPaths";
import { getMonthPace } from "../../lib/spendPace";
import { Badge } from "../ui/Badge";
import { Card } from "../ui/Card";
import { CurrencyText } from "../ui/CurrencyText";
import { MeterBar } from "../ui/MeterBar";
import { PageHeader } from "../ui/PageHeader";
import { Skeleton } from "../ui/Skeleton";
import { SpentOfBudget } from "../ui/SpentOfBudget";
import { StickerIcon } from "../ui/stickers/StickerIcon";

/** Same tints as the bottom dock. */
function RowFigure({ figure }: { figure: SectionFigure }) {
    if (figure.status === "none") return null;
    if (figure.status === "loading") {
        return <Skeleton className="h-4 w-16 shrink-0" />;
    }
    return (
        <span
            data-testid="row-figure"
            className="shrink-0 text-sm font-bold tabular-nums text-(--text-ink)"
        >
            {"amount" in figure ? (
                figure.isEstimate ? (
                    <CurrencyText
                        formatted={formatSGDEstimate(figure.amount)}
                    />
                ) : (
                    <CurrencyText
                        amount={figure.amount}
                        tone={figure.amount < 0 ? "negative" : "inherit"}
                    />
                )
            ) : (
                <span className={MONEY_BASE_CLASSES}>{figure.text}</span>
            )}
            <span className="sr-only"> {figure.label}</span>
        </span>
    );
}

function RowPill({ pill }: { pill: SectionPill }) {
    return (
        <Badge
            variant={pill.variant}
            size="sm"
            icon={null}
            className="max-w-full whitespace-nowrap"
        >
            {"text" in pill ? (
                pill.text
            ) : (
                <>
                    Short{" "}
                    <CurrencyText
                        formatted={formatSGDEstimate(
                            ceilToDollar(pill.shortfall),
                        )}
                    />
                    /mo
                </>
            )}
        </Badge>
    );
}

interface RowContentProps {
    label: string;
    icon: LucideIcon;
    figure: SectionFigure;
    pill?: SectionPill;
}

function RowContent({ label, icon, figure, pill }: RowContentProps) {
    return (
        <>
            <span
                aria-hidden="true"
                className="flex w-10 shrink-0 items-center justify-center"
            >
                <StickerIcon icon={icon} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
                <span className="w-full truncate font-display text-base font-semibold">
                    {label}
                </span>
                {pill && <RowPill pill={pill} />}
            </span>
            <RowFigure figure={figure} />
        </>
    );
}

interface MenuListProps {
    section: SectionId;
    figures: Record<string, SectionFigure>;
    pills: SectionPills<string>;
}

function MenuList({ section, figures, pills }: MenuListProps) {
    const { title, pages } = SECTIONS[section];
    return (
        <Card padding="none" className="px-3.5">
            <nav aria-label={`${title} pages`}>
                <ul className="divide-y divide-(--border-subtle)">
                    {pages.map(({ id, label, icon }) => (
                        <li key={id}>
                            <Link
                                to={sectionPagePath(section, id)}
                                replace
                                onClick={() => feedback.routine("open")}
                                className="flex min-h-16 items-center gap-3 text-(--text-ink) transition-press active:scale-[0.99]"
                            >
                                <RowContent
                                    label={label}
                                    icon={icon}
                                    figure={figures[id]}
                                    pill={pills[id]}
                                />
                                <ChevronRight
                                    aria-hidden="true"
                                    className="h-4 w-4 shrink-0 text-(--text-muted)"
                                    strokeWidth={2.5}
                                />
                            </Link>
                        </li>
                    ))}
                </ul>
            </nav>
        </Card>
    );
}

/** What's left this month, with a tick for how far into the month it is. */
function SpendLeftCard({ left }: { left: SpendLeft }) {
    const today = useToday();
    if (left.status === "none") return null;
    if (left.status === "loading") {
        return (
            <Card aria-hidden="true">
                <Skeleton className="h-7 w-36" />
                <Skeleton className="mt-3 h-1.5 w-full rounded-full" />
            </Card>
        );
    }
    const pace = getMonthPace(left.month, today);
    return (
        <Card data-testid="spend-left">
            <p className="flex flex-wrap items-baseline gap-x-2 text-(--text-ink)">
                <CurrencyText
                    amount={Math.abs(left.left)}
                    className="text-2xl font-bold"
                />
                <span className="text-sm font-medium text-(--text-muted)">
                    {left.left < 0 ? "over" : "left to spend"}
                </span>
            </p>
            {left.allocated > 0 && (
                <>
                    <MeterBar
                        value={left.spent}
                        max={left.allocated}
                        marker={
                            pace ? pace.elapsed * left.allocated : undefined
                        }
                        size="sm"
                        className="mt-3"
                        aria-label="Spend budget progress"
                    />
                    <SpentOfBudget
                        spent={left.spent}
                        budget={left.allocated}
                        className="mt-1.5"
                    />
                </>
            )}
        </Card>
    );
}

function SpendMenu() {
    const { left, figures, pills } = useSpendFigures();
    return (
        <>
            <SpendLeftCard left={left} />
            <MenuList section="spend" figures={figures} pills={pills} />
        </>
    );
}

/** How much of the active goals is funded, over one bar. */
function GoalsFundedCard({ funded }: { funded: GoalsFundedState }) {
    if (funded.status === "none") return null;
    if (funded.status === "loading") {
        return (
            <Card aria-hidden="true">
                <Skeleton className="h-7 w-36" />
                <Skeleton className="mt-3 h-1.5 w-full rounded-full" />
            </Card>
        );
    }
    // Rounded down, so it only reads 100% once every goal is covered
    const pct = Math.floor((funded.saved / funded.target) * 100);
    return (
        <Card data-testid="goals-funded">
            <p className="flex flex-wrap items-baseline gap-x-2 text-(--text-ink)">
                <span className={`text-2xl font-bold ${MONEY_BASE_CLASSES}`}>
                    {pct}%
                </span>
                <span className="text-sm font-medium text-(--text-muted)">
                    of goals funded
                </span>
            </p>
            <MeterBar
                value={funded.saved}
                max={funded.target}
                tone="ok"
                size="sm"
                className="mt-3"
                aria-label="Goals funded"
            />
        </Card>
    );
}

function AccountsMenu() {
    return <MenuList section="accounts" {...useAccountsFigures()} />;
}

function PlanMenu() {
    const roadmap = useRoadmap();
    const funded = useGoalsFunded(roadmap);
    return (
        <>
            <GoalsFundedCard funded={funded} />
            <MenuList section="plan" {...usePlanFigures(roadmap, funded)} />
        </>
    );
}

const MENUS = { spend: SpendMenu, accounts: AccountsMenu, plan: PlanMenu };

export function SectionMenu({ section }: { section: SectionId }) {
    const Menu = MENUS[section];
    return (
        <div data-testid="section-menu" className="space-y-5">
            <PageHeader title={SECTIONS[section].title} />
            <Menu />
        </div>
    );
}

export default SectionMenu;
