import { useEffect, useState } from 'react';

export type DeviceCategory = 'desktop' | 'tablet' | 'mobile';
export type EffectiveControlMode = 'desktop' | 'mobile';

export interface DeviceProfile {
  category: DeviceCategory;
  isTouchDevice: boolean;
  isPortrait: boolean;
  viewportWidth: number;
  viewportHeight: number;
  isCompactLandscape: boolean;
}

export function detectDeviceProfile(): DeviceProfile {
  if (typeof window === 'undefined') {
    return {
      category: 'desktop',
      isTouchDevice: false,
      isPortrait: false,
      viewportWidth: 1440,
      viewportHeight: 900,
      isCompactLandscape: false,
    };
  }

  const w = window.innerWidth;
  const h = window.innerHeight;
  const minDim = Math.min(w, h);
  const maxDim = Math.max(w, h);
  const ua = navigator.userAgent || '';

  const coarsePointer = window.matchMedia?.('(pointer: coarse)')?.matches ?? false;
  const hasTouchPoints = (navigator.maxTouchPoints ?? 0) > 0;
  const isTouchDevice = coarsePointer || hasTouchPoints || 'ontouchstart' in window;

  const isAndroidPhone = /Android/i.test(ua) && /Mobile/i.test(ua);
  const isiPhoneOrPod = /iPhone|iPod/i.test(ua);
  const isiPad =
    /iPad/i.test(ua) || (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints ?? 0) > 1);
  const isAndroidTablet = /Android/i.test(ua) && !/Mobile/i.test(ua);

  let category: DeviceCategory = 'desktop';
  if (isAndroidPhone || isiPhoneOrPod) {
    category = 'mobile';
  } else if (isiPad || isAndroidTablet) {
    category = 'tablet';
  } else if (isTouchDevice) {
    if (minDim <= 540 || maxDim <= 920) {
      category = 'mobile';
    } else if (minDim <= 1024) {
      category = 'tablet';
    }
  }

  return {
    category,
    isTouchDevice,
    isPortrait: h > w,
    viewportWidth: w,
    viewportHeight: h,
    isCompactLandscape: w > h && h <= 540,
  };
}

export function resolveControlMode(
  preference: 'auto' | 'desktop' | 'mobile',
  profile: DeviceProfile
): EffectiveControlMode {
  if (preference === 'desktop' || preference === 'mobile') {
    return preference;
  }
  return profile.category === 'desktop' ? 'desktop' : 'mobile';
}

export function useDeviceProfile(): DeviceProfile {
  const [profile, setProfile] = useState<DeviceProfile>(() => detectDeviceProfile());

  useEffect(() => {
    const update = () => {
      setProfile(detectDeviceProfile());
    };

    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);

  return profile;
}
