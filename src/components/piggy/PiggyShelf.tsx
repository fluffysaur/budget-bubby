/**
 * Horizontal shelf of active piggies. Tapping one puts it on the stage below.
 * Swipes sideways with no visible scrollbar; round left/right chevron buttons
 * appear while piggies are off-screen in that direction, and tapping them scrolls.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pin, Plus } from "lucide-react";
import type { PiggyBank } from "../../types/finance";
import { PiggyArt } from "./PiggyArt";

export interface PiggyShelfItem {
    piggy: PiggyBank;
    fill: number;
    isFull: boolean;
    isPinned?: boolean;
}

export interface PiggyShelfProps {
    items: PiggyShelfItem[];
    selectedId: string | null;
    onSelect: (piggyId: string) => void;
    onCreate?: () => void;
}

export function PiggyShelf({
    items,
    selectedId,
    onSelect,
    onCreate,
}: PiggyShelfProps) {
    const scrollerRef = useRef<HTMLDivElement>(null);
    const [canScrollPrev, setCanScrollPrev] = useState(false);
    const [canScrollNext, setCanScrollNext] = useState(false);
    const hasCreate = Boolean(onCreate);

    const updateScrollState = useCallback(() => {
        const el = scrollerRef.current;
        if (!el) return;
        setCanScrollPrev(el.scrollLeft > 4);
        setCanScrollNext(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
    }, []);

    useEffect(() => {
        updateScrollState();
        const el = scrollerRef.current;
        if (!el || typeof ResizeObserver === "undefined") return;
        const observer = new ResizeObserver(updateScrollState);
        observer.observe(el);
        return () => observer.disconnect();
    }, [updateScrollState, items.length, hasCreate]);

    const scrollByDirection = (direction: -1 | 1) => {
        const el = scrollerRef.current;
        if (!el) return;
        const reduce = window.matchMedia?.(
            "(prefers-reduced-motion: reduce)",
        ).matches;
        el.scrollBy({
            left: direction * el.clientWidth * 0.75,
            behavior: reduce ? "auto" : "smooth",
        });
    };

    return (
        <div data-testid="piggy-shelf" className="relative">
            <div
                ref={scrollerRef}
                role="tablist"
                aria-label="Piggies"
                onScroll={updateScrollState}
                className="no-scrollbar flex snap-x snap-mandatory gap-2 overflow-x-auto overscroll-x-contain pt-2 pr-12 pl-0.5"
            >
                {items.map(({ piggy, fill, isFull, isPinned }) => {
                    const selected = piggy.id === selectedId;
                    return (
                        <button
                            key={piggy.id}
                            type="button"
                            role="tab"
                            aria-selected={selected}
                            aria-label={piggy.name}
                            data-testid={`piggy-shelf-${piggy.id}`}
                            onClick={() => onSelect(piggy.id)}
                            className={`flex w-20 shrink-0 snap-start cursor-pointer flex-col items-center gap-0.5 rounded-2xl pb-1.5 transition-transform duration-150 ${
                                selected ? "-translate-y-1.5" : ""
                            }`}
                        >
                            <span className="relative inline-flex">
                                <PiggyArt
                                    mood={isFull ? "full" : "idle"}
                                    fill={fill}
                                    size="sm"
                                    className="h-14 w-14"
                                />
                                {isPinned && (
                                    <span
                                        aria-label="Pinned to Home"
                                        data-testid={`piggy-shelf-pin-${piggy.id}`}
                                        className="absolute -top-0.5 -right-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-(--border-ink) bg-(--pastel-butter) text-(--text-on-pastel) shadow-cute-sm"
                                    >
                                        <Pin
                                            className="h-2.5 w-2.5"
                                            strokeWidth={2.5}
                                        />
                                    </span>
                                )}
                            </span>
                            <span
                                className={`max-w-full truncate rounded-full px-1.5 text-xs font-bold ${
                                    selected
                                        ? "bg-(--pastel-pink) text-(--text-on-pastel)"
                                        : "text-(--text-ink)"
                                }`}
                            >
                                {piggy.name}
                            </span>
                        </button>
                    );
                })}
                {onCreate && (
                    <button
                        type="button"
                        onClick={onCreate}
                        data-testid="piggy-shelf-new"
                        className="flex w-20 shrink-0 snap-start cursor-pointer flex-col items-center gap-0.5 pb-1.5 text-(--text-muted) hover:text-(--text-ink)"
                    >
                        <span className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-dashed border-(--border-ink)">
                            <Plus className="h-5 w-5" strokeWidth={2.5} />
                        </span>
                        <span className="text-xs font-bold">New</span>
                    </button>
                )}
            </div>
            {canScrollPrev && (
                <button
                    type="button"
                    onClick={() => scrollByDirection(-1)}
                    aria-label="Previous piggies"
                    data-testid="piggy-shelf-prev"
                    className="absolute top-6 left-0 z-10 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border-2 border-(--border-ink) bg-(--bg-card) text-(--text-ink) shadow-cute-sm transition-transform duration-150 active:scale-95"
                >
                    <ChevronLeft className="h-5 w-5" strokeWidth={2.5} />
                </button>
            )}
            {canScrollNext && (
                <button
                    type="button"
                    onClick={() => scrollByDirection(1)}
                    aria-label="More piggies"
                    data-testid="piggy-shelf-more"
                    className="absolute top-6 right-0 z-10 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border-2 border-(--border-ink) bg-(--bg-card) text-(--text-ink) shadow-cute-sm transition-transform duration-150 active:scale-95"
                >
                    <ChevronRight className="h-5 w-5" strokeWidth={2.5} />
                </button>
            )}
            <div
                aria-hidden="true"
                className="-mt-1 h-3 rounded-md border-2 border-(--border-ink) bg-(--pastel-butter) shadow-cute-sm"
            />
        </div>
    );
}
