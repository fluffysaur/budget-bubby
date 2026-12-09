/**
 * Schema-checked localStorage reads. A value that is missing, not JSON or
 * fails its schema counts as absent: the caller gets the fallback and the
 * bad key is removed. No versioned migrations.
 */

import type { z } from "zod";

function getStorage(): Storage | null {
    try {
        return typeof localStorage === "undefined" ? null : localStorage;
    } catch {
        return null;
    }
}

/** Parse a JSON string against `schema`; `fallback` on any failure. */
export function parseJson<S extends z.ZodType, F>(
    raw: string | null | undefined,
    schema: S,
    fallback: F,
): z.output<S> | F {
    if (raw == null) return fallback;
    try {
        const result = schema.safeParse(JSON.parse(raw));
        return result.success ? result.data : fallback;
    } catch {
        return fallback;
    }
}

/** Read and validate a JSON value from localStorage. */
export function readJson<S extends z.ZodType, F>(
    key: string,
    schema: S,
    fallback: F,
    storage: Storage | null = getStorage(),
): z.output<S> | F {
    if (!storage) return fallback;
    let raw: string | null;
    try {
        raw = storage.getItem(key);
    } catch {
        return fallback;
    }
    if (raw == null) return fallback;
    const sentinel = Symbol("invalid");
    const value = parseJson(raw, schema, sentinel);
    if (value === sentinel) {
        try {
            storage.removeItem(key);
        } catch {
            // Storage may be read-only (private mode): nothing to clean up.
        }
        return fallback;
    }
    return value as z.output<S>;
}
