// Use only a confirmed public playback route, never a storage URL or draft URL.
export function releaseSharePayload(href: string, title: string): ShareData & {url:string} {
  const url=new URL(href,location.origin);
  url.searchParams.set('rb_from','share');
  return {title,url:url.href};
}

// Call directly from the click, before awaiting anything, to retain user activation.
export async function openReleaseShare(payload: ShareData): Promise<'handled' | 'cancelled' | 'unavailable'> {
  try {
    if (typeof navigator.share !== 'function'
      || (typeof navigator.canShare === 'function' && !navigator.canShare(payload))) return 'unavailable';
    await navigator.share(payload);
    // Handing off to the OS does not confirm that anything was sent.
    return 'handled';
  } catch (error) {
    return error instanceof DOMException && error.name === 'AbortError' ? 'cancelled' : 'unavailable';
  }
}

export async function copyReleaseUrl(url: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(url); return true; }
  catch { return false; }
}
