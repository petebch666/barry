# Barry design charter

Barry follows Apple's Liquid Glass guidance on iOS 26 and degrades to the same
structure on Android and the web. Sources: [Adopting Liquid Glass](https://developer.apple.com/documentation/technologyoverviews/adopting-liquid-glass),
[HIG – Materials](https://developer.apple.com/design/human-interface-guidelines/materials),
[Expo GlassEffect (SDK 56)](https://docs.expo.dev/versions/v56.0.0/sdk/glass-effect),
[Expo native tabs (SDK 56)](https://docs.expo.dev/versions/v56.0.0/sdk/router/native-tabs).

## Rules

1. **Glass is for navigation and controls, never content.** Tab bar, header bars,
   sheets and a few floating controls. Cards, lists and backgrounds are solid
   (`Card`, `colors.card` / `colors.cardHigh`).
2. **System components first.** Native tabs (`expo-router/unstable-native-tabs`),
   native stack headers (`src/lib/headerOptions.ts`), modal sheets. They adopt
   Liquid Glass by themselves; don't give them custom backgrounds.
3. **Custom glass sparingly.** Only for a floating control with no system
   equivalent (the Ping button, map controls), with `expo-glass-effect`. Use the
   `regular` variant; `clear` only over maps or photos, with a 35% dark dim
   layer when the background is bright. Group nearby glass in a `GlassContainer`.
   Use `GlassSurface` (or `GlassControl` for a capsule button): it falls back to
   a solid view on Android, web, iOS before 26 and iOS 26 betas without the API.
4. **Content scrolls under the bars.** The first view of every screen under a
   native header is a scroll view with `contentInsetAdjustmentBehavior="automatic"`
   (`ScreenScroll`, or the prop on a `FlatList`/`ScrollView`). No hand-made
   safe-area padding for bars.
5. **Header items:** `HeaderButton` in `headerLeft` / `headerRight`. Cancel on the
   left of sheets, the primary action (prominent) on the right. Every icon-only
   item needs an accessibility label.
6. **Icons:** SF Symbols on iOS (`sf`), Material icons on Android (`md`). No emoji
   or Unicode glyphs as icons.
7. **Colour:** sparing; the purple accent for primary actions and selection.
   Semantic colours with light, dark and increased-contrast variants.
8. **Type:** system font, sizes that follow Dynamic Type. Section headers in
   Title Case.
9. **Shapes:** rounded corners concentric with their container; standard spacing.
10. **Accessibility:** test with Reduce Transparency, Increase Contrast and Reduce
    Motion; touch targets at least 44 pt.

## Status

| Phase | Scope | State |
|---|---|---|
| 1. Native structure | Native tabs, native headers with large titles, native sheet headers, groups moved under the Me tab, brand bar removed | Done |
| 2. Content layer | Solid `Card` and `Button` (no blur, `expo-blur` removed); real glass via `GlassSurface` / `GlassControl` on the Ping button, the map legend and the location map's Cancel / Confirm. `expo-glass-effect` was already in the 1.0.0 binary (expo-router depends on it), so this shipped over the air | Done |
| 3. Colour and type | Light and dark mode with semantic colours (the app is forced dark until then, in `app/_layout.tsx`), Dynamic Type, SF Symbols everywhere | To do |
| 4. Polish | Reduce Transparency fallback, 44 pt targets audit, layered app icon (Icon Composer) | To do |
