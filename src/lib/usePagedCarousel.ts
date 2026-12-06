"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  CSSProperties,
  FocusEvent,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
  TouchEvent,
  TransitionEvent
} from "react";

export interface UsePagedCarouselOptions {
  /** Number of logical slides/steps before wrapping clones. */
  pageCount: number;
  /** Interval between automatic transitions in milliseconds (0 disables autoplay). */
  autoPlayMs: number;
  /** CSS slide transition duration in milliseconds. */
  transitionMs?: number;
  /** CSS easing curve for smooth slide movement. */
  easing?: string;
  /** Width of one step inside the flex track (e.g. "100%" or "calc(100% / var(--pm-cat-vis))"). */
  stepUnitExpr?: string;
  /** Pause autoplay while cursor hovers inside container (default false so desktop autoplay never stalls unintentionally). */
  pauseOnHover?: boolean;
}

/**
 * Shared seamless horizontal carousel engine using trailing wrap clones so
 * forward progression glides smoothly from right to left without sudden jumps
 * or reverse rewind snaps.
 */
export function usePagedCarousel({
  pageCount,
  autoPlayMs,
  transitionMs = 1100,
  easing = "cubic-bezier(0.45, 0.05, 0.25, 1)",
  stepUnitExpr = "100%",
  pauseOnHover = false
}: UsePagedCarouselOptions) {
  const [trackIndex, setTrackIndex] = useState(0);
  const [transitionEnabled, setTransitionEnabled] = useState(true);
  const [paused, setPaused] = useState(false);
  const [tabHidden, setTabHidden] = useState(false);
  const [timerResetNonce, setTimerResetNonce] = useState(0);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const swipeStartX = useRef<number | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const suppressedClickRef = useRef(false);
  const rafPairRef = useRef<[number, number] | null>(null);

  const hasMultiple = pageCount > 1;
  const activeLogicalIndex = pageCount > 0 ? trackIndex % pageCount : 0;

  const clearScheduledRafs = useCallback(() => {
    if (rafPairRef.current) {
      window.cancelAnimationFrame(rafPairRef.current[0]);
      window.cancelAnimationFrame(rafPairRef.current[1]);
      rafPairRef.current = null;
    }
  }, []);

  useEffect(() => clearScheduledRafs, [clearScheduledRafs]);

  // Pause autoplay cleanly while browser tab is backgrounded so return never skips slides abruptly.
  useEffect(() => {
    const syncVisibility = () => {
      setTabHidden(document.visibilityState === "hidden");
    };
    syncVisibility();
    document.addEventListener("visibilitychange", syncVisibility);
    return () => document.removeEventListener("visibilitychange", syncVisibility);
  }, []);

  const jumpWithoutTransitionThen = useCallback(
    (jumpTo: number, nextIndex?: number) => {
      clearScheduledRafs();
      setTransitionEnabled(false);
      setTrackIndex(jumpTo);
      const id1 = window.requestAnimationFrame(() => {
        const id2 = window.requestAnimationFrame(() => {
          setTransitionEnabled(true);
          if (typeof nextIndex === "number") setTrackIndex(nextIndex);
          rafPairRef.current = null;
        });
        rafPairRef.current = [id1, id2];
      });
      rafPairRef.current = [id1, 0];
    },
    [clearScheduledRafs]
  );

  // Clamp index safely when pageCount changes across breakpoints or live config updates.
  useEffect(() => {
    clearScheduledRafs();
    setTransitionEnabled(false);
    setTrackIndex((cur) => (pageCount > 0 ? cur % pageCount : 0));
    const id = window.requestAnimationFrame(() => setTransitionEnabled(true));
    return () => window.cancelAnimationFrame(id);
  }, [pageCount, clearScheduledRafs]);

  const snapCloneToStart = useCallback(() => {
    if (!hasMultiple || trackIndex < pageCount) return;
    jumpWithoutTransitionThen(trackIndex % pageCount);
  }, [hasMultiple, trackIndex, pageCount, jumpWithoutTransitionThen]);

  useEffect(() => {
    if (!hasMultiple || trackIndex < pageCount) return;
    const timer = window.setTimeout(snapCloneToStart, transitionMs + 90);
    return () => window.clearTimeout(timer);
  }, [hasMultiple, trackIndex, pageCount, transitionMs, snapCloneToStart]);

  useEffect(() => {
    if (paused || tabHidden || !hasMultiple || autoPlayMs <= 0) return;
    const timer = window.setInterval(() => {
      setTransitionEnabled(true);
      setTrackIndex((cur) => (cur >= pageCount ? 1 : cur + 1));
    }, autoPlayMs);
    return () => window.clearInterval(timer);
  }, [paused, tabHidden, hasMultiple, pageCount, autoPlayMs, timerResetNonce]);

  const step = useCallback(
    (delta: -1 | 1) => {
      if (!hasMultiple) return;
      setTimerResetNonce((n) => n + 1);
      if (delta === 1) {
        if (trackIndex >= pageCount) {
          jumpWithoutTransitionThen(trackIndex % pageCount, (trackIndex % pageCount) + 1);
        } else {
          setTransitionEnabled(true);
          setTrackIndex(trackIndex + 1);
        }
        return;
      }

      if (trackIndex <= 0) {
        jumpWithoutTransitionThen(pageCount, pageCount - 1);
      } else {
        setTransitionEnabled(true);
        setTrackIndex(trackIndex - 1);
      }
    },
    [hasMultiple, trackIndex, pageCount, jumpWithoutTransitionThen]
  );

  const goTo = useCallback(
    (logicalIndex: number) => {
      if (!hasMultiple) return;
      const clamped = ((logicalIndex % pageCount) + pageCount) % pageCount;
      setTimerResetNonce((n) => n + 1);
      if (trackIndex >= pageCount) {
        jumpWithoutTransitionThen(trackIndex % pageCount, clamped);
      } else {
        setTransitionEnabled(true);
        setTrackIndex(clamped);
      }
    },
    [hasMultiple, pageCount, trackIndex, jumpWithoutTransitionThen]
  );

  const translateExpr =
    stepUnitExpr === "100%"
      ? `translate3d(-${trackIndex * 100}%, 0, 0)`
      : `translate3d(calc(-1 * ${trackIndex} * ${stepUnitExpr}), 0, 0)`;

  const trackStyle: CSSProperties = {
    transform: translateExpr,
    transition: transitionEnabled ? `transform ${transitionMs}ms ${easing}` : "none",
    willChange: "transform"
  };

  const finishSwipe = (endX: number) => {
    const startX = swipeStartX.current;
    swipeStartX.current = null;
    pointerIdRef.current = null;
    setPaused(false);
    if (startX === null || !hasMultiple) return;
    const deltaX = endX - startX;
    if (Math.abs(deltaX) >= 12) {
      suppressedClickRef.current = true;
      window.setTimeout(() => {
        suppressedClickRef.current = false;
      }, 120);
    }
    if (Math.abs(deltaX) >= 40) {
      step(deltaX < 0 ? 1 : -1);
    }
  };

  const containerInteractionProps = {
    ...(pauseOnHover
      ? {
          onMouseEnter: () => setPaused(true),
          onMouseLeave: () => setPaused(false)
        }
      : {}),
    onFocusCapture: () => setPaused(true),
    onBlurCapture: (e: FocusEvent<HTMLElement>) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPaused(false);
    },
    onTouchStart: (e: TouchEvent<HTMLElement>) => {
      setPaused(true);
      swipeStartX.current = e.touches[0]?.clientX ?? null;
    },
    onTouchEnd: (e: TouchEvent<HTMLElement>) => {
      finishSwipe(e.changedTouches[0]?.clientX ?? swipeStartX.current ?? 0);
    },
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
      if (e.pointerType === "touch" || e.button !== 0) return;
      pointerIdRef.current = e.pointerId;
      swipeStartX.current = e.clientX;
      setPaused(true);
    },
    onPointerUp: (e: ReactPointerEvent<HTMLElement>) => {
      if (e.pointerType === "touch" || pointerIdRef.current !== e.pointerId) return;
      finishSwipe(e.clientX);
    },
    onPointerCancel: () => {
      swipeStartX.current = null;
      pointerIdRef.current = null;
      setPaused(false);
    },
    onClickCapture: (e: ReactMouseEvent<HTMLElement>) => {
      if (suppressedClickRef.current) {
        e.preventDefault();
        e.stopPropagation();
        suppressedClickRef.current = false;
      }
    }
  };

  const handleTrackTransitionEnd = (e: TransitionEvent<HTMLDivElement>) => {
    if (e.target === trackRef.current && e.propertyName === "transform") {
      snapCloneToStart();
    }
  };

  return {
    trackRef,
    trackIndex,
    activeLogicalIndex,
    hasMultiple,
    step,
    goTo,
    trackStyle,
    handleTrackTransitionEnd,
    containerInteractionProps
  };
}
