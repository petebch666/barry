import { useRouter } from 'expo-router';
import { useGoBack } from '@/lib/navigation';

jest.mock('expo-router', () => ({ useRouter: jest.fn() }));

function router(canGoBack: boolean) {
  const r = { canGoBack: jest.fn(() => canGoBack), back: jest.fn(), replace: jest.fn() };
  jest.mocked(useRouter).mockReturnValue(r as never);
  return r;
}

describe('useGoBack', () => {
  it('goes back when there is history', () => {
    const r = router(true);
    useGoBack('/(app)/(feed)')();
    expect(r.back).toHaveBeenCalled();
    expect(r.replace).not.toHaveBeenCalled();
  });

  it('opens the fallback screen when there is no history (web refresh or direct link)', () => {
    const r = router(false);
    useGoBack('/(app)/(feed)')();
    expect(r.replace).toHaveBeenCalledWith('/(app)/(feed)');
    expect(r.back).not.toHaveBeenCalled();
  });
});
