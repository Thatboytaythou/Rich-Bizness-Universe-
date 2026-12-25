// Run the real page modules with isolated media, Auth and database fixtures.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {build} from 'esbuild';
import {hostMicOptions} from '../apps/web/src/pages/live/device-mic.ts';

assert.deepEqual(hostMicOptions(false,false),{echoCancellation:true,noiseSuppression:true,autoGainControl:true});
assert.deepEqual(hostMicOptions(true,true),{echoCancellation:true,noiseSuppression:true,autoGainControl:true});
assert.deepEqual(hostMicOptions(true,false),{echoCancellation:false,noiseSuppression:false,autoGainControl:true});

const editModule=await build({entryPoints:['apps/web/src/features/upload/clip-editor.ts'],bundle:true,write:false,format:'esm'});
const {projectCaptions}=await import('data:text/javascript;base64,'+Buffer.from(editModule.outputFiles[0].contents).toString('base64'));
const retained=[{start:0,end:2},{start:4,end:7}];
assert.deepEqual(projectCaptions([{start:1.5,end:4.5,text:'Across cut',look:'gold'}],retained),[
  {start:1.5,end:2.5,text:'Across cut',look:'gold'},
]);
assert.deepEqual(projectCaptions([{start:1,end:2,text:'Before'},{start:2.2,end:3.8,text:'Cut'},{start:4,end:5,text:'After'}],retained),[
  {start:1,end:2,text:'Before'},{start:2,end:3,text:'After'},
]);

const {chromium}=createRequire(resolve(process.env.RB_BROWSER_PREFIX??'.','package.json'))('playwright');
const browser=await chromium.launch({headless:true,
  args:['--autoplay-policy=no-user-gesture-required']});
const fixture = `
export const getAuthSnapshot=()=>window.session;
export const subscribeAuth=()=>()=>{};
export const supabase=window.db;
export const RoomEvent={Disconnected:'disconnected',TrackSubscribed:'subscribed',TrackUnsubscribed:'unsubscribed'};
export const Track={Kind:{Video:'video'}};
export class Room{
  localParticipant={async publishTrack(){}};
  on(){}
  async connect(){}
  async disconnect(){}
}
function local(track){
  window.tracks.push(track);
  return {mediaStreamTrack:track,attach(){const el=document.createElement('video');el.srcObject=new MediaStream([track]);return el;},
    detach:()=>[],stop:()=>track.stop()};
}
export async function createLocalVideoTrack(){
  const c=document.createElement('canvas');c.width=160;c.height=120;
  const ctx=c.getContext('2d');let n=0;
  const track=c.captureStream(15).getVideoTracks()[0];
  function draw(){
    if(track.readyState==='ended')return;
    ctx.fillStyle='rgb(20,180,65)';ctx.fillRect(0,0,160,120);
    ctx.fillStyle='white';ctx.fillRect(12,18,20,20);
    ctx.fillStyle='black';ctx.fillRect(n++%150,0,2,2);requestAnimationFrame(draw);
  }
  draw();return local(track);
}
export async function createLocalAudioTrack(options){
  window.hostMicCapture={options,sessionType:navigator.audioSession?.type};
  const ctx=new AudioContext(),dest=ctx.createMediaStreamDestination();
  const oscillator=ctx.createOscillator();oscillator.connect(dest);oscillator.start();
  return local(dest.stream.getAudioTracks()[0]);
}`;
async function pageFor(kind,signedIn,search='',context,owner='host'){
 const output=await build({entryPoints:['apps/web/src/'+(kind==='upload'?'features/upload/upload.page.ts':kind==='watch'?'features/watch/watch.page.ts':'pages/live/live.page.ts')],
   alias:{'@rb/config/buckets':resolve('packages/config/src/buckets.ts')},write:false,loader:{'.css':'empty'},bundle:true,format:'iife',globalName:'appModule',plugins:[{
     name:'offline',setup(b){
       b.onResolve({filter:/auth\/auth-store$|supabase\/client$|^livekit-client$/},()=>({path:'fixtures',namespace:'mock'}));
       b.onResolve({filter:/config\/env$/},()=>({path:'env',namespace:'mock'}));
       b.onLoad({filter:/.*/,namespace:'mock'},args=>({contents:args.path==='env'?"export const ENV={supabaseUrl:'https://fixture.supabase.co',supabasePublishableKey:'sb_publishable_offline_fixture'};":fixture}));
     }
   }]});
 const page=context ? await context.newPage() : await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
 page.setDefaultTimeout(8000);
 const unexpected=[];
 page.on('pageerror',err=>{console.error(err.message);unexpected.push(err.message);});
 await page.route('**/*',route=>{
   const req=route.request();
   if(req.method()!=='GET')unexpected.push(req.method()+' '+req.url());
   if(req.resourceType()==='document')return route.fulfill({contentType:'text/html',body:'<html><head><meta name="viewport" content="width=device-width"></head><body><div id="app" data-page-epoch="1" data-page-owner="rich-bizness-'+kind+'-v'+(kind==='upload'?'3':kind==='watch'?'4':'5')+'"></div></body></html>'});
   return route.abort();
 });
 await page.goto('https://offline.invalid/'+kind+'.html'+search);
 await page.evaluate(({signedIn,owner})=>{
   const user=signedIn?{id:owner}:null;
   window.session={user,session:user?{user,access_token:'local'}:null};
   const replay={source_type:'live_recording',source_id:'one',section:'live',title:'First',media_url:'/media/one.webm'};
   window.items=[replay,replay,{...replay,source_id:'two',media_url:'/media/two.webm'},
     {...replay,source_id:'bad',media_url:'javascript:void(0)'},{...replay,source_id:'empty',media_url:' '}];
   const controlled=location.search.includes('commentControls');
   const videoId='11111111-1111-4111-8111-111111111111';
   const ownId='22222222-2222-4222-8222-222222222222', otherId='33333333-3333-4333-8333-333333333333';
   if(controlled)window.items=[{...replay,source_id:videoId,media_url:'/media/comment.webm'}];
   window.watchComments=[{id:ownId,body:'Own comment',display_name:'Fixture',created_at:'2026-12-18T01:00:00Z'},{id:otherId,body:'Another viewer',display_name:'Guest',created_at:'2026-12-18T01:01:00Z'}];
   window.calls=[];window.tracks=[];
   const audioHints=[];
   let audioType='auto';
   Object.defineProperty(navigator,'audioSession',{configurable:true,value:{get type(){return audioType;},set type(type){audioHints.push(type);audioType=type;}}});
   window.audioHints=audioHints;
   Object.defineProperty(navigator,'canShare',{configurable:true,value:({files})=>files?.length===1});
   Object.defineProperty(navigator,'share',{configurable:true,value:async({files})=>{
     const [file]=files;
     window.sharedFile={name:file.name,size:file.size,type:file.type,activated:navigator.userActivation.isActive};
   }});
   window.transfers=[];
   window.db={
    storage:{from(bucket){return {
      async upload(path,file,options){window.transfers.push({bucket,path,bytes:file.size,upsert:options.upsert,type:options.contentType});return {error:null};},
      getPublicUrl(path){return {data:{publicUrl:'https://offline.invalid/'+bucket+'/'+path}};}
    };}},
    from(table){
      if(location.search.includes('exactLink=')&&['feed_posts','live_recordings','podcast_episodes','sports_uploads','sports_broadcasts','game_clips'].includes(table)){
        const eq={},filters=[];
        return {select(){return this;},eq(k,v){eq[k]=v;return this;},or(value){filters.push(value);return this;},not(){return this;},
          async maybeSingle(){
            window.calls.push({name:'exact:'+table,args:{...eq,filters}});
            const mode=new URLSearchParams(location.search).get('exactLink');
            if(mode==='missing')return {data:null,error:null};
            const closed=mode==='restricted'||window.exactRevoked;
            const row={id:eq.id,user_id:'host',title:'Archived '+table,visibility:closed?'private':'public',
              media_type:'video/webm',moderation_state:closed?'blocked':'approved',status:table==='sports_broadcasts'?'ended':'ready',
              is_published:!closed,access_type:closed?'paid':'free',rb_unpublished_v1:!!closed};
            const column={feed_posts:'media_url',live_recordings:'recording_url',podcast_episodes:'video_url',
              sports_uploads:'file_url',sports_broadcasts:'replay_url',game_clips:'clip_url'}[table];
            row[column]='/media/exact.webm';
            return {data:row,error:null};
          }};
      }
      if(table==='game_clips'){
        let id;
        return {select(){return this;},eq(key,value){if(key==='id')id=value;return this;},not(){return this;},or(){return this;},async maybeSingle(){
          window.calls.push({name:table,args:{id}});
          if(id==='da1e1b57-1fb0-4dbb-8969-48b9062eb702')return {data:{id,title:'First drop (renamed)',user_id:'host',clip_url:'/media/exact.webm'},error:null};
          return {data:id==='11111111-2222-4333-8444-555555555555'?{id,title:'Exact community clip',user_id:'host',clip_url:'/media/exact.webm'}:null,error:null};
        }};
      }
      if(table==='live_streams'){
        const filters={};
        return {select(fields){filters.fields=fields;return this;},eq(k,v){filters[k]=v;return this;},in(k,v){filters[k]=v;return this;},
          async maybeSingle(){
            window.calls.push({name:table,args:filters});
            return {data:{id:'11111111-2222-4333-8444-555555555555',creator_id:'other',status:'live',currency:'usd',access_type:'vip',price_cents:500},error:null};
          }};
      }
      return {insert(payload){window.calls.push({name:table,args:payload});const response=Promise.resolve({error:null});response.abortSignal=()=>response;return response;}};
    },
    rpc(name,args){
      if(name==='rb_creator_media_capability_v1') return Promise.resolve({data:location.search.includes('creator=on'),error:null});
      window.calls.push({name,args});
      const stream={id:'room',creator_id:'host',status:'live',livekit_room_name:'fixture'};
      let data;
      switch(name){
        case 'rb_upload_snapshot':
          data={routes:[{section:'live',route_key:'live-recording',bucket:'live-recordings',is_public:true},
            {section:'feed',route_key:'feed',bucket:'general-uploads',is_public:true},
            {section:'gallery',route_key:'gallery',bucket:'gallery-media',is_public:true},
            {section:'store',route_key:'store-digital',bucket:'store-digital',is_public:false}]};
          if(location.search.includes('creator=on')) {
            const audio=['audio/mpeg','audio/mp4','audio/wav','audio/ogg','audio/flac'];
            const video=['video/mp4','video/webm','video/quicktime'];
            const append=(section,route_key,bucket,media_type,allowed_mime_types,accepted_extensions)=>{
              data.routes.push({section,route_key,bucket,is_public:true,media_type,allowed_mime_types,accepted_extensions});
            };
            append('music','music','music-audio','audio',audio,['mp3','m4a','wav','ogg','flac']);
            append('podcast','podcast','podcast-video','video',video,['mp4','mov','webm']);
            append('podcast','podcast-audio','podcast-audio','audio',audio,['mp3','m4a','wav','ogg','flac']);
            append('radio','radio-audio','radio-audio','audio',audio,['mp3','m4a','wav','ogg','flac']);
            append('gaming','game-clips','game-clips','video',video,['mp4','mov','webm']);
          }
          break;
        case 'rb_register_upload':
          data={user_id:'host',file_path:args.p_file_path,bucket:args.p_route_key==='gallery'?'gallery-media':'general-uploads',route_key:args.p_route_key,
            published_record:{table:'feed_posts',id:'11111111-2222-4333-8444-555555555556',status:window.failReceipt?'pending':'published'}};
          break;
        case 'rb_publish_creator_media_v1': {
          const route=args.p_route_key;
          const {bucket,table}={
            music:{bucket:'music-audio',table:'music_tracks'},
            podcast:{bucket:'podcast-video',table:'podcast_episodes'},
            'podcast-audio':{bucket:'podcast-audio',table:'podcast_episodes'},
            'radio-audio':{bucket:'radio-audio',table:'radio_stations'},
            'game-clips':{bucket:'game-clips',table:'game_clips'}
          }[route];
          data={user_id:'host',file_path:args.p_file_path,bucket,route_key:route,
            published_record:{table,id:'11111111-2222-4333-8444-555555555555',status:'published'}};
          break;
        }
        case 'rb_watch_feed':data=window.items;break;
        case 'rb_watch_snapshot':data={items:window.items,comments:controlled?(args.p_source_id===videoId?window.watchComments.map(c=>({...c})):[]):[{body:'Member comment'}]};break;
        case 'rb_watch_owned_comment_ids_v1':
          if(window.commentMigrationMissing)return Promise.resolve({error:{code:'PGRST202'}});
          data=controlled&&owner==='host'&&args.p_source_id===videoId&&args.p_ids.includes(ownId)&&window.watchComments.some(c=>c.id===ownId)?[ownId]:[];break;
        case 'rb_watch_manage_comment_v1': {
          const c=window.watchComments.find(c=>owner==='host'&&args.p_comment_id===ownId&&c.id===ownId&&c.body===args.p_expected_body);
          if(!c||args.p_source_type!=='live_recording'||args.p_source_id!==videoId||window.commentConflict)
            return Promise.resolve({error:{code:'40001'}});
          if(args.p_action==='edit')c.body=args.p_body;
          else window.watchComments=window.watchComments.filter(comment=>comment.id!==c.id);
          data={id:c.id,action:args.p_action,body:args.p_body};break;
        }
        case 'rb_watch_action':data={active:true};break;
        case 'rb_live_snapshot':data={live:[],metrics:{live_count:3,viewer_count:8,member_count:2}};break;
        case 'rb_go_live_bootstrap':data={categories:[],active_stream:location.hash==='#already-live'?stream:null};break;
        case 'rb_start_live_stream':data={ok:true,stream};break;
        case 'rb_live_action':data=args.p_action==='purchase'?
          {ok:true,requires_payment:true,kind:'purchase',amount_cents:700,currency:'usd',reference_id:'fixture'}:{ok:true};break;
        case 'rb_end_live_stream':data={ok:true,stream,recording:{id:'one',status:'processing'}};break;
        default: throw Error('Unexpected RPC '+name);
      }
      const response=Promise.resolve({data,error:null});
      response.abortSignal=()=>response;
      return response;
    },
    auth:{getSession:async()=>({data:{session:window.session.session}})},
    channel(){return {on(_,f,cb){if(f.table==='live_recordings')window.refresh=cb;return this;},subscribe(){return this;}};},
    removeChannel:async()=>{}
   };
   const original=window.setInterval;
   window.setInterval=(fn,ms,...args)=>{if(ms===30000)window.beat=fn;return original(fn,ms,...args);};
   const fetch=window.fetch.bind(window);
   window.fetch=(url,opts)=>url==='/api/live/token'
     ? Promise.resolve(Response.json({ok:true,role:'host',url:'wss://offline.invalid',token:'fixture',roomName:'fixture'}))
     : fetch(url,opts);
 },{signedIn,owner});
 if(kind==='watch'){
   await page.addStyleTag({path:'apps/web/src/features/watch/watch.css'});
   await page.addStyleTag({path:'apps/web/src/core/media/edit-post.css'});
 }
 if(kind==='live')await page.addStyleTag({path:'apps/web/src/styles/live-studio.css'});
 if(kind==='upload')await page.addStyleTag({path:'apps/web/src/features/upload/upload.css'});
 await page.addScriptTag({content:output.outputFiles[0].text});
 await page.evaluate(()=>window.appModule.mount());
 return {page,async close(){await page.evaluate(()=>window.__rbPageCleanup());await page.close();assert.deepEqual(unexpected,[]);}};
}
try{
 for(const signedIn of [false,true]){
   const firstDrop=await pageFor('watch',signedIn,'?lane=gaming&type=game_clip&id=da1e1b57-1fb0-4dbb-8969-48b9062eb702');
   const playGame=firstDrop.page.getByRole('link',{name:'Play Portal Dash',exact:true});
   await playGame.waitFor();
   assert.equal(await playGame.getAttribute('href'),'/portal-dash');
   assert.equal(await firstDrop.page.locator('#watchPlayer').getAttribute('src'),'https://offline.invalid/media/exact.webm');
   assert.equal(await firstDrop.page.locator('#watchPlayBtn').count(),1);
   if(!signedIn){
     await playGame.click();
     assert.equal(new URL(firstDrop.page.url()).pathname,'/portal-dash');
     await firstDrop.page.close();
   }else await firstDrop.close();
 }
 console.log('WATCH_PORTAL_DASH_CTA_PASS: exact share-link clip, known game route, guest and member controls remain.');
 const guest=await pageFor('watch',false,'?lane=live&type=live_recording&id=two');
 const p=guest.page;
 assert.equal(await p.locator('#watchRail [data-key]').count(),2);
 assert.equal(await p.locator('#watchPlayer').getAttribute('src'),'https://offline.invalid/media/two.webm');
 await p.getByText('This replay couldn’t play.',{exact:false}).waitFor();
 assert.equal(await p.locator('#watchPlayBtn').innerText(),'Retry video');
 assert.equal(await p.locator('#watchPlayer').evaluate(video=>video.controls),false);
 // A tiny synthetic VP8 video lets the real player recover from the offline error.
 const retryMedia=Buffer.from('GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAAJdEU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHWTbuMU6uEElTDZ1OsggEjTbuMU6uEHFO7a1OsggJH7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmsCrXsYMPQkBNgIxMYXZmNjEuNy4xMDNXQYxMYXZmNjEuNy4xMDNEiYhAf0AAAAAAABZUrmvIrgEAAAAAAAA/14EBc8WIPUgItI7tvK+cgQAitZyDdW5kiIEAhoVWX1ZQOIOBASPjg4QF9eEA4JCwgSC6gSCagQJVsIRVuYEBElTDZ/tzc59jwIBnyJlFo4dFTkNPREVSRIeMTGF2ZjYxLjcuMTAzc3PWY8CLY8WIPUgItI7tvK9nyKFFo4dFTkNPREVSRIeUTGF2YzYxLjE5LjEwMSBsaWJ2cHhnyKFFo4hEVVJBVElPTkSHkzAwOjAwOjAwLjUwMDAwMDAwMAAfQ7Z1QJ7ngQCjvYEAAIAQAwCdASogACAAAEcIhYWIhYSIAgICdaoD+AP6AghZDL0A/v1u8//itYdZxf+K3//TZPFXjP/piwCjlYEAZACxAQAFEKwAGAAYWC/0AAhwAKOVgQDIALEBAAUQrAAYABhYL/QACHAAo5WBASwAsQEABRCsABgAGFgv9AAIcACjlYEBkACxAQAFEKwAGAAYWC/0AAhwABxTu2uRu4+zgQC3iveBAfGCAaPwgQM=','base64');
 await p.route('**/media/two.webm',route=>route.fulfill({contentType:'video/webm',body:retryMedia}));
 await p.locator('#watchPlayBtn').click();
 await p.waitForFunction(()=>{ const v=document.querySelector('#watchPlayer'); return v?.controls && v.videoWidth===32 && !v.paused; });
 assert.equal(await p.locator('#watchPlaybackStatus').innerText(),'');
 await p.locator('#watchRail [data-key]').first().click();
 await p.waitForFunction(()=>document.querySelector('#watchPlayer')?.src.endsWith('one.webm'));
 await p.evaluate(()=>{window.player=document.querySelector('#watchPlayer');window.refresh();});
 assert.equal(await p.evaluate(()=>window.player===document.querySelector('#watchPlayer')),true);
 await p.evaluate(()=>{window.items=[];window.refresh();});
 await p.locator('#watchPlayer').waitFor({state:'detached'});
 const guestRPC=await p.evaluate(()=>window.calls.map(x=>x.name));
 assert.ok(guestRPC.length>=3 && guestRPC.every(x=>x==='rb_watch_feed'));
 await guest.close();
 const missingReplay=await pageFor('watch',false,'?lane=live&type=live_recording&id=empty');
 await missingReplay.page.getByText('This Live replay isn’t available to play.',{exact:false}).waitFor();
 assert.equal(await missingReplay.page.locator('#watchPlayer, #watchPlayBtn').count(),0);
 assert.equal(await missingReplay.page.locator('#watchRail [data-key]').count(),2);
 await missingReplay.page.evaluate(()=>{window.items=[];window.refresh();});
 await missingReplay.page.getByText('No playable Live replays listed.').waitFor();
 await missingReplay.page.locator('[data-lane="live"]').click();
 await missingReplay.page.getByText('No Live replays to play yet.').waitFor();
 assert.equal(await missingReplay.page.locator('#watchPlayer, #watchPlayBtn').count(),0);
 await missingReplay.close();
 console.log('WATCH_AVAILABILITY_PASS: missing, empty, and playback failure states');
 const archived='11111111-2222-4333-8444-555555555556';
 for(const [type,table,guards,member] of [
   ['feed_video','feed_posts',{visibility:'public'},false],
   ['live_recording','live_recordings',{visibility:'public',status:'ready'},false],
   ['podcast_episode','podcast_episodes',{visibility:'public',is_published:true},true],
   ['game_clip','game_clips',{},false],
   ['sports_clip','sports_uploads',{},false],
   ['sports_replay','sports_broadcasts',{status:'ended'},true]
 ]){
   const exact=await pageFor('watch',member,'?exactLink=public&type='+type+'&id='+archived);
   await exact.page.locator('#watchHero h2').getByText('Archived '+table,{exact:true}).waitFor();
   assert.equal(await exact.page.locator('#watchPlayer').getAttribute('src'),'https://offline.invalid/media/exact.webm');
   const reads=await exact.page.evaluate(()=>window.calls.filter(c=>c.name.startsWith('exact:')));
   assert(reads.length>0);
   for(const {name,args} of reads){
     assert.equal(name,'exact:'+table);
     assert.equal(args.id,archived);
     for(const [field,value] of Object.entries(guards))assert.equal(args[field],value);
     if(['game_clip','podcast_episode'].includes(type))assert.match(args.filters.join(' '),/rb_unpublished_v1/);
   }
   if(type==='feed_video'){
     await exact.page.evaluate(()=>{window.exactRevoked=true;window.refresh();});
     await exact.page.locator('#watchPlayer').waitFor({state:'detached'});
     await exact.page.locator('#watchHero').getByText(/isn’t available/).waitFor();
   }
   await exact.close();
   if(type==='sports_clip')continue;
   const denied=await pageFor('watch',true,'?exactLink=restricted&type='+type+'&id='+archived);
   await denied.page.locator('#watchHero').getByText(/isn’t available/).waitFor();
   assert.equal(await denied.page.locator('#watchPlayer').count(),0);
   await denied.close();
 }
 const malformed=await pageFor('watch',false,'?exactLink=public&type=feed_video&id=bad-id');
 await malformed.page.locator('#watchHero').getByText(/isn’t available/).waitFor();
 assert.equal(await malformed.page.evaluate(()=>window.calls.some(c=>c.name.startsWith('exact:'))),false);
 await malformed.close();
 console.log('WATCH_EXACT_LINK_PASS: six catalog types outside the recent feed; private, blocked, hidden, paid, revoked and malformed links never play');

 const member=await pageFor('watch',true);
 await member.page.locator('#watchSaveBtn').click();
 assert.ok(await member.page.locator('#watchComments').innerText().then(x=>x.includes('Member comment')));
 assert.deepEqual(await member.page.evaluate(()=>window.calls.map(x=>x.name)),['rb_watch_snapshot','rb_watch_snapshot','rb_watch_action']);
 await member.close();
 const watchEdit=await pageFor('watch',true,'?commentControls=on');
 const w=watchEdit.page;
 await w.route('**/media/comment.webm',route=>route.fulfill({contentType:'video/webm',body:retryMedia}));
 await w.locator('#watchPlayBtn').click();
 await w.waitForFunction(()=>document.querySelector('#watchPlayer')?.videoWidth===32);
 await w.evaluate(()=>{window.currentWatchPlayer=document.querySelector('#watchPlayer');});
 await w.getByRole('button',{name:'Edit comment',exact:true}).click();
 const commentEditor=w.getByRole('dialog',{name:'Edit comment'});
 await commentEditor.getByLabel('Comment text').fill('Draft on Watch');
 await commentEditor.getByRole('button',{name:'Cancel',exact:true}).click();
 assert.equal(await w.evaluate(()=>window.calls.filter(c=>c.name==='rb_watch_manage_comment_v1').length),0);
 await w.getByRole('button',{name:'Edit comment',exact:true}).click();
 await commentEditor.getByLabel('Comment text').fill('New <comment>');
 await w.evaluate(()=>{window.commentConflict=true;window.refresh();});
 await w.waitForFunction(()=>window.calls.filter(c=>c.name==='rb_watch_owned_comment_ids_v1').length>=2);
 assert.equal(await commentEditor.getByLabel('Comment text').inputValue(),'New <comment>');
 await commentEditor.getByRole('button',{name:'Save comment'}).click();
 await commentEditor.getByText(/This comment changed/).waitFor();
 assert.equal(await commentEditor.getByLabel('Comment text').inputValue(),'New <comment>');
 await w.evaluate(()=>{window.commentConflict=false;});
 await commentEditor.getByRole('button',{name:'Save comment'}).click();
 await w.getByText('New <comment>',{exact:true}).waitFor();
 await w.getByText('Comment updated.',{exact:true}).waitFor();
 assert.equal(await w.getByRole('button',{name:'Delete comment',exact:true}).count(),1);
 w.once('dialog',d=>d.dismiss());
 await w.getByRole('button',{name:'Delete comment',exact:true}).click();
 assert.equal(await w.evaluate(()=>window.calls.filter(c=>c.args?.p_action==='delete').length),0);
 w.once('dialog',d=>d.accept());
 await w.getByRole('button',{name:'Delete comment',exact:true}).click();
 await w.getByText('Comment deleted.',{exact:true}).waitFor();
 assert.equal(await w.getByText('New <comment>',{exact:true}).count(),0);
 assert.match(await w.locator('#watchComments').innerText(),/Another viewer/);
 assert.ok(await w.evaluate(()=>window.currentWatchPlayer===document.querySelector('#watchPlayer')));
 await watchEdit.close();
 const nonowner=await pageFor('watch',true,'?commentControls=on',undefined,'visitor');
 await nonowner.page.getByText('Own comment',{exact:true}).waitFor();
 assert.equal(await nonowner.page.getByRole('button',{name:'Edit comment',exact:true}).count(),0);
 assert.equal(await nonowner.page.getByRole('button',{name:'Delete comment',exact:true}).count(),0);
 await nonowner.close();
 console.log('WATCH_COMMENT_CONTROLS_PASS: owner-only, drafts retained during refresh, confirm/cancel, exact save/delete, unchanged player.');

 const roomId='11111111-2222-4333-8444-555555555555';
 const visitor=await pageFor('live',false,'?stream='+roomId);
 assert.equal(await visitor.page.locator('#buyAccessBtn').count(),0);
 assert.equal(await visitor.page.evaluate(()=>window.calls.some(c=>c.name==='live_streams')),false);
 await visitor.close();
 const buyer=await pageFor('live',true,'?stream='+roomId);
 const listings=await buyer.page.evaluate(()=>window.calls.filter(c=>c.name==='live_streams'));
 assert.ok(listings.length>0);
 for(const {args} of listings) assert.deepEqual(args,{fields:'id,creator_id,title,status,access_type,price_cents,currency',
   id:roomId,status:'live',access_type:['paid','vip']});
 const buy=buyer.page.locator('#buyAccessBtn');
 assert.match(await buy.innerText(),/5\.00/);
 await buy.click();
 await buyer.page.getByText('The room price changed. Refresh before checking out.',{exact:true}).waitFor();
 assert.deepEqual(await buyer.page.evaluate(()=>window.calls.filter(c=>c.args?.p_action==='purchase').map(c=>c.args.p_payload)),[{quoted_cents:500}]);
 assert.equal(await buy.isEnabled(),true);
 await buyer.close();
 for(const intent of ['private','premiere']){
   const setup=await pageFor('live',true,'?studio='+intent),p=setup.page;
   await p.locator('#goLiveStudio[open]').waitFor();
   assert.equal(await p.locator('#liveAccess').inputValue(),'private');
   assert.equal(await p.locator('#liveAccess').isDisabled(),intent==='private');
   assert.equal(await p.locator('#livePrice').inputValue(),'0');
   assert.equal(await p.locator('#livePrice').isDisabled(),intent==='private');
   assert.equal(await p.locator('#liveTitle').inputValue(),'');
   assert.equal(await p.evaluate(()=>window.calls.some(c=>c.name==='rb_start_live_stream')||window.tracks.length>0),false);
   await setup.close();
 }
 const busy=await pageFor('live',true,'?studio=private#already-live');
 await busy.page.getByText(/already have a Live room/).waitFor();
 assert.equal(await busy.page.locator('#goLiveStudio[open]').count(),0);
 assert.equal(await busy.page.evaluate(()=>window.calls.some(c=>/rb_(start|end)_live_stream/.test(c.name))),false);
 await busy.close();
 console.log('CREATOR_LIVE_SETUP_PASS: private and premiere are setup only');
 const host=await pageFor('live',true),h=host.page;
 await h.locator('#goLiveButton').click();
 await h.locator('#liveAccess').selectOption('paid');
 await h.locator('#livePrice').fill('0');
 await h.locator('#startLiveButton').click();
 await h.getByText(/Set a price between/).waitFor();
 assert.equal(await h.evaluate(()=>window.calls.some(c=>c.name==='rb_start_live_stream')),false);
 await h.locator('#liveAccess').selectOption('free');
 console.log('LIVE_PRICE_BROWSER_PASS: no checkout on price change, no paid stream at zero, host can select free');
 assert.equal(await h.locator('#liveRecordingEnabled').isChecked(),false);
 await h.locator('#liveCohostEnabled').uncheck();
 await h.locator('#liveRecordingEnabled').check();
 await h.locator('#startLiveButton').click();
 await h.locator('#stopCopy').waitFor();
 assert.deepEqual(await h.evaluate(()=>window.hostMicCapture),{options:{echoCancellation:false,noiseSuppression:false,autoGainControl:true},sessionType:'play-and-record'});
 assert.equal(await h.locator('#playCopy').isVisible(),false,'no playback can feed into a live microphone');
 await h.evaluate(()=>window.beat());
 await h.waitForFunction(()=>window.tracks.length===2 && document.querySelector('#hostVideoMount video').currentTime>0.6);
 const mirrorControl=h.getByRole('button',{name:'Mirror selfie preview'});
 assert.equal(await mirrorControl.getAttribute('aria-pressed'),'true');
 assert.equal(await h.locator('#hostVideoMount video').evaluate(v=>v.style.transform),'scaleX(-1)');
 await mirrorControl.tap();
 assert.equal(await mirrorControl.getAttribute('aria-pressed'),'false');
 assert.equal(await h.locator('#hostVideoMount video').evaluate(v=>v.style.transform),'');
 await mirrorControl.tap();
 assert.equal(await mirrorControl.getAttribute('aria-pressed'),'true');
 // Hold the real recorder's stop callback briefly so we can inspect finalization.
 await h.evaluate(()=>{
   const desc=Object.getOwnPropertyDescriptor(MediaRecorder.prototype,'onstop');
   const sessionStop=MediaRecorder.prototype.stop;
   MediaRecorder.prototype.stop=function(){
     const finish=desc?.get?.call(this);
     if(finish)desc.set.call(this,event=>setTimeout(()=>finish.call(this,event),300));
     return sessionStop.call(this);
   };
 });
 await h.locator('#endLive').click();
 await h.locator('#deviceCopy[data-copy-state="finishing"]').waitFor();
 assert.equal(await h.locator('#saveCopy').isVisible(),false);
 await h.locator('#saveCopy').waitFor();
 assert.equal(await h.locator('#deviceCopy').getAttribute('data-copy-state'),'ready');
 assert.equal(await h.locator('#confirmSavedCopy').isVisible(),false);
 assert.equal(await h.evaluate(()=>document.activeElement?.id),'saveCopy');
 // A canceled departure must not destroy the pending copy or the studio.
 h.once('dialog',dialog=>dialog.dismiss());
 await h.locator('#closeStudio').click();
 assert.equal(await h.locator('#goLiveStudio').evaluate(el=>el.open),true);
 assert.ok(await h.evaluate(()=>{const e=new Event('beforeunload',{cancelable:true});return !window.dispatchEvent(e);}));
 h.once('dialog',dialog=>dialog.accept());
 await h.locator('#closeStudio').click();
 assert.equal(await h.locator('#goLiveStudio').evaluate(el=>el.open),false);
 h.once('dialog',dialog=>dialog.dismiss());
 await h.locator('.live-network-rail a[href="/watch.html"]').click();
 assert.ok(h.url().includes('/live.html'),'an unsaved copy blocks a canceled in-app departure');
 await h.locator('#goLiveButton').click();
 await h.locator('#saveCopy').waitFor();
 assert.deepEqual(await h.evaluate(()=>window.audioHints),['play-and-record','auto']);
 await h.locator('#playCopy').tap();
 await h.waitForFunction(()=>{const v=document.querySelector('#deviceCopyPlayback');return v?.videoWidth===160&&!v.paused;});
 await h.locator('#shareCopy').tap();
 const shared=await h.evaluate(()=>window.sharedFile);
 assert.match(shared.name,/\.(webm|mp4)$/);assert.ok(shared.size>500);assert.equal(shared.activated,true);
 assert.deepEqual(await h.evaluate(()=>window.transfers),[]);
 const downloadPromise=h.waitForEvent('download');
 await h.locator('#saveCopy').tap();
 const download=await downloadPromise;
 assert.match(download.suggestedFilename(),/\.(webm|mp4)$/);
 assert.equal(await download.failure(),null);
 await h.locator('#confirmSavedCopy').waitFor();
 assert.equal(await h.locator('#deviceCopy').getAttribute('data-copy-state'),'ready','a download request never claims the user saved it');
 await h.locator('#confirmSavedCopy').tap();
 assert.equal(await h.locator('#deviceCopy').getAttribute('data-copy-state'),'saved');
 assert.equal(await h.evaluate(()=>{const e=new Event('beforeunload',{cancelable:true});return !window.dispatchEvent(e);}),false);
 await h.locator('#closeStudio').tap();
 assert.equal(await h.locator('#goLiveStudio').evaluate(el=>el.open),false);
 await h.locator('#goLiveButton').click();
 await h.locator('#saveCopy').waitFor();
 assert.equal(await h.locator('#uploadCopy').isVisible(),true);
 assert.ok(h.url().includes('/live.html'));
 const evidence=await h.evaluate(async()=>{
   const a=document.querySelector('#saveCopy');
   const response=await fetch(a.href);
   const video=document.createElement('video');
   const decoded=new Promise((resolve,reject)=>{video.onloadeddata=()=>resolve(video.videoWidth);video.onerror=()=>reject(Error('Unplayable video'));});
   video.muted=true;video.src=a.href;await video.play();
   const file=await response.blob();
   const area=Object.assign(document.createElement('canvas'),{width:160,height:120}),ctx=area.getContext('2d');
   ctx.drawImage(video,0,0);
   const left=ctx.getImageData(22,28,1,1).data[0],right=ctx.getImageData(138,28,1,1).data[0];
   return {left,right,width:await decoded,bytes:file.size,mime:file.type,content:Array.from(new Uint8Array(await file.arrayBuffer())),tracks:window.tracks.map(t=>t.readyState),
     calls:window.calls,filename:a.download};
 });
 assert.ok(evidence.left>180&&evidence.right<80,'mirror preview must not flip the recorded track');
 assert.equal(evidence.width,160);assert.ok(evidence.bytes>500);assert.match(evidence.filename,/\.(webm|mp4)$/);
 assert.deepEqual(evidence.tracks,['ended','ended']);
 assert.equal(evidence.calls.find(x=>x.name==='rb_start_live_stream').args.p_recording_enabled,false);
 assert.ok(evidence.calls.some(c=>c.name==='rb_live_action'&&c.args.p_action==='heartbeat'&&c.args.p_stream_id==='room'));
 assert.equal(evidence.calls.filter(x=>x.name==='rb_end_live_stream').length,1);
 assert.equal(await h.locator('#liveRecordingEnabled').isChecked(),false);
 assert.deepEqual(await h.evaluate(()=>window.transfers),[]);
 const link=await h.locator('#uploadCopy').getAttribute('href');
 assert.equal(link,'/upload.html?route=feed');
 await host.close();
 const upload=await pageFor('upload',true,new URL(link,'https://offline.invalid').search);
 const u=upload.page;
 const file={name:evidence.filename,mimeType:evidence.mime,buffer:Buffer.from(evidence.content)};
 assert.equal(await u.locator('#routeKey').inputValue(),'feed');
 await u.locator('#fileInput').setInputFiles(file);
 assert.match(await u.locator('#uploadMessage').innerText(),/public/);
 assert.equal(await u.locator('#visibility').inputValue(),'public');
 u.once('dialog',dialog=>dialog.dismiss());
 await u.locator('#uploadButton').click();
 assert.deepEqual(await u.evaluate(()=>window.transfers),[]);
 u.once('dialog',dialog=>dialog.accept());
 await u.locator('#uploadButton').click();
 await u.waitForFunction(()=>document.querySelector('#uploadMessage').textContent==='Published to Feed.');
 const {transfers,calls}=await u.evaluate(()=>({transfers:window.transfers,calls:window.calls.filter(x=>x.name!=='rb_upload_snapshot')}));
 assert.equal(transfers.length,1);assert.equal(transfers[0].bytes,evidence.bytes);
 assert.equal(transfers[0].bucket,'general-uploads');assert.equal(transfers[0].upsert,false);
 assert.match(transfers[0].path,/^host\/feed\/[a-f0-9-]+\.(webm|mp4)$/);
 assert.equal(calls.length,1);assert.equal(calls[0].name,'rb_register_upload');
 assert.equal(calls[0].args.p_visibility,'public');assert.equal(calls[0].args.p_file_path,transfers[0].path);
 assert.equal(calls[0].args.p_public_url,'https://offline.invalid/general-uploads/'+transfers[0].path);
 assert.equal(calls[0].args.p_mime_type,evidence.mime);
 await u.locator('#fileInput').setInputFiles(file);
 await u.locator('#routeKey').selectOption('store-digital');
 assert.ok(await u.locator('#uploadButton').isDisabled());
 assert.equal(await u.locator('#visibility').inputValue(),'private');
 await u.locator('#fileInput').setInputFiles(file);
 await u.locator('#uploadButton').click();
 const privateFile=await u.evaluate(()=>window.calls.find(x=>x.name==='uploads').args);
 assert.match(privateFile.file_path,/^host\/store-digital\//);
 assert.equal(privateFile.public_url,'private://store-digital/'+privateFile.file_path);
 assert.equal(privateFile.visibility,'private');
 assert.equal('object_path' in privateFile||'file_name' in privateFile,false);
 await u.locator('#routeKey').selectOption('feed');
 await u.evaluate(()=>{window.failReceipt=true;});
 await u.locator('#fileInput').setInputFiles(file);
 u.once('dialog',dialog=>dialog.accept());
 await u.locator('#uploadButton').click();
 await u.waitForFunction(()=>document.querySelector('#uploadMessage').textContent==='The file was sent, but its final status is unknown. Check upload status before retrying.');
 assert.equal(await u.locator('#checkUpload').isVisible(),true);
 assert.equal(await u.locator('#finishUpload').isHidden(),true);
 assert.ok(await u.locator('#uploadButton').isDisabled());
 assert.equal(await u.evaluate(()=>window.transfers.length),3);
 await upload.close();
 const trimmed = await pageFor('upload',true,'?route=feed');
 const editor = trimmed.page;
 await editor.locator('#fileInput').setInputFiles(file);
 await editor.waitForFunction(()=>!document.querySelector('#trimEnd').disabled);
 assert.equal(await editor.locator('#clipEditor').isVisible(),true);
 const sendHandle=async (id,value)=>editor.locator(id).evaluate((input,next)=>{
   input.value=next; input.dispatchEvent(new Event('input',{bubbles:true}));
 },value);
 await sendHandle('#trimEnd','0.8');
 await sendHandle('#trimStart','0.2');
 assert.equal(await editor.locator('#uploadButton').isDisabled(),true,'unapplied trim cannot publish the original');
 await editor.locator('#trimApply').click();
 await editor.getByText('Trim applied. Preview this cut before publishing.').waitFor({timeout:25000});
 assert.deepEqual(await editor.evaluate(()=>window.transfers),[]);
 const cut = await editor.locator('#preview video').evaluate(async video=>{
   if (video.readyState<1) await new Promise((resolve,reject)=>{
     video.addEventListener('loadedmetadata',resolve,{once:true});
     video.addEventListener('error',reject,{once:true});
   });
   const blob=await (await fetch(video.src)).blob();
   return {duration:video.duration,bytes:blob.size,mime:blob.type,width:video.videoWidth};
 });
 assert.ok(Math.abs(0.6-cut.duration)<0.15,JSON.stringify(cut));
 assert.equal(cut.width,160);
 assert.ok(await editor.locator('#trimOriginal').isVisible());
 editor.once('dialog',dialog=>dialog.dismiss());
 await editor.locator('#uploadButton').click();
 assert.deepEqual(await editor.evaluate(()=>window.transfers),[]);
 editor.once('dialog',dialog=>dialog.accept());
 await editor.locator('#uploadButton').click();
 await editor.getByText('Published to Feed.').waitFor();
 assert.deepEqual(await editor.evaluate(()=>window.transfers.map(x=>x.bytes)),[cut.bytes]);
 assert.equal(await editor.evaluate(()=>window.calls.find(x=>x.name==='rb_register_upload').args.p_mime_type),cut.mime);
 await trimmed.close();
 console.log('UPLOAD_TRIM_PASS: local export duration, original retained, explicit confirm and exact cut uploaded only to mocks');
 const joined = await pageFor('upload',true,'?route=gallery');
 const j=joined.page;
 // Deterministic three-color, three-tone source and a decoder independent of the editor.
 const kit=await build({stdin:{contents:'export {Output,Input,BlobSource,ALL_FORMATS,CanvasSource,CanvasSink,AudioBufferSource,AudioBufferSink,BufferTarget,WebMOutputFormat} from "mediabunny";',resolveDir:process.cwd()},bundle:true,write:false,format:'iife',globalName:'splitKit'});
 await j.evaluate(code=>{ (0,eval)(code); },kit.outputFiles[0].text);
 const source=await j.evaluate(async()=>{
   const {Output,CanvasSource,AudioBufferSource,BufferTarget,WebMOutputFormat}=window.splitKit;
   const target=new BufferTarget(), out=new Output({format:new WebMOutputFormat(),target});
   const canvas=Object.assign(document.createElement('canvas'),{width:160,height:120}),ctx=canvas.getContext('2d');
   const video=new CanvasSource(canvas,{codec:'vp8',bitrate:200_000}), audio=new AudioBufferSource({codec:'opus',bitrate:64_000});
   out.addVideoTrack(video);out.addAudioTrack(audio);
   await out.start();
   await Promise.all([
     (async()=>{for(let i=0;i<72;i++){
       ctx.fillStyle=['red','green','blue'][Math.floor(i/24)];
       ctx.fillRect(0,0,160,120);
       ctx.fillStyle='white';ctx.fillRect(12,10,24,18); // Marker stays on the source's left.
       await video.add(i/24,1/24);
     } video.close();})(),
     (async()=>{for(const Hz of [440,880,1320]){
       const b=new AudioBuffer({length:48000,numberOfChannels:1,sampleRate:48000});
       const data=b.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=.4*Math.sin(2*Math.PI*Hz*i/48000);
       await audio.add(b);
     } audio.close();})()
   ]);
   await out.finalize();return Array.from(new Uint8Array(target.buffer));
 });
 await j.locator('#fileInput').setInputFiles({name:'three-segments.webm',mimeType:'video/webm',buffer:Buffer.from(source)});
 await j.waitForFunction(()=>document.querySelector('#clipCursor')?.disabled===false);
 const film=j.locator('#clipFilmstrip');
 await film.scrollIntoViewIfNeeded();
 await j.waitForFunction(()=>document.querySelectorAll('#clipFilmstrip [data-frame-ready="true"]').length===6);
 for (const [time,color] of [[0,0],[.5,0],[1,1],[1.5,1],[2,2],[2.5,2]]) {
   const rgba=await film.locator('[data-frame-time="'+time+'"] canvas').evaluate(canvas=>
     Array.from(canvas.getContext('2d').getImageData(52,30,1,1).data));
   assert.equal(rgba[3],255,'decoded filmstrip frame must be opaque');
   assert.ok(rgba[color]>60&&rgba[color]>Math.max(...rgba.slice(0,3).filter((_,index)=>index!==color))+30,
     'filmstrip must show real source frames, not placeholders: '+time+'s '+JSON.stringify(rgba));
 }
 assert.equal(await j.locator('#preview video').evaluate(v=>v.currentTime),0,'sampling must not seek the editing preview');
 for (const width of [320,390]) {
   await j.setViewportSize({width,height:740});
   assert.ok(await film.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&Array.from(el.children).every(b=>b.getBoundingClientRect().height>=44)));
 }
 const frame = time => film.locator('[data-frame-time="'+time+'"]');
 await frame(1).tap();
 assert.equal(await j.locator('#clipCursor').inputValue(),'1');
 await j.locator('#clipSetStart').tap();
 assert.equal(await j.locator('#trimStart').inputValue(),'1');
 await frame(2).tap();
 await j.locator('#clipSetEnd').tap();
 assert.equal(await j.locator('#trimEnd').inputValue(),'2');
 await j.locator('#trimReset').tap();
 await frame(1).tap();
 await j.getByRole('button',{name:'Split here'}).click();
 await frame(2).tap();
 await j.getByRole('button',{name:'Split here'}).click();
 const middle=j.locator('[data-clip-part="1"]');
 await middle.click();
 await j.getByRole('button',{name:'Delete selected'}).click();
 assert.equal(await j.locator('[data-clip-part]').count(),2);
 assert.equal(await frame(1).getAttribute('data-cut'),'true');
 assert.equal(await frame(2).getAttribute('data-cut'),'false');
 assert.equal(await j.locator('#clipKept i').count(),2);
 console.log('UPLOAD_FILMSTRIP_PASS: real source frames, tap-to-seek, playhead trim, visible cut gaps, and 320px controls');
 assert.equal(await j.locator('#uploadButton').isDisabled(),true);
 await j.getByRole('button',{name:'Undo',exact:true}).click();
 assert.equal(await j.locator('[data-clip-part]').count(),3);
 await middle.click();
 await j.getByRole('button',{name:'Delete selected'}).click();
 await j.getByRole('button',{name:'Preview selection'}).click();
 await j.waitForFunction(()=>document.querySelector('#preview video').currentTime>=2,{},{timeout:10000});
 await j.getByRole('button',{name:'Apply edits'}).click();
 await j.getByText('Trim applied. Preview this cut before publishing.').waitFor({timeout:25000});
 assert.deepEqual(await j.evaluate(()=>window.transfers),[]);
 const joinedMedia=await j.evaluate(async()=>{
   const {Input,BlobSource,ALL_FORMATS,CanvasSink,AudioBufferSink}=window.splitKit;
   const file=await (await fetch(document.querySelector('#preview video').src)).blob();
   const input=new Input({source:new BlobSource(file),formats:ALL_FORMATS});
   try{
     const duration=await input.computeDuration();
     const video=new CanvasSink(await input.getPrimaryVideoTrack());
     const audio=new AudioBufferSink(await input.getPrimaryAudioTrack());
     const red=Array.from((await video.getCanvas(.4)).canvas.getContext('2d').getImageData(80,60,1,1).data);
     const blue=Array.from((await video.getCanvas(1.4)).canvas.getContext('2d').getImageData(80,60,1,1).data);
     const peak=async t=>{
       const {buffer}=await audio.getBuffer(t),data=buffer.getChannelData(0);
       return [440,880,1320].map(hz=>{
         let x=0,y=0;for(let i=0;i<data.length;i++){
           const angle=2*Math.PI*hz*i/buffer.sampleRate;
           x+=data[i]*Math.sin(angle);y+=data[i]*Math.cos(angle);
         }
         return Math.hypot(x,y);
       });
     };
     return {duration,red,blue,first:await peak(.4),last:await peak(1.4)};
   }finally{input.dispose();}
 });
 assert.ok(Math.abs(joinedMedia.duration-2)<.12,JSON.stringify(joinedMedia));
 assert.ok(joinedMedia.red[0]>190&&joinedMedia.red[2]<40);
 assert.ok(joinedMedia.blue[2]>190&&joinedMedia.blue[0]<40);
 assert.ok(joinedMedia.first[0]>Math.max(joinedMedia.first[1],joinedMedia.first[2])*3&&joinedMedia.first[0]>5);
 assert.ok(joinedMedia.last[2]>Math.max(joinedMedia.last[0],joinedMedia.last[1])*3&&joinedMedia.last[2]>5);
 await j.getByRole('button',{name:'Restore original'}).click();
 await j.getByText('Original restored. Nothing has been posted.').waitFor();
 assert.equal(await j.locator('#trimOriginal').count(),0);
 console.log('UPLOAD_SPLIT_PASS: gallery gaps removed, undo and original restore, exact colors and tones retained, no upload');
 // This uses the same local Camera-style file again after restoring the source.
 const btn=name=>j.getByRole('button',{name,exact:true});
 const fields=async (text,start,end)=>{
   await j.locator('#captionText').fill(text);
   await j.locator('#captionStart').fill(start);
   await j.locator('#captionEnd').fill(end);
 };
 await btn('Add caption at playhead').click();
 await fields('First phrase','0.2','0.8');
 await btn('Save caption').click();
 assert.equal(await j.locator('#uploadButton').isDisabled(),true);
 await btn('Add caption at playhead').click();
 await fields('Last phrase','0.6','2.8');
 await btn('Save caption').click();
 await j.getByText('These times overlap another caption. Adjust the start or end.').waitFor();
 await fields('Last phrase','2.2','2.8');
 await btn('Save caption').click();
 await btn('Apply captions').click();
 await j.getByText('Captions applied. Play the video before publishing.').waitFor({timeout:25000});
 assert.deepEqual(await j.evaluate(()=>window.transfers),[]);
 const proof=await j.evaluate(async ()=>{
   const {Input,BlobSource,ALL_FORMATS,CanvasSink,AudioBufferSink}=window.splitKit;
   const blob=await (await fetch(document.querySelector('#preview video').src)).blob();
   const input=new Input({source:new BlobSource(blob),formats:ALL_FORMATS});
   try{
     const video=new CanvasSink(await input.getPrimaryVideoTrack());
     const audio=new AudioBufferSink(await input.getPrimaryAudioTrack());
     const white=async time=>{
       const {canvas}=await video.getCanvas(time);
       const {data}=canvas.getContext('2d').getImageData(0,72,160,43);
       let count=0;for (let i=0;i<data.length;i+=4) if(Math.min(data[i],data[i+1],data[i+2])>175) count++;
       return count;
     };
     const {buffer}=await audio.getBuffer(.4);
     const level=buffer.getChannelData(0).reduce((n,x)=>n+x*x,0)/buffer.length;
     const {canvas}=await video.getCanvas(.4),ctx=canvas.getContext('2d');
     const left=Array.from(ctx.getImageData(24,18,1,1).data),right=Array.from(ctx.getImageData(136,18,1,1).data);
     return {first:await white(.4),gap:await white(1.4),last:await white(2.4),level,left,right};
   } finally { input.dispose(); }
 });
 assert.ok(proof.first>25&&proof.last>25&&proof.gap<4&&proof.level>.005,JSON.stringify(proof));
 assert.ok(proof.left.slice(0,3).every(x=>x>180)&&proof.right[1]<70,'caption export must not mirror the source');
 await btn('Edit captions').click();
 await j.locator('#captionList button').first().click();
 assert.equal(await j.locator('#captionText').inputValue(),'First phrase');
 await fields('Corrected first phrase','0.2','0.8');
 await btn('Save caption').click();
 assert.match(await j.locator('#captionList button').first().innerText(),/Corrected first phrase/);
 assert.ok(await j.locator('#uploadButton').isDisabled());
 assert.deepEqual(await j.evaluate(()=>window.transfers),[]);
 await j.locator('#fileInput').setInputFiles({name:'original-again.webm',mimeType:'video/webm',buffer:Buffer.from(source)});
 await j.waitForFunction(()=>document.querySelector('#clipFlip')?.disabled===false);
 await btn('Flip left/right').click();
 assert.equal(await j.locator('#preview video').evaluate(v=>v.style.transform),'scaleX(-1)');
 assert.ok(await j.locator('#uploadButton').isDisabled());
 await btn('Apply edits').click();
 await j.getByText('Direction corrected. Play the video before publishing.').waitFor({timeout:25000});
 assert.equal(await j.locator('#preview video').evaluate(v=>v.style.transform),'');
 const flipped=await j.evaluate(async()=>{
   const {Input,BlobSource,ALL_FORMATS,CanvasSink}=window.splitKit;
   const source=await (await fetch(document.querySelector('#preview video').src)).blob();
   const input=new Input({source:new BlobSource(source),formats:ALL_FORMATS});
   try {
     const {canvas}=await new CanvasSink(await input.getPrimaryVideoTrack()).getCanvas(.4),ctx=canvas.getContext('2d');
     return {left:ctx.getImageData(24,18,1,1).data[1],right:ctx.getImageData(136,18,1,1).data[1],audio:!!await input.getPrimaryAudioTrack()};
   }finally{input.dispose();}
 });
 assert.ok(flipped.left<70&&flipped.right>180&&flipped.audio,JSON.stringify(flipped));
 assert.deepEqual(await j.evaluate(()=>window.transfers),[]);
 console.log('CAMERA_DIRECTION_PASS: preview toggle leaves saved Live camera raw; Upload only flips on explicit apply');
 // Edit captions before and after cutting, with no intermediate render.
 await j.locator('#fileInput').setInputFiles({name:'cut-and-caption.webm',mimeType:'video/webm',buffer:Buffer.from(source)});
 await j.waitForFunction(()=>document.querySelector('#clipSplit') && document.querySelector('#captionAdd')?.disabled===false);
 await btn('Add caption at playhead').click();
 await fields('First gold words','0.4','1.3');
 await j.locator('#captionLook').selectOption('gold');
 await btn('Save caption').click();
 await frame(1).tap();
 await btn('Split here').click();
 await frame(2).tap();
 await btn('Split here').click();
 await j.locator('[data-clip-part="1"]').click();
 await btn('Delete selected').click();
 await btn('Add caption at playhead').click();
 await fields('Cut out text','1.4','1.8');
 await btn('Save caption').click();
 await btn('Add caption at playhead').click();
 await fields('Top caption later','2.2','2.75');
 await j.locator('#captionLook').selectOption('top');
 await btn('Save caption').click();
 assert.equal(await j.locator('#captionList [data-caption-cut="true"]').count(),1);
 assert.equal(await j.locator('#clipCueRail i').count(),2);
 await btn('Undo').click();
 assert.equal(await j.locator('#captionList [data-caption-cut="true"]').count(),0);
 await j.locator('[data-clip-part="1"]').click();
 await btn('Delete selected').click();
 await btn('Flip left/right').click();
 assert.equal(await j.locator('#uploadButton').isDisabled(),true);
 assert.equal(await btn('Apply captions').count(),0);
 await btn('Apply edits').click();
 await btn('Reopen editor').waitFor({timeout:25000});
 assert.deepEqual(await j.evaluate(()=>window.transfers),[]);
 const composite = await j.evaluate(async()=>{
   const {Input,BlobSource,ALL_FORMATS,CanvasSink,AudioBufferSink}=window.splitKit;
   const out=await (await fetch(document.querySelector('#preview video').src)).blob();
   const input=new Input({source:new BlobSource(out),formats:ALL_FORMATS});
   try{
     const v=new CanvasSink(await input.getPrimaryVideoTrack());
     const a=new AudioBufferSink(await input.getPrimaryAudioTrack());
     async function colors(t,y,h) {
       const {canvas}=await v.getCanvas(t);
       const {data}=canvas.getContext('2d').getImageData(42,y,76,h);
       let white=0,gold=0;
       for(let i=0;i<data.length;i+=4) {
         if(Math.min(data[i],data[i+1],data[i+2])>185)white++;
         if(data[i]>200&&data[i+1]>130&&data[i+1]<238&&data[i+2]<185)gold++;
       }
       return {white,gold};
     }
     const {canvas}=await v.getCanvas(.2);
     const ctx=canvas.getContext('2d');
     const peaks=async t=>{
       const {buffer}=await a.getBuffer(t), data=buffer.getChannelData(0);
       return [440,880,1320].map(hz=>{
         let x=0,y=0; for(let i=0;i<data.length;i++){
           const angle=2*Math.PI*hz*i/buffer.sampleRate;
           x+=data[i]*Math.sin(angle); y+=data[i]*Math.cos(angle);
         }
         return Math.hypot(x,y);
       });
     };
     return {length:await input.computeDuration(), first:await colors(.67,74,40),
       seam:await colors(1.10,40,74), last:await colors(1.45,20,25),
       left:ctx.getImageData(24,18,1,1).data[1], right:ctx.getImageData(136,18,1,1).data[1],
       firstTone:await peaks(.65), lastTone:await peaks(1.45)};
   }finally{input.dispose();}
 });
 assert.ok(Math.abs(composite.length-2)<.12&&composite.first.gold>25&&composite.seam.gold<5&&composite.seam.white<5&&composite.last.white>20,JSON.stringify(composite));
 assert.ok(composite.left<70&&composite.right>180,JSON.stringify(composite));
 assert.ok(composite.firstTone[0]>Math.max(composite.firstTone[1],composite.firstTone[2])*3&&composite.firstTone[0]>5);
 assert.ok(composite.lastTone[2]>Math.max(composite.lastTone[0],composite.lastTone[1])*3&&composite.lastTone[2]>5);
 await btn('Reopen editor').click();
 await j.waitForFunction(()=>document.querySelectorAll('#clipParts button').length===2);
 assert.equal(await j.locator('#captionList [data-caption-cut="true"]').count(),1);
 await j.locator('#captionList button').first().click();
 assert.equal(await j.locator('#captionLook').inputValue(),'gold');
 await btn('Cancel').click();
 assert.equal(await j.locator('#uploadButton').isDisabled(),true);
 assert.deepEqual(await j.evaluate(()=>window.transfers),[]);
 console.log('UPLOAD_COMBINED_PASS: one export for cuts, styled captions and flip, correct caption offsets and audio, re-open original timeline');
 await joined.close();
 console.log('UPLOAD_CAPTIONS_PASS: timed text is rendered only inside cues, original sound kept, and applied captions remain editable before posting');

 // The same browser context reopens Upload in a fresh document; nothing is fetched from a backend.
 const draftContext=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
 const startDraft=await pageFor('upload',true,'?route=gallery',draftContext);
 const d=startDraft.page;
 const draftVideo={name:'draft-source.webm',mimeType:'video/webm',buffer:Buffer.from(source)};
 await d.locator('#fileInput').setInputFiles(draftVideo);
 await d.locator('#draftSave').click();
 const saved=page=>page.waitForFunction(()=>document.querySelector('#draftStatus')?.textContent.startsWith('Draft saved'));
 const seekDraft=async (page,id,time)=>page.locator(id).evaluate((input,value)=>{
   input.value=value; input.dispatchEvent(new Event('input',{bubbles:true}));
 },time);
 await saved(d);
 await d.locator('#title').fill('Local gallery project');
 await d.locator('#description').fill('Not posted.');
 await d.getByRole('button',{name:'Flip left/right'}).click();
 await seekDraft(d,'#clipCursor','1');
 await d.locator('#clipSplit').click();
 await seekDraft(d,'#clipCursor','2');
 await d.locator('#clipSplit').click();
 await d.locator('#clipParts button').nth(1).click();
 await d.locator('#clipDelete').click();
 await saved(d);
 assert.equal(await d.locator('#clipParts button').count(),2);
 assert.deepEqual(await d.evaluate(()=>window.transfers),[]);
 await startDraft.close();

 const other=await pageFor('upload',true,'?route=gallery',draftContext,'other-account');
 await other.page.getByText('Save a draft in this browser. Nothing gets posted.').waitFor();
 assert.equal(await other.page.locator('#draftResume').isVisible(),false);
 await other.close();
 const feedDraft=await pageFor('upload',true,'?route=feed',draftContext);
 await feedDraft.page.getByText('Save a draft in this browser. Nothing gets posted.').waitFor();
 assert.equal(await feedDraft.page.locator('#draftResume').isVisible(),false);
 await feedDraft.close();

 const reopened=await pageFor('upload',true,'?route=gallery',draftContext);
 const r=reopened.page;
 await r.locator('#draftResume').click();
 await r.getByText('Draft restored. Nothing has been posted.').waitFor();
 await r.waitForFunction(()=>document.querySelector('#clipParts button:nth-child(2)') &&
   document.querySelector('#preview video').style.transform==='scaleX(-1)');
 assert.equal(await r.locator('#title').inputValue(),'Local gallery project');
 assert.equal(await r.locator('#description').inputValue(),'Not posted.');
 assert.equal(await r.locator('#clipParts button').count(),2);
 assert.equal(await r.locator('#uploadButton').isDisabled(),true);
 await r.locator('#clipUndo').click();
 assert.equal(await r.locator('#clipParts button').count(),3);
 await r.locator('#trimReset').click();
 await seekDraft(r,'#clipCursor','1');
 await r.locator('#clipSetStart').click();
 await r.getByRole('button',{name:'Add caption at playhead'}).click();
 await r.locator('#captionText').fill('Saved before closing');
 await r.locator('#captionStart').fill('0.2');
 await r.locator('#captionEnd').fill('0.9');
 await r.getByRole('button',{name:'Save caption'}).click();
 await saved(r);
 const stale=await pageFor('upload',true,'?route=gallery',draftContext);
 await stale.page.locator('#draftResume').click();
 await stale.page.getByText('Draft restored. Nothing has been posted.').waitFor();
 assert.match(await stale.page.locator('#captionList').innerText(),/Saved before closing/);
 assert.equal(await stale.page.locator('#uploadButton').isDisabled(),true);
 await r.getByRole('button',{name:'Apply edits'}).click();
 await r.getByText('Captions applied. Play the video before publishing.').waitFor({timeout:25000});
 await saved(r);
 await stale.page.locator('#title').fill('Stale tab must not overwrite');
 await stale.page.getByText('The saved draft changed in another tab. Your current edits are still here.').waitFor();
 await stale.close();
 await reopened.close();

 const baked=await pageFor('upload',true,'?route=gallery',draftContext);
 await baked.page.locator('#draftResume').click();
 await baked.page.getByRole('button',{name:'Reopen editor'}).waitFor();
 assert.equal(await baked.page.locator('#title').inputValue(),'Local gallery project');
 await baked.page.getByRole('button',{name:'Reopen editor'}).click();
 await baked.page.waitForFunction(()=>document.querySelector('#trimStart')?.value==='1');
 assert.equal(await baked.page.locator('#captionList [data-caption-cut=true]').count(),1);
 await baked.page.locator('#captionList button').first().click();
 assert.equal(await baked.page.locator('#captionText').inputValue(),'Saved before closing');
 assert.deepEqual(await baked.page.evaluate(()=>window.transfers),[]);
 baked.page.once('dialog',dialog=>dialog.accept());
 await baked.page.locator('#draftDelete').click();
 await baked.page.getByText('Saved draft discarded. Nothing has been posted.').waitFor();
 await baked.close();
 const removed=await pageFor('upload',true,'?route=gallery',draftContext);
 await removed.page.getByText('Save a draft in this browser. Nothing gets posted.').waitFor();
 assert.equal(await removed.page.locator('#draftResume').isVisible(),false);
 await removed.close();
 await draftContext.close();
 console.log('UPLOAD_DRAFTS_PASS: persisted cut, undo, flip, caption source, account/destination isolation and discard without uploading');

 // Format aliases are normalized only after inspecting the file header.
 const wav=Buffer.alloc(44);
 wav.write('RIFF',0); wav.write('WAVE',8);
 const localAudio={name:'studio.wav',mimeType:'audio/x-wav',buffer:wav};
 for (const [route,destination,label,bucket] of [
   ['music','music','Music','music-audio'],
   ['podcast','podcast-audio','Podcast','podcast-audio'],
   ['radio','radio-audio','Radio','radio-audio'],
   ['gaming','game-clips','Gaming','game-clips']
 ]) {
   const creator=await pageFor('upload',true,'?route='+route+'&creator=on');
   const page=creator.page;
   await page.evaluate(()=>{
     window.releaseShares=[];
     Object.defineProperty(navigator,'share',{configurable:true,value:async payload=>{window.releaseShares.push(payload);}});
     Object.defineProperty(navigator,'canShare',{configurable:true,value:payload=>!!payload.url && !payload.files});
   });
   assert.equal(await page.locator('#uploadShareRelease').isVisible(),false);
   if (route==='gaming') {
     await page.locator('#fileInput').setInputFiles({name:'game.zip',mimeType:'application/zip',buffer:Buffer.from('PK')});
     await page.getByText('This format is not accepted here.',{exact:false}).waitFor();
     assert.ok(await page.locator('#uploadButton').isDisabled());
   }
   await page.locator('#fileInput').setInputFiles(route==='gaming'?{...file,name:'gaming.'+file.name.split('.').at(-1)}:localAudio);
   if (route==='podcast') await page.getByRole('button',{name:'Use Audio podcast'}).click();
   assert.equal(await page.locator('#routeKey').inputValue(),destination);
   await page.waitForFunction(()=>!document.querySelector('#uploadButton').disabled);
   page.once('dialog',dialog=>dialog.dismiss());
   await page.locator('#uploadButton').click();
   assert.deepEqual(await page.evaluate(()=>window.transfers),[]);
   page.once('dialog',dialog=>dialog.accept());
   await page.locator('#uploadButton').click();
   await page.getByText('Published to '+label+'.',{exact:true}).waitFor();
   const exact='11111111-2222-4333-8444-555555555555';
   const expected={music:'/music.html?track=',podcast:'/podcast.html?episode=',radio:'/radio.html?id=',gaming:'/watch.html?lane=gaming&type=game_clip&id='};
   assert.equal(await page.locator('#uploadPlayback').getAttribute('href'),expected[route]+exact);
   assert.equal(await page.evaluate(()=>window.releaseShares.length),0);
   await page.locator('#uploadShareRelease').click();
   const shared=await page.evaluate(()=>window.releaseShares);
   assert.equal(shared.length,1);
   assert.equal(shared[0].url,'https://offline.invalid'+expected[route]+exact+'&rb_from=share');
   assert.equal(shared[0].title,route==='gaming'?'gaming':'studio');
   assert.deepEqual(Object.keys(shared[0]).sort(),['title','url']);

   const proof=await page.evaluate(()=>({call:window.calls.find(x=>x.name==='rb_publish_creator_media_v1'),files:window.transfers}));
   assert.equal(proof.files.length,1);
   assert.equal(proof.files[0].bucket,bucket);
   assert.equal(proof.call.args.p_route_key,destination);
   assert.equal('p_public_url' in proof.call.args,false);
   assert.equal(proof.call.args.p_mime_type,route==='gaming'?file.mimeType:'audio/wav');
   assert.equal(proof.files[0].type,proof.call.args.p_mime_type);
   if(route==='music'){
     await page.locator('#fileInput').setInputFiles(localAudio);
     await page.locator('#uploadShareRelease').waitFor({state:'hidden'});
     assert.equal(await page.locator('#uploadPlayback').isVisible(),false);
   }

   await creator.close();
 }
 const exactWatch=await pageFor('watch',false,'?lane=gaming&type=game_clip&id=11111111-2222-4333-8444-555555555555');
 await exactWatch.page.route('**/media/exact.webm',route=>route.fulfill({contentType:'video/webm',body:Buffer.from(source)}));
 await exactWatch.page.locator('#watchHero').getByText('Exact community clip',{exact:true}).waitFor();
 assert.equal(await exactWatch.page.getByRole('link',{name:'Play Portal Dash',exact:true}).count(),0);
 await exactWatch.page.locator('#watchPlayer').evaluate(video=>video.load());
 await exactWatch.page.locator('#watchPlayBtn').click();
 await exactWatch.page.waitForFunction(()=>document.querySelector('#watchPlayer').currentTime>.1);
 assert.deepEqual(await exactWatch.page.evaluate(()=>window.calls.filter(x=>x.name==='game_clips').map(x=>x.args.id)),['11111111-2222-4333-8444-555555555555']);
 assert.deepEqual(await exactWatch.page.evaluate(()=>window.transfers),[]);

 assert.equal(await exactWatch.page.locator('[data-manage-release]').count(),0);
 await exactWatch.close();
 const ownedWatch=await pageFor('watch',true,'?lane=gaming&type=game_clip&id=11111111-2222-4333-8444-555555555555');
 await ownedWatch.page.getByRole('link',{name:'MANAGE RELEASE',exact:true}).waitFor();
 assert.equal(await ownedWatch.page.locator('[data-manage-release]').getAttribute('href'),'/upload.html?view=releases&manage_kind=gaming&manage_release=11111111-2222-4333-8444-555555555555');
 await ownedWatch.close();
 const unknownClip=await pageFor('watch',false,'?lane=gaming&type=game_clip&id=99999999-2222-4333-8444-555555555555');
 assert.equal(await unknownClip.page.locator('#watchPlayer').count(),0);
 await unknownClip.close();
 // Exercise the actual browser TUS client against a deterministic in-memory endpoint.
 for(const mode of ['resume','expire','stop','reopen']){
   const context=mode==='reopen'?await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true}):undefined;
   let resumable=await pageFor('upload',true,'?route=music&creator=on',context);
   let page=resumable.page;
   await page.waitForFunction(()=>document.querySelector('#uploadButton').innerText.includes('PUBLISH MUSIC'));
   const chunk=6*1024*1024,total=chunk+32768;
   const audio=Buffer.alloc(total);audio.write('RIFF',0);audio.write('WAVE',8);
   let allocated=0,offset=0,blocked=true,heads=0;
   const patches=[],auth=[];
   const endpoint='https://fixture.storage.supabase.co/storage/v1/upload/resumable';
   // Playwright 1.55 treats a trailing ** attached to "resumable" like *,
   // so it caught POST but not PATCH/HEAD on the child session URL.
   const sessionUrl=endpoint+'/fixture-session';
   const matchStorage=url=>url.href===endpoint || url.href===sessionUrl;

   const headers={
     'access-control-allow-origin':'*','access-control-allow-methods':'POST, PATCH, HEAD, OPTIONS',
     'access-control-allow-headers':'authorization, apikey, content-type, tus-resumable, upload-length, upload-metadata, upload-offset',
     'access-control-expose-headers':'location, upload-offset, upload-length, tus-resumable','tus-resumable':'1.0.0'
   };
   let objectName;
   const fakeStorage=async route=>{
     const req=route.request(),h=await req.allHeaders(),method=req.method();
     if(method==='OPTIONS')return route.fulfill({status:204,headers});
     auth.push([h.authorization,h.apikey]);
     if(method==='POST'){
       allocated++;
       const meta=Object.fromEntries(h['upload-metadata'].split(',').map(x=>{const [k,b]=x.split(' ');return [k,Buffer.from(b,'base64').toString()];}));
       assert.equal(meta.bucketName,'music-audio');assert.equal(meta.contentType,'audio/wav');
       assert.match(meta.objectName,/^host\/music\/.+\.wav$/);
       objectName=meta.objectName;
       assert.equal(Number(h['upload-length']),total);
       assert.ok(!req.postDataBuffer()?.length,'Creation must not send the first chunk');
       return route.fulfill({status:201,headers:{...headers,location:sessionUrl}});
     }
     if(method==='HEAD'){
       heads++;
       if(mode==='expire'&&!blocked)return route.fulfill({status:410,headers});
       return route.fulfill({status:200,headers:{...headers,'upload-offset':String(offset),'upload-length':String(total)}});
     }
     assert.equal(method,'PATCH');
     const attempted=Number(h['upload-offset']),bytes=req.postDataBuffer().length;
     patches.push([attempted,bytes]);
     if(blocked && offset===chunk)return route.fulfill({status:503,headers});
     assert.equal(attempted,offset);
     offset+=bytes;
     // Lose the final ACK after recording all the bytes. A HEAD proves receipt;
     // it must not cause another PATCH or an additional release.
     if(offset===total)return route.fulfill({status:503,headers});
     return route.fulfill({status:204,headers:{...headers,'upload-offset':String(offset)}});
   };
   await page.route(matchStorage,fakeStorage);
   await page.locator('#fileInput').setInputFiles({name:'long.wav',mimeType:'audio/wav',buffer:audio});
   await page.waitForFunction(()=>!document.querySelector('#uploadButton').disabled);
   page.once('dialog',dialog=>dialog.dismiss());
   await page.locator('#uploadButton').click();
   assert.equal(allocated,0);
   page.once('dialog',dialog=>dialog.accept());
   await page.locator('#uploadButton').click();
   await page.getByText(/^Upload paused at 99%/).waitFor({timeout:12000}).catch(async error=>{
     const status=await page.locator('#uploadMessage').textContent();
     throw new Error('Upload never paused after the first committed chunk: '+JSON.stringify({mode,status,allocated,offset,heads,patches}),{cause:error});
   });
   assert.deepEqual(patches[0],[0,chunk],'First real PATCH must carry a full chunk');
   assert.ok(heads>0,'Automatic retry must ask how many bytes the session has');

   assert.equal(offset,chunk);
   assert.equal(allocated,1);
   assert.equal(await page.evaluate(()=>window.calls.filter(x=>x.name==='rb_publish_creator_media_v1').length),0);
   if(mode==='reopen'){
     const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('rb.creator-upload.recovery.v1:host')));
     assert.equal(stored.path,objectName);
     assert.equal(stored.url,endpoint+'/fixture-session');
     assert.equal(stored.phase,'transferring');
     assert.match(stored.digest,/^[0-9a-f]{64}$/);
     assert.ok(!JSON.stringify(stored).includes('Bearer'));
     await resumable.close();
     const other=await pageFor('upload',true,'?route=music&creator=on',context,'other-user');
     assert.equal(await other.page.locator('#uploadRecovery').isVisible(),false);
     await other.close();
     resumable=await pageFor('upload',true,'?route=music&creator=on',context);
     page=resumable.page;
     await page.route(matchStorage,fakeStorage);
     await page.getByRole('heading',{name:'Recover Upload'}).waitFor();
     assert.equal(allocated,1);
     const priorHeads=heads,priorPatches=patches.length;
     await page.getByRole('button',{name:'Choose original file'}).click();
     const wrong=Buffer.from(audio); wrong[total-1]=1;
     await page.locator('#fileInput').setInputFiles({name:'long.wav',mimeType:'audio/wav',buffer:wrong});
     await page.waitForFunction(()=>!document.querySelector('#uploadButton').disabled);
     page.once('dialog',dialog=>dialog.accept());
     await page.locator('#uploadButton').click();
     await page.getByText(/^Couldn’t match this to the original file/).waitFor();
     assert.equal(heads,priorHeads);assert.equal(patches.length,priorPatches);
     assert.equal(await page.evaluate(()=>window.calls.filter(x=>x.name==='rb_publish_creator_media_v1').length),0);
     await page.getByRole('button',{name:'Choose original file'}).click();
     await page.locator('#fileInput').setInputFiles({name:'long.wav',mimeType:'audio/wav',buffer:audio});
     await page.waitForFunction(()=>!document.querySelector('#uploadButton').disabled);
     page.once('dialog',dialog=>dialog.dismiss());
     await page.locator('#uploadButton').click();
     assert.equal(heads,priorHeads);assert.equal(patches.length,priorPatches);
     blocked=false;
     page.once('dialog',dialog=>dialog.accept());
     await page.locator('#uploadButton').click();
     await page.getByText('Published to Music.',{exact:true}).waitFor({timeout:12000});
     const calls=await page.evaluate(()=>window.calls.filter(x=>x.name==='rb_publish_creator_media_v1'));
     assert.equal(calls.length,1);
     assert.equal(calls[0].args.p_file_path,objectName);
     assert.equal(offset,total);
     assert.equal(patches.filter(x=>x[0]===0).length,1);
     assert.equal(await page.evaluate(()=>localStorage.getItem('rb.creator-upload.recovery.v1:host')),null);
     console.log('RECOVER_UPLOAD_PASS: browser reopen, owner isolation, full-file matching, explicit confirmation, same upload ID and byte offset, one release');
   }else if(mode==='stop'){
     await page.getByRole('button',{name:'Stop upload'}).click();
     await page.getByText(/^Upload stopped\. Nothing was posted/).waitFor();
     assert.equal(await page.evaluate(()=>window.calls.filter(x=>x.name==='rb_publish_creator_media_v1').length),0);
   }else{
     blocked=false;
     await page.getByRole('button',{name:'Resume upload'}).click();
     if(mode==='resume'){
       await page.getByText('Published to Music.',{exact:true}).waitFor({timeout:12000}).catch(async error=>{throw new Error(JSON.stringify({mode,offset,allocated,heads,patches,status:await page.locator('#uploadMessage').textContent()}),{cause:error})});
       const calls=await page.evaluate(()=>window.calls.filter(x=>x.name==='rb_publish_creator_media_v1'));
       assert.equal(calls.length,1);assert.equal(calls[0].args.p_file_path,objectName);
       assert.equal(offset,total);assert.ok(heads>0);
       assert.equal(patches.filter(p=>p[0]===0).length,1,'First committed chunk must not retransmit');
       assert.deepEqual(patches.at(-1),[chunk,32768]);
     }else{
       await page.getByText(/^This transfer expired/).waitFor();
       assert.equal(await page.evaluate(()=>window.calls.filter(x=>x.name==='rb_publish_creator_media_v1').length),0);
     }
   }
   assert.equal(allocated,1,'Never allocate replacement on resume, expiry, or stop');
   assert.ok(auth.every(([token,key])=>token==='Bearer local'&&key==='sb_publishable_offline_fixture'));
   assert.deepEqual(await page.evaluate(()=>window.transfers),[]);
   await resumable.close();
   if(context)await context.close();
 }
 console.log('RESUMABLE_CREATOR_UPLOAD_PASS: real TUS, confirmation, partial progress, exact-offset retry, lost final ACK, expiry and stop without duplicate publications');
 console.log('PUBLISH_SHARE_LINK_PASS: exact public URL and title after each confirmed publication, explicit click only, reset on new file');
 console.log('PUBLISH_TO_PLAY_PASS: all receipt link targets, exact guest playback outside the catalog, missing clip never plays another');
 const importPage=await pageFor('upload',true,'?route=music&creator=on');
 const imported=importPage.page;
 // A quarter-second 16-bit stereo AIFF fixture at 44.1 kHz, independently
 // generated in big-endian PCM; no audio service or network request is used.
 const sourceFrames=11025, aiff=Buffer.alloc(54+sourceFrames*4);
 aiff.write('FORM',0);aiff.writeUInt32BE(aiff.length-8,4);aiff.write('AIFFCOMM',8);
 aiff.writeUInt32BE(18,16);aiff.writeUInt16BE(2,20);aiff.writeUInt32BE(sourceFrames,22);
 aiff.writeUInt16BE(16,26);Buffer.from([0x40,0x0e,0xac,0x44,0,0,0,0,0,0]).copy(aiff,28);
 aiff.write('SSND',38);aiff.writeUInt32BE(sourceFrames*4+8,42);
 for(let i=0;i<sourceFrames;i++) {
   aiff.writeInt16BE(Math.round(12000*Math.sin(i*.06)),54+i*4);
   aiff.writeInt16BE(Math.round(9000*Math.sin(i*.09)),56+i*4);
 }
 await imported.locator('#fileInput').setInputFiles({name:'master.aiff',mimeType:'audio/aiff',buffer:aiff});
 await imported.getByRole('button',{name:'Convert this audio to WAV'}).click();
 await imported.getByText('WAV copy ready.',{exact:false}).waitFor();
 const media=await imported.evaluate(async()=>{
   const wave=new DataView(await (await fetch(document.querySelector('#preview audio').src)).arrayBuffer());
   return {header:[0,1,2,3].map(i=>String.fromCharCode(wave.getUint8(i))).join(''),
     rate:wave.getUint32(24,true),channels:wave.getUint16(22,true),bytes:wave.getUint32(40,true),
     audible:[wave.getInt16(48,true),wave.getInt16(50,true)]};
 });
 assert.deepEqual(media,{header:'RIFF',rate:44100,channels:2,bytes:sourceFrames*4,audible:[Math.round(12000*Math.sin(.06)),Math.round(9000*Math.sin(.09))]});
 assert.deepEqual(await imported.evaluate(()=>window.transfers),[]);
 await importPage.close();
 console.log('CREATOR_AUDIO_IMPORT_PASS: PCM AIFF becomes a WAV copy with correct stereo samples and nothing uploaded');
 console.log('CREATOR_MEDIA_UPLOAD_PASS: confirmed Music, audio Podcast, recorded Radio and Gaming publication; no transfer before confirmation or ZIP bypass');
 const missing=await pageFor('upload',true,'?route=missing-destination');
 assert.equal(await missing.page.locator('#routeKey').inputValue(),'');
 assert.ok(await missing.page.locator('#fileInput').isDisabled());
 await missing.close();
 console.log('HOST_LOCAL_DOWNLOAD_PASS: finalizing and ready states, actual file download, canceled close preserves copy, confirmation clears guard.');
 console.log('HOST_UPLOAD_PASS: decoded copy, cancel without transfer, explicit public post, owner-scoped path, private file, missing destination, uncertain receipt.');
 console.log('LIVE_WATCH_PASS: guest feed, member snapshot, replay selection, refresh stability, host heartbeat, opt-in local video and audio capture, decoded video, no upload.');
}finally{await browser.close();}
