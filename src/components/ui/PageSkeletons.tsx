/**
 * Page-shaped loading skeletons. Each mirrors the real layout of its page
 * (stat rows, list rows, chart blocks) so content swaps in without layout jumps.
 */

import { Card } from "./Card";
import {
    Skeleton,
    SkeletonCard,
    SkeletonGroup,
    SkeletonListRow,
} from "./Skeleton";

interface PageSkeletonProps {
    className?: string;
}

/** Home below its greeting band, which stays mounted and loads by itself. */
export function DashboardSkeleton({ className = "" }: PageSkeletonProps) {
    return (
        <SkeletonGroup
            label="Loading overview"
            data-testid="dashboard-skeleton"
            className={`space-y-5 ${className}`}
        >
            {/* Recent expenses */}
            <SkeletonCard rows={3} />

            {/* Upcoming bills */}
            <SkeletonCard rows={2} />
        </SkeletonGroup>
    );
}

export function BudgetContentSkeleton({ className = "" }: PageSkeletonProps) {
    return (
        <SkeletonGroup
            label="Loading budget"
            data-testid="budget-skeleton"
            className={`space-y-5 ${className}`}
        >
            <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
                <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                        <Skeleton className="h-5 w-24" />
                        <Skeleton className="h-3.5 w-16" />
                    </div>
                    <Card
                        padding="none"
                        className="divide-y divide-(--border-subtle)"
                    >
                        {Array.from({ length: 5 }, (_, i) => (
                            <div key={i} className="px-3.5 py-3">
                                <div className="flex items-center gap-2.5">
                                    <Skeleton className="h-3.5 w-3.5 shrink-0 rounded-full" />
                                    <div className="min-w-0 flex-1">
                                        <Skeleton className="h-4 w-24" />
                                    </div>
                                    <Skeleton className="h-4 w-16 shrink-0" />
                                </div>
                                <Skeleton className="mt-2.5 h-2.5 w-full rounded-full" />
                            </div>
                        ))}
                    </Card>
                </div>
                <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                        <Skeleton className="h-5 w-24" />
                        <Skeleton className="h-5 w-14 rounded-full" />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        {Array.from({ length: 4 }, (_, i) => (
                            <Skeleton key={i} className="h-24 rounded-2xl" />
                        ))}
                    </div>
                </div>
            </div>
            <SkeletonCard chart />
            <SkeletonCard lines={3} />
        </SkeletonGroup>
    );
}

export function GoalsSkeleton({ className = "" }: PageSkeletonProps) {
    return (
        <SkeletonGroup
            label="Loading goals"
            data-testid="goals-skeleton"
            className={`space-y-5 ${className}`}
        >
            {/* Total saved */}
            <Card>
                <Skeleton className="h-9 w-44 max-w-full" />
                <Skeleton className="mt-2 h-4 w-32" />
                <Skeleton className="mt-4 h-2.5 w-full rounded-full" />
            </Card>

            {/* Roadmap and projection rows, then the goals */}
            {[2, 4].map((rows) => (
                <Card
                    key={rows}
                    padding="none"
                    className="divide-y divide-(--border-subtle) px-3.5"
                >
                    {Array.from({ length: rows }, (_, i) => (
                        <div
                            key={i}
                            className="flex min-h-16 items-center gap-3 py-2.5"
                        >
                            <Skeleton className="h-11 w-11 shrink-0 rounded-full" />
                            <div className="min-w-0 flex-1 space-y-2">
                                <Skeleton className="h-4 w-3/5" />
                                <Skeleton className="h-4 w-2/5" />
                            </div>
                        </div>
                    ))}
                </Card>
            ))}
        </SkeletonGroup>
    );
}

export function AccountsContentSkeleton({ className = "" }: PageSkeletonProps) {
    return (
        <SkeletonGroup
            label="Loading accounts"
            data-testid="accounts-skeleton"
            className={`space-y-5 ${className}`}
        >
            {[3, 4].map((rows, section) => (
                <div key={section} className="space-y-2">
                    <div className="flex items-center justify-between gap-3 px-1">
                        <Skeleton className="h-5 w-28" />
                        <Skeleton className="h-4 w-20 shrink-0" />
                    </div>
                    <Card
                        padding="none"
                        className="divide-y divide-(--border-subtle) px-3.5"
                    >
                        {Array.from({ length: rows }, (_, i) => (
                            <div
                                key={i}
                                className="flex min-h-19 items-center gap-2.5 pb-5.5 sm:min-h-14 sm:pb-0"
                            >
                                <Skeleton className="h-7 w-7 shrink-0 rounded-full" />
                                <div className="min-w-0 flex-1">
                                    <Skeleton className="h-4 w-28 max-w-full" />
                                </div>
                                <Skeleton className="h-4 w-20 shrink-0" />
                            </div>
                        ))}
                    </Card>
                </div>
            ))}
        </SkeletonGroup>
    );
}

export function ExpenseRowsSkeleton({
    className = "",
    rows = 6,
}: PageSkeletonProps & { rows?: number }) {
    return (
        <SkeletonGroup
            label="Loading transactions"
            data-testid="expense-rows-skeleton"
            className={`p-3 sm:p-4 space-y-2.5 ${className}`}
        >
            {Array.from({ length: rows }, (_, i) => (
                <SkeletonListRow key={i} />
            ))}
        </SkeletonGroup>
    );
}

export function RecurringContentSkeleton({
    className = "",
}: PageSkeletonProps) {
    return (
        <SkeletonGroup
            label="Loading policies"
            data-testid="recurring-skeleton"
            className={`space-y-5 ${className}`}
        >
            <Card>
                <Skeleton className="h-9 w-40 max-w-full" />
                <Skeleton className="mt-2 h-4 w-20" />
                <Skeleton className="mt-4 h-4 w-44 max-w-full" />
            </Card>
            <Card>
                <Skeleton className="h-4 w-24" />
                <div className="mt-3 grid grid-cols-4 gap-1">
                    {Array.from({ length: 4 }, (_, i) => (
                        <Skeleton key={i} className="h-10 w-full rounded-xl" />
                    ))}
                </div>
                <Skeleton className="mt-4 h-8 w-full rounded-xl" />
            </Card>
            <Card padding="none" className="px-3.5 py-1">
                {Array.from({ length: 4 }, (_, i) => (
                    <SkeletonListRow key={i} />
                ))}
            </Card>
        </SkeletonGroup>
    );
}

export function CreditCardListSkeleton({ className = "" }: PageSkeletonProps) {
    return (
        <SkeletonGroup
            label="Loading credit cards"
            data-testid="credit-card-skeleton"
            className={`grid grid-cols-1 xl:grid-cols-2 2xl:grid-cols-3 gap-3 ${className}`}
        >
            {Array.from({ length: 3 }, (_, i) => (
                <Card key={i} padding="none" className="px-3.5 pt-4 pb-3">
                    <div className="flex min-h-8 items-center justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-2">
                            <Skeleton className="h-4 w-3/5" />
                            <Skeleton className="h-3 w-1/4" />
                        </div>
                        <Skeleton className="h-6 w-20 shrink-0" />
                    </div>
                    <div className="mt-2 flex min-h-11 items-center justify-between gap-3">
                        <Skeleton className="h-5 w-20 rounded-full" />
                        <Skeleton className="h-11 w-26 shrink-0 rounded-full" />
                    </div>
                </Card>
            ))}
        </SkeletonGroup>
    );
}
