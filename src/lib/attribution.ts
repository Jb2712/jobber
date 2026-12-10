/**
 * How this visitor arrived: campaign tags (utm_*), the referring site's host and the landing path.
 * Captured once per tab on the first page view and sent with the first show start, where the server
 * keeps it as the player's original source (later visits never overwrite it). Stored in
 * sessionStorage only: no cookie, nothing sent anywhere but this site.
 */
const KEY = 'jobber_src';
const UTM = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];

export type Attribution = Record<string, string>;

export function captureAttribution(): void {
  try {
    const url = new URL(window.location.href);
    const src: Attribution = {};
    for (const k of UTM) {
      const v = url.searchParams.get(k);
      if (v) src[k] = v.slice(0, 100);
    }
    const tagged = Object.keys(src).length > 0;
    // The first landing in a tab wins, unless a later one carries campaign tags.
    if (sessionStorage.getItem(KEY) && !tagged) return;
    if (document.referrer) {
      const ref = new URL(document.referrer);
      if (ref.host !== url.host) src.referrer = ref.hostname;
    }
    src.landing = url.pathname;
    sessionStorage.setItem(KEY, JSON.stringify(src));
  } catch {
    /* storage blocked or a malformed referrer: attribution is optional */
  }
}

export function attribution(): Attribution | undefined {
  try {
    if (!sessionStorage.getItem(KEY)) captureAttribution();
    const v = sessionStorage.getItem(KEY);
    return v ? (JSON.parse(v) as Attribution) : undefined;
  } catch {
    return undefined;
  }
}
