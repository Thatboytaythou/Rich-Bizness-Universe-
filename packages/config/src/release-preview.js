export const RELEASE_ORIGIN = 'https://rich-bizness.com';

export const RELEASE_PREVIEWS = {
  music: {
    page:'music', param:'track', section:'Music', table:'music_tracks', title:'title', description:'description',
    art:['cover_url'], defaultArt:'vinyl', coverBuckets:['music-covers'], publicFields:['visibility','is_published']
  },
  podcast: {
    page:'podcast', param:'episode', section:'Podcast', table:'podcast_episodes', title:'title', description:'description',
    art:['thumbnail_url','cover_url'], defaultArt:'air-studio', coverBuckets:['podcast-covers'], publicFields:['visibility','is_published']
  },
  radio: {
    page:'radio', param:'id', section:'Recorded Radio', table:'radio_stations', title:'station_name', description:'description',
    art:['cover_url'], defaultArt:'frequency', coverBuckets:['radio-covers'], publicFields:['is_public','is_live','recorded:metadata->recorded_show']
  },
  gaming: {
    page:'watch', param:'id', section:'Gameplay', table:'game_clips', title:'title', description:'caption',
    art:['thumbnail_url'], defaultArt:'gaming', coverBuckets:['game-covers'], publicFields:[]
  }
};

export function releasePreviewSpec(kind) {
  return typeof kind === 'string' && Object.hasOwn(RELEASE_PREVIEWS,kind) ? RELEASE_PREVIEWS[kind] : null;
}

export function isReleaseId(id) {
  return typeof id === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);
}

export function releasePlaybackUrl(kind,id) {
  const spec = releasePreviewSpec(kind);
  if (!spec || !isReleaseId(id)) return null;
  const url = new URL('/'+spec.page+'.html',RELEASE_ORIGIN);
  if (kind==='gaming') {
    url.searchParams.set('lane','gaming');
    url.searchParams.set('type','game_clip');
  }
  url.searchParams.set(spec.param,id);
  return url;
}

// Scope the rewrite to exact playable links. Do not touch other page visits,
// other Watch types, or radio station aliases that take precedence in-app.
export function routeReleasePreview(url) {
  const pathname = url.pathname.replace(/\.html$/,'');
  const kind = Object.keys(RELEASE_PREVIEWS).find(k=>pathname==='/'+RELEASE_PREVIEWS[k].page);
  if (!kind || url.searchParams.has('__rb_no_preview')) return null;
  const spec = RELEASE_PREVIEWS[kind], ids = url.searchParams.getAll(spec.param);
  if (ids.length!==1 || !isReleaseId(ids[0])) return null;
  if (kind==='radio' && url.searchParams.get('station')) return null;
  if (kind==='gaming' && (url.searchParams.get('type')!=='game_clip' || url.searchParams.get('lane')!=='gaming')) return null;
  return {kind,id:ids[0]};
}
