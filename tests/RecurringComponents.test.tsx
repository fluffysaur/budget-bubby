/**
 * Comprehensive Unit & Integration Tests for Task 11:
 * Recurring items (insurance, tax, subscriptions, bills, other) & Renewal Calendar
 *
 * Tests:
 * 1. Recurring calculation engine & helpers:
 *    - Monthly amortized calculations (annually: amount / 12, monthly: amount)
 *    - 12-month calendar outlay groupings
 *    - Heaviest renewal month calculation
 *    - Upcoming renewal detection
 * 2. RecurringTable component:
 *    - Slim rows, with the rest in a detail sheet
 *    - Filters by search term
 *    - Filters by recurring item type and status (Active / Ended / All)
 *    - Empty state
 *    - Edit and Delete action callbacks
 * 3. RenewalCalendar component:
 *    - Renders 12 month cards with full totals and a proportional fill
 *    - Selected month panel lists annual then monthly items
 *    - Year stepper respects start/end dates and jumps back to this year
 * 4. AddRecurringModal component:
 *    - Open/closed visibility
 *    - Required field validation (name, amount)
 *    - Frequency change toggles renewal month field
 *    - Add new recurring item submits correct payload
 *    - Edit existing recurring item pre-fills and updates payload
 * 5. Service Layer:
 *    - addRecurringItem, updateRecurringItem, deleteRecurringItem on mockFinanceService / financeService
 * 6. RecurringPage component:
 *    - Monthly and annual totals, renewal strip, sheets
 *    - Perspective filtering (household vs partner1 vs partner2)
 *    - Modal opening, recurring item addition, editing, and deletion flow
 */

import {
    render,
    screen,
    fireEvent,
    waitFor,
    act,
    within,
} from "@testing-library/react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { HouseholdProvider } from "../src/context/HouseholdContext";
import { RecurringTable } from "../src/components/recurring/RecurringTable";
import { RenewalCalendar } from "../src/components/recurring/RenewalCalendar";
import { AddRecurringModal } from "../src/components/recurring/AddRecurringModal";
import { RenewalStrip } from "../src/components/recurring/RenewalStrip";
import { RecurringPage } from "../src/pages/RecurringPage";
import { financeService } from "../src/services/financeService";
import { mockFinanceService } from "../src/services/mockFinanceService";
import { selectOption } from "./helpers/select";
import { openSheet } from "./helpers/sheet";
import { formatSGD } from "../src/lib/currency";
import {
    buildYearOutlay,
    findNextRenewal,
    getRecurringItemStatus,
} from "../src/lib/recurringItems";
import type {
    RecurringItem,
    CreateRecurringItemInput,
} from "../src/types/finance";

const sampleItems: RecurringItem[] = [
    {
        id: "pol-01",
        household_id: "hh-01",
        owner_id: "mem-00000000-0011", // Alex
        type: "insurance",
        name: "Manulife - Lifeready 25 Plus",
        amount: 3200.0,
        frequency: "annually",
        payment_month: 9,
        start_date: "2020-09-01",
        end_date: "2044-09-18",
        notes: "Annual premium renewed in September",
        monthly_amortized_amount: 266.67,
    },
    {
        id: "pol-02",
        household_id: "hh-01",
        owner_id: "mem-00000000-0011", // Alex
        type: "insurance",
        name: "Income Enhanced Incomeshield Preferred",
        amount: 1600.0,
        frequency: "annually",
        payment_month: 10,
        start_date: "2021-10-01",
        end_date: null,
        notes: "Annual hospital shield",
        monthly_amortized_amount: 133.33,
    },
    {
        id: "pol-03",
        household_id: "hh-01",
        owner_id: "mem-00000000-0011", // Alex
        type: "tax",
        name: "Income Tax (2026)",
        amount: 1100.0,
        frequency: "annually",
        payment_month: 5,
        start_date: "2026-05-05",
        end_date: "2027-04-05",
        notes: "IRAS GIRO schedule",
        monthly_amortized_amount: 91.67,
    },
    {
        id: "pol-04",
        household_id: "hh-01",
        owner_id: "mem-00000000-0012", // Sam
        type: "tax",
        name: "Income Tax (2026)",
        amount: 1800.0,
        frequency: "annually",
        payment_month: 5,
        start_date: "2026-05-05",
        end_date: "2027-04-05",
        notes: "IRAS GIRO schedule",
        monthly_amortized_amount: 150.0,
    },
    {
        id: "pol-05",
        household_id: "hh-01",
        owner_id: "mem-00000000-0012", // Sam
        type: "subscription",
        name: "Spotify Family Plan",
        amount: 19.98,
        frequency: "monthly",
        payment_month: null,
        start_date: "2023-01-01",
        end_date: null,
        notes: "Shared music streaming",
        monthly_amortized_amount: 19.98,
    },
];

describe("Recurring Calculations & Logic", () => {
    it("correctly amortizes annual vs monthly recurring items", () => {
        // Annual recurring item: amount / 12
        const annualAmortized = Math.round((3200 / 12) * 100) / 100;
        expect(annualAmortized).toBe(266.67);

        // Monthly recurring item: full amount
        const monthlyAmortized = Math.round(19.98 * 100) / 100;
        expect(monthlyAmortized).toBe(19.98);
    });

    it("calculates total monthly cash outlays across 12 months", () => {
        // Compute cash outlay for each month 1-12
        // Month 5 (May): 1100 + 1800 + 19.98 = 2919.98
        // Month 9 (Sep): 3200 + 19.98 = 3219.98
        // Month 10 (Oct): 1600 + 19.98 = 1619.98
        // Other months: 19.98
        const monthlyOutlays: number[] = Array(12).fill(0);
        for (const p of sampleItems) {
            if (p.frequency === "monthly") {
                for (let m = 0; m < 12; m++) {
                    monthlyOutlays[m] += p.amount;
                }
            } else if (
                p.payment_month &&
                p.payment_month >= 1 &&
                p.payment_month <= 12
            ) {
                monthlyOutlays[p.payment_month - 1] += p.amount;
            }
        }

        expect(Math.round(monthlyOutlays[4] * 100) / 100).toBe(2919.98); // May (index 4)
        expect(Math.round(monthlyOutlays[8] * 100) / 100).toBe(3219.98); // Sep (index 8)
        expect(Math.round(monthlyOutlays[9] * 100) / 100).toBe(1619.98); // Oct (index 9)
        expect(Math.round(monthlyOutlays[0] * 100) / 100).toBe(19.98); // Jan (index 0)

        // Heaviest month is September (month 9, index 8)
        const maxOutlay = Math.max(...monthlyOutlays);
        const heaviestMonthIndex = monthlyOutlays.indexOf(maxOutlay);
        expect(heaviestMonthIndex + 1).toBe(9);
    });
});

describe("RecurringTable Component", () => {
    it("renders slim rows with the due date, name, type and amount", () => {
        render(
            <RecurringTable
                recurringItems={sampleItems}
                referenceDate={new Date(2026, 8, 10)}
            />,
        );

        expect(screen.queryByRole("table")).not.toBeInTheDocument();
        const row = screen.getByRole("button", { name: /Manulife/ });
        expect(row).toHaveTextContent("Insurance");
        expect(row).toHaveTextContent(formatSGD(3200));
        // No due day set, so only the month
        expect(row).toHaveTextContent(/^SepManulife/);
        expect(
            screen.getByRole("button", { name: /Spotify/ }),
        ).toHaveTextContent(/^1SepSpotify/);
        expect(screen.queryByText(formatSGD(266.67))).not.toBeInTheDocument();
    });

    it("puts the rest of an item in its detail sheet", async () => {
        render(
            <RecurringTable
                recurringItems={sampleItems}
                referenceDate={new Date(2026, 8, 10)}
                onEdit={vi.fn()}
                onDelete={vi.fn()}
            />,
        );

        const sheet = await openSheet(/Manulife/, sampleItems[0].name);
        for (const label of [
            "Owner",
            "Frequency",
            "Amount",
            "Per Month",
            "Renewal",
            "Notes",
        ]) {
            expect(within(sheet).getByText(label)).toBeInTheDocument();
        }
        expect(within(sheet).getByText(formatSGD(266.67))).toBeInTheDocument();
        expect(within(sheet).getByText("Sep (M9)")).toBeInTheDocument();
        expect(
            within(sheet).getByText("Annual premium renewed in September"),
        ).toBeInTheDocument();
    });

    it("filters recurring items by search query", () => {
        render(
            <RecurringTable
                recurringItems={sampleItems}
                onEdit={vi.fn()}
                onDelete={vi.fn()}
            />,
        );

        const searchInput = screen.getByPlaceholderText(/search/i);
        fireEvent.change(searchInput, { target: { value: "Manulife" } });

        expect(
            screen.getByText("Manulife - Lifeready 25 Plus"),
        ).toBeInTheDocument();
        expect(
            screen.queryByText("Spotify Family Plan"),
        ).not.toBeInTheDocument();
    });

    it("filters recurring items by type selection", async () => {
        render(
            <RecurringTable
                recurringItems={sampleItems}
                onEdit={vi.fn()}
                onDelete={vi.fn()}
            />,
        );

        await selectOption(/Type filter/i, /Subscription/);

        expect(screen.getByText("Spotify Family Plan")).toBeInTheDocument();
        expect(
            screen.queryByText("Manulife - Lifeready 25 Plus"),
        ).not.toBeInTheDocument();
    });

    it("shows Bill and Other items and filters by them", async () => {
        const extraItems: RecurringItem[] = [
            ...sampleItems,
            {
                ...sampleItems[4],
                id: "ri-bill",
                type: "bill",
                name: "SP Group Utilities",
            },
            {
                ...sampleItems[4],
                id: "ri-other",
                type: "other",
                name: "Cloud Storage",
            },
        ];
        render(
            <RecurringTable
                recurringItems={extraItems}
                onEdit={vi.fn()}
                onDelete={vi.fn()}
            />,
        );

        const row = (name: RegExp) => screen.getByRole("button", { name });
        expect(row(/SP Group/)).toHaveTextContent("Bill");
        expect(row(/Cloud Storage/)).toHaveTextContent("Other");

        await selectOption(/Type filter/i, /Bill/);
        expect(screen.getByText("SP Group Utilities")).toBeInTheDocument();
        expect(screen.queryByText("Cloud Storage")).not.toBeInTheDocument();
        expect(
            screen.queryByText("Spotify Family Plan"),
        ).not.toBeInTheDocument();

        await selectOption(/Type filter/i, /Other/);
        expect(screen.getByText("Cloud Storage")).toBeInTheDocument();
        expect(
            screen.queryByText("SP Group Utilities"),
        ).not.toBeInTheDocument();
    });

    it("shows the Nothing Recurring empty state with an add action", () => {
        const onAdd = vi.fn();
        render(<RecurringTable recurringItems={[]} onAdd={onAdd} />);
        expect(screen.getByText("Nothing Recurring")).toBeInTheDocument();
        expect(
            screen.getByText("Add a bill or subscription to start tracking."),
        ).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: /Add Recurring/i }));
        expect(onAdd).toHaveBeenCalledTimes(1);
    });

    it("displays empty state when filter has no matches", () => {
        render(
            <RecurringTable
                recurringItems={sampleItems}
                onEdit={vi.fn()}
                onDelete={vi.fn()}
            />,
        );

        const searchInput = screen.getByPlaceholderText(/search/i);
        fireEvent.change(searchInput, {
            target: { value: "Nonexistent Item 999" },
        });

        expect(screen.getByText(/No Matches/i)).toBeInTheDocument();
    });

    it("filters by status: Active by default, Ended dims with a badge", async () => {
        const today = new Date(2026, 10, 5); // 5 Nov 2026
        const items: RecurringItem[] = [
            sampleItems[0],
            {
                ...sampleItems[4],
                id: "ri-ended",
                name: "Old Gym",
                end_date: "2026-03-31",
            },
            {
                ...sampleItems[4],
                id: "ri-future",
                name: "New Plan",
                start_date: "2027-03-01",
            },
        ];
        render(<RecurringTable recurringItems={items} referenceDate={today} />);

        // Active (default) hides ended items, keeps not-yet-started ones
        expect(screen.queryByText("Old Gym")).not.toBeInTheDocument();
        expect(screen.getByText("New Plan")).toBeInTheDocument();
        expect(screen.getByText("Starts Mar '27")).toBeInTheDocument();

        await selectOption(/Status filter/i, "Ended");
        expect(screen.getByText("Old Gym")).toBeInTheDocument();
        // One "Ended" in the status filter trigger, one on the row badge.
        expect(screen.getAllByText("Ended")).toHaveLength(2);
        expect(screen.queryByText("New Plan")).not.toBeInTheDocument();

        await selectOption(/Status filter/i, "All");
        expect(screen.getByText("Old Gym")).toBeInTheDocument();
        expect(
            screen.getByText("Manulife - Lifeready 25 Plus"),
        ).toBeInTheDocument();
    });

    it("shows a title with a count that follows the filters", async () => {
        render(
            <RecurringTable
                title="All Recurring"
                recurringItems={sampleItems}
            />,
        );
        expect(
            screen.getByRole("heading", { name: "All Recurring" }),
        ).toBeInTheDocument();
        expect(screen.getByText("5 items")).toBeInTheDocument();

        await selectOption(/Type filter/i, /Tax/);
        expect(screen.getByText("2 of 5 items")).toBeInTheDocument();
    });

    describe("what is paid", () => {
        const today = new Date(2026, 8, 20); // 20 Sep 2026
        const payment = (id: string, dueOn: string, amount: number) => ({
            expense_id: id,
            due_on: dueOn,
            date: dueOn,
            amount,
        });
        const spotify = {
            ...sampleItems[4],
            payments: [
                payment("e-aug", "2026-08-01", 19.98),
                payment("e-sep", "2026-09-01", 21.5),
            ],
        };
        const broadband: RecurringItem = {
            ...sampleItems[4],
            id: "ri-net",
            type: "bill",
            name: "Home Broadband",
            amount: 39.9,
            due_day: 14,
        };
        const shield = {
            ...sampleItems[1],
            payments: [payment("e-oct", "2025-10-01", 1500)],
        };
        const mortgage: RecurringItem = {
            ...broadband,
            id: "ri-loan",
            name: "Mortgage",
            amount: 1900,
            due_day: 2,
            paid_from_cpf_oa: true,
        };
        const items = [
            sampleItems[2],
            broadband,
            shield,
            sampleItems[0],
            spotify,
            mortgage,
        ];
        const show = (props = {}) =>
            render(
                <RecurringTable
                    recurringItems={items}
                    referenceDate={today}
                    canLink
                    {...props}
                />,
            );
        const rowOf = (name: RegExp) => screen.getByRole("button", { name });

        it("counts only what is due this month", () => {
            show();
            expect(
                screen.getByRole("progressbar", { name: "1 of 3 paid in Sep" }),
            ).toBeInTheDocument();
            // Manulife and Broadband; not the CPF OA mortgage
            expect(screen.getByText(formatSGD(3239.9))).toBeInTheDocument();
        });

        it("stamps paid rows in place, in date order", () => {
            show();
            const names = screen
                .getAllByRole("listitem")
                .map((li) => li.textContent);
            expect(names[0]).toMatch(/^SepManulife/);
            expect(names[1]).toMatch(/^1SepSpotify/);
            expect(names[2]).toMatch(/^2SepMortgage.*CPF OA/);
            expect(names[3]).toMatch(/^14SepHome Broadband/);
            expect(rowOf(/Spotify/)).toHaveTextContent(
                `${formatSGD(21.5)}PAID`,
            );
            expect(screen.getAllByTestId("paid-stamp")).toHaveLength(1);
        });

        it("keeps yearly items for other months in Later, never unpaid", () => {
            show();
            const later = within(screen.getByRole("region", { name: "Later" }));
            const rows = later.getAllByRole("listitem");
            expect(rows[0]).toHaveTextContent(/^OctIncome Enhanced/);
            expect(rows[0]).toHaveTextContent("Paid Oct 2025");
            expect(rows[1]).toHaveTextContent("No payment linked");
            expect(screen.queryByText(/unpaid|overdue/i)).toBeNull();
        });

        it("says All paid once it is", () => {
            show({ recurringItems: [spotify] });
            expect(screen.getByText("All paid")).toBeInTheDocument();
        });

        it("opens a past payment's spend from the sheet", async () => {
            const onOpenPayment = vi.fn();
            show({ onOpenPayment });
            const sheet = within(await openSheet(/Spotify/, spotify.name));
            expect(sheet.getByTestId("recurring-ticket")).toHaveTextContent(
                "Paid this month",
            );
            expect(sheet.getByText("1 Oct")).toBeInTheDocument(); // Next Date
            const payments = within(
                sheet.getByRole("region", { name: "Payments" }),
            ).getAllByRole("button");
            expect(payments[0]).toHaveTextContent(/1 Sept? 2026/);
            fireEvent.click(payments[1]);
            expect(onOpenPayment).toHaveBeenCalledWith(spotify.payments[0]);
        });

        it("stays quiet until spends can be linked", () => {
            show({ canLink: false });
            expect(screen.queryByRole("progressbar")).toBeNull();
            expect(screen.queryByText("No payment linked")).toBeNull();
        });
    });

    it("triggers onEdit and onDelete callbacks from the detail sheet", async () => {
        const onEdit = vi.fn();
        const onDelete = vi.fn();

        render(
            <RecurringTable
                recurringItems={sampleItems}
                onEdit={onEdit}
                onDelete={onDelete}
            />,
        );

        const sheet = await openSheet(/Manulife/, sampleItems[0].name);
        fireEvent.click(within(sheet).getByRole("button", { name: /^Edit / }));
        expect(onEdit).toHaveBeenCalledWith(sampleItems[0]);

        fireEvent.click(
            within(sheet).getByRole("button", { name: /^Delete / }),
        );
        expect(onDelete).toHaveBeenCalledWith(sampleItems[0]);
    });
});

describe("Recurring year helpers", () => {
    it("reports active, upcoming and ended status by month", () => {
        const item = {
            ...sampleItems[0],
            start_date: "2026-03-01",
            end_date: "2027-02-28",
        };
        expect(getRecurringItemStatus(item, "2026-02")).toBe("upcoming");
        expect(getRecurringItemStatus(item, "2026-03")).toBe("active");
        expect(getRecurringItemStatus(item, "2027-02")).toBe("active");
        expect(getRecurringItemStatus(item, "2027-03")).toBe("ended");
    });

    it("builds a year of outlay that respects start and end dates", () => {
        const months = buildYearOutlay(sampleItems, 2026);
        expect(months).toHaveLength(12);
        expect(months[8].total).toBe(3219.98); // Sep
        expect(months[8].annualItems.map((i) => i.id)).toEqual(["pol-01"]);
        expect(months[8].monthlyItems.map((i) => i.id)).toEqual(["pol-05"]);
        expect(months[4].total).toBe(2919.98); // May

        // Income tax items end in Apr 2027, so May 2027 only has Spotify
        const next = buildYearOutlay(sampleItems, 2027);
        expect(next[4].total).toBe(19.98);

        // Before Spotify started (2023) and Manulife (2020-09), 2019 is empty
        expect(
            buildYearOutlay(sampleItems, 2019).every((m) => m.total === 0),
        ).toBe(true);
    });

    it("finds the next renewal, skipping ended and not-yet-started items", () => {
        const today = new Date(2026, 10, 5); // 5 Nov 2026
        const next = findNextRenewal(sampleItems, today);
        // Income tax (May) ends Apr 2027, so the next one is Manulife in Sep 2027
        expect(next?.item.id).toBe("pol-01");
        expect(next?.date.getFullYear()).toBe(2027);
        expect(next?.date.getMonth()).toBe(8);

        const future = {
            ...sampleItems[1],
            id: "future",
            payment_month: 12,
            start_date: "2028-01-01",
        };
        expect(findNextRenewal([future], today)?.date.getFullYear()).toBe(2028);
        expect(findNextRenewal([], today)).toBeNull();
    });
});

describe("RenewalCalendar Component", () => {
    const today = new Date(2026, 8, 10); // 10 Sep 2026

    it("renders 12 month cards with full totals", () => {
        render(
            <RenewalCalendar
                recurringItems={sampleItems}
                referenceDate={today}
            />,
        );

        for (const month of [
            "Jan",
            "Feb",
            "Mar",
            "Apr",
            "May",
            "Jun",
            "Jul",
            "Aug",
            "Sep",
            "Oct",
            "Nov",
            "Dec",
        ]) {
            expect(screen.getByText(month)).toBeInTheDocument();
        }
        expect(
            screen.getByRole("button", { name: /September 2026/i }),
        ).toHaveTextContent("S$3,219.98");
        expect(
            screen.getByRole("button", { name: /May 2026/i }),
        ).toHaveTextContent("S$2,919.98");
        expect(screen.queryByText(/Heavy/i)).not.toBeInTheDocument();
    });

    it("fills each card relative to the biggest month", () => {
        render(
            <RenewalCalendar
                recurringItems={sampleItems}
                referenceDate={today}
            />,
        );
        const fills = screen.getAllByTestId("month-fill");
        expect(fills[8]).toHaveStyle({ height: "100%" }); // Sep is the peak
        expect(parseFloat(fills[9].style.height)).toBeCloseTo(
            (1619.98 / 3219.98) * 100,
            1,
        );
    });

    it("selects the current month and lists annual items before monthly ones", () => {
        render(
            <RenewalCalendar
                recurringItems={sampleItems}
                referenceDate={today}
            />,
        );
        expect(
            screen.getByRole("button", { name: /September 2026/i }),
        ).toHaveAttribute("aria-pressed", "true");
        expect(screen.getByText("September 2026")).toBeInTheDocument();
        expect(screen.getByText(/Manulife/i)).toBeInTheDocument();
        expect(screen.getByText("Monthly")).toBeInTheDocument();
        expect(screen.getByText("Spotify Family Plan")).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: /October 2026/i }));
        expect(screen.getByText("October 2026")).toBeInTheDocument();
        expect(screen.getByText(/Incomeshield/i)).toBeInTheDocument();
        expect(screen.queryByText(/Manulife/i)).not.toBeInTheDocument();
    });

    it("steps between years and jumps back to this year", () => {
        render(
            <RenewalCalendar
                recurringItems={sampleItems}
                referenceDate={today}
            />,
        );

        fireEvent.click(screen.getByRole("button", { name: /Next year/i }));
        // Income tax ended in Apr 2027
        expect(
            screen.getByRole("button", { name: /May 2027/i }),
        ).toHaveTextContent("S$19.98");

        fireEvent.click(screen.getByRole("button", { name: /jump to 2026/i }));
        expect(
            screen.getByRole("button", { name: /May 2026/i }),
        ).toBeInTheDocument();

        // Empty years are allowed
        for (let i = 0; i < 10; i++) {
            fireEvent.click(
                screen.getByRole("button", { name: /Previous year/i }),
            );
        }
        expect(screen.getByText("September 2016")).toBeInTheDocument();
        expect(screen.getByText("Nothing due")).toBeInTheDocument();
    });
});

describe("RenewalStrip", () => {
    const today = new Date(2026, 10, 5); // 5 Nov 2026
    const annual = (i: number, month: number): RecurringItem => ({
        ...sampleItems[0],
        id: `strip-${i}`,
        name: `Plan ${i}`,
        payment_month: month,
        start_date: null,
        end_date: null,
    });

    it("shows four months from this one, across the year end", () => {
        render(
            <RenewalStrip
                recurringItems={[annual(1, 1), sampleItems[4]]}
                referenceDate={today}
                onOpen={vi.fn()}
            />,
        );
        const columns = within(
            screen.getByRole("list", { name: "Renewals by month" }),
        ).getAllByRole("listitem");
        expect(columns).toHaveLength(4);
        expect(columns.map((c) => c.textContent?.slice(0, 3))).toEqual([
            "Nov",
            "Dec",
            "Jan",
            "Feb",
        ]);
        // Monthly items are not renewals
        expect(columns[0]).toHaveTextContent("November 2026: no renewals");
        expect(columns[2]).toHaveTextContent("January 2027: 1 renewal, Plan 1");
        expect(within(columns[2]).getAllByTestId("renewal-dot")).toHaveLength(
            1,
        );
    });

    it("caps a busy month with +N and opens on tap", () => {
        const onOpen = vi.fn();
        render(
            <RenewalStrip
                recurringItems={[1, 2, 3, 4, 5, 6].map((i) => annual(i, 11))}
                referenceDate={today}
                onOpen={onOpen}
            />,
        );
        expect(screen.getAllByTestId("renewal-dot")).toHaveLength(3);
        expect(screen.getByText("+3")).toBeInTheDocument();
        expect(screen.getByText(/6 renewals, Plan 1/)).toBeInTheDocument();
        fireEvent.click(
            screen.getByRole("button", { name: "Renewal calendar" }),
        );
        expect(onOpen).toHaveBeenCalledTimes(1);
    });
});

describe("AddRecurringModal Component", () => {
    it("does not render when isOpen is false", () => {
        render(
            <AddRecurringModal
                isOpen={false}
                onClose={vi.fn()}
                onSave={vi.fn()}
            />,
        );

        expect(screen.queryByText(/Add Recurring/i)).not.toBeInTheDocument();
    });

    it("renders modal with form fields when isOpen is true", () => {
        render(
            <AddRecurringModal
                isOpen={true}
                onClose={vi.fn()}
                onSave={vi.fn()}
            />,
        );

        expect(screen.getByText(/Add Recurring/i)).toBeInTheDocument();
        expect(screen.getByLabelText(/^Name/i)).toBeInTheDocument();
        expect(screen.getByLabelText(/Type/i)).toBeInTheDocument();
        expect(screen.getByLabelText(/Owner/i)).toBeInTheDocument();
        expect(screen.getByLabelText(/^Amount/i)).toBeInTheDocument();
        expect(screen.getByLabelText(/Frequency/i)).toBeInTheDocument();
    });

    it("validates required inputs before saving", async () => {
        const onSave = vi.fn();
        render(
            <AddRecurringModal
                isOpen={true}
                onClose={vi.fn()}
                onSave={onSave}
            />,
        );

        const submitBtn = screen.getByRole("button", { name: /^Save$/i });
        fireEvent.click(submitBtn);

        // Should not call onSave if name or amount is missing
        expect(onSave).not.toHaveBeenCalled();
        expect(screen.getByText(/Name is required/i)).toBeInTheDocument();
    });

    it("submits new recurring item with calculated amortized monthly amount", async () => {
        const onSave = vi.fn();
        render(
            <AddRecurringModal
                isOpen={true}
                onClose={vi.fn()}
                onSave={onSave}
            />,
        );

        fireEvent.change(screen.getByLabelText(/^Name/i), {
            target: { value: "Great Eastern SupremeHealth" },
        });
        fireEvent.change(screen.getByLabelText(/^Amount/i), {
            target: { value: "1200" },
        });
        await selectOption(/Frequency/i, "Yearly");
        await selectOption(/Renewal Month/i, /November/);

        const submitBtn = screen.getByRole("button", { name: /^Save$/i });
        await act(async () => {
            fireEvent.click(submitBtn);
        });

        expect(onSave).toHaveBeenCalledWith(
            expect.objectContaining({
                name: "Great Eastern SupremeHealth",
                amount: 1200,
                frequency: "annually",
                payment_month: 11,
            }),
        );
    });

    it("saves Paid from CPF OA for spend types only", async () => {
        const onSave = vi.fn();
        render(
            <AddRecurringModal
                isOpen={true}
                onClose={vi.fn()}
                onSave={onSave}
            />,
        );

        fireEvent.change(screen.getByLabelText(/^Name/i), {
            target: { value: "Housing loan" },
        });
        fireEvent.change(screen.getByLabelText(/^Amount/i), {
            target: { value: "1200" },
        });
        await selectOption(/Frequency/i, "Yearly");

        // Default type is insurance (a deduction), so no switch
        expect(
            screen.queryByRole("switch", { name: "Paid from CPF OA" }),
        ).toBeNull();

        await selectOption(/^Type$/i, /Bill/);
        const toggle = screen.getByRole("switch", { name: "Paid from CPF OA" });
        expect(toggle).toHaveAttribute("aria-checked", "false");
        fireEvent.click(toggle);

        await act(async () => {
            fireEvent.click(screen.getByRole("button", { name: /^Save$/i }));
        });

        expect(onSave).toHaveBeenCalledWith(
            expect.objectContaining({ paid_from_cpf_oa: true }),
        );
    });

    it("requires a due day for monthly items and submits it", async () => {
        const onSave = vi.fn();
        render(
            <AddRecurringModal
                isOpen={true}
                onClose={vi.fn()}
                onSave={onSave}
            />,
        );

        fireEvent.change(screen.getByLabelText(/^Name/i), {
            target: { value: "Phone Plan" },
        });
        fireEvent.change(screen.getByLabelText(/^Amount/i), {
            target: { value: "30" },
        });
        await selectOption(/Frequency/i, "Monthly");

        await act(async () => {
            fireEvent.click(screen.getByRole("button", { name: /^Save$/i }));
        });
        expect(onSave).not.toHaveBeenCalled();
        expect(screen.getByText(/Due day is required/i)).toBeInTheDocument();

        fireEvent.change(
            screen.getByLabelText(/Due Day/i, { selector: "input" }),
            {
                target: { value: "32" },
            },
        );
        await act(async () => {
            // Bypass native min/max validation to exercise the in-form check
            fireEvent.submit(
                screen
                    .getByRole("button", { name: /^Save$/i })
                    .closest("form")!,
            );
        });
        expect(onSave).not.toHaveBeenCalled();
        expect(screen.getByText(/between 1 and 31/i)).toBeInTheDocument();

        fireEvent.change(
            screen.getByLabelText(/Due Day/i, { selector: "input" }),
            {
                target: { value: "31" },
            },
        );
        await act(async () => {
            fireEvent.click(screen.getByRole("button", { name: /^Save$/i }));
        });
        expect(onSave).toHaveBeenCalledWith(
            expect.objectContaining({
                frequency: "monthly",
                due_day: 31,
                payment_month: null,
            }),
        );
    });

    it("allows annual items without a due day", async () => {
        const onSave = vi.fn();
        render(
            <AddRecurringModal
                isOpen={true}
                onClose={vi.fn()}
                onSave={onSave}
            />,
        );
        fireEvent.change(screen.getByLabelText(/^Name/i), {
            target: { value: "Car Insurance" },
        });
        fireEvent.change(screen.getByLabelText(/^Amount/i), {
            target: { value: "900" },
        });
        await act(async () => {
            fireEvent.click(screen.getByRole("button", { name: /^Save$/i }));
        });
        expect(onSave).toHaveBeenCalledWith(
            expect.objectContaining({ frequency: "annually", due_day: null }),
        );
    });

    it("shows a category picker only for subscription, bill and other, defaulting to Lifestyle", async () => {
        const categories = [
            {
                id: "cat-food",
                household_id: "hh-01",
                name: "Food",
                color: "#000",
                icon: "utensils",
                is_system: false,
            },
            {
                id: "cat-life",
                household_id: "hh-01",
                name: "Lifestyle",
                color: "#000",
                icon: "sparkles",
                is_system: false,
            },
        ];
        const onSave = vi.fn();
        render(
            <AddRecurringModal
                isOpen={true}
                onClose={vi.fn()}
                onSave={onSave}
                categories={categories}
            />,
        );

        // Insurance (default type) hides the category picker
        expect(screen.queryByLabelText(/^Category$/i)).not.toBeInTheDocument();

        await selectOption(/^Type$/i, /Bill/);
        const categorySelect = screen.getByRole("combobox", {
            name: /^Category$/i,
        });
        expect(categorySelect).toHaveTextContent("Lifestyle");

        await selectOption(categorySelect, "Food");
        expect(categorySelect).toHaveTextContent("Food");
        fireEvent.change(screen.getByLabelText(/^Name/i), {
            target: { value: "Meal Plan" },
        });
        fireEvent.change(screen.getByLabelText(/^Amount/i), {
            target: { value: "120" },
        });
        await selectOption(/Frequency/i, "Monthly");
        fireEvent.change(
            screen.getByLabelText(/Due Day/i, { selector: "input" }),
            {
                target: { value: "5" },
            },
        );
        await act(async () => {
            fireEvent.click(screen.getByRole("button", { name: /^Save$/i }));
        });
        expect(onSave).toHaveBeenCalledWith(
            expect.objectContaining({
                type: "bill",
                category_id: "cat-food",
                due_day: 5,
            }),
        );
    });

    it("sends no category for insurance and tax", async () => {
        const categories = [
            {
                id: "cat-life",
                household_id: "hh-01",
                name: "Lifestyle",
                color: "#000",
                icon: "sparkles",
                is_system: false,
            },
        ];
        const onSave = vi.fn();
        render(
            <AddRecurringModal
                isOpen={true}
                onClose={vi.fn()}
                onSave={onSave}
                categories={categories}
            />,
        );
        fireEvent.change(screen.getByLabelText(/^Name/i), {
            target: { value: "Shield" },
        });
        fireEvent.change(screen.getByLabelText(/^Amount/i), {
            target: { value: "600" },
        });
        await act(async () => {
            fireEvent.click(screen.getByRole("button", { name: /^Save$/i }));
        });
        expect(onSave).toHaveBeenCalledWith(
            expect.objectContaining({ type: "insurance", category_id: null }),
        );
    });

    it("pre-fills fields when editing existing recurring item", () => {
        render(
            <AddRecurringModal
                isOpen={true}
                initialItem={sampleItems[0]}
                onClose={vi.fn()}
                onSave={vi.fn()}
            />,
        );

        expect(screen.getByText(/Edit Recurring/i)).toBeInTheDocument();
        const nameInput = screen.getByLabelText(/^Name/i) as HTMLInputElement;
        expect(nameInput.value).toBe("Manulife - Lifeready 25 Plus");
        const amountInput = screen.getByLabelText(
            /^Amount/i,
        ) as HTMLInputElement;
        expect(amountInput.value).toBe("3,200");
    });
});

describe("Finance Service Recurring Operations", () => {
    beforeEach(() => {
        mockFinanceService.resetState();
    });

    it("adds a new recurring item via service", async () => {
        const newItemInput: CreateRecurringItemInput = {
            owner_id: "mem-00000000-0011",
            type: "insurance",
            name: "Prudential PruShield",
            amount: 2400.0,
            frequency: "annually",
            payment_month: 6,
            notes: "Mid-year renewal",
        };

        const created = await financeService.addRecurringItem(newItemInput);
        expect(created.id).toBeDefined();
        expect(created.name).toBe("Prudential PruShield");
        expect(created.amount).toBe(2400.0);
        expect(created.monthly_amortized_amount).toBe(200.0);

        const allItems = await financeService.getRecurringItems();
        expect(allItems.some((p) => p.id === created.id)).toBe(true);
    });

    it("deletes a recurring item via service", async () => {
        const recurringItems = await financeService.getRecurringItems();
        const itemToDelete = recurringItems[0];

        await financeService.deleteRecurringItem(itemToDelete.id);

        const updatedItems = await financeService.getRecurringItems();
        expect(updatedItems.some((p) => p.id === itemToDelete.id)).toBe(false);
    });

    it("updates a recurring item via service", async () => {
        const recurringItems = await financeService.getRecurringItems();
        const itemToUpdate = recurringItems[0];

        const updated = await financeService.updateRecurringItem(
            itemToUpdate.id,
            {
                amount: 4800.0,
            },
        );

        expect(updated.amount).toBe(4800.0);
        expect(updated.monthly_amortized_amount).toBe(400.0);
    });
});

describe("RecurringPage Component", () => {
    beforeEach(() => {
        mockFinanceService.resetState();
    });

    const renderPage = () =>
        render(
            <HouseholdProvider initialPerspective="household">
                <RecurringPage />
            </HouseholdProvider>,
        );

    it("leads with the monthly and annual totals and next renewal", async () => {
        renderPage();

        const hero = await screen.findByTestId("recurring-hero");
        expect(hero).toHaveTextContent("a month");
        expect(hero).toHaveTextContent(`Annual Outflow ${formatSGD(7700)}`);
        expect(screen.getByText("Next Renewal")).toBeInTheDocument();
        expect(screen.queryByText(/Heaviest Month/i)).not.toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: "Refresh" }),
        ).not.toBeInTheDocument();
    });

    it("opens the 12-month calendar from the renewal strip", async () => {
        renderPage();
        await screen.findByTestId("recurring-hero");
        expect(screen.queryByTestId("month-fill")).not.toBeInTheDocument();

        const sheet = await openSheet("Renewal calendar", "Calendar");
        expect(within(sheet).getAllByTestId("month-fill")).toHaveLength(12);
    });

    it("opens upcoming changes from a row showing the count", async () => {
        const year = new Date().getFullYear() + 2;
        await financeService.addRecurringItem({
            owner_id: "joint",
            type: "subscription",
            name: "Later Plan",
            amount: 10,
            frequency: "monthly",
            start_date: `${year}-01-01`,
        });
        renderPage();

        const sheet = await openSheet(/^Upcoming Changes/, "Upcoming Changes");
        expect(
            within(sheet).getByRole("list", { name: "Upcoming changes" }),
        ).toHaveTextContent("Later Plan");
    });

    it("leaves out the upcoming changes row when there are none", async () => {
        vi.spyOn(financeService, "getRecurringItems").mockResolvedValue([
            sampleItems[1],
        ]);
        renderPage();
        await screen.findByTestId("recurring-hero");
        expect(
            screen.queryByRole("button", { name: /Upcoming Changes/ }),
        ).not.toBeInTheDocument();
        vi.restoreAllMocks();
    });

    it("updates the open sheet on save and closes it on delete", async () => {
        renderPage();
        const [row] = await screen.findAllByRole("button", {
            name: /Spotify/,
        });
        fireEvent.click(row);
        fireEvent.click(screen.getByRole("button", { name: /^Edit Spotify/ }));
        fireEvent.change(screen.getByLabelText(/^Name/i), {
            target: { value: "Renamed Music" },
        });
        fireEvent.click(screen.getByRole("button", { name: /^Save$/i }));

        const sheet = await screen.findByRole("dialog", {
            name: "Renamed Music",
        });
        fireEvent.click(
            await within(sheet).findByRole("button", {
                name: "Delete Renamed Music",
            }),
        );
        const confirm = screen.getByRole("dialog", {
            name: /Delete Recurring/,
        });
        expect(confirm).toHaveTextContent("Renamed Music");
        fireEvent.click(
            within(confirm).getByRole("button", { name: "Delete" }),
        );
        await waitFor(() =>
            expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
        );
        expect(screen.queryByText("Renamed Music")).not.toBeInTheDocument();
    });

    it("keeps the item when the delete is cancelled", async () => {
        const deleteSpy = vi.spyOn(financeService, "deleteRecurringItem");
        renderPage();
        const [row] = await screen.findAllByRole("button", {
            name: /Spotify/,
        });
        fireEvent.click(row);
        fireEvent.click(screen.getByRole("button", { name: /^Delete Spot/ }));
        fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

        await waitFor(() =>
            expect(screen.getAllByRole("dialog")).toHaveLength(1),
        );
        expect(
            screen.getByRole("dialog", { name: /Spotify/ }),
        ).toBeInTheDocument();
        expect(deleteSpy).not.toHaveBeenCalled();
        vi.restoreAllMocks();
    });

    it("shows a failed delete in the confirmation", async () => {
        vi.spyOn(financeService, "deleteRecurringItem").mockRejectedValue(
            new Error("Delete blocked"),
        );
        vi.spyOn(console, "error").mockImplementation(() => {});
        renderPage();
        const [row] = await screen.findAllByRole("button", {
            name: /Spotify/,
        });
        fireEvent.click(row);
        fireEvent.click(screen.getByRole("button", { name: /^Delete Spot/ }));

        const confirm = screen.getByRole("dialog", {
            name: /Delete Recurring/,
        });
        fireEvent.click(
            within(confirm).getByRole("button", { name: "Delete" }),
        );
        expect(
            await within(confirm).findByText("Delete blocked"),
        ).toBeInTheDocument();
        expect(screen.getAllByText("Delete blocked")).toHaveLength(1);
        vi.restoreAllMocks();
    });

    it("filters recurring items and metrics by perspective (Alex vs Sam)", async () => {
        const { rerender } = render(
            <HouseholdProvider initialPerspective="mem-00000000-0011">
                <RecurringPage />
            </HouseholdProvider>,
        );

        await waitFor(() => {
            // In mock seed data:
            // Alex has Manulife ($3,200), IncomeShield ($1,600), Tax ($1,100) -> Total $5,900
            expect(
                screen.getAllByText(formatSGD(5900.0)).length,
            ).toBeGreaterThan(0);
        });

        // Sam's perspective
        rerender(
            <HouseholdProvider initialPerspective="mem-00000000-0012">
                <RecurringPage />
            </HouseholdProvider>,
        );

        await waitFor(() => {
            // In mock seed data:
            // Sam has Tax ($1,800) -> Total $1,800
            expect(
                screen.getAllByText(formatSGD(1800.0)).length,
            ).toBeGreaterThan(0);
        });
    });

    it("resolves perspective filtering via member UUIDs without hardcoded name strings and weights joint items 50/50 per member (M1 & L8)", async () => {
        await financeService.addRecurringItem({
            owner_id: "joint",
            type: "tax",
            name: "Joint Property Tax",
            amount: 1200.0,
            frequency: "annually",
            payment_month: 1,
        });

        // Render using Alex's actual member UUID as the perspective
        const { rerender } = render(
            <HouseholdProvider initialPerspective="mem-00000000-0011">
                <RecurringPage />
            </HouseholdProvider>,
        );

        await waitFor(() => {
            // Alex personal ($5,900) + 50% of Joint Property Tax ($600) = $6,500
            expect(
                screen.getAllByText(formatSGD(6500.0)).length,
            ).toBeGreaterThan(0);
            expect(
                screen.getAllByText("Joint Property Tax").length,
            ).toBeGreaterThan(0);
        });

        // Combined household view counts Joint Property Tax once ($5,900 + $1,800 + $1,200 = $8,900)
        rerender(
            <HouseholdProvider initialPerspective="household">
                <RecurringPage />
            </HouseholdProvider>,
        );

        await waitFor(() => {
            expect(
                screen.getAllByText(formatSGD(8900.0)).length,
            ).toBeGreaterThan(0);
        });
    });

    it("integrates AddRecurringModal to create a new recurring item and refresh view", async () => {
        render(
            <HouseholdProvider initialPerspective="household">
                <RecurringPage />
            </HouseholdProvider>,
        );

        await waitFor(() => {
            expect(
                screen.getByRole("button", { name: /Add Recurring/i }),
            ).toBeInTheDocument();
        });

        // Click Add Recurring button
        fireEvent.click(screen.getByRole("button", { name: /Add Recurring/i }));

        // Modal appears
        expect(screen.getByLabelText(/^Name/i)).toBeInTheDocument();

        // Fill form
        fireEvent.change(screen.getByLabelText(/^Name/i), {
            target: { value: "AIA Vitality Plus" },
        });
        fireEvent.change(screen.getByLabelText(/^Amount/i), {
            target: { value: "600" },
        });
        await selectOption(/Frequency/i, "Yearly");
        await selectOption(/Renewal Month/i, /December/);

        // Submit
        fireEvent.click(screen.getByRole("button", { name: /^Save$/i }));

        // Wait for modal to close and new recurring item to show in table
        await waitFor(() => {
            expect(
                screen.getAllByText("AIA Vitality Plus").length,
            ).toBeGreaterThan(0);
        });
    });
});
