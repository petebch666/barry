import { useMemo } from 'react';
import { StyleSheet, useColorScheme } from 'react-native';

// Semantic colours, after the iOS system palette (docs/DESIGN.md rule 7).
// Status colours stay 6-digit hex so a screen can add an alpha suffix
// (colors.success + '28').
const dark = {
  bg: '#000000',
  // Solid grouped surfaces (iOS secondary / tertiary system grouped background).
  card: '#1C1C1E',
  cardHigh: '#2C2C2E',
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

export const palettes = { light, dark: dark as Palette };

export type Scheme = keyof typeof palettes;

export function useScheme(): Scheme {
  return useColorScheme() === 'light' ? 'light' : 'dark';
}

export function useColors(): Palette {
  return palettes[useScheme()];
}

// Styles that follow light / dark mode: both sheets are built once, on first
// use, and the hook picks the one for the current scheme.
export function makeStyles<T extends StyleSheet.NamedStyles<T>>(factory: (colors: Palette) => T) {
  const sheets: Partial<Record<Scheme, T>> = {};
  return function useStyles(): T {
    const scheme = useScheme();
    return useMemo(() => (sheets[scheme] ??= StyleSheet.create(factory(palettes[scheme]))), [scheme]);
  };
}

export const radii = { sm: 12, md: 18, lg: 24, pill: 100 } as const;

export const font = { xs: 12, sm: 14, md: 16, lg: 20, xl: 28, xxl: 36 } as const;
