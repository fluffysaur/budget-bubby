# Budget Bubby - UI Reference

Loaded on demand from [AGENTS.md](../AGENTS.md). Read the relevant section before touching UI, styles or copy.

## 1. Tailwind CSS v4 Canonical Classes (`suggestCanonicalClasses`)

Always use canonical Tailwind v4 utilities rather than arbitrary values where standard or shorthand equivalents exist:

- **CSS Variables**: Always use the canonical shorthand `(--variable)` instead of `[var(--variable)]`:
    - `hover:text-(--text-ink)` (NOT `hover:text-[var(--text-ink)]`)
    - `bg-(--bg-card)` (NOT `bg-[var(--bg-card)]`)
    - `border-(--border-subtle)` (NOT `border-[var(--border-subtle)]`)
    - Use theme pastel tokens: `bg-(--pastel-lilac-light)`, `bg-(--pastel-butter-light)`, `bg-(--pastel-mint-light)`, `bg-(--pastel-coral-light)`, `bg-(--pastel-pink-light)`.
    - Never use hardcoded arbitrary hex color values (e.g. `bg-[#dfc2ff]` or `bg-[#ffe999]`) when theme CSS variables exist.
- **Theme Shadow Utilities**: Theme shadows defined in `@theme` must be written directly as utility classes rather than wrapped in variable parens:
    - `shadow-slab`, `shadow-dock` (NOT `shadow-(--shadow-slab)`)
- **Borders**: Use standard border width tokens:
    - `border` for soft hairlines; `border-2` (NOT `border-[2px]` or `border-[1.5px]`)
    - `border-t-2` (NOT `border-t-[2px]`)
- **Z-Index & Integer Values**:
    - Use unbracketed integers directly: `z-9999` (NOT `z-[9999]`), `z-50` (NOT `z-[50]`).
- **Transforms & Press**:
    - `transition-press active:scale-[0.97]` on chips and tabs (`<Button>` brings its own 0.95), `active:scale-[0.94]` on round icon buttons, `active:scale-[0.99]` on rows and cards.
- **Grid Spacing & Dimensions**:
    - `min-w-40` (160px), `min-w-24` (96px), `max-w-25` (100px), `max-w-65` (260px) instead of arbitrary pixel brackets (`max-w-[260px]`).
- **Text Wrapping**:
    - Use `wrap-break-word` (NOT `break-words`) for `overflow-wrap: break-word`.
- **Icon Strokes**:
    - Use `stroke-3` (NOT `stroke-[3]`).
    - For fractional stroke widths on Lucide icons, use the SVG prop `strokeWidth={2.5}` instead of arbitrary classes like `stroke-[2.5]`.
- **Display Properties**:
    - Never mix conflicting display classes (e.g. `block` and `flex` on the same element). If aligning icons and text within labels, use `flex items-center gap-1`.

## 3. Component Design & Overflow Guardrails

- **Card Titles & Descriptions**: Any variable-length text (insurance policies, expense items, bank accounts, budget categories) must use `<TruncatedText text={name} />`.
- **Flex Layout Defense**: When building list rows with badges or amounts:
    - Text container must have `min-w-0 flex-1`.
    - Badges and numeric amounts must have `shrink-0`.
- **Interaction Contract**:
    - Desktop: Hover reveals full title in floating popover.
    - Mobile: Tap toggles popover open/closed; outside tap dismisses.


## 5. UI System, Reusable Primitives & Usability Standards

### A. Design System & Token Discipline

Budget Bubby uses soft white slabs on "Blush Warm Oat" (light) and "Cozy Plum Espresso" (dark), with sorbet accents and flat peony for the main action:

- **Slabs**: `rounded-[22px] border border-(--border-slab) bg-(--bg-card) shadow-slab`, which is what `<Card>` renders. `--border-slab` is transparent in light and a hairline in dark. Rows inside a slab are split by `divide-(--border-subtle)` hairlines. No box inside a box.
- **Floating chrome**: `shadow-dock` for the bottom dock, dropdowns, sheets and drawers.
- **Buttons are flat**: no gloss, border or shadow. Only three fills: `--button-main` (peony) for the main action and the Add button, `--control` for everything else, `--button-danger` (pale coral) for deleting. Labels are ink, except on `--button-main`, which takes `--button-main-ink`, and on delete, which takes `--button-danger-ink`. Keep fills pale: a strong colour behind near-black words is hard to read. Only the bold App Themes have a deep main button, and `--button-main-ink` turns white for them.
- **`--control`**: the neutral fill. It is white on the page and on tinted panels, and warm oat (`--oat`) inside anything with `bg-(--bg-card)`, so a neutral button always shows. `src/index.css` switches it; components only write `bg-(--control)`. Use `bg-(--oat)` directly only for tab tracks and sheet close buttons.
- **Selected**: `--selected` (fill) and `--selected-light` (open row, tile), lilac by default. Never use them for something that is only tappable, and never use `--pastel-lilac*` for a selected state: that one is decoration and does not follow the App Theme.
- **App Theme**: each phone picks Peony (`:root`), Lilac, Honey, Ocean, Pine or Slate. `src/lib/accent.ts` stores it and sets `data-accent` on `<html>`; the blocks in `src/index.css` recolour everything except Peony's look: page, cards, text, buttons, selected states, lilac and pink decoration, the spend bar and the sky. "Over" is brick red in all but Peony and Lilac. On track, near, set aside, category colours and the piggy bank stay the same. They also override the `purple-*`, `pink-*` and `violet-*` palette steps used for text on tints, so a new step needs adding there. Every token in a light block needs a dark value too. `tests/themeContrast.test.ts` checks every theme in both modes.
- **Bold themes**: Slate, Ocean and Pine (`BOLD_THEMES` in `src/lib/personalColours`) have deep buttons, flat stickers and no clouds or sparkles. Use the `bold:` variant for shape or decoration, such as `bold:hidden`, and tokens for colour. On Home a solid `--home-block` ends 2rem behind the notification card: text or meters straight on it go inside `.on-home-block`, and cards on it need nothing. Section pages open on a fade of the theme colour instead of butter, peach or mint.
- **My Bubby**: a person's own colour (scarf, initial, perspective switcher) comes from `scarfFor(member, members)` in `src/lib/personalColours.ts`. Never colour a member by their position in the list. Undefined means no scarf: use `--oat` with ink. Both picks live in `ColoursSheet`, opened with the `colours:open` event. To offer them elsewhere, reuse `ColourRows` with `useColourPicker(active)`, keeping the hook in the part that stays mounted so a late save failure is still reported.
- **One Bubby**: your own Bubby is never on Home twice. Anything that takes Bubby elsewhere on the page calls `setBubbyAway(true)` (`src/lib/bubby/away.ts`), which empties the greeting and the header slot, and `false` when done. `UpdateNudge` does this.
- **Form fields**: `border-(--border-field)` (3:1 against the page and cards) via `fieldClass()`.
- **Tones**: `--tone-ok` / `near` / `over` fills, each with `-bg`, `-text` and `-rim`. Tone and wash tokens carry their own dark values: never add `dark:bg-emerald-950/40`-style overrides on top.
- **Washes and pills**: `--wash-food|groceries|transport|fun|bills` for soft callout backgrounds, `--pill-home|spend|accounts|plan` for the active section. Both take `text-(--text-ink)`. Meters (`MeterBar`, `StackedBar`, Bubby bars) use flat 2D pastel gradients (`--bar-grad-*`) with no inset 3D track shadows; cards and miles in a `StackedBar` use `--bar-grad-lilac`.
- **Section sky**: Every Spend, Accounts and Plan page on phones opens on a fade of its section colour (butter, peach, mint) with two still clouds, running up behind the header. `App` renders `SectionSky` once as the page backdrop and sets `data-section`, which picks `--band-tint`; pages add no wash of their own. A pill or badge that sits on it uses `bg-(--bg-card)`, not the section's own pill colour. Home keeps its hero band.
- **Open hero**: on Home the one-line greeting and Left to Spend sit straight on the band, with no slab around them, then the one-notification slot. Categories follow below the band as a grid of tiles. By day the band carries a few `animate-hero-sparkle` sparkles. Other pages lead with their main figure, label and meter straight on the page too, with no slab (Piggy keeps its centred slab).
- **Home band**: `--band-*` are gradients over the theme's `--sky-*` stops, so use `bg-(image:--band-bg)` inside an element with `data-band`. `--band-tint` is the matching solid colour (status bar, veil).
- **White on white**: `--border-slab` is transparent in light, so a card inside a white sheet or modal uses `border-(--border-subtle)` and no shadow.
- **Chips**: `<FilterChip />`, or `CHIP_CLASS` with `CHIP_ON` / `CHIP_OFF` from `src/components/ui/chipStyles` when a chip needs its own content. Selected is `--selected` with no outline.
- **Tabs**: `<SegmentedTabs />`: an oat track with a raised `--tab-on` pill (white, lighter plum in dark) on the selected tab. Small toggles use the same pair.
- **Guard**: `tests/StyleGuard.test.ts` fails on the pre-0.15 look (ink outlines, hard offset shadows, press shifts, satin buttons, outlined selected chips), hex colours outside artwork and presets, grey dark overrides and `·`.
- **Theme Tokens**: Always prefer project tokens:
    - Backgrounds: `bg-(--bg-canvas)`, `bg-(--bg-cream)`, `bg-(--bg-card)`.
    - Text: `text-(--text-ink)`, `text-(--text-muted)`, `text-(--text-faint)`.
    - Pastel Accents: `bg-(--pastel-lilac-light)`, `bg-(--pastel-butter-light)`, `bg-(--pastel-mint-light)`, `bg-(--pastel-coral-light)`, `bg-(--pastel-pink-light)`.

### B. Mandatory Reusable Primitives (Zero Reinventing the Wheel)

Never roll custom raw containers, ad-hoc dialogs, or handwritten alert boxes when standard primitives exist in `src/components/ui/`:

- **Alert Banners**: Always use `<Alert variant="danger" | "warning" | "info" | "success" title={...}>{children}</Alert>` for form error messages, validation warnings, and feedback banners. Never write inline ad-hoc alert containers (e.g. `p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700`).
- **Confirmation Dialogs**: Always use `<ConfirmModal isOpen={...} onClose={...} onConfirm={...} title="..." variant="danger" | "warning" | "primary" />` for deletion confirmations and destructive state transitions. Handlers passed to `onConfirm` must be `async`, must `await` the operation (or mutation), and must only invoke `onClose()` upon successful completion. This ensures `<ConfirmModal />` displays its internal loading state during the operation and catches rejections into an in-modal alert without closing prematurely.
- **Category Badges**: Always use `<CategoryBadge name={...} color={...} icon={...} size="sm" | "md" />` for displaying category dots, icons, and labels.
- **Cards & Stats**: Use `<Card variant="..." elevation="tactile" | "sm" | "flat" | "subtle" />` and `<StatCard />`. `tactile` and `sm` are raised slabs; use `flat` for a hairline card inside a sheet or modal. Use the `footer`, `subtitle`, and `badge` props of `StatCard` for pacing/limits rather than building custom cards from scratch.
- **Buttons**: Always `<Button variant="primary" | "secondary" | "danger" | "ghost" size="sm" | "md" | "lg" | "icon-sm" | "icon-md" />`.
    - One `primary` per screen or sheet where possible. `secondary` for the rest, Cancel included. `ghost` for quiet links and row icons. `danger` only deletes or discards.
    - `lg` (52px) when it fills the width, `md` (48px) in form footers and pairs, `sm` (40px, 44px tap area) inline. All are 40px on `md+`. Don't override heights or text sizes. Labels grow with the phone's text size and wrap, so never add `whitespace-nowrap` or a fixed height.
    - `leftIcon` only where it helps: `+` on Add, pencil on Edit. None on Save, Cancel, Confirm or Delete.
- **Page toolbars**: `<ActionStrip>` with `<ActionStripButton icon count dot>` for three or four page actions, as on Expenses. On phones it is one strip with the icon above the word; on `md+` ordinary pills. `count` shows how many are active (Filter), `dot` that something is waiting (Settle, when money is owed; say so in `aria-label` too).
- **Dialogs & Modals**: Always `<AnimatedModal />` with `<ModalHeader />`, `<ModalBody />`, and `<ModalFooter />`. For on-demand detail use `variant="side-sheet" isDrawerOnMobile`: a bottom sheet on phones, a 390px right-hand drawer on `md+`.
- **Detail sheets**: Keep pages to the figures people check daily and put the rest behind a tap in `<DetailSheet title subtitle icon footer>` (it wraps the drawer above, and mounts its content only when open). Use `<DetailRows rows={[{ label, value }]} />` inside for label and value pairs. Examples: the category detail on Home, Filter, Trends and Settle on Expenses, and the `<BudgetInsights />` rows on Budget. Don't use it for forms: it never asks to discard changes.
- **Meters**: `<MeterBar />` for progress against a limit. For a budget in the current month pass `marker` from `getMonthPace()` (`src/lib/spendPace.ts`), a tick showing how far into the month it is; leave it out for other months. `<StackedBar size="md" />` shows how a total is split. Every bar and jar fills up, never drains. The figure beside a spend limit says what remains in whole dollars and a word, `S$180 left` or `S$15 over`, from `formatLeft()` (`src/lib/currency`), never a minus sign. A set-aside category keeps its jar and says `S$400 of S$646`, then `set aside` once full.
- **Set-aside tiles**: Tapping one, on Home or Budget, opens the set-aside sheet through `openSetAside()` (`src/lib/openSetAside`): log what is left in one tap with Undo, another amount, or change the monthly amount. `<SetAsideHost />` in `App` owns the sheet, because Home's card leaves once its last item is done.
- **Notifications**: one list per logged-in member, from `useNotifications()` (rules in `src/lib/notifications.ts`). Home shows the first, the bell shows all, both as `<NotificationRow />`. Add a new kind there instead of a banner or card on a page, and call them notifications, not alerts, in copy.
- **Captures to sort**: a notification, always first, plus the `<SortAlertCard />` bar on Expenses. Don't add another.
- **Spent and budget**: `<SpentOfBudget />` ("**S$188** / S$800") under a spending meter, with what's left as the bigger figure.
- **Badges & Indicators**: Always `<Badge variant="..." />`. Static badges/chips are not live regions; never use `role="status"`. Use `<span aria-label={...}>` or `<Badge />`. Short labels must remain clear (e.g. `Insur.`, not cryptic `Ins`).
- **Inputs & Selects**: Always `<Input />` and `<Select />`.
- **Sliders**: Always `<RangeSlider />`. It draws its own peony track and doesn't hijack scrolling; never set `accent-*` on it. A share of the budget uses `<ShareSlider />` instead: a chunky bar in the category's colour between − and +, where everything snaps to 5% (`src/lib/shareSteps`). Pair it with an S$ box for the exact amount, and show both % and S$. On a card's own sheet use `<ShareEditor />` with `usePlanEditors()`, which also shows what is left in Buffer.
- **Number fields**: Always `<CurrencyInput />` for money and `<NumberField />` for percentages, miles, days and counts; never `<Input type="number">`. `entry="cents"` (1250 becomes 12.50) for money that has moved: payments, statements, balances, bonuses. Leave it out for planned amounts: goals, budgets, salary, limits. `allowNegative` is for balances only. `onValueChange` gives a plain number string, so never store or parse the grouped text on screen (`parseFloat("1,250")` is 1). Use `sizeVariant="sm"` in dense rows. Add Expense keeps its own `<CentsFirstAmountInput />`. No quick-amount chips (S$5, S$10) in edit screens.
- **Keypad on touch screens**: Number fields never open the phone's keyboard on touch devices. `<KeypadDock />` (mounted once in `App`) docks our own keypad to the bottom while one has focus, and types through real key events, so a field needs no extra wiring. `data-keypad-title` sets its heading (default: the label), and `data-keypad-next="true"` swaps Done for Next, which sends Enter. Add `keypad-hides` to a list's `ModalFooter` to give the rows its space, and `data-keypad-row` to the element that must stay in view. Desktop keeps typing.
- **No keyboard on open**: Never let a screen open a keyboard by itself on touch. `<AnimatedModal>` already skips typing fields for its first focus; gate any other `autoFocus` with `!isTouchDevice()` (`src/lib/keypad`), unless the user tapped to open that very field. Add Expense for a new expense is the one exception, and it opens our keypad, not the phone's.
- **Lists of amounts** (Update Balances, Edit Budget, Bulk Add): rows are plain text until tapped, so scrolling can't change one. A tapped row opens in place, ready to type, and Enter or Next opens the one after. Put `data-tap-list` on the list, and `data-tap-row` plus `data-open` on each row, to fade the others.
- **Undo after a one-tap save**: `<UndoToast />`. Anything saved without a form in between needs one.
- **Currency & Numbers**: Use `<CurrencyText amount={...} />` or `formatSGD(...)`. Amounts use the heading font with tabular figures (`font-num`); plain `font-mono` is only for card digits, the version string, tokens and code.
- **Main figure**: one per page, `<CurrencyText size="page" />` (`home` on Home), inside an `@container` so long values shrink to one line. `hero` is the smaller headline inside sheets.
- **Cents vs whole dollars**: actual amounts use `formatSGD` (cents). Plans, estimates, averages, limits and shortfalls use `formatSGDEstimate` (whole dollars; shortfalls via `ceilToDollar`). Goal targets use `formatSGDTarget`. `formatSGDCompact` only on chart axes.
- **Tooltips & Popovers**: Always `<TooltipPopover />` for definitions or contextual calculations.
- **Overflow Protection**: Always wrap dynamic labels with `<TruncatedText text={...} />`.
- **No `·` separators**: Never join facts with ` · `. For a row of facts use `<MetaList items={[...]} />` (1px hairline rules, wraps without stray rules, `nowrap` for one-line headers) with `<MetaFigure>` around the numbers. For label + value use a muted label and a bold value (`Statement <span className="text-(--text-ink)">Oct</span>`), not `Statement · Oct`. In single-line flex rows or pills use `<MetaRule />`. Counts on buttons and banners go in a small badge, not after a dot. Plain-text-only strings (`title=`, `aria-label`) use `/`, `,` or `for`.

### C. Shared Utilities, Constants & Logic (Zero Redundancy)

Never re-declare shared constants or calculations locally across feature modules:

- **Month Names**: Always import `MONTH_NAMES_SHORT` or `MONTH_NAMES_FULL` (or the canonical `MONTH_NAMES` alias) from `src/lib/dateUtils`. Never re-declare `const MONTH_NAMES = ['Jan', 'Feb', ...]`.
- **Category Presets & Icons**: Always import `PRESET_COLORS`, `PRESET_ICONS`, and `getCategoryIconComponent` from `src/lib/categoryPresets`. Never recreate color lists or icon mapping tables in modals.
- **Header Bubby**: `size="portrait"` on `Bubby` and `BubbyEgg` is the head-and-shoulders close-up for a round button. It fills its parent, which must be `relative overflow-hidden`, and leaves out the tummy rumble and "miss you" sign. Use the whole penguin everywhere else.
- **Artwork** (Bubby, eggs, snacks, Sort scenes, piggy bank, logo): drawn like the app icon, with a white sticker edge round the whole shape and no black outlines (`whatsNew/OldBubby` keeps the pre-0.15 look on purpose, for the welcome). Colours live in `src/lib/bubby/anchors.ts`: `EDGE` for the edge, `shade(colour)` for details on top of a colour, `INK` for eyes and text only. New SVG art goes inside `<StickerEdge width>` (`src/components/ui/stickers/StickerEdge`), about 34 units on a 512 grid or 8 on 64. The edge vanishes on white cards, so tint pale shapes or give them a soft rim.
- **Stickers**: An icon that names something (a category, menu page, alert, setting or empty state) is `<StickerIcon icon={LucideIcon} />` from `src/components/ui/stickers/StickerIcon`. A category's sticker always sits in `<StickerChip icon tint />` (`src/components/ui/stickers/StickerChip`), a rounded chip washed with its colour through `stickerWash()`, in cards, rows, pickers and sheets alike; other stickers sit without a tinted tile behind them. Sizes: `h-8 w-8` in rows (default), `h-5.5 w-5.5` beside a name, `h-6 w-6` in pickers, `h-14 w-14` as an empty state's `illustration`. A category's sticker also takes `tint={category.color}`, which softens that colour onto its main part (`STICKER_TINT_PART`, required for every `PRESET_ICONS` entry); goals, menus, alerts and settings pass no tint. Navigation uses the sticker on the active page and `variant="line"` elsewhere. Actions (arrows, plus, close, search, help), the top bar and icons inside buttons or pills stay plain lucide icons. Drawings live in `stickerArt.ts`, keyed by lucide icon; an icon without one falls back to the plain icon, and every `PRESET_ICONS` entry must have one.
- **Allocation Auto-Balancing**: Always use `autoBalanceAllocations` from `src/lib/financialFormulas` to adjust unlocked category percentages proportionally to sum to 100%.
- **DOM & Dirty Checking**: Always use `checkContainerDirty` and `findScrollableAncestor` from `src/lib/domUtils`.
- **Validation**: Validate form input with a Zod schema in `src/lib/schemas/<domain>.ts`, with each message written in the schema. Show errors inline with `useFieldErrors(INLINE_FIELDS)` from `src/hooks/useFieldErrors`. On submit, call `schema.safeParse(form)`, then `report(result.error, form)`. Pass `errors.<key>` to each field's `error` prop and call `clear("<key>")` in its `onChange`. The `Alert` shows only mutation failures and `formError`, which holds errors for keys with no inline field. Put `noValidate` on the `<form>` so native bubbles don't pre-empt the schema. Form state holds strings, so parse numbers with the helpers in `src/lib/schemas/shared.ts`, never `z.coerce.number()` (it turns `""` into 0). Read `localStorage` JSON through `readJson`/`parseJson` from `src/lib/schemas/storage`. Each schema gets a test in `src/lib/schemas/__tests__/`.

### D. Usability & User Experience Defaults

- **Touch & Accessibility**: Minimum touch target height `min-h-11` (or `h-10` compact) with press feedback (`transition-press` and `active:scale-*`).
- **Row & Card Action Icons**: Use a `›` chevron (`ChevronRight`) vertically centred on the right when tapping the whole row or card opens something; reserve the `✎` pencil (`Pencil`) for a separate edit button only.
- **Text hierarchy (amounts lead)**: Only the main amount of a row or tile is bold and dark, so it is what people see first. Body text is medium (500) by default, so small text needs no weight class.

    | Text | Classes |
    |---|---|
    | Page figure | `<CurrencyText size="page" />` (extra bold) |
    | Main amount of a row or tile, even at S$0 | `font-bold text-(--text-ink)` |
    | Supporting amount ("of S$X", section totals) | `font-semibold text-(--text-muted)` |
    | Name of a row or tile | `font-semibold text-(--text-ink)` |
    | Small text: dates, categories, helper text | `text-(--text-muted)` |
    | Section title | `section-title` (small grey capitals) |
    | Field label | `text-xs font-bold uppercase tracking-wider text-(--text-muted)` |
    | Button, selected tab or chip | `font-bold`; idle ones `font-semibold` |
    | Pill, status text, text link | `font-semibold` |

    Colour marks only what needs action. Never use `font-black`: the fonts stop at 800, so use `font-extrabold`, and only for figures and titles of `text-xl` or larger. Amounts can't go lighter than `font-semibold`, because the heading font starts at 600.
- **Sensory & Visual Feedback**: For positive financial milestones (e.g., month-end surplus sweep, reaching a savings goal), trigger celebratory feedback (confetti and soft chime sound effects via `playSuccessSound()`).
- **Tap feedback**: Every tap answers, and small actions stay small. The ladder in `src/lib/delight/feedback.ts` runs whisper (open, close), tap (tab, chip, switch, keypad), action (add button, save, edit), reward (expense logged, bill paid), celebration (goal complete, inbox zero), plus a careful cue for delete and errors.
    - `tapFeedback` gives every button, link and switch a whisper or tap by itself, so a new control needs no wiring. Call `feedback.routine(kind)` only when the action deserves more; its cue then replaces the automatic one. `data-feel="<kind>"` picks another automatic cue and `data-feel="none"` silences it.
    - In new code go through `feedback`, not `haptics.*` or `play*` directly; keep those for gestures such as a drag passing its threshold. Scrolling, typing and disabled controls stay silent.
    - "UI Tap Sounds" silences everyday taps. Rewards, celebrations, delete and errors follow the main sound switch only.
- **Actionable Notification & Banner UX**:
    - **Scannable Copy**: Keep banner headlines short and metric-focused (e.g., `S$X,XXX unspent from [Month] budget`) paired with a single actionable subtitle.
    - **Meaningful Actions Over Generic 'X'**: For financial milestone or rollover banners, avoid passive dismiss ('X') buttons. Provide dual explicit actions (e.g., primary `Sweep to Goals` and secondary `Bank as Surplus`).
    - **Reserve Confirmation**: Actions that bank or defer funds must provide a clear confirmation modal explaining the reserve cushion benefit and destination.
- **Responsive Layout**: Always provide mobile-first responsive grid defaults (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-4`).

### E. Motion & Animation

- **Which tool:**
    - Use `motion` (Framer Motion, imported from `motion/react`) for anything with an exit or layout animation: route and tab changes, toasts, popovers, sheets, list rows added or removed, and shared indicators.
    - Use the CSS tokens and utilities for press, hover, progress fills and colour changes.
- **Bundle:** Use `m.*` components inside the app-wide `<LazyMotion features={domAnimation} strict>`. Never import `motion.*` directly, since `strict` rejects it.
- **Presets, never ad-hoc values:**
    - Reuse the presets in `src/lib/motion.ts` (`fadeRise`, `pop`, `collapse`, `listItem`).
    - Use the easing tokens (`--ease-out-soft`, `--ease-in-fast`, `--ease-spring`) and duration tokens (`--duration-instant/fast/base/slow`).
    - Never add a new cubic-bezier or a one-off duration.
- **CSS utilities:** `.animate-enter`, `.animate-pop`, `.transition-press` and `.progress-fill`. Never use `animate-in` / `fade-in` / `slide-in-from-*`: no plugin defines them, so they do nothing.
- **Property choice:**
    - Animate `transform` and `opacity` only. Height is the exception: animate it only through the `collapse` preset.
    - Never use `transition-all`. List the properties instead (`transition-colors`, `.transition-press`).
- **Reduced motion:**
    - Every animation must respect `prefers-reduced-motion`.
    - `MotionConfig reducedMotion="user"` covers `motion`. The global CSS rule covers CSS, and plays endless animations once.
    - Any JS-driven motion (smooth scroll, drag, pull-to-refresh) must check `matchMedia("(prefers-reduced-motion: reduce)")`.
- **No layout shift:**
    - Conditional banners and cards animate their height in and out through `collapse`. They never pop into the page flow.
    - Async content keeps its previous data visible (`placeholderData: keepPreviousData`) instead of falling back to a skeleton.
    - Numbers use `tabular-nums`.
- **Viewport:** The document never scrolls. A full screen is `h-full` and scrolls its own container; a taller page leaves the header under the iOS status bar. Fixed overlays use `dvh`; never use `h-screen` or `min-h-screen`. Fixed elements near the screen edges add `env(safe-area-inset-*)`.
- **App name and icon:** The app is Budget Bubby; "Bubbies" only means two penguins. `public/icon.svg` is the icon artwork and `public/favicon.svg` its closer crop for tabs. `pwa-*.png`, `apple-touch-icon.png` and `favicon.ico` are rendered from them (the maskable one is shrunk to 84% so round Android crops keep the coin). After changing one, bump `?v=` in `index.html`, `vite.config.ts` and `public/manifest.json`, or phones keep the old icon.
- **App chrome:** The header floats over `main`, which pads itself by `--main-inset` (the header height, 0 on phone Settings). `HeaderVeil` (plain gradients, no decoration) fades in on scroll. Sticky elements inside `main` already sit below the header. On phones a section's inner page has one header row (back link with the page name as the only `h1`, docked month pill, view switcher), so it renders no `PageHeader`; the view switcher is a small pill on every phone page (people icon or the member's initial, plus a chevron), left on tab pages and right on inner pages. Bubby's icon only ever opens Bubby, so it appears on tab pages only and never stands for the view; the bell stays mounted but hidden there. The phone dock floats too: `main` keeps `7rem` plus the safe area clear below, and toasts sit at `bottom-[calc(6.5rem+env(safe-area-inset-bottom,0px))]`.
- **Never slower:** Navigation never waits for an exit animation to finish. Keep enter animations at 220ms or less.

## 6. Microcopy, UX Writing & Brevity Guidelines (`conciseCopyRule`)

Always maintain a direct, functional, and concise editorial style across all UI text:

- **Direct & Functional Naming**: Strip explanatory clauses from UI headers and labels. Prefer punchy nouns or active verbs:
    - Prefer `Bonus Splitter` over `Bonus Allocation Calculator`.
    - Prefer `Subscriptions` over `Auto-Deducted Monthly Subscriptions`.
    - Prefer `Sweep Surplus` over `Sweep Unspent Surplus`.
    - Prefer `Income Flow` over `Monthly CPF & Take-Home Flow`.
    - Prefer `Spend Trends` over `Monthly Spend Trends & Averages`.
    - Prefer `Add Expense` over `Quick Add Expense`.
- **Aggressive Header & Action Brevity**: Keep page headers, card titles, and primary action buttons to 1–3 punchy words (e.g. `Budget`, `Expenses`, `Accounts`, `Goals`, `Loans`, `Recurring`, `Save`, `Bank Surplus`, `Update Balances`).
- **StatCard & Metric Subtitles**: Limit subtitles to short data tokens (e.g. `12 transactions`, `S$450 remaining`, `5% of budget`), never full conversational sentences or filler phrases.
- **Empty States Formula**: Always follow the formula:
    - **Title**: Exactly 2 words (e.g. `No Accounts`, `No Goals`, `No Loans`).
    - **Prompt**: Exactly 1 concise action prompt sentence (e.g. `Add an account to start tracking balances.`).
    - **Action**: 1 primary direct CTA button.
    - **Unbuilt features**: leave them out of menus and tabs rather than showing a placeholder.
- **Progressive Disclosure**: Keep high-level views uncluttered. Do not place multi-sentence explanatory paragraphs on primary page dashboards; offload deep background rules or calculation logic into `<TooltipPopover>` or collapsible sections.
- **Notification & Alert Copy**:
    - **Notification Settings**: Keep toggle descriptions under 8 words (e.g. `Remind before credit card statement due date`, `Daily 6 PM reminder to log spending`).
    - **Alert Banners**: Metric-focused headline ≤ 6 words paired with a single concise actionable subtitle.
    - **Clamped Values**: Use clamped values in copy when business rules adjust dates/amounts (e.g. day 30 in short months).
- **One Figure, One Representation**:
    - Show each figure once.
    - When a bar or ring is shown, pair it with **one** amount, usually what's left.
    - Spending meters are the exception: what's left is the main figure, with `<SpentOfBudget />` small under the bar.
    - Don't also print the %. Colour and the visual carry the status.
    - Put other figures (%, pace) behind a tap `<TooltipPopover>`.
    - Prefer the shared visuals (`MeterBar`, `ProgressRing`, `Sparkline`, `DeltaBadge`, `Badge` status variants) over extra numbers or labels.

