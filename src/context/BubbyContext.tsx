/**
 * Shared Bubby state context: computes `useBubby()` once at the app shell so
 * member avatars and inline Bubby icons across rows, cards, and modals read
 * live penguin/egg state in O(1) without duplicating queries.
 */

import { createContext, useContext, type ReactNode } from "react";
import { useBubby, type UseBubbyResult } from "../hooks/useBubby";

const BubbyContext = createContext<UseBubbyResult | null>(null);

export interface BubbyProviderProps {
    children: ReactNode;
    /** Optional test/preview override instead of running live queries. */
    value?: UseBubbyResult | null;
}

export function BubbyProvider({ children, value }: BubbyProviderProps) {
    if (value !== undefined) {
        return (
            <BubbyContext.Provider value={value}>
                {children}
            </BubbyContext.Provider>
        );
    }
    return <LiveBubbyProvider>{children}</LiveBubbyProvider>;
}

function LiveBubbyProvider({ children }: { children: ReactNode }) {
    const bubby = useBubby();
    return (
        <BubbyContext.Provider value={bubby}>{children}</BubbyContext.Provider>
    );
}

export function useOptionalBubby(): UseBubbyResult | null {
    return useContext(BubbyContext);
}
