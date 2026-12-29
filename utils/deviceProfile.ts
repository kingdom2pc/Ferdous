import { useEffect, useState } from 'react';

export type DeviceKind = 'mobile' | 'ipad' | 'desktop';
export type DeviceOrientation = 'portrait' | 'landscape';

export interface DeviceProfile {
  kind: DeviceKind;
  isMobile: boolean;
  isIpad: boolean;
  isDesktop: boolean;
  isTouch: boolean;
  orientation: DeviceOrientation;
  width: number;
  height: number;
}

const detectIpadHardware = (): boolean => {
  if (typeof navigator === 'undefined') return false;
  try {
    const ua = navigator.userAgent || '';
    if (/iPad/i.test(ua)) return true;
    // iPadOS 13+ Safari reports MacIntel with multi-touch support
    if (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) return true;
    return false;
  } catch {
    return false;
  }
};

const detectTouchCapability = (): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) {
      return true;
    }
    return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  } catch {
    return false;
  }
};

export function getDeviceProfile(): DeviceProfile {
  if (typeof window === 'undefined') {
    return {
      kind: 'desktop',
      isMobile: false,
      isIpad: false,
      isDesktop: true,
      isTouch: false,
      orientation: 'landscape',
      width: 1440,
      height: 900,
    };
  }

  const vv = window.visualViewport;
  const width = Math.round(vv ? vv.width : window.innerWidth);
  const height = Math.round(vv ? vv.height : window.innerHeight);
  // Use layout viewport (not visualViewport) for orientation so opening the iOS virtual keyboard never fakes a landscape rotation
  const orientation: DeviceOrientation =
    window.innerHeight >= window.innerWidth ? 'portrait' : 'landscape';
  const isTouch = detectTouchCapability();
  const isIpadHardware = detectIpadHardware();

  let kind: DeviceKind = 'desktop';
  if (width < 768) {
    kind = 'mobile';
  } else if (
    isIpadHardware ||
    (width >= 768 && width <= 1180) ||
    (isTouch && width >= 768 && width <= 1366)
  ) {
    kind = 'ipad';
  }

  return {
    kind,
    isMobile: kind === 'mobile',
    isIpad: kind === 'ipad',
    isDesktop: kind === 'desktop',
    isTouch,
    orientation,
    width,
    height,
  };
}

export function syncDeviceProfileToDOM(profile?: DeviceProfile): DeviceProfile {
  const current = profile || getDeviceProfile();
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    if (root.getAttribute('data-device') !== current.kind) {
      root.setAttribute('data-device', current.kind);
    }
    const touchStr = current.isTouch ? 'true' : 'false';
    if (root.getAttribute('data-touch') !== touchStr) {
      root.setAttribute('data-touch', touchStr);
    }
    if (root.getAttribute('data-orientation') !== current.orientation) {
      root.setAttribute('data-orientation', current.orientation);
    }
    if (current.height > 0) {
      root.style.setProperty('--app-vh', `${current.height}px`);
    }
  }
  return current;
}

export function initDeviceProfileListener(
  onChange?: (profile: DeviceProfile) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  let rafId: number | null = null;
  let lastKey = '';

  const apply = () => {
    const next = syncDeviceProfileToDOM();
    const key = `${next.kind}|${next.isTouch}|${next.orientation}|${next.width}x${next.height}`;
    if (key !== lastKey) {
      lastKey = key;
      onChange?.(next);
    }
  };

  const scheduleApply = () => {
    if (rafId !== null) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(() => {
      rafId = null;
      apply();
    });
  };

  apply();

  window.addEventListener('resize', scheduleApply, { passive: true });
  window.addEventListener('orientationchange', scheduleApply, { passive: true });
  const vv = window.visualViewport;
  if (vv) {
    vv.addEventListener('resize', scheduleApply, { passive: true });
  }

  return () => {
    if (rafId !== null) cancelAnimationFrame(rafId);
    window.removeEventListener('resize', scheduleApply);
    window.removeEventListener('orientationchange', scheduleApply);
    if (vv) {
      vv.removeEventListener('resize', scheduleApply);
    }
  };
}

export function useDeviceProfile(): DeviceProfile {
  const [profile, setProfile] = useState<DeviceProfile>(() => syncDeviceProfileToDOM());

  useEffect(() => {
    return initDeviceProfileListener((next) => {
      setProfile((prev) => {
        if (
          prev.kind === next.kind &&
          prev.isTouch === next.isTouch &&
          prev.orientation === next.orientation &&
          Math.abs(prev.width - next.width) < 12 &&
          Math.abs(prev.height - next.height) < 12
        ) {
          return prev;
        }
        return next;
      });
    });
  }, []);

  return profile;
}
