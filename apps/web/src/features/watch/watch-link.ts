import type { supabase } from '../../core/supabase/client';
import { mediaUrl, type WatchRow } from './watch.media';

type Client = typeof supabase;
type Row = Record<string,unknown>;
const exactId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const visibleRelease = 'metadata->>rb_unpublished_v1.is.null,metadata->>rb_unpublished_v1.neq.true';
const safeModeration = 'moderation_state.is.null,moderation_state.in.(clear,approved)';
const active = (value:unknown) => value == null || value==='clear' || value==='approved';
const hasVideo = (row:Row) => String(row.media_type??'').startsWith('video') || row.post_type==='video';
const unpublished = (row:Row) => (row.metadata as {rb_unpublished_v1?:unknown}|null)?.rb_unpublished_v1===true ||
  (row.metadata as {rb_unpublished_v1?:unknown}|null)?.rb_unpublished_v1==='true';
const text = (value:unknown, fallback='') => typeof value==='string' && value.trim() ? value : fallback;
const number = (value:unknown) => typeof value==='number' && Number.isFinite(value) ? value : 0;

function asWatchRow(row:Row,type:string,media:unknown,section:string,title:string,extra:{
  creator?:unknown; description?:unknown; views?:unknown; author?:string;
}={}):WatchRow|null {
  const url=mediaUrl(media);
  if(!url)return null;
  return {source_type:type,source_id:row.id,creator_id:extra.creator??row.user_id,
    creator_name:text(row.display_name,text(row.username,extra.author??'Rich Creator')),
    title:text(row.title,title),description:text(extra.description??row.description),media_url:url,
    thumbnail_url:mediaUrl(row.thumbnail_url??row.cover_url),duration_seconds:number(row.duration_seconds),
    view_count:number(extra.views??row.view_count),created_at:row.created_at,section};
}

// This is a read of a single public item, never a larger or less restricted catalog.
// The explicit filters also apply to owner/admin sessions that may have broader table access.
export async function readPublicWatchLink(client:Client,type:unknown,id:unknown):Promise<{item:WatchRow|null;error:unknown}> {
  if(typeof id!=='string'||!exactId.test(id))return {item:null,error:null};
  const target=id.toLowerCase();
  const match=(result:{data:unknown;error:unknown},map:(row:Row)=>WatchRow|null)=>{
    if(result.error)return {item:null,error:result.error};
    const row=result.data as Row|null;
    return {item:row?.id===target?map(row):null,error:null};
  };
  switch(type){
    case 'feed_video': return match(await client.from('feed_posts')
      .select('id,user_id,display_name,username,title,body,media_url,file_url,thumbnail_url,cover_url,view_count,created_at,section,visibility,moderation_state,media_type,post_type')
      .eq('id',target).eq('visibility','public').or(safeModeration).or('media_type.like.video%,post_type.eq.video').maybeSingle(),
      row=>row.visibility==='public'&&active(row.moderation_state)&&hasVideo(row)
        ? asWatchRow(row,type,row.media_url??row.file_url,text(row.section,'feed'),'Rich Video',{description:row.body}):null);
    case 'live_recording': return match(await client.from('live_recordings')
      .select('id,user_id,creator_id,title,description,recording_url,thumbnail_url,cover_url,duration_seconds,status,visibility,view_count,created_at')
      .eq('id',target).eq('visibility','public').eq('status','ready').not('recording_url','is',null).maybeSingle(),
      row=>row.visibility==='public'&&row.status==='ready'
        ? asWatchRow(row,type,row.recording_url,'live','Live Replay',{creator:row.creator_id}):null);
    case 'podcast_episode': return match(await client.from('podcast_episodes')
      .select('id,user_id,display_name,username,title,description,video_url,thumbnail_url,cover_url,duration_seconds,play_count,created_at,is_published,visibility,rb_unpublished_v1:metadata->rb_unpublished_v1')
      .eq('id',target).eq('visibility','public').eq('is_published',true).not('video_url','is',null).or(visibleRelease).maybeSingle(),
      row=>row.visibility==='public'&&row.is_published===true&&!unpublished(row)&&row.rb_unpublished_v1!==true&&row.rb_unpublished_v1!=='true'
        ? asWatchRow(row,type,row.video_url,'podcast','Rich Podcast',{views:row.play_count,author:'Rich Podcast'}):null);
    case 'game_clip': return match(await client.from('game_clips')
      .select('id,user_id,display_name,username,title,caption,clip_url,thumbnail_url,view_count,created_at,rb_unpublished_v1:metadata->rb_unpublished_v1')
      .eq('id',target).not('clip_url','is',null).or(visibleRelease).maybeSingle(),
      row=>!unpublished(row)&&row.rb_unpublished_v1!==true&&row.rb_unpublished_v1!=='true'
        ? asWatchRow(row,type,row.clip_url,'gaming','Game Clip',{description:row.caption,author:'Rich Gamer'}):null);
    case 'sports_clip': return match(await client.from('sports_uploads')
      .select('id,user_id,display_name,username,title,caption,file_url,thumbnail_url,views,created_at')
      .eq('id',target).not('file_url','is',null).maybeSingle(),
      row=>asWatchRow(row,type,row.file_url,'sports','Sports Highlight',{description:row.caption,views:row.views,author:'Rich Sports'}));
    case 'sports_replay': return match(await client.from('sports_broadcasts')
      .select('id,user_id,display_name,username,title,description,replay_url,cover_url,viewer_count,created_at,status,access_type')
      .eq('id',target).eq('status','ended').or('access_type.is.null,access_type.in.(free,public)').not('replay_url','is',null).maybeSingle(),
      row=>row.status==='ended'&&(row.access_type==null||row.access_type==='free'||row.access_type==='public')
        ? asWatchRow(row,type,row.replay_url,'sports','Sports Replay',{views:row.viewer_count,author:'Rich Sports'}):null);
    default:return {item:null,error:null};
  }
}
