import { Platform, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { useA11ySetting } from '@/lib/accessibility';

// Some iOS 26 betas lack the API and crash on GlassView (expo/expo#40911), and
// a build without the native module throws here; both fall back to solid.
function detectGlass(): boolean {
  if (Platform.OS !== 'ios') return false;
  try {
    return isGlassEffectAPIAvailable() && isLiquidGlassAvailable();
  } catch {
    return false;
  }
}

export const glassAvailable = detectGlass();

interface GlassSurfaceProps extends ViewProps {
  tintColor?: string;
  interactive?: boolean;
  // Used where Liquid Glass doesn't exist (Android, web, iOS < 26) and with
  // Reduce Transparency on.
  fallbackStyle?: StyleProp<ViewStyle>;
}

// Liquid Glass for floating controls only (docs/DESIGN.md rule 3), never content.
export function GlassSurface({ tintColor, interactive, fallbackStyle, style, ...props }: GlassSurfaceProps) {
  const reduceTransparency = useA11ySetting('reduceTransparency');
  if (glassAvailable && !reduceTransparency) {
    return (
      <GlassView
        glassEffectStyle="regular"
        tintColor={tintColor}
        isInteractive={interactive}
        style={style}
        {...props}
      />
    );
  }
  return <View style={[style, fallbackStyle]} {...props} />;
}
