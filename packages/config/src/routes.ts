import { GAMES } from './games.ts';

export const ROUTES = Object.freeze({
  home: '/',
  portal: '/portal.html',
  portalPage: '/portal.html',
  tapIn: '/tap-in.html',
  profile: '/profile.html',
  editProfile: '/edit-profile.html',
  settings: '/settings.html',
  notifications: '/notifications.html',
  messages: '/messages.html',
  search: '/search.html',
  upload: '/upload.html',
  creator: '/creator.html',
  creatorDimensions: '/creator-dimensions.html',
  admin: '/admin.html',
  feed: '/feed.html',
  gallery: '/gallery.html',
  live: '/live.html',
  watch: '/watch.html',
  music: '/music.html',
  podcast: '/podcast.html',
  radio: '/radio.html',
  sports: '/sports.html',
  store: '/store.html',
  gaming: '/gaming.html',
  meta: '/meta.html',
  avatar: '/avatar.html',
  avatarCharacters: '/avatar-characters.html'
} as const);

export type RouteKey = keyof typeof ROUTES;

export function safeInternalRoute(value: string | null | undefined, fallback: string = ROUTES.portal): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || /[\\\\\u0000-\u001f\u007f]/.test(value)) return fallback;
  try{const url=new URL(value,'https://rb.invalid');if(url.origin!=='https://rb.invalid'||url.pathname.startsWith('//'))return fallback;return url.pathname+url.search+url.hash;}catch{return fallback;}
}


// Historical onboarding is a mode of Edit Profile, not an additional route owner.
export function isOnboardingRoute(pathname: string, search: string): boolean {
  const path=pathname.toLowerCase().replace(/\/$/,'').replace(/\.html$/,'');
  return path==='/onboarding'||(path==='/edit-profile'&&new URLSearchParams(search).get('onboarding')==='1');
}
const onboardingDestinations=new Set<string>([
  ...Object.values(ROUTES).map(route=>route.replace(/\.html$/,'')),
  ...GAMES.map(game=>game.route),'/index','/rb-secret-door','/on-the-go-dash'
]);
export function onboardingReturnRoute(value: string|null|undefined): string {
  const safe=safeInternalRoute(value,ROUTES.profile);
  const url=new URL(safe,'https://rb.invalid');
  const path=url.pathname.replace(/\/$/,'').replace(/\.html$/,'')||'/';
  // No auth, edit or onboarding loops, API endpoints, or unknown destinations.
  if(path==='/tap-in'||path==='/edit-profile'||!onboardingDestinations.has(path))return ROUTES.profile;
  return url.pathname+url.search+url.hash;
}
export function onboardingEntry(destination: string): string {
  const safe=safeInternalRoute(destination);
  const url=new URL(safe,'https://rb.invalid');
  const next=isOnboardingRoute(url.pathname,url.search)?new URLSearchParams(url.search).get('next'):safe;
  return ROUTES.editProfile+'?onboarding=1&next='+encodeURIComponent(onboardingReturnRoute(next));
}
