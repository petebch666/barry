import { Platform, Text } from 'react-native';
import { render, screen, fireEvent } from '@testing-library/react-native';

const mockGlass = { api: true, liquid: true, throws: false };
let mockReduceTransparency = false;

jest.mock('@/lib/accessibility', () => ({
  useA11ySetting: (key: string) => key === 'reduceTransparency' && mockReduceTransparency,
}));

jest.mock('expo-glass-effect', () => {
  const { View } = jest.requireActual('react-native');
  return {
    GlassView: (props: object) => <View testID="glass-view" {...props} />,
    isGlassEffectAPIAvailable: () => {
      if (mockGlass.throws) throw new Error('native module missing');
      return mockGlass.api;
    },
    isLiquidGlassAvailable: () => mockGlass.liquid,
  };
});

// glassAvailable is computed once at import, so each case loads a fresh copy.
// The isolated registry has its own react-native, so the OS is set on that copy;
// React itself stays the renderer's copy, or hooks break.
const mockReact = jest.requireActual('react');
function loadGlassSurface(os: typeof Platform.OS = 'ios') {
  let mod!: typeof import('@/components/GlassSurface');
  jest.isolateModules(() => {
    jest.doMock('react', () => mockReact);
    jest.requireActual<typeof import('react-native')>('react-native').Platform.OS = os;
    mod = require('@/components/GlassSurface');
  });
  return mod;
}

describe('GlassSurface', () => {
  beforeEach(() => {
    Object.assign(mockGlass, { api: true, liquid: true, throws: false });
    mockReduceTransparency = false;
  });

  it('uses Liquid Glass on iOS 26', () => {
    expect(loadGlassSurface().glassAvailable).toBe(true);
  });

  it.each(['android', 'web'] as const)('falls back to a solid view on %s', (os) => {
    expect(loadGlassSurface(os).glassAvailable).toBe(false);
  });

  it.each([
    ['iOS before 26', () => { mockGlass.liquid = false; }],
    ['an iOS 26 beta without the API', () => { mockGlass.api = false; }],
    ['a build without the native module', () => { mockGlass.throws = true; }],
  ])('falls back to a solid view on %s', (_name, setup) => {
    setup();
    expect(loadGlassSurface().glassAvailable).toBe(false);
  });

  it('applies the fallback style only without glass', async () => {
    mockGlass.liquid = false;
    const { GlassSurface } = loadGlassSurface();
    await render(
      <GlassSurface testID="surface" style={{ borderRadius: 10 }} fallbackStyle={{ backgroundColor: 'red' }}>
        <Text>Hi</Text>
      </GlassSurface>,
    );
    expect(screen.queryByTestId('glass-view')).toBeNull();
    expect(screen.getByTestId('surface')).toHaveStyle({ borderRadius: 10, backgroundColor: 'red' });
  });

  it('renders a GlassView without the fallback style when glass is available', async () => {
    const { GlassSurface } = loadGlassSurface();
    await render(
      <GlassSurface style={{ borderRadius: 10 }} fallbackStyle={{ backgroundColor: 'red' }}>
        <Text>Hi</Text>
      </GlassSurface>,
    );
    expect(screen.getByTestId('glass-view')).not.toHaveStyle({ backgroundColor: 'red' });
  });

  it('falls back to solid with Reduce Transparency on', async () => {
    mockReduceTransparency = true;
    const { GlassSurface } = loadGlassSurface();
    await render(
      <GlassSurface testID="surface" fallbackStyle={{ backgroundColor: 'red' }}>
        <Text>Hi</Text>
      </GlassSurface>,
    );
    expect(screen.queryByTestId('glass-view')).toBeNull();
    expect(screen.getByTestId('surface')).toHaveStyle({ backgroundColor: 'red' });
  });
});

describe('GlassControl', () => {
  it('presses, and does nothing while disabled', async () => {
    const { GlassControl } = require('@/components/GlassControl') as typeof import('@/components/GlassControl');
    const onPress = jest.fn();
    const { rerender } = await render(<GlassControl label="Confirm" prominent onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Confirm' }));
    expect(onPress).toHaveBeenCalledTimes(1);

    await rerender(<GlassControl label="Confirm" prominent onPress={onPress} disabled />);
    await fireEvent.press(screen.getByRole('button', { name: 'Confirm' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
