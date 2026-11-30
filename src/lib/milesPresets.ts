import type { MilesConversionRule, MilesPoolKind } from "../types/finance";

export interface AirlineProgramPreset {
    code: string;
    name: string;
    shortName: string;
    unitLabel: string;
    neverExpires: boolean;
    expiryNote: string;
}

export interface MilesPoolPreset {
    key: string;
    name: string;
    kind: MilesPoolKind;
    airlineCode?: string | null;
    unitLabel: string;
    neverExpires: boolean;
    conversionRules: MilesConversionRule[];
    notes?: string;
}

export const AIRLINE_PROGRAMS: AirlineProgramPreset[] = [
    {
        code: "KF",
        name: "Singapore Airlines KrisFlyer",
        shortName: "KrisFlyer",
        unitLabel: "miles",
        neverExpires: false,
        expiryNote: "Expires 36 months after crediting",
    },
    {
        code: "AM",
        name: "Cathay Asia Miles",
        shortName: "Asia Miles",
        unitLabel: "miles",
        neverExpires: false,
        expiryNote: "Activity-based (18 months)",
    },
    {
        code: "AVIOS",
        name: "British Airways / Qatar Avios",
        shortName: "Avios",
        unitLabel: "Avios",
        neverExpires: false,
        expiryNote: "Activity-based (36 months)",
    },
    {
        code: "EVA",
        name: "EVA Air Infinity MileageLands",
        shortName: "EVA Air",
        unitLabel: "miles",
        neverExpires: false,
        expiryNote: "Expires 36 months after crediting",
    },
    {
        code: "FB",
        name: "Air France-KLM Flying Blue",
        shortName: "Flying Blue",
        unitLabel: "miles",
        neverExpires: false,
        expiryNote: "Activity-based (24 months)",
    },
    {
        code: "JAL",
        name: "JAL Mileage Bank",
        shortName: "JAL",
        unitLabel: "miles",
        neverExpires: false,
        expiryNote: "Expires 36 months after crediting",
    },
];

export const BANK_MILES_PRESETS: MilesPoolPreset[] = [
    {
        key: "ocbc_90n",
        name: "OCBC 90°N",
        kind: "bank_points",
        unitLabel: "Travel$",
        neverExpires: true,
        conversionRules: [
            {
                airline_code: "KF",
                points_per_mile: 1,
                min_block_points: 1000,
                step_points: 1000,
                fee_sgd: 25,
            },
            {
                airline_code: "AM",
                points_per_mile: 1,
                min_block_points: 1000,
                step_points: 1000,
                fee_sgd: 25,
            },
            {
                airline_code: "AVIOS",
                points_per_mile: 1,
                min_block_points: 1000,
                step_points: 1000,
                fee_sgd: 25,
            },
            {
                airline_code: "EVA",
                points_per_mile: 1,
                min_block_points: 1000,
                step_points: 1000,
                fee_sgd: 25,
            },
            {
                airline_code: "FB",
                points_per_mile: 1,
                min_block_points: 1000,
                step_points: 1000,
                fee_sgd: 25,
            },
        ],
    },
    {
        key: "ocbc_dollars",
        name: "OCBC$",
        kind: "bank_points",
        unitLabel: "OCBC$",
        neverExpires: false,
        conversionRules: [
            {
                airline_code: "KF",
                points_per_mile: 2.5,
                min_block_points: 25000,
                step_points: 25000,
                fee_sgd: 25,
            },
            {
                airline_code: "AM",
                points_per_mile: 2.5,
                min_block_points: 25000,
                step_points: 25000,
                fee_sgd: 25,
            },
            {
                airline_code: "AVIOS",
                points_per_mile: 2.5,
                min_block_points: 25000,
                step_points: 25000,
                fee_sgd: 25,
            },
            {
                airline_code: "FB",
                points_per_mile: 2.5,
                min_block_points: 25000,
                step_points: 25000,
                fee_sgd: 25,
            },
        ],
    },
    {
        key: "citi_miles",
        name: "Citi Miles",
        kind: "bank_points",
        unitLabel: "Citi Miles",
        neverExpires: true,
        conversionRules: [
            {
                airline_code: "KF",
                points_per_mile: 1,
                min_block_points: 10000,
                step_points: 10000,
                fee_sgd: 27.25,
            },
            {
                airline_code: "AM",
                points_per_mile: 1,
                min_block_points: 10000,
                step_points: 10000,
                fee_sgd: 27.25,
            },
            {
                airline_code: "AVIOS",
                points_per_mile: 1,
                min_block_points: 10000,
                step_points: 10000,
                fee_sgd: 27.25,
            },
            {
                airline_code: "EVA",
                points_per_mile: 1,
                min_block_points: 10000,
                step_points: 10000,
                fee_sgd: 27.25,
            },
            {
                airline_code: "FB",
                points_per_mile: 1,
                min_block_points: 10000,
                step_points: 10000,
                fee_sgd: 27.25,
            },
            {
                airline_code: "JAL",
                points_per_mile: 1,
                min_block_points: 10000,
                step_points: 10000,
                fee_sgd: 27.25,
            },
        ],
    },
    {
        key: "citi_typ",
        name: "Citi ThankYou Points",
        kind: "bank_points",
        unitLabel: "TYP",
        neverExpires: true,
        conversionRules: [
            {
                airline_code: "KF",
                points_per_mile: 2.5,
                min_block_points: 25000,
                step_points: 25000,
                fee_sgd: 27.25,
            },
            {
                airline_code: "AM",
                points_per_mile: 2.5,
                min_block_points: 25000,
                step_points: 25000,
                fee_sgd: 27.25,
            },
            {
                airline_code: "AVIOS",
                points_per_mile: 2.5,
                min_block_points: 25000,
                step_points: 25000,
                fee_sgd: 27.25,
            },
            {
                airline_code: "EVA",
                points_per_mile: 2.5,
                min_block_points: 25000,
                step_points: 25000,
                fee_sgd: 27.25,
            },
            {
                airline_code: "FB",
                points_per_mile: 2.5,
                min_block_points: 25000,
                step_points: 25000,
                fee_sgd: 27.25,
            },
            {
                airline_code: "JAL",
                points_per_mile: 2.5,
                min_block_points: 25000,
                step_points: 25000,
                fee_sgd: 27.25,
            },
        ],
    },
    {
        key: "hsbc_rewards",
        name: "HSBC Reward Points",
        kind: "bank_points",
        unitLabel: "pts",
        neverExpires: false,
        conversionRules: [
            {
                airline_code: "KF",
                points_per_mile: 3,
                min_block_points: 30000,
                step_points: 6000,
                fee_sgd: 0,
            },
            {
                airline_code: "AM",
                points_per_mile: 2.5,
                min_block_points: 25000,
                step_points: 5000,
                fee_sgd: 0,
            },
            {
                airline_code: "AVIOS",
                points_per_mile: 2.5,
                min_block_points: 25000,
                step_points: 5000,
                fee_sgd: 0,
            },
            {
                airline_code: "EVA",
                points_per_mile: 2.5,
                min_block_points: 25000,
                step_points: 5000,
                fee_sgd: 0,
            },
            {
                airline_code: "FB",
                points_per_mile: 2.5,
                min_block_points: 25000,
                step_points: 5000,
                fee_sgd: 0,
            },
            {
                airline_code: "JAL",
                points_per_mile: 2.5,
                min_block_points: 25000,
                step_points: 5000,
                fee_sgd: 0,
            },
        ],
    },
    {
        key: "sc_360_t1",
        name: "Standard Chartered 360° (Tier 1)",
        kind: "bank_points",
        unitLabel: "pts",
        neverExpires: false,
        notes: "Visa Infinite / X Card / Journey tier",
        conversionRules: [
            {
                airline_code: "KF",
                points_per_mile: 2.5,
                min_block_points: 25000,
                step_points: 25000,
                fee_sgd: 27.25,
            },
            {
                airline_code: "AM",
                points_per_mile: 2.5,
                min_block_points: 25000,
                step_points: 25000,
                fee_sgd: 27.25,
            },
            {
                airline_code: "AVIOS",
                points_per_mile: 2.5,
                min_block_points: 25000,
                step_points: 25000,
                fee_sgd: 27.25,
            },
            {
                airline_code: "EVA",
                points_per_mile: 2.5,
                min_block_points: 25000,
                step_points: 25000,
                fee_sgd: 27.25,
            },
            {
                airline_code: "FB",
                points_per_mile: 2.5,
                min_block_points: 25000,
                step_points: 25000,
                fee_sgd: 27.25,
            },
            {
                airline_code: "JAL",
                points_per_mile: 2.5,
                min_block_points: 25000,
                step_points: 25000,
                fee_sgd: 27.25,
            },
        ],
    },
    {
        key: "sc_360_t2",
        name: "Standard Chartered 360° (Tier 2)",
        kind: "bank_points",
        unitLabel: "pts",
        neverExpires: false,
        notes: "Rewards+ / Simply Cash / Standard tier",
        conversionRules: [
            {
                airline_code: "KF",
                points_per_mile: 3.5,
                min_block_points: 35000,
                step_points: 35000,
                fee_sgd: 27.25,
            },
            {
                airline_code: "AM",
                points_per_mile: 3.5,
                min_block_points: 35000,
                step_points: 35000,
                fee_sgd: 27.25,
            },
            {
                airline_code: "AVIOS",
                points_per_mile: 3.5,
                min_block_points: 35000,
                step_points: 35000,
                fee_sgd: 27.25,
            },
            {
                airline_code: "EVA",
                points_per_mile: 3.5,
                min_block_points: 35000,
                step_points: 35000,
                fee_sgd: 27.25,
            },
            {
                airline_code: "FB",
                points_per_mile: 3.5,
                min_block_points: 35000,
                step_points: 35000,
                fee_sgd: 27.25,
            },
            {
                airline_code: "JAL",
                points_per_mile: 3.5,
                min_block_points: 35000,
                step_points: 35000,
                fee_sgd: 27.25,
            },
        ],
    },
    {
        key: "uob_uni",
        name: "UOB UNI$",
        kind: "bank_points",
        unitLabel: "UNI$",
        neverExpires: false,
        conversionRules: [
            {
                airline_code: "KF",
                points_per_mile: 0.5,
                min_block_points: 5000,
                step_points: 5000,
                fee_sgd: 25,
            },
            {
                airline_code: "AM",
                points_per_mile: 0.5,
                min_block_points: 5000,
                step_points: 5000,
                fee_sgd: 25,
            },
        ],
    },
    {
        key: "heymax",
        name: "HeyMax Max Miles",
        kind: "bank_points",
        unitLabel: "Max Miles",
        neverExpires: true,
        notes: "Cannot transfer to KrisFlyer",
        conversionRules: [
            {
                airline_code: "AM",
                points_per_mile: 1,
                min_block_points: 1000,
                step_points: 1000,
                fee_sgd: 0,
            },
            {
                airline_code: "AVIOS",
                points_per_mile: 1,
                min_block_points: 1000,
                step_points: 1000,
                fee_sgd: 0,
            },
            {
                airline_code: "EVA",
                points_per_mile: 1,
                min_block_points: 1000,
                step_points: 1000,
                fee_sgd: 0,
            },
            {
                airline_code: "FB",
                points_per_mile: 1,
                min_block_points: 1000,
                step_points: 1000,
                fee_sgd: 0,
            },
            {
                airline_code: "JAL",
                points_per_mile: 1,
                min_block_points: 1000,
                step_points: 1000,
                fee_sgd: 0,
            },
        ],
    },
];

export const AIRLINE_POOL_PRESETS: MilesPoolPreset[] = AIRLINE_PROGRAMS.map(
    (program) => ({
        key: `airline_${program.code.toLowerCase()}`,
        name: program.shortName,
        kind: "airline",
        airlineCode: program.code,
        unitLabel: program.unitLabel,
        neverExpires: program.neverExpires,
        conversionRules: [],
        notes: program.expiryNote,
    }),
);

export const ALL_MILES_PRESETS: MilesPoolPreset[] = [
    ...BANK_MILES_PRESETS,
    ...AIRLINE_POOL_PRESETS,
];

export function getAirlineProgram(
    code?: string | null,
): AirlineProgramPreset | undefined {
    if (!code) return undefined;
    return AIRLINE_PROGRAMS.find((p) => p.code === code);
}

export function getAirlineLabel(code?: string | null): string {
    if (!code) return "Airline";
    return getAirlineProgram(code)?.shortName ?? code;
}

export function getPresetByKey(key?: string | null): MilesPoolPreset | undefined {
    if (!key) return undefined;
    return ALL_MILES_PRESETS.find((p) => p.key === key);
}
