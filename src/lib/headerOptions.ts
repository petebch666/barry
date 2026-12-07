import { Platform } from 'react-native';
import type { ComponentProps } from 'react';
import type { Stack } from 'expo-router';
import { colors } from '@/lib/theme';

type ScreenOptions = NonNullable<ComponentProps<typeof Stack.Screen>['options']>;
type StaticOptions = Exclude<ScreenOptions, (...args: never[]) => unknown>;

// Native headers (docs/DESIGN.md). On iOS the bar is transparent so content
// scrolls under it and iOS 26 draws it as Liquid Glass; every such screen
// starts with a scroll view using contentInsetAdjustmentBehavior="automatic".
// Android and web get a solid bar. Barry is dark-only until phase 3 adds
// light mode, so colours come from the dark theme.
export const pushedScreen: StaticOptions = {
  headerShown: true,
  headerTransparent: Platform.OS === 'ios',
  headerShadowVisible: false,
  headerTintColor: colors.accent,
  headerTitleStyle: { color: colors.text },
  headerLargeTitleStyle: { color: colors.text },
  headerStyle: Platform.OS === 'ios' ? undefined : { backgroundColor: colors.bg },
  headerBackButtonDisplayMode: 'minimal',
  contentStyle: { backgroundColor: colors.bg },
};

/** The root screen of a tab: a large title that collapses on scroll. */
export const tabRootScreen: StaticOptions = { ...pushedScreen, headerLargeTitle: true };

/** Sheets: a solid bar with Cancel / Save style items, since forms rarely scroll under it. */
export const sheetScreen: StaticOptions = {
  ...pushedScreen,
  headerTransparent: false,
  headerStyle: { backgroundColor: colors.bg },
  presentation: 'modal',
};
