import { useMemo } from 'react';
import { StyleSheet, useColorScheme } from 'react-native';
import { useA11ySetting } from '@/lib/accessibility';

// Semantic colours, after the iOS system palette (docs/DESIGN.md rule 7).
// Status colours stay 6-digit hex so a screen can add an alpha suffix
// (colors.success + '28').
const dark = {
  bg: '#000000',
  // Solid grouped surfaces (iOS secondary / tertiary system grouped background).
  card: '#1C1C1E',
  cardHigh: '#2C2C2E',
  // Cards have no outline, except with Increase Contrast.
  cardBorder: 'transparent',
  surface: 'rgba(255,255,255,0.06)',
  surfaceHigh: 'rgba(255,255,255,0.10)',
  field: 'rgba(255,255,255,0.06)',
  border: 'rgba(255,255,255,0.12)',
  borderStrong: 'rgba(255,255,255,0.22)',
  text: '#FFFFFF',
  textSecondary: 'rgba(235,235,245,0.60)',
  textTertiary: 'rgba(235,235,245,0.32)',
  // Lighter than the light-mode purple so links keep 4.5:1 on black.
  accent: '#8B5CF6',
  accentSoft: 'rgba(139,92,246,0.24)',
  // Text and icons on a filled accent, success or error background.
  onAccent: '#FFFFFF',
  success: '#10B981',
  warning: '#F59E0B',
  error: '#EF4444',
  info: '#3B82F6',
  neutral: '#94A3B8',
  scrim: 'rgba(0,0,0,0.60)',
  // Floating controls where Liquid Glass isn't available.
  glassFallback: 'rgba(28,28,30,0.92)',
};

export type Palette = { [K in keyof typeof dark]: string };

const light: Palette = {
  bg: '#F2F2F7',
  card: '#FFFFFF',
  cardHigh: '#E5E5EA',
  cardBorder: 'transparent',
  surface: 'rgba(0,0,0,0.04)',
  surfaceHigh: 'rgba(0,0,0,0.07)',
  field: '#FFFFFF',
  border: 'rgba(60,60,67,0.18)',
  borderStrong: 'rgba(60,60,67,0.30)',
  text: '#000000',
  textSecondary: 'rgba(60,60,67,0.60)',
  textTertiary: 'rgba(60,60,67,0.30)',
  accent: '#7C3AED',
  accentSoft: 'rgba(124,58,237,0.14)',
  onAccent: '#FFFFFF',
  // Darker than in dark mode so small coloured text stays readable on white.
  success: '#059669',
  warning: '#B45309',
  error: '#DC2626',
  info: '#2563EB',
  neutral: '#64748B',
  scrim: 'rgba(0,0,0,0.40)',
  glassFallback: 'rgba(242,242,247,0.92)',
};

// Increase Contrast (docs/DESIGN.md rules 7 and 10): stronger secondary text,
// visible borders and outlined cards; colours darker on light, lighter on dark.
const darkHighContrast: Palette = {
  ...dark,
  cardHigh: '#3A3A3C',
  cardBorder: 'rgba(255,255,255,0.35)',
  border: 'rgba(255,255,255,0.35)',
  borderStrong: 'rgba(255,255,255,0.50)',
  textSecondary: 'rgba(235,235,245,0.85)',
  textTertiary: 'rgba(235,235,245,0.62)',
  accent: '#A78BFA',
  accentSoft: 'rgba(167,139,250,0.30)',
  success: '#34D399',
  warning: '#FBBF24',
  error: '#F87171',
  info: '#60A5FA',
  neutral: '#CBD5E1',
  glassFallback: '#1C1C1E',
};

const lightHighContrast: Palette = {
  ...light,
  cardHigh: '#D1D1D6',
  cardBorder: 'rgba(60,60,67,0.45)',
  border: 'rgba(60,60,67,0.45)',
  borderStrong: 'rgba(60,60,67,0.65)',
  textSecondary: 'rgba(60,60,67,0.88)',
  textTertiary: 'rgba(60,60,67,0.68)',
  accent: '#5B21B6',
  accentSoft: 'rgba(91,33,182,0.16)',
  success: '#047857',
  warning: '#92400E',
  error: '#B91C1C',
  info: '#1D4ED8',
  neutral: '#475569',
  glassFallback: '#F2F2F7',
};

export const palettes = {
  light,
  dark: dark as Palette,
  lightHighContrast,
  darkHighContrast,
};

export type Scheme = 'light' | 'dark';
export type PaletteName = keyof typeof palettes;

export function useScheme(): Scheme {
  return useColorScheme() === 'light' ? 'light' : 'dark';
}

function usePaletteName(): PaletteName {
  const scheme = useScheme();
  return useA11ySetting('increaseContrast') ? `${scheme}HighContrast` : scheme;
}

export function useColors(): Palette {
  return palettes[usePaletteName()];
}

// Styles that follow light / dark mode and Increase Contrast: each sheet is
// built once, on first use, and the hook picks the one for the current setting.
export function makeStyles<T extends StyleSheet.NamedStyles<T>>(factory: (colors: Palette) => T) {
  const sheets: Partial<Record<PaletteName, T>> = {};
  return function useStyles(): T {
    const name = usePaletteName();
    return useMemo(() => (sheets[name] ??= StyleSheet.create(factory(palettes[name]))), [name]);
  };
}

export const radii = { sm: 12, md: 18, lg: 24, pill: 100 } as const;

export const font = { xs: 12, sm: 14, md: 16, lg: 20, xl: 28, xxl: 36 } as const;
