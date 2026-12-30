/**
 * RoadmapSummary: the Roadmap's verdict on the page. Its row opens the full
 * Roadmap in a sheet, and the row beside it opens the projection.
 */

import { useState } from "react";
import {
    ChartLine,
    ChevronRight,
    TrendingUp,
    TriangleAlert,
} from "lucide-react";
import { ceilToDollar, formatSGDEstimate } from "../../lib/currency";
import { Badge } from "../ui/Badge";
import { Card } from "../ui/Card";
import { CurrencyText } from "../ui/CurrencyText";
import { DetailSheet } from "../ui/DetailSheet";
import { RoadmapCard, type RoadmapCardProps } from "./RoadmapCard";
import { ProjectionCard } from "./ProjectionCard";

export type RoadmapSummaryProps = Omit<RoadmapCardProps, "className">;

type SheetId = "roadmap" | "projection";

const ROW_CLASS =
    "flex min-h-16 w-full cursor-pointer items-center gap-3 py-2.5 text-left transition-press active:scale-[0.99]";
const TILE_CLASS =
    "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl";

export function RoadmapSummary(props: RoadmapSummaryProps) {
    const [openSheet, setOpenSheet] = useState<SheetId | null>(null);
    const { result } = props.roadmap;

    // No active goals: the goal list's empty state covers it
    if (result.verdict === "none") return null;

    const isShort = result.verdict === "short";
    const hasOverdue = result.goals.some((g) => g.status === "overdue");
    const close = () => setOpenSheet(null);
    const chevron = (
        <ChevronRight
            aria-hidden="true"
            className="h-4 w-4 shrink-0 text-(--text-muted)"
            strokeWidth={2.5}
        />
    );

    return (
        <>
            <Card padding="none" className="px-3.5">
                <ul className="divide-y divide-(--border-subtle)">
                    <li>
                        <button
                            type="button"
                            aria-haspopup="dialog"
                            data-testid="roadmap-summary"
                            onClick={() => setOpenSheet("roadmap")}
                            className={ROW_CLASS}
                        >
                            <span
                                aria-hidden="true"
                                className={`${TILE_CLASS} ${
                                    isShort
                                        ? "bg-(--tone-over-bg) text-(--tone-over-text)"
                                        : "bg-(--tone-ok-bg) text-(--tone-ok-text)"
                                }`}
                            >
                                {isShort ? (
                                    <TriangleAlert
                                        className="h-5 w-5"
                                        strokeWidth={2.5}
                                    />
                                ) : (
                                    <TrendingUp
                                        className="h-5 w-5"
                                        strokeWidth={2.5}
                                    />
                                )}
                            </span>
                            <span className="min-w-0 flex-1">
                                <span className="block text-xs font-medium text-(--text-muted)">
                                    Roadmap
                                </span>
                                <span
                                    data-testid="roadmap-summary-verdict"
                                    className={`block font-display text-lg font-bold tracking-tight ${
                                        isShort
                                            ? "text-(--tone-over-text)"
                                            : "text-(--text-ink)"
                                    }`}
                                >
                                    {isShort ? (
                                        <>
                                            Short{" "}
                                            <CurrencyText
                                                formatted={formatSGDEstimate(
                                                    ceilToDollar(
                                                        result.shortfallPerMonth,
                                                    ),
                                                )}
                                            />
                                            /mo
                                        </>
                                    ) : (
                                        "On track"
                                    )}
                                </span>
                            </span>
                            {hasOverdue && (
                                <Badge
                                    variant="due"
                                    size="sm"
                                    className="shrink-0"
                                >
                                    Paid for?
                                </Badge>
                            )}
                            {chevron}
                        </button>
                    </li>
                    <li>
                        <button
                            type="button"
                            aria-haspopup="dialog"
                            onClick={() => setOpenSheet("projection")}
                            className={ROW_CLASS}
                        >
                            <span
                                aria-hidden="true"
                                className={`${TILE_CLASS} bg-(--pastel-lilac-light) text-(--text-ink)`}
                            >
                                <ChartLine
                                    className="h-5 w-5"
                                    strokeWidth={2.5}
                                />
                            </span>
                            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-(--text-ink)">
                                Projection
                            </span>
                            {chevron}
                        </button>
                    </li>
                </ul>
            </Card>

            <DetailSheet
                isOpen={openSheet === "roadmap"}
                onClose={close}
                title="Roadmap"
            >
                <RoadmapCard {...props} />
            </DetailSheet>
            <DetailSheet
                isOpen={openSheet === "projection"}
                onClose={close}
                title="Projection"
            >
                <ProjectionCard roadmap={props.roadmap} />
            </DetailSheet>
        </>
    );
}

export default RoadmapSummary;
