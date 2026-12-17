/**
 * Hand-written, friendly release notes shown in "What's new".
 *
 * Newest first. Add an entry in every Release PR (see docs/agent-workflow.md
 * §I). Use `items: []` for a silent release with nothing user-facing.
 * Each item: one friendly sentence, a tag, a lucide icon and an optional
 * in-app route for its "Open <page>" button (listed in src/lib/releaseNoteLinks.ts).
 */

import {
    Accessibility,
    ArrowRightLeft,
    Bell,
    Bot,
    CalendarClock,
    CalendarDays,
    ChevronsUpDown,
    Cookie,
    CreditCard,
    Hash,
    Home,
    Inbox,
    LayoutGrid,
    ListFilter,
    Moon,
    PartyPopper,
    PiggyBank,
    Plane,
    Receipt,
    RefreshCw,
    Settings,
    ShieldCheck,
    SlidersHorizontal,
    Smartphone,
    Smile,
    Sparkles,
    Target,
    TrendingUp,
    Wallet,
    Zap,
} from "lucide-react";
import type { ReleaseNote } from "../lib/releaseNotes";

export const RELEASE_NOTES: ReleaseNote[] = [
    {
        version: "0.14.1",
        date: "2026-12-17",
        items: [],
    },
    {
        version: "0.14.0",
        date: "2026-12-09",
        headline: "Goals for Everyone",
        items: [
            {
                icon: Target,
                tag: "new",
                text: "Goals can belong to the household or one person, with splits per member and a roadmap for each person.",
                to: "/goals",
            },
            {
                icon: Smile,
                tag: "new",
                text: "Pick a goal's emoji from a tap-only grid in place of typing it on your keyboard.",
                to: "/goals",
            },
            {
                icon: ShieldCheck,
                tag: "better",
                text: "Form errors now show right under the field that needs fixing, in place of a banner at the top.",
            },
            {
                icon: Receipt,
                tag: "fixed",
                text: "Spends split across pages now show which slice of the day you're viewing, so the day total makes sense.",
                to: "/expenses",
            },
            {
                icon: PiggyBank,
                tag: "fixed",
                text: "Depositing into a piggy bank now shows your categories.",
                to: "/plan",
            },
        ],
    },
    {
        version: "0.13.1",
        date: "2026-12-08",
        items: [],
    },
    {
        version: "0.13.0",
        date: "2026-12-07",
        headline: "Piggy & Capture",
        items: [
            {
                icon: PiggyBank,
                tag: "new",
                text: "Smash a piggy bank straight into a goal, browse inline coin history, and scroll the shelf with arrows.",
                to: "/plan",
            },
            {
                icon: Smartphone,
                tag: "new",
                text: "Set up auto-logging in Settings with a step-by-step wizard and ready-to-copy iOS Shortcuts steps.",
                to: "/settings",
            },
            {
                icon: Target,
                tag: "better",
                text: "Tap any spend on a Goal card to edit, move, or delete it right from the Goals tab.",
                to: "/goals",
            },
            {
                icon: Wallet,
                tag: "better",
                text: "Tap anywhere on an account card or row to update its balance.",
                to: "/accounts",
            },
            {
                icon: Inbox,
                tag: "fixed",
                text: "Auto-logging now reads Citi and Wallet alerts and merges duplicate notifications.",
                to: "/inbox",
            },
            {
                icon: Home,
                tag: "fixed",
                text: "Home alert cards now line up cleanly and show two side by side on desktop.",
                to: "/",
            },
        ],
    },
    {
        version: "0.12.0",
        date: "2026-12-06",
        items: [],
    },
    {
        version: "0.11.0",
        date: "2026-12-05",
        headline: "Piggy Banks",
        items: [
            {
                icon: PiggyBank,
                tag: "new",
                text: "Save toward a goal in Piggy Bank jars: drop coins in, then smash the piggy when you reach it.",
                to: "/plan",
            },
            {
                icon: Receipt,
                tag: "better",
                text: "Bulk Add groups rows by day, with calmer rows and the extra details tucked into a sheet.",
                to: "/expenses",
            },
            {
                icon: CalendarDays,
                tag: "better",
                text: "Spend has one month picker shared by Expenses and Budget, so both tabs show the same month.",
                to: "/spend",
            },
            {
                icon: Inbox,
                tag: "better",
                text: "Sort auto-logged captures in a sheet over Spend, in place of a separate page.",
                to: "/inbox",
            },
            {
                icon: Zap,
                tag: "better",
                text: "Citi card alerts now show the real merchant in place of \"Citibank alert\".",
                to: "/inbox",
            },
            {
                icon: Smartphone,
                tag: "better",
                text: "The Add button now sits in a bump on the bottom bar, and Home alerts peek at the next card.",
            },
            {
                icon: Wallet,
                tag: "fixed",
                text: "Going over a budget cap feels calmer now, with no lingering warning banner.",
                to: "/budget",
            },
            {
                icon: Inbox,
                tag: "fixed",
                text: "The inbox alert shows first on Home, and expense lists refresh after you sort captures.",
                to: "/inbox",
            },
        ],
    },
    {
        version: "0.10.0",
        date: "2026-12-02",
        headline: "Clearer miles",
        items: [
            {
                icon: Target,
                tag: "new",
                text: "Add Goal now suggests up to three return trips based on the miles you already have.",
                to: "/accounts",
            },
            {
                icon: Plane,
                tag: "better",
                text: "Your airlines and points are easier to find, with logos on each pool and a clear Add Pool button.",
                to: "/accounts",
            },
            {
                icon: ArrowRightLeft,
                tag: "better",
                text: "Open All airlines to compare estimates, or tap an airline to see its pools and flight options.",
                to: "/accounts",
            },
            {
                icon: Sparkles,
                tag: "better",
                text: "What's new has a fresh look, with buttons that take you straight to the page mentioned.",
            },
            {
                icon: Wallet,
                tag: "fixed",
                text: "A household member's view now shows the right budget surplus, using only their own budget and spend.",
                to: "/budget",
            },
        ],
    },
    {
        version: "0.9.0",
        date: "2026-12-01",
        headline: "Miles take off",
        items: [
            {
                icon: Plane,
                tag: "new",
                text: "Track bank points and airline miles in the new Miles tab under Accounts, and update balances in one go.",
                to: "/accounts",
            },
            {
                icon: ArrowRightLeft,
                tag: "new",
                text: "See how many miles your points become on each airline, with flight estimates and transfer fees.",
                to: "/accounts",
            },
            {
                icon: Target,
                tag: "new",
                text: "Set miles goals to see how far you have to go, and get a warning when points expire within 90 days.",
                to: "/accounts",
            },
            {
                icon: Smile,
                tag: "better",
                text: "Household members now appear as their own Bubby penguins in place of user icons and emojis.",
            },
            {
                icon: Receipt,
                tag: "better",
                text: "Expenses are grouped by day, with month ranges and multi-tag filters. Tap one to edit or delete it.",
                to: "/expenses",
            },
            {
                icon: SlidersHorizontal,
                tag: "better",
                text: "Edit Budget now splits into Allocations and Income tabs, with a flatter category list in % or S$.",
                to: "/budget",
            },
            {
                icon: PartyPopper,
                tag: "better",
                text: "The app is now Budget Bubbies, with a simpler Spend button and a tidier desktop sidebar.",
            },
            {
                icon: Wallet,
                tag: "fixed",
                text: "Spendable now counts uncategorised recurring costs, and surplus banks only finished months with spending.",
                to: "/budget",
            },
            {
                icon: Bell,
                tag: "fixed",
                text: "Notification and chat panel headers are tidier, with a slimmer notification scrollbar on desktop.",
            },
        ],
    },
    {
        version: "0.8.2",
        date: "2026-11-30",
        headline: "Tidier Home header",
        items: [
            {
                icon: Home,
                tag: "better",
                text: "The Home greeting now fills wide screens and fades gently as you scroll, with a slimmer scrollbar on desktop.",
                to: "/",
            },
            {
                icon: RefreshCw,
                tag: "fixed",
                text: "Pulling to refresh on Home no longer leaves a gap in the header or covers your greeting.",
                to: "/",
            },
            {
                icon: Smartphone,
                tag: "fixed",
                text: "Your phone status bar now matches the colour of the header or side panel you are viewing.",
            },
        ],
    },
    {
        version: "0.8.1",
        date: "2026-11-30",
        headline: "Minor UI bug fixes",
        items: [
            {
                icon: Smartphone,
                tag: "fixed",
                text: "Phone back gestures now close pop-ups and sheets cleanly, and mobile sheets share a tidier layout.",
            },
            {
                icon: ListFilter,
                tag: "fixed",
                text: "Individual expenses view hides the payer filter and sort so you only see options that apply.",
                to: "/expenses",
            },
        ],
    },
    {
        version: "0.8.0",
        date: "2026-11-29",
        headline: "Home alerts & Bubby snacks",
        items: [
            {
                icon: Home,
                tag: "new",
                text: "Home now greets you with an alerts carousel, your latest five expenses and a quick Budget link.",
                to: "/dashboard",
            },
            {
                icon: Cookie,
                tag: "new",
                text: "Tap Bubby in the header to check tasks, or feed Bubby snacks that sync across your household.",
            },
            {
                icon: Wallet,
                tag: "better",
                text: "Accounts now show bank logos, balance changes and drag-to-reorder rows.",
                to: "/accounts",
            },
            {
                icon: Receipt,
                tag: "better",
                text: "Expenses has new summary cards, a trend chart up top, tag chips and tidier pagination on phones.",
                to: "/expenses",
            },
            {
                icon: Target,
                tag: "better",
                text: "Match a goal target to your actual spend, and see goal-linked costs on Projection and Recurring.",
                to: "/goals",
            },
            {
                icon: Bell,
                tag: "better",
                text: "Payday reminders nudge your household to fund allocations, and Auto-logged shows only your own captures.",
                to: "/inbox",
            },
            {
                icon: CalendarClock,
                tag: "fixed",
                text: "Goal-linked recurring items save reliably and use their start dates in the renewal calendar.",
                to: "/recurring",
            },
            {
                icon: Smartphone,
                tag: "fixed",
                text: "Add Expense keeps typed text safe, and the iOS header no longer sits under the status bar.",
            },
            {
                icon: Moon,
                tag: "fixed",
                text: "Better dark mode contrast, cleaner Card Payments buttons and cents shown on actual amounts.",
            },
        ],
    },
    {
        version: "0.7.0",
        date: "2026-11-26",
        headline: "Tidier everywhere",
        items: [
            {
                icon: ListFilter,
                tag: "new",
                text: "Filter your expenses by several categories at once.",
                to: "/expenses",
            },
            {
                icon: Settings,
                tag: "better",
                text: "Settings now has its own page, grouped so things are easier to find.",
                to: "/settings",
            },
            {
                icon: ChevronsUpDown,
                tag: "better",
                text: "New dropdowns slide up from the bottom on phones, and long lists can be searched.",
            },
            {
                icon: Wallet,
                tag: "better",
                text: "Update Balances fits more accounts on screen and shows how much each one changed.",
                to: "/accounts",
            },
            {
                icon: CreditCard,
                tag: "better",
                text: "Adding accounts and cards is simpler, and you can type any bank name for a card.",
                to: "/accounts",
            },
            {
                icon: ShieldCheck,
                tag: "fixed",
                text: "Home now matches Budget, showing when your Buffer covers an overspend.",
                to: "/dashboard",
            },
            {
                icon: Smartphone,
                tag: "fixed",
                text: "The push notification setting now fits neatly on phone screens.",
            },
        ],
    },
    {
        version: "0.6.0",
        date: "2026-11-25",
        headline: "Fresh tricks",
        items: [
            {
                icon: Sparkles,
                tag: "new",
                text: "Bubby now tells you what's new after each update. Find past notes in Settings.",
            },
            {
                icon: TrendingUp,
                tag: "new",
                text: "Every account shows a tiny trend line of its balance over the last six months.",
                to: "/accounts",
            },
            {
                icon: PartyPopper,
                tag: "new",
                text: "Bubby cheers when you log honestly, and going over budget gets calmer wording.",
                to: "/budget",
            },
            {
                icon: Bot,
                tag: "new",
                text: "Connect OpenRouter in a tap to chat with Bubby AI on free models.",
            },
            {
                icon: LayoutGrid,
                tag: "better",
                text: "Budget cards are tidier, and big amounts shrink to fit instead of spilling over.",
                to: "/budget",
            },
            {
                icon: RefreshCw,
                tag: "better",
                text: "If a save fails or data won't load, you'll see it, with a button to try again.",
            },
            {
                icon: Accessibility,
                tag: "better",
                text: "Bigger tap targets, easier-to-read small text and smoother keyboard focus in pop-ups.",
            },
            {
                icon: Zap,
                tag: "better",
                text: "The app opens a little faster.",
            },
            {
                icon: Bell,
                tag: "fixed",
                text: "Turning on notifications no longer gets stuck, and daily reminders arrive reliably.",
            },
            {
                icon: Hash,
                tag: "fixed",
                text: "Expense tags no longer double up as ##.",
            },
            {
                icon: ShieldCheck,
                tag: "fixed",
                text: "Tighter security, so only your household can ever see your data.",
            },
        ],
    },
];
