import { useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { SymbolView, type SFSymbol, type AndroidSymbol } from 'expo-symbols';

interface IconProps {
  // SF Symbol on iOS, Material Symbol on Android and web (docs/DESIGN.md rule 6).
  sf: SFSymbol;
  md: AndroidSymbol;
  size?: number;
  color: string;
  style?: StyleProp<ViewStyle>;
}

// Decorative: the text or the button's accessibilityLabel says what it means.
// Grows with the text size setting, like the text next to it.
export function Icon({ sf, md, size = 17, color, style }: IconProps) {
  const { fontScale } = useWindowDimensions();
  const scaled = Math.round(size * Math.min(fontScale, 2));
  return (
    <SymbolView
      name={{ ios: sf, android: md, web: md }}
      size={scaled}
      tintColor={color}
      weight="medium"
      style={[{ width: scaled, height: scaled }, style]}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    />
  );
}
