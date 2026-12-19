const uuid = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
export type Receipt = { table?: unknown; id?: unknown; status?: unknown };
export function releasePlaybackLink(record?: Receipt, from?:'following'|'discover'|'profile'|'share') {
  if (record?.status !== 'published' || !uuid(record.id)) return;
  const id = encodeURIComponent(record.id)+(from?'&rb_from='+from:'');
  switch (record.table) {
    case 'game_clips': return {href:'/watch.html?lane=gaming&type=game_clip&id='+id,label:'Watch clip'};
    case 'music_tracks': return {href:'/music.html?track='+id,label:'Open track'};
    case 'podcast_episodes': return {href:'/podcast.html?episode='+id,label:'Open episode'};
    case 'radio_stations': return {href:'/radio.html?id='+id,label:'Open radio show'};
  }
}


export type ReleaseKind = 'music' | 'podcast' | 'radio' | 'gaming';
export function manageReleaseHref(viewer:unknown,owner:unknown,kind:ReleaseKind,id:unknown) {
  if(typeof viewer!=='string'||!viewer||viewer!==owner||!uuid(id))return;
  return '/upload.html?view=releases&manage_kind='+kind+'&manage_release='+encodeURIComponent(id);
}
