/** Thrown by inbox writes before the capture inbox migration is applied. */
export class InboxUnavailableError extends Error {
    constructor() {
        super("Auto-logged needs a database update.");
        this.name = "InboxUnavailableError";
    }
}

/** Undo was refused because the saved row was changed or settled since. */
export class InboxUndoConflictError extends Error {
    constructor() {
        super("It was changed since. Edit it in Spend.");
        this.name = "InboxUndoConflictError";
    }
}

/** Each member can hold this many active capture tokens. */
export const MAX_ACTIVE_CAPTURE_TOKENS = 3;

export class CaptureTokenLimitError extends Error {
    constructor() {
        super(`You can have up to ${MAX_ACTIVE_CAPTURE_TOKENS} active tokens.`);
        this.name = "CaptureTokenLimitError";
    }
}
