import type { ReactNode } from 'react';
import { ScrollView, type ScrollViewProps } from 'react-native';
import { makeStyles } from '@/lib/theme';

// The first view of a screen under a native header. With a transparent
// (Liquid Glass) header on iOS, content must start below it and scroll under
// it: contentInsetAdjustmentBehavior="automatic" does both, and also clears
// the native tab bar.
export function ScreenScroll({ children, contentContainerStyle, ...props }: ScrollViewProps & { children: ReactNode }) {
  const styles = useStyles();
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={styles.root}
      contentContainerStyle={[styles.content, contentContainerStyle]}
      keyboardShouldPersistTaps="handled"
      {...props}
    >
      {children}
    </ScrollView>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { flexGrow: 1 },
}));
