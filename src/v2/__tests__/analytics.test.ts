// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';

const scripts = () => [...document.querySelectorAll('script')].map((s) => s.src);

describe('analytics', () => {
  it('sends nothing without a measurement id', async () => {
    vi.resetModules();
    const { startAnalytics, track } = await import('../analytics');
    startAnalytics();
    track('tour_play');
    expect(window.dataLayer).toBeUndefined();
    expect(scripts()).toEqual([]);
  });

  it("loads Google's script once and queues events for it", async () => {
    vi.resetModules();
    const { startAnalytics, track } = await import('../analytics');
    startAnalytics('G-TEST');
    startAnalytics('G-TEST');
    track('seat_view', { section: 'C-lower' });
    expect(scripts()).toEqual(['https://www.googletagmanager.com/gtag/js?id=G-TEST']);
    expect(Array.from(window.dataLayer!.at(-1) as ArrayLike<unknown>)).toEqual([
      'event',
      'seat_view',
      { section: 'C-lower' },
    ]);
  });
});
