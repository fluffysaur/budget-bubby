import { useCallback, useEffect, useRef, useState } from "react";

/** Copies text to the clipboard and exposes transient `copied` feedback. */
export function useCopyText(value: string) {
    const [copied, setCopied] = useState(false);
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        return () => {
            if (timerRef.current) clearTimeout(timerRef.current);
        };
    }, []);

    const handleCopy = useCallback(async () => {
        try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            if (timerRef.current) clearTimeout(timerRef.current);
            timerRef.current = setTimeout(() => setCopied(false), 2000);
        } catch {
            // Clipboard blocked: the value stays selectable
        }
    }, [value]);

    return { copied, handleCopy };
}
