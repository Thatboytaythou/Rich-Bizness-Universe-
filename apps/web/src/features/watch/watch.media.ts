// Public and member views share the same media types, but only members have a snapshot.
export type WatchRow = Record<string, any>;
export function mediaUrl(value: unknown): string {
  if (typeof value !== 'string') return '';
  const source = value.trim();
  if (!/^(https?:\/\/|\/(?!\/))/i.test(source) || source.includes('\\')) return '';
  try {
    const url = new URL(source, location.origin);
    if (url.username || url.password || (url.protocol !== 'https:' && url.origin !== location.origin)) return '';
    return url.href;
  } catch { return ''; }
}
export function playableItems(value: unknown): WatchRow[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.filter(row => {
    if (!row?.source_id || !row.source_type || !mediaUrl(row.media_url)) return false;
    const key = row.source_type + ':' + row.source_id;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
