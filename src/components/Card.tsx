import { StyleSheet, View, type ViewProps } from 'react-native';
import { colors, radii } from '@/lib/theme';

// Content is solid, never glass (docs/DESIGN.md rule 1). The transparent
// border lets a card take a state colour (confirmed, selected) by borderColor.
export function Card({ style, ...props }: ViewProps) {
  return <View style={[styles.card, style]} {...props} />;
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: 'transparent',
    overflow: 'hidden',
  },
});
