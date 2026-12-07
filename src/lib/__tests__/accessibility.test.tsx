import { AccessibilityInfo, Text } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';

type Handler = (value: boolean) => void;
const handlers: Record<string, Handler> = {};

beforeEach(() => {
  for (const k of Object.keys(handlers)) delete handlers[k];
  jest.spyOn(AccessibilityInfo, 'isReduceTransparencyEnabled').mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, 'isDarkerSystemColorsEnabled').mockResolvedValue(true);
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((event: string, handler: Handler) => {
    handlers[event] = handler;
    return { remove: jest.fn() };
  }) as never);
});

afterEach(() => jest.restoreAllMocks());

// The store is module state, so each case loads a fresh copy (with the
// renderer's React, or hooks break).
const mockReact = jest.requireActual('react');
function load() {
  let mod!: typeof import('@/lib/accessibility');
  jest.isolateModules(() => {
    jest.doMock('react', () => mockReact);
    mod = require('@/lib/accessibility');
  });
  return mod;
}

describe('useA11ySetting (iOS)', () => {
  it('reads the system settings, then follows changes', async () => {
    const { useA11ySetting } = load();
    function Probe() {
      const contrast = useA11ySetting('increaseContrast');
      const transparency = useA11ySetting('reduceTransparency');
      return <Text>{`contrast:${contrast} transparency:${transparency}`}</Text>;
    }
    await render(<Probe />);
    expect(await screen.findByText('contrast:true transparency:false')).toBeTruthy();

    await act(async () => handlers.reduceTransparencyChanged(true));
    expect(screen.getByText('contrast:true transparency:true')).toBeTruthy();

    await act(async () => handlers.darkerSystemColorsChanged(false));
    expect(screen.getByText('contrast:false transparency:true')).toBeTruthy();
  });

  it('subscribes to the system once, however many components ask', async () => {
    const { useA11ySetting } = load();
    function Probe() {
      return <Text>{String(useA11ySetting('reduceMotion'))}</Text>;
    }
    const read = AccessibilityInfo.isReduceMotionEnabled as jest.Mock;
    const before = read.mock.calls.length;
    await render(<><Probe /><Probe /><Probe /></>);
    expect(read.mock.calls.length - before).toBe(1);
  });
});
