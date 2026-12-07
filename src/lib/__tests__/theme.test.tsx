import { Text, useColorScheme } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { makeStyles, palettes, useColors } from '@/lib/theme';

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: jest.fn(),
}));
const mockScheme = useColorScheme as jest.MockedFunction<typeof useColorScheme>;

const useStyles = makeStyles((colors) => ({ title: { color: colors.text } }));

function Sample() {
  const styles = useStyles();
  const colors = useColors();
  return <Text style={[styles.title, { backgroundColor: colors.bg }]}>Barry</Text>;
}

describe('palettes', () => {
  it('define the same colours in light and dark', () => {
    expect(Object.keys(palettes.light).sort()).toEqual(Object.keys(palettes.dark).sort());
  });

  // Screens add an alpha suffix to these (colors.success + '28').
  it.each(['accent', 'success', 'warning', 'error', 'info', 'neutral'] as const)(
    '%s is 6-digit hex in both schemes',
    (key) => {
      expect(palettes.light[key]).toMatch(/^#[0-9A-F]{6}$/i);
      expect(palettes.dark[key]).toMatch(/^#[0-9A-F]{6}$/i);
    },
  );
});

describe('makeStyles / useColors', () => {
  it.each(['light', 'dark'] as const)('use the %s palette in that mode', async (scheme) => {
    const palette = palettes[scheme];
    mockScheme.mockReturnValue(scheme);
    await render(<Sample />);
    expect(screen.getByText('Barry')).toHaveStyle({ color: palette.text, backgroundColor: palette.bg });
  });

  it('falls back to dark when the scheme is unknown', async () => {
    mockScheme.mockReturnValue('unspecified');
    await render(<Sample />);
    expect(screen.getByText('Barry')).toHaveStyle({ color: palettes.dark.text });
  });

  it('follows a change of scheme', async () => {
    mockScheme.mockReturnValue('dark');
    const { rerender } = await render(<Sample />);
    mockScheme.mockReturnValue('light');
    await rerender(<Sample />);
    expect(screen.getByText('Barry')).toHaveStyle({ color: palettes.light.text });
  });
});
