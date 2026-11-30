/**
 * OverlayScrollbar
 * A thin scrollbar thumb that floats over a scroll container's right edge and
 * takes no layout width. Pair it with the `overlay-scroll` class on the scroller
 * (hides the native bar). Fades in on scroll, hover near the edge or drag, then
 * fades out. Hidden on touch devices, which already use overlay scrollbars.
 */

import { useEffect, useRef, useState, type RefObject } from "react";

const MIN_THUMB_HEIGHT = 36;
const HIDE_DELAY_MS = 1000;
/** Pointer distance (px) from the right edge that reveals the thumb. */
const EDGE_REVEAL_ZONE = 16;

export interface OverlayScrollbarProps {
    targetRef: RefObject<HTMLElement | null>;
}

export function OverlayScrollbar({ targetRef }: OverlayScrollbarProps) {
    const thumbRef = useRef<HTMLDivElement>(null);
    const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const dragRef = useRef<{ startY: number; startScroll: number } | null>(
        null,
    );
    const [scrollable, setScrollable] = useState(false);
    const [visible, setVisible] = useState(false);
    const [dragging, setDragging] = useState(false);
    const draggingRef = useRef(false);

    useEffect(() => {
        const el = targetRef.current;
        const thumb = thumbRef.current;
        if (!el || !thumb) return;

        const reveal = () => {
            setVisible(true);
            if (hideTimer.current) clearTimeout(hideTimer.current);
            hideTimer.current = setTimeout(() => {
                if (!draggingRef.current) setVisible(false);
            }, HIDE_DELAY_MS);
        };

        const update = () => {
            const { clientHeight, scrollHeight, scrollTop } = el;
            const canScroll = scrollHeight > clientHeight + 1;
            setScrollable(canScroll);
            if (!canScroll) return;
            const thumbHeight = Math.max(
                MIN_THUMB_HEIGHT,
                (clientHeight / scrollHeight) * clientHeight,
            );
            const maxTop = clientHeight - thumbHeight;
            const top = (scrollTop / (scrollHeight - clientHeight)) * maxTop;
            thumb.style.height = `${thumbHeight}px`;
            thumb.style.transform = `translateY(${Math.max(0, Math.min(maxTop, top))}px)`;
        };

        const onScroll = () => {
            update();
            reveal();
        };
        const onMouseMove = (e: MouseEvent) => {
            const rect = el.getBoundingClientRect();
            if (rect.right - e.clientX <= EDGE_REVEAL_ZONE) reveal();
        };

        update();
        el.addEventListener("scroll", onScroll, { passive: true });
        el.addEventListener("mousemove", onMouseMove, { passive: true });
        const resizeObserver = new ResizeObserver(update);
        resizeObserver.observe(el);
        Array.from(el.children).forEach((c) => resizeObserver.observe(c));

        return () => {
            el.removeEventListener("scroll", onScroll);
            el.removeEventListener("mousemove", onMouseMove);
            resizeObserver.disconnect();
            if (hideTimer.current) clearTimeout(hideTimer.current);
        };
    }, [targetRef]);

    const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        const el = targetRef.current;
        if (!el) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        dragRef.current = { startY: e.clientY, startScroll: el.scrollTop };
        draggingRef.current = true;
        setDragging(true);
        setVisible(true);
    };

    const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
        const el = targetRef.current;
        const thumb = thumbRef.current;
        const drag = dragRef.current;
        if (!el || !thumb || !drag) return;
        const trackRange = el.clientHeight - thumb.offsetHeight;
        if (trackRange <= 0) return;
        const scrollRange = el.scrollHeight - el.clientHeight;
        el.scrollTop =
            drag.startScroll +
            ((e.clientY - drag.startY) / trackRange) * scrollRange;
    };

    const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!dragRef.current) return;
        dragRef.current = null;
        draggingRef.current = false;
        setDragging(false);
        e.currentTarget.releasePointerCapture(e.pointerId);
        hideTimer.current = setTimeout(() => setVisible(false), HIDE_DELAY_MS);
    };

    const shown = scrollable && (visible || dragging);

    return (
        <div
            aria-hidden="true"
            data-testid="overlay-scrollbar"
            className="pointer-events-none absolute inset-y-0 right-0 z-40 w-3 [@media(pointer:coarse)]:hidden"
        >
            <div
                ref={thumbRef}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                className={`absolute right-0.5 top-0 w-1.5 cursor-pointer touch-none rounded-full transition-opacity duration-200 motion-reduce:transition-none ${
                    shown
                        ? "pointer-events-auto opacity-100"
                        : "pointer-events-none opacity-0"
                } ${
                    dragging
                        ? "bg-(--text-muted)"
                        : "bg-(--text-muted)/60 hover:bg-(--text-muted)"
                }`}
            />
        </div>
    );
}

export default OverlayScrollbar;
