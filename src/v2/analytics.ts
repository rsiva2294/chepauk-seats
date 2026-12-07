/**
 * Basic usage counts with Google Analytics. It stays off unless the build has a measurement id
 * (`VITE_GA_ID`), and always off in development and tests, so a copy of this project sends nothing.
 */
export type AnalyticsEvent =
  'seat_view' | 'seat_check' | 'find_best_seats' | 'booking_click' | 'color_mode' | 'tour_play';

declare global {
  interface Window {
    dataLayer?: unknown[];
  }
}

const GA_ID: string | undefined = import.meta.env.VITE_GA_ID;

export const analyticsOn = import.meta.env.PROD && Boolean(GA_ID);

let started = false;

function gtag(..._args: unknown[]) {
  // Google's script only understands the `arguments` object itself, not an array copy of it.
  // eslint-disable-next-line prefer-rest-params
  window.dataLayer!.push(arguments);
}

export function startAnalytics(id: string | undefined = analyticsOn ? GA_ID : undefined) {
  if (!id || started) return;
  started = true;
  window.dataLayer = window.dataLayer ?? [];
  gtag('js', new Date());
  // Usage counts only: nothing for advertising.
  gtag('config', id, { allow_google_signals: false, allow_ad_personalization_signals: false });
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
  document.head.appendChild(script);
}

/** Record one action. Send stand ids and settings only, never anything a person typed or could be known by. */
export function track(event: AnalyticsEvent, params: Record<string, string | number> = {}) {
  if (started) gtag('event', event, params);
}
