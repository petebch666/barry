import { useSyncExternalStore } from 'react';
import { AccessibilityInfo, Platform, type AccessibilityChangeEventName } from 'react-native';

export type A11ySetting = 'reduceTransparency' | 'increaseContrast' | 'reduceMotion';

const state: Record<A11ySetting, boolean> = {
  reduceTransparency: false,
  increaseContrast: false,
  reduceMotion: false,
};
const listeners = new Set<() => void>();
let started = false;

function set(key: A11ySetting, value: boolean) {
  if (state[key] === value) return;
  state[key] = value;
  listeners.forEach((l) => l());
}

// iOS calls Increase Contrast "darker system colors"; Android has high text contrast.
const NATIVE: Record<A11ySetting, { read: () => Promise<boolean>; event: AccessibilityChangeEventName } | null> = {
  reduceTransparency: Platform.OS === 'ios'
    ? { read: () => AccessibilityInfo.isReduceTransparencyEnabled(), event: 'reduceTransparencyChanged' }
    : null,
  increaseContrast: Platform.OS === 'ios'
    ? { read: () => AccessibilityInfo.isDarkerSystemColorsEnabled(), event: 'darkerSystemColorsChanged' }
    : Platform.OS === 'android'
      ? { read: () => AccessibilityInfo.isHighTextContrastEnabled(), event: 'highTextContrastChanged' }
      : null,
  reduceMotion: { read: () => AccessibilityInfo.isReduceMotionEnabled(), event: 'reduceMotionChanged' },
};

// react-native-web only implements reduce motion; the others are CSS media queries.
const WEB_QUERY: Partial<Record<A11ySetting, string>> = {
  reduceTransparency: '(prefers-reduced-transparency: reduce)',
  increaseContrast: '(prefers-contrast: more)',
};

function start() {
  if (started) return;
  started = true;
  for (const key of Object.keys(state) as A11ySetting[]) {
    const query = WEB_QUERY[key];
    if (Platform.OS === 'web' && query && typeof window !== 'undefined' && window.matchMedia) {
      const media = window.matchMedia(query);
      set(key, media.matches);
      media.addEventListener?.('change', (e) => set(key, e.matches));
      continue;
    }
    const native = NATIVE[key];
    if (!native) continue;
    native.read().then((v) => set(key, v), () => {});
    AccessibilityInfo.addEventListener(native.event, (v: boolean) => set(key, v));
  }
}

function subscribe(listener: () => void) {
  start();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** A system accessibility setting, kept up to date while the app runs. */
export function useA11ySetting(key: A11ySetting): boolean {
  return useSyncExternalStore(subscribe, () => state[key], () => false);
}
