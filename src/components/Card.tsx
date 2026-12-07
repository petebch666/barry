import { View, type ViewProps } from 'react-native';
import { radii, makeStyles } from '@/lib/theme';

// Content is solid, never glass (docs/DESIGN.md rule 1). The border is
// transparent unless Increase Contrast is on, and lets a card take a state
// colour (confirmed, selected) by borderColor.
export function Card({ style, ...props }: ViewProps) {
  const styles = useStyles();
  return <View style={[styles.card, style]} {...props} />;
}

const useStyles = makeStyles((colors) => ({
  card: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    overflow: 'hidden',
  },
}));
