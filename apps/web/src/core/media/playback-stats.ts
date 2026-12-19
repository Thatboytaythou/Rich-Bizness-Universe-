type Catalog = 'music_tracks' | 'podcast_episodes' | 'radio_stations' | 'game_clips';
type Source = 'following' | 'discover' | 'profile' | 'share' | 'direct';
type Kind = 'link-open' | 'qualified-play';
type RecordPlayback = (event: {p_catalog:Catalog;p_release_id:string;p_kind:Kind;p_source:Source}) => PromiseLike<{error:unknown}>;
const idPattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const sources=new Set<string>(['following','discover','profile','share']);

// Capture the original route once so queue navigation cannot inherit a prior release's source.
export function createPlaybackStats(record:RecordPlayback,current:()=>boolean,query=location.search) {
  const params=new URLSearchParams(query);
  const hint=params.get('rb_from')||'';
  const origin=sources.has(hint)?hint as Source:'direct';
  const exact:Record<Catalog,string|null>={
    music_tracks:params.get('track'),podcast_episodes:params.get('episode')||(params.get('type')==='podcast'?params.get('id'):null),
    radio_stations:params.get('id'),game_clips:params.get('type')==='game_clip'?params.get('id'):null,
  };
  const sourceFor=(catalog:Catalog,id:unknown):Source=>exact[catalog]===id?origin:'direct';
  const pending=new Set<string>(),sent=new Set<string>(),retryAfter=new Map<string,number>();
  let disposeMedia:()=>void=()=>{},bound:HTMLMediaElement|null=null,key='';
  const remove=()=>{disposeMedia();disposeMedia=()=>{};bound=null;key='';};
  const bind=(media:HTMLMediaElement|null,catalog:Catalog,id:unknown)=>{
    if(!media||typeof id!=='string'||!idPattern.test(id)||!current()){remove();return;}
    const next=catalog+':'+id+':'+media.getAttribute('src');
    if(bound===media&&key===next)return;
    remove();bound=media;key=next;
    const source=sourceFor(catalog,id);
    const emit=(kind:Kind)=>{
      const token=catalog+':'+id+':'+kind;
      if(!current()||pending.has(token)||sent.has(token)||sent.size>=160||Date.now()<(retryAfter.get(token)??0))return;
      pending.add(token);retryAfter.set(token,Date.now()+30_000);
      void Promise.resolve().then(()=>current()?record({p_catalog:catalog,p_release_id:id,p_kind:kind,p_source:source}):null)
        .then(result=>{if(result&&!result.error){sent.add(token);retryAfter.delete(token);}}).catch(()=>{}).finally(()=>pending.delete(token));
    };
    if(source!=='direct')emit('link-open');
    const life=new AbortController();
    let lastTime=media.currentTime,lastMs=performance.now(),elapsed=0,wasPlaying=!media.paused&&!media.seeking;
    const reset=()=>{elapsed=0;lastTime=media.currentTime;lastMs=performance.now();wasPlaying=false;};
    const sample=()=>{
      const now=performance.now(),time=media.currentTime,wall=(now-lastMs)/1000,advanced=time-lastTime;
      const playing=current()&&media.isConnected&&!media.paused&&!media.seeking&&!media.error&&media.readyState>=2;
      if(playing&&wasPlaying&&wall>0&&wall<=3&&advanced>0&&advanced<=wall*Math.max(1,media.playbackRate)+.35)
        elapsed+=Math.min(wall,advanced/Math.max(.25,media.playbackRate));
      lastMs=now;lastTime=time;wasPlaying=playing;
      if(playing&&elapsed>=10)emit('qualified-play');
    };
    for(const event of ['timeupdate','playing','pause','waiting'])media.addEventListener(event,sample,{signal:life.signal});
    for(const event of ['seeking','emptied','error','ratechange'])media.addEventListener(event,reset,{signal:life.signal});
    disposeMedia=()=>life.abort();
  };
  return {bind,dispose:remove,sourceFor};
}
