import { useMemo } from 'react';
import { Platform } from 'react-native';
import type { ComponentProps } from 'react';
import type { Stack } from 'expo-router';
import { useColors, type Palette } from '@/lib/theme';

type ScreenOptions = NonNullable<ComponentProps<typeof Stack.Screen>['options']>;
type StaticOptions = Exclude<ScreenOptions, (...args: never[]) => unknown>;

// Native headers (docs/DESIGN.md). On iOS the bar is transparent so content
// scrolls under it and iOS 26 draws it as Liquid Glass; every such screen
// starts with a scroll view using contentInsetAdjustmentBehavior="automatic".
// Android and web get a solid bar.
function build(colors: Palette) {
  const pushedScreen: StaticOptions = {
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
  return {
    pushedScreen,
    /** The root screen of a tab: a large title that collapses on scroll. */
    tabRootScreen: { ...pushedScreen, headerLargeTitle: true } as StaticOptions,
    /** Sheets: a solid bar with Cancel / Save style items, since forms rarely scroll under it. */
    sheetScreen: {
      ...pushedScreen,
      headerTransparent: false,
      headerStyle: { backgroundColor: colors.bg },
      presentation: 'modal',
    } as StaticOptions,
  };
}

/** Header options for the current light / dark scheme. */
export function useHeaderOptions() {
  const colors = useColors();
  return useMemo(() => build(colors), [colors]);
}
