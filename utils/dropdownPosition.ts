import React, { useEffect, useLayoutEffect, useState, useCallback, useRef } from "react";

export interface DropdownPositionStyle {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
  openUpwards: boolean;
}

export interface ComputeDropdownOptions {
  preferredWidth?: number;
  minWidth?: number;
  maxWidth?: number;
  preferredMaxHeight?: number;
  gap?: number;
  margin?: number;
  align?: "right" | "left";
  matchTriggerWidth?: boolean;
}

/**
 * Detects touch-primary devices including iPadOS Safari (which reports Macintosh UA).
 */
export function isTouchDevice(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) {
      return true;
    }
    return "ontouchstart" in window || navigator.maxTouchPoints > 0;
  } catch {
    return false;
  }
}

/**
 * Detects iPad / tablet viewport width range (768px - 1180px) or iPadOS hardware.
 */
export function isIpadOrTabletViewport(): boolean {
  if (typeof window === "undefined") return false;
  const w = window.innerWidth;
  if (w >= 768 && w <= 1180) return true;
  try {
    const ua = navigator.userAgent || "";
    const isIpadUA = /iPad/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    return isIpadUA && w >= 768;
  } catch {
    return false;
  }
}

/**
 * Computes viewport-safe fixed coordinates for a portal dropdown menu.
 * Respects window.visualViewport (critical on iPadOS when virtual keyboard or Safari bars are visible),
 * clamps horizontal position strictly within screen bounds, and dynamically caps maxHeight.
 */
export function computeDropdownPosition(
  rect: DOMRect,
  options: ComputeDropdownOptions = {}
): DropdownPositionStyle {
  const {
    preferredWidth,
    minWidth = 180,
    maxWidth,
    preferredMaxHeight = 300,
    gap = 6,
    margin = 10,
    align = "right",
    matchTriggerWidth = false,
  } = options;

  const vv = window.visualViewport;
  const vw = vv ? vv.width : window.innerWidth;
  const vh = vv ? vv.height : window.innerHeight;
  const vvLeft = vv ? vv.offsetLeft : 0;
  const vvTop = vv ? vv.offsetTop : 0;

  const maxAllowedWidth = Math.max(140, vw - margin * 2);
  let width = matchTriggerWidth
    ? rect.width
    : Math.max(rect.width, preferredWidth ?? minWidth, minWidth);
  if (maxWidth) {
    width = Math.min(width, maxWidth);
  }
  width = Math.min(width, maxAllowedWidth);

  // Align to right edge in RTL by default, or left edge if requested, then clamp inside visual viewport
  let left = align === "right" ? rect.right - width : rect.left;
  const minLeft = vvLeft + margin;
  const maxLeft = vvLeft + vw - width - margin;
  left = Math.max(minLeft, Math.min(left, maxLeft));

  // Visual viewport bounds for fixed positioning
  const visibleTop = vvTop;
  const visibleBottom = vvTop + vh;
  const spaceBelow = visibleBottom - rect.bottom - gap - margin;
  const spaceAbove = rect.top - visibleTop - gap - margin;

  // Prefer opening downwards if there is comfortable room (>= 180px or >= preferredMaxHeight),
  // otherwise flip upwards if spaceAbove is meaningfully larger than spaceBelow
  const minComfort = Math.min(preferredMaxHeight, 210);
  const openUpwards = spaceBelow < minComfort && spaceAbove > spaceBelow;

  const availableHeight = Math.max(120, Math.floor(openUpwards ? spaceAbove : spaceBelow));
  const maxHeight = Math.min(preferredMaxHeight, availableHeight);

  if (openUpwards) {
    const bottom = Math.max(margin, window.innerHeight - rect.top + gap);
    return {
      bottom,
      left,
      width,
      maxHeight,
      openUpwards: true,
    };
  }

  const top = Math.max(margin, rect.bottom + gap);
  return {
    top,
    left,
    width,
    maxHeight,
    openUpwards: false,
  };
}

interface UseSmartDropdownParams {
  isOpen: boolean;
  onClose: () => void;
  triggerRef: React.RefObject<HTMLElement | null>;
  dropdownRef: React.RefObject<HTMLElement | null>;
  options?: ComputeDropdownOptions;
}

/**
 * iPad-safe portal dropdown hook:
 * - Positions dropdown strictly within visualViewport bounds.
 * - Dynamically repositions on scroll/resize/visualViewport changes (e.g. iPad virtual keyboard opening)
 *   instead of immediately closing the menu.
 * - Closes cleanly on outside pointerdown/touchstart/mousedown or Escape key, or if trigger scrolls out of view.
 */
export function useSmartDropdown({
  isOpen,
  onClose,
  triggerRef,
  dropdownRef,
  options,
}: UseSmartDropdownParams) {
  const [position, setPosition] = useState<DropdownPositionStyle | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const preferredWidth = options?.preferredWidth;
  const minWidth = options?.minWidth;
  const maxWidth = options?.maxWidth;
  const preferredMaxHeight = options?.preferredMaxHeight;
  const gap = options?.gap;
  const margin = options?.margin;
  const align = options?.align;
  const matchTriggerWidth = options?.matchTriggerWidth;

  const updatePosition = useCallback(() => {
    const triggerEl = triggerRef.current;
    if (!triggerEl) return;
    const rect = triggerEl.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return;

    const vv = window.visualViewport;
    const vw = vv ? vv.width : window.innerWidth;
    const vh = vv ? vv.height : window.innerHeight;
    const vvTop = vv ? vv.offsetTop : 0;
    const vvLeft = vv ? vv.offsetLeft : 0;

    // Close only if trigger completely scrolled outside the viewport
    const isCompletelyOffscreen =
      rect.bottom < vvTop - 4 ||
      rect.top > vvTop + vh + 4 ||
      rect.right < vvLeft - 4 ||
      rect.left > vvLeft + vw + 4;

    if (isCompletelyOffscreen) {
      onCloseRef.current();
      return;
    }

    const nextPos = computeDropdownPosition(rect, {
      preferredWidth,
      minWidth,
      maxWidth,
      preferredMaxHeight,
      gap,
      margin,
      align,
      matchTriggerWidth,
    });

    setPosition((prev) => {
      if (
        prev &&
        prev.top === nextPos.top &&
        prev.bottom === nextPos.bottom &&
        prev.left === nextPos.left &&
        prev.width === nextPos.width &&
        prev.maxHeight === nextPos.maxHeight &&
        prev.openUpwards === nextPos.openUpwards
      ) {
        return prev;
      }
      return nextPos;
    });
  }, [
    triggerRef,
    preferredWidth,
    minWidth,
    maxWidth,
    preferredMaxHeight,
    gap,
    margin,
    align,
    matchTriggerWidth,
  ]);

  useLayoutEffect(() => {
    if (!isOpen) {
      setPosition((prev) => (prev === null ? prev : null));
      return;
    }
    updatePosition();
  }, [isOpen, updatePosition]);

  useEffect(() => {
    if (!isOpen) return;

    let rafId: number | null = null;
    const scheduleReposition = () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = null;
        updatePosition();
      });
    };

    const handleOutsidePointer = (event: Event) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (dropdownRef.current?.contains(target)) return;
      onCloseRef.current();
    };

    const handleScroll = (event: Event) => {
      const target = event.target as Node | null;
      if (target && dropdownRef.current?.contains(target)) {
        return;
      }
      scheduleReposition();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onCloseRef.current();
      }
    };

    document.addEventListener("pointerdown", handleOutsidePointer, true);
    document.addEventListener("mousedown", handleOutsidePointer, true);
    document.addEventListener("touchstart", handleOutsidePointer, { capture: true, passive: true });
    document.addEventListener("scroll", handleScroll, { capture: true, passive: true });
    document.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("resize", scheduleReposition, { passive: true });
    window.addEventListener("orientationchange", scheduleReposition, { passive: true });

    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener("resize", scheduleReposition, { passive: true });
      vv.addEventListener("scroll", scheduleReposition, { passive: true });
    }

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      document.removeEventListener("pointerdown", handleOutsidePointer, true);
      document.removeEventListener("mousedown", handleOutsidePointer, true);
      document.removeEventListener("touchstart", handleOutsidePointer, true);
      document.removeEventListener("scroll", handleScroll, true);
      document.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("resize", scheduleReposition);
      window.removeEventListener("orientationchange", scheduleReposition);
      if (vv) {
        vv.removeEventListener("resize", scheduleReposition);
        vv.removeEventListener("scroll", scheduleReposition);
      }
    };
  }, [isOpen, triggerRef, dropdownRef, updatePosition]);

  return { position, updatePosition };
}
