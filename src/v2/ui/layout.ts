/** Keep these in step with the media queries in `v2.css`. */
const PHONE = '(max-width: 820px) and (min-height: 501px), (max-width: 500px)';
const SHORT = '(max-height: 500px) and (min-width: 501px)';

const matches = (query: string) => window.matchMedia?.(query).matches ?? false;

/** Portrait phone or small tablet: panels become bottom sheets. */
export const isPhoneLayout = () => matches(PHONE);
/** Landscape phone: side panels, one at a time. */
export const isShortLayout = () => matches(SHORT);

/** How much of the bowl view the panels cover, so the camera can centre on what is left. */
export function coveredByPanels(panelOpen: boolean, cardOpen: boolean) {
  const size = (selector: string) => document.querySelector<HTMLElement>(selector);
  const card = cardOpen ? size('.v2-card') : null;
  if (isPhoneLayout()) {
    // The top bar and colour chips cover about 150px, which offsets that much of the sheet.
    return { left: 0, right: 0, bottom: Math.max(0, (card?.offsetHeight ?? 0) - 150) };
  }
  const panel = panelOpen && !(cardOpen && isShortLayout()) ? size('.v2-panel') : null;
  return {
    left: panel ? panel.offsetWidth + 14 : 0,
    right: card ? card.offsetWidth + 14 : 0,
    bottom: 0,
  };
}
