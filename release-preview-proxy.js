import { next, rewrite } from '@vercel/functions';
import { routeReleasePreview } from './packages/config/src/release-preview.js';

export default function proxy(request) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return next();
  const url = new URL(request.url);
  const release = routeReleasePreview(url);
  if (!release) return next();
  // Transparent: the player still receives its original URL and parameters.
  url.pathname = '/api/release-preview';
  url.search = new URLSearchParams(release).toString();
  return rewrite(url);
}
