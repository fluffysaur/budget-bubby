/**
 * Phone landing menu for Spend, Accounts or Plan: one card with a row per
 * page (icon, name, one figure). Desktop keeps the tabs instead.
 */

import { ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import {
    useAccountsFigures,
    usePlanFigures,
    useSpendFigures,
    type SectionFigure,
} from "../../hooks/useSectionFigures";
import { feedback } from "../../lib/delight/feedback";
import {
    SECTIONS,
    sectionPagePath,
    type SectionId,
} from "../../lib/sectionNav";
import { SortAlertCard } from "../inbox/SortAlertCard";
import { Card } from "../ui/Card";
import { CurrencyText } from "../ui/CurrencyText";
import { PageHeader } from "../ui/PageHeader";
import { Skeleton } from "../ui/Skeleton";

/** Same accents as the bottom bar. */
const TILE_BG: Record<SectionId, string> = {
    spend: "bg-(--pastel-butter)",
    accounts: "bg-(--pastel-pink)",
    plan: "bg-(--pastel-mint)",
};

function RowFigure({ figure }: { figure: SectionFigure }) {
    if (figure.status === "none") return null;
    if (figure.status === "loading") {
        return <Skeleton className="h-4 w-16 shrink-0" />;
    }
    return (
        <span className="shrink-0 text-sm font-bold tabular-nums text-(--text-ink)">
            {"amount" in figure ? (
                <CurrencyText
                    amount={figure.amount}
                    tone={figure.amount < 0 ? "negative" : "inherit"}
                />
            ) : (
                figure.text
            )}
            {figure.label && <span className="sr-only"> {figure.label}</span>}
        </span>
    );
}

interface MenuListProps {
    section: SectionId;
    figures: Record<string, SectionFigure>;
}

function MenuList({ section, figures }: MenuListProps) {
    const { title, pages } = SECTIONS[section];
    return (
        <Card padding="none" className="px-3.5">
            <nav aria-label={`${title} pages`}>
                <ul className="divide-y divide-(--border-subtle)">
                    {pages.map(({ id, label, icon: Icon }) => (
                        <li key={id}>
                            <Link
                                to={sectionPagePath(section, id)}
                                replace
                                onClick={() => feedback.routine("tab")}
                                className="flex min-h-16 items-center gap-3 transition-press active:translate-x-0.5 active:translate-y-0.5"
                            >
                                <span
                                    aria-hidden="true"
                                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-(--border-ink) text-(--text-on-pastel) ${TILE_BG[section]}`}
                                >
                                    <Icon className="h-5 w-5" strokeWidth={2.5} />
                                </span>
                                <span className="min-w-0 flex-1 truncate font-display text-base font-extrabold text-(--text-ink)">
                                    {label}
                                </span>
                                <RowFigure figure={figures[id]} />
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

function SpendMenu() {
    return <MenuList section="spend" figures={useSpendFigures()} />;
}

function AccountsMenu() {
    return <MenuList section="accounts" figures={useAccountsFigures()} />;
}

function PlanMenu() {
    return <MenuList section="plan" figures={usePlanFigures()} />;
}

const MENUS = { spend: SpendMenu, accounts: AccountsMenu, plan: PlanMenu };

export function SectionMenu({ section }: { section: SectionId }) {
    const Menu = MENUS[section];
    return (
        <div data-testid="section-menu" className="space-y-5">
            <div>
                <PageHeader title={SECTIONS[section].title} />
                {section === "spend" && <SortAlertCard />}
            </div>
            <Menu />
        </div>
    );
}

export default SectionMenu;
