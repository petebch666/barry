import React from 'react';
import { View, Text } from 'react-native';
import { makeStyles, useColors } from '@/lib/theme';
import { Icon } from '@/components/Icon';

interface State { hasError: boolean; }

export class MapErrorBoundary extends React.Component<React.PropsWithChildren<object>, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return <MapFallback />;
    }
    return this.props.children;
  }
}

function MapFallback() {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View style={styles.fallback}>
      <Icon sf="map" md="map" size={28} color={colors.textTertiary} />
      <Text style={styles.text}>Map unavailable</Text>
      <Text style={styles.hint}>Map failed to load.</Text>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  fallback: {
    height: 200,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  text: { fontSize: 15, fontWeight: '600', color: colors.textSecondary },
  hint: { fontSize: 12, color: colors.textTertiary, textAlign: 'center', paddingHorizontal: 24 },
}));
