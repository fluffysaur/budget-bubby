/**
 * Drawings behind <StickerIcon />, in the style of Bubby's snacks (SnackArt).
 * Each is keyed by the lucide icon it stands in for, so menus, categories and
 * settings keep passing lucide icons around. All sit on a 64x64 grid.
 */

import {
    ArrowDownWideNarrow,
    Bell,
    BookOpen,
    CalendarClock,
    Car,
    ChartLine,
    ChartPie,
    Coffee,
    Coins,
    Compass,
    CreditCard,
    Flame,
    Gift,
    Heart,
    House,
    Landmark,
    Moon,
    PiggyBank,
    Plane,
    Receipt,
    ReceiptText,
    Repeat,
    Route,
    Shield,
    ShoppingBag,
    SlidersHorizontal,
    Smartphone,
    Sparkles,
    Sun,
    Tag,
    Target,
    TrendingUp,
    TriangleAlert,
    Trophy,
    Users,
    Utensils,
    Vibrate,
    Volume2,
    Wallet,
    Wifi,
    type LucideIcon,
} from "lucide-react";

export const STICKER_PAINT = {
    /* Pink and lilac follow the App Theme (index.css); the piggy never does */
    pink: "var(--sticker-pink, #f9a8d4)",
    piggy: "#fbbfe0",
    butter: "#fbe58a",
    mint: "#a7f0c2",
    sky: "#a9d3f5",
    lilac: "var(--sticker-lilac, #d9b8fb)",
    coral: "#ffab96",
    brown: "#d9b38c",
    cream: "#fff6e5",
    white: "#ffffff",
} as const;

export type StickerPaint = keyof typeof STICKER_PAINT;

/** One shape, painted in order. No `fill` means a line only. */
export type StickerShape = {
    fill?: StickerPaint;
    /** Line width, when it differs from the default. */
    width?: number;
} & (
    | { d: string }
    | { circle: [cx: number, cy: number, r: number] }
    | { ellipse: [cx: number, cy: number, rx: number, ry: number] }
    | { rect: [x: number, y: number, w: number, h: number, rx: number] }
    /** A solid ink dot, such as an eye. */
    | { dot: [cx: number, cy: number, r: number] }
    /** A rosy cheek, with no outline. Left out of the plain outline. */
    | { cheek: [cx: number, cy: number, rx: number, ry: number] }
);

export const STICKER_ART: ReadonlyMap<LucideIcon, readonly StickerShape[]> =
    new Map<LucideIcon, readonly StickerShape[]>([
        [
            Utensils,
            [
                {
                    d: "M20 18c-3-4 3-6 0-10M32 18c-3-4 3-6 0-10M44 18c-3-4 3-6 0-10",
                },
                { d: "M6 28h52c0 16-10 28-26 28S6 44 6 28Z", fill: "butter" },
                { d: "M4 28h56" },
            ],
        ],
        [
            Sparkles,
            [
                {
                    d: "M32 5c3 14 9 21 26 25-17 4-23 12-26 28-3-16-9-24-26-28 17-4 23-11 26-25Z",
                    fill: "pink",
                },
            ],
        ],
        [
            Car,
            [
                {
                    d: "M8 40v-8c0-4 3-6 7-7l5-11c1-2 3-3 5-3h14c2 0 4 1 5 3l5 11c4 1 7 3 7 7v8c0 3-2 5-5 5H13c-3 0-5-2-5-5Z",
                    fill: "sky",
                },
                { d: "M19 25l3-8h20l3 8Z", fill: "white" },
                { circle: [19, 47, 6], fill: "cream" },
                { circle: [45, 47, 6], fill: "cream" },
            ],
        ],
        [
            Shield,
            [
                {
                    d: "M32 6c7 5 14 7 22 7 1 22-5 36-22 45C15 49 9 35 10 13c8 0 15-2 22-7Z",
                    fill: "mint",
                },
            ],
        ],
        [
            TrendingUp,
            [
                { d: "M32 40V24" },
                {
                    d: "M32 26c-2-12-12-16-22-14 0 12 10 18 22 14Z",
                    fill: "mint",
                },
                { d: "M32 22c1-10 10-15 20-13 0 11-9 17-20 13Z", fill: "mint" },
                {
                    d: "M14 38h36l-4 18c0 2-2 3-4 3H22c-2 0-4-1-4-3Z",
                    fill: "coral",
                },
            ],
        ],
        [
            PiggyBank,
            [
                { d: "M56 34c5.5.5 6.5-5.5 2.5-6.5" },
                { circle: [37, 11, 7], fill: "butter" },
                {
                    d: "M27.5 20.2C30.5 18.8 34 18 37.5 18 49 18 57 25.5 57 36c0 6-2.5 10.5-7 13.5V55c0 1.7-1 2.7-2.7 2.7h-3.6c-1.7 0-2.7-1-2.7-2.7v-2h-9v2c0 1.7-1 2.7-2.7 2.7h-3.6c-1.7 0-2.7-1-2.7-2.7v-5.5c-3-1.8-5.2-4-6.5-7H12c-2.7 0-4.5-1.5-4.5-4v-5c0-2.5 1.5-4 4-4h3.2c.8-1.7 1.8-3.2 3.1-4.5L14.8 14.5c-.3-2.8 1.3-3.8 3.7-2.8 4 1.6 7 4.5 9 8.5Z",
                    fill: "piggy",
                },
                { dot: [23.5, 33, 2.3] },
                { cheek: [26, 39.5, 3.2, 2.1] },
                { d: "M34 24.5c3-.7 6-.5 8.5.6", width: 3 },
            ],
        ],
        [
            Heart,
            [
                {
                    d: "M32 56C14 44 6 34 6 23 6 14 13 8 20 8c5 0 9 3 12 7 3-4 7-7 12-7 7 0 14 6 14 15 0 11-8 21-26 33Z",
                    fill: "coral",
                },
            ],
        ],
        [
            Tag,
            [
                {
                    d: "M8 10c0-2 1-3 3-3h20c2 0 3 1 4 2l21 21c2 2 2 5 0 7L38 55c-2 2-5 2-7 0L10 34c-1-1-2-2-2-4Z",
                    fill: "lilac",
                },
                { circle: [20, 19, 4], fill: "white" },
            ],
        ],
        [
            Gift,
            [
                { rect: [10, 28, 44, 30, 5], fill: "lilac" },
                { rect: [6, 18, 52, 12, 4], fill: "pink" },
                {
                    d: "M32 18c-14 0-16-12-8-12 5 0 8 6 8 12 0-6 3-12 8-12 8 0 6 12-8 12Z",
                    fill: "butter",
                },
            ],
        ],
        [
            ShoppingBag,
            [
                { d: "M22 24v-6c0-14 20-14 20 0v6" },
                {
                    d: "M12 20h40l4 34c0 3-2 5-5 5H13c-3 0-5-2-5-5Z",
                    fill: "pink",
                },
            ],
        ],
        [
            Coffee,
            [
                { d: "M24 14c-2-3 2-4 0-8M36 14c-2-3 2-4 0-8" },
                { d: "M46 26h5c10 0 10 18-2 18h-4" },
                {
                    d: "M10 20h38v24c0 8-5 14-12 14H22c-7 0-12-6-12-14Z",
                    fill: "brown",
                },
            ],
        ],
        [
            Plane,
            [
                {
                    d: "M58 8c-4-4-10-1-14 3l-9 9L12 14l-5 5 19 11-9 10-8-1-4 4 11 6 6 11 4-4-1-8 10-9 11 19 5-5-6-23 9-9c4-4 7-9 4-13Z",
                    fill: "sky",
                },
            ],
        ],
        [
            House,
            [
                { d: "M12 28v26c0 3 2 4 4 4h32c2 0 4-1 4-4V28", fill: "cream" },
                { d: "M5 31 29 9c2-2 4-2 6 0l24 22", fill: "coral" },
            ],
        ],
        [
            Wifi,
            [
                {
                    d: "M18 46c-9 0-13-6-13-12s5-11 11-11c2-9 9-14 17-14 9 0 16 6 17 14 6 1 10 6 10 11 0 7-5 12-12 12Z",
                    fill: "sky",
                },
            ],
        ],
        [
            Receipt,
            [
                {
                    d: "M13 7l6 5 7-5 6 5 7-5 6 5 6-5v50l-6-5-6 5-7-5-6 5-7-5-6 5Z",
                    fill: "butter",
                },
                { d: "M22 44h20" },
            ],
        ],
        [
            ReceiptText,
            [
                { rect: [5, 14, 54, 38, 7], fill: "coral" },
                { d: "M5 25h54", width: 7 },
            ],
        ],
        [
            Landmark,
            [
                { d: "M7 26 32 8l25 18Z", fill: "coral" },
                { rect: [11, 26, 42, 24, 1], fill: "cream" },
                { rect: [6, 49, 52, 8, 3], fill: "coral" },
                { d: "M17 31v14M47 31v14" },
            ],
        ],
        [
            Compass,
            [
                { circle: [32, 32, 25], fill: "mint" },
                { d: "M44 18 36 36 20 46l8-18Z", fill: "coral" },
                { circle: [32, 32, 2.4], fill: "white" },
            ],
        ],
        [
            ChartPie,
            [
                { circle: [31, 34, 23], fill: "lilac" },
                { d: "M36 7c12 1 21 10 22 22H36Z", fill: "butter" },
            ],
        ],
        [
            Wallet,
            [
                { d: "M12 18 42 7c3-1 5 1 5 3v8", fill: "mint" },
                { rect: [6, 17, 50, 40, 8], fill: "brown" },
                { d: "M60 31H46c-8 0-8 13 0 13h14Z", fill: "butter" },
                { dot: [47, 37.5, 1.6] },
            ],
        ],
        [
            Target,
            [
                { circle: [30, 34, 24], fill: "coral" },
                { circle: [30, 34, 15], fill: "white" },
                { circle: [30, 34, 6], fill: "coral" },
                { d: "M30 34 50 14M50 14V6l-7 7v8h8l7-7Z", fill: "butter" },
            ],
        ],
        [
            CalendarClock,
            [
                { rect: [8, 12, 48, 45, 8], fill: "white" },
                { d: "M8 26V20c0-5 3-8 8-8h32c5 0 8 3 8 8v6Z", fill: "pink" },
                { d: "M21 6v11M43 6v11" },
            ],
        ],
        [
            SlidersHorizontal,
            [
                { d: "M7 20h50M7 44h50" },
                { circle: [42, 20, 8], fill: "lilac" },
                { circle: [22, 44, 8], fill: "butter" },
            ],
        ],
        [
            Bell,
            [
                { d: "M26 52c1 8 11 8 12 0", fill: "coral" },
                {
                    d: "M8 49c6-6 6-12 7-22C16 15 23 8 32 8s16 7 17 19c1 10 1 16 7 22Z",
                    fill: "butter",
                },
            ],
        ],
        [
            Smartphone,
            [{ rect: [16, 5, 32, 54, 8], fill: "mint" }, { d: "M28 51h8" }],
        ],
        [
            TriangleAlert,
            [
                {
                    d: "M27 10c2-4 8-4 10 0l21 38c2 4-1 8-5 8H11c-4 0-7-4-5-8Z",
                    fill: "butter",
                },
                { d: "M32 24v14M32 47v.5" },
            ],
        ],
        [
            CreditCard,
            [
                { rect: [5, 14, 54, 38, 7], fill: "lilac" },
                { d: "M5 25h54", width: 7 },
            ],
        ],
        [
            Moon,
            [
                {
                    d: "M40 8C22 8 9 21 10 37c1 13 12 21 24 20 10-1 18-7 21-16-16 4-28-5-28-18 0-6 5-12 13-15Z",
                    fill: "butter",
                },
            ],
        ],
        [
            Volume2,
            [
                {
                    d: "M7 25h10l16-13v40L17 39H7c-2 0-3-1-3-3v-8c0-2 1-3 3-3Z",
                    fill: "mint",
                },
                { d: "M43 24c4 4 4 12 0 16M51 16c8 9 8 23 0 32" },
            ],
        ],
        [
            Vibrate,
            [
                { rect: [20, 7, 24, 50, 7], fill: "lilac" },
                {
                    d: "M29 48h6M10 21c-4 4 3 7 0 11s4 7 0 11M54 21c4 4-3 7 0 11s-4 7 0 11",
                },
            ],
        ],
        [
            Sun,
            [
                {
                    d: "M32 5v7M32 52v7M5 32h7M52 32h7M13 13l5 5M46 46l5 5M13 51l5-5M46 18l5-5",
                },
                { circle: [32, 32, 13], fill: "butter" },
            ],
        ],
        [
            Flame,
            [
                {
                    d: "M35 5c1 12 18 19 18 34 0 12-9 20-21 20s-21-8-21-20c0-9 6-13 8-21 4 2 6 5 7 9 6-5 9-13 9-22Z",
                    fill: "coral",
                },
                {
                    d: "M32 59c-6 0-10-4-10-10 0-5 6-8 9-13 5 4 11 7 11 13s-4 10-10 10Z",
                    fill: "butter",
                },
            ],
        ],
        [
            Users,
            [
                { circle: [44, 21, 8.5], fill: "sky" },
                { d: "M34 54c0-11 3-18 10-18 9 0 15 7 15 18Z", fill: "sky" },
                { circle: [23, 19, 10.5], fill: "pink" },
                { d: "M5 56c0-13 7-21 18-21s18 8 18 21Z", fill: "pink" },
            ],
        ],
        [
            BookOpen,
            [
                {
                    d: "M32 17C26 11 16 10 6 12v39c10-2 20-1 26 5 6-6 16-7 26-5V12c-10-2-20-1-26 5Z",
                    fill: "sky",
                },
                {
                    d: "M32 17v39M14 24c4 0 7 0 10 2M14 34c4 0 7 0 10 2M50 24c-4 0-7 0-10 2M50 34c-4 0-7 0-10 2",
                },
            ],
        ],
        [
            ArrowDownWideNarrow,
            [
                {
                    d: "M8 9h48c3 0 4 3 2 5L39 34v15l-14 8V34L6 14c-2-2-1-5 2-5Z",
                    fill: "lilac",
                },
                { d: "M17 20h30" },
            ],
        ],
        [
            ChartLine,
            [
                { rect: [6, 8, 52, 48, 8], fill: "mint" },
                { d: "M15 44 27 31l8 7 14-17M40 21h9v9" },
            ],
        ],
        [
            Coins,
            [
                { circle: [24, 24, 18], fill: "butter" },
                { d: "M24 16v16" },
                { circle: [41, 42, 16], fill: "butter" },
                { d: "M41 35v14" },
            ],
        ],
        [
            Trophy,
            [
                {
                    d: "M18 14H7c0 12 4 19 13 20M46 14h11c0 12-4 19-13 20M32 42v9",
                },
                {
                    d: "M17 7h30v17c0 11-6 18-15 18S17 35 17 24Z",
                    fill: "butter",
                },
                { rect: [19, 50, 26, 8, 3], fill: "coral" },
            ],
        ],
        [
            Repeat,
            [
                { circle: [32, 32, 26], fill: "sky" },
                {
                    d: "M18 30c1-7 7-11 14-11h11M37 12l7 7-7 7M46 34c-1 7-7 11-14 11H21M27 38l-7 7 7 7",
                },
            ],
        ],
        [
            Route,
            [
                { d: "M20 49h20c15 0 15-17 0-17H24c-15 0-15-17 0-17h20" },
                { circle: [14, 49, 8], fill: "mint" },
                { circle: [50, 15, 8], fill: "coral" },
            ],
        ],
    ]);

/** The part of each category drawing that takes the category's own colour. */
export const STICKER_TINT_PART: ReadonlyMap<LucideIcon, StickerPaint> = new Map<
    LucideIcon,
    StickerPaint
>([
    [Utensils, "butter"],
    [Sparkles, "pink"],
    [Car, "sky"],
    [ShoppingBag, "pink"],
    [Coffee, "brown"],
    [Plane, "sky"],
    [House, "coral"],
    [Wifi, "sky"],
    [TrendingUp, "coral"],
    [PiggyBank, "piggy"],
    [Heart, "coral"],
    [Shield, "mint"],
    [Gift, "lilac"],
    [Tag, "lilac"],
]);
