/**
 * "Challenge a mate": the phone share sheet where it exists, otherwise copy the link.
 * Each step is reported to /api/play/:id/challenge as a first-party analytics event (no answers).
 */
export type ShareMethod = 'sheet' | 'copy';
export type ShareOutcome = 'shared' | 'copied' | 'dismissed' | 'failed';

export function challengeUrl(code: string): string {
  return `${window.location.origin}/c/${code}`;
}

/** Phones and tablets get the native sheet; desktops (even ones with navigator.share) copy the link. */
export function prefersShareSheet(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches;
}

/** Fire-and-forget; keepalive so it still lands if the page is backgrounded by the share target. */
function report(playId: string, outcome: string, method: ShareMethod) {
  fetch(`/api/play/${playId}/challenge`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ outcome, method }),
    credentials: 'same-origin',
    keepalive: true,
  }).catch(() => {});
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to the old way */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '0';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

/**
 * Shares `text` followed by the challenge link. Must be called straight from a tap: the share sheet
 * needs the user gesture, so nothing is awaited before it opens.
 */
export async function shareChallenge(playId: string, code: string, text: string): Promise<{ outcome: ShareOutcome; method: ShareMethod; url: string }> {
  const url = challengeUrl(code);
  const message = `${text} ${url}`;
  if (prefersShareSheet()) {
    report(playId, 'opened', 'sheet');
    try {
      await navigator.share({ text: message });
      report(playId, 'shared', 'sheet');
      return { outcome: 'shared', method: 'sheet', url };
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') {
        report(playId, 'dismissed', 'sheet');
        return { outcome: 'dismissed', method: 'sheet', url };
      }
      // Sheet unavailable after all (e.g. not allowed in this browser): copy instead.
    }
  }
  const ok = await copyText(message);
  report(playId, ok ? 'copied' : 'failed', 'copy');
  return { outcome: ok ? 'copied' : 'failed', method: 'copy', url };
}
