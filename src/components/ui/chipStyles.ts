/**
 * Shared look for every pill you pick from: filters, categories, members,
 * goal types. Lilac means "selected" and nothing else.
 */
export const CHIP_CLASS =
    "relative inline-flex min-h-9.5 cursor-pointer items-center justify-center gap-1.5 rounded-full border px-3.5 py-1 text-sm transition-press active:scale-[0.97] after:absolute after:inset-x-0 after:-inset-y-1 after:content-[''] focus:outline-none focus-visible:ring-2 focus-visible:ring-(--peony) disabled:cursor-not-allowed disabled:opacity-50";

export const CHIP_ON =
    "border-transparent bg-(--pastel-lilac) font-bold text-(--text-on-pastel)";

export const CHIP_OFF =
    "border-(--border-subtle) bg-(--bg-card) font-semibold text-(--text-ink) hover:border-(--border-field)";
