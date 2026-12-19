// Exercise actual screens with in-memory data only. Never save authenticated screenshots.
import {readFileSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const require=createRequire(resolve(process.env.RB_BROWSER_PREFIX??'.','package.json'));
const {chromium}=require('playwright'),ts=require('typescript');
const output=resolve(process.env.RUNNER_TEMP??'.','studio-renders');
mkdirSync(output,{recursive:true});
const mock=`
export const testAccess=false;
export const dimensionAction=()=>{throw Error('No test checkout in the standard build');};
export const getAuthSnapshot=()=>({user:{id:'isolated'}});
export const bindSectionIdentity=()=>({current:()=>true,dispose(){}});
export const uploadBucketMode=()=>'public',secureId=()=>'demo';
export const mountEliteCapabilities=()=>()=>{};
export const ROUTES={portal:'/portal.html',profile:'/profile.html',feed:'/feed.html',messages:'/messages.html'};
export const supabase={
  channel(){return {on(){return this},subscribe(){return this}}},removeChannel(){},
  auth:{getSession:async()=>({data:{session:{user:{id:'isolated'}}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},
  rpc(name,params){
    if(name==='rb_release_playback_snapshot')return {abortSignal:async()=>({data:[],error:null})};
    if(name==='rb_audience_growth_snapshot')return {abortSignal:async()=>({data:{timeline:[{day:'2026-12-18',profile_opens:2,play_links:1}],sources:[{source:'discover',profile_opens:2,play_links:1}],areas:[],preferences:null},error:null})};
    if(name==='rb_xp_snapshot')return {abortSignal:async()=>({data:{level:8,progress_percent:32,xp_total:4200}})};
    if(name==='rb_creator_dimension_snapshot'){
      const rules=['on_the_go','dash_businesses','private_world','movies'].map((key,i)=>({route_key:'dimension_'+key,entry_cost_cents:5000+i*2500}));
      if(window.noPrice)rules.pop();
      return window.offline?{error:true}:{data:{rules,profile:{id:'isolated',vault_unlocked:true},access:window.access}};
    }
    if(name==='rb_creator_request_dimension'){
      window.attempts++;
      if(window.failRequest)return {error:true};
      const access=window.access.find(row=>row.dimension_key===params.p_dimension_key);
      access.status='pending';return {data:{ok:true,access}};
    }
    if(name==='rb_award_xp'){window.awards++;return {data:null};}
    if(name==='rb_notifications_snapshot')return {data:{notifications:[
      {id:'n1',title:'A new set is live',body:'Catch the rooftop session in Live.',type:'live',is_seen:true,is_read:false,created_at:new Date().toISOString()},
      {id:'n2',title:'New follower',body:'Nova followed you.',type:'follow',is_seen:true,is_read:true,created_at:new Date().toISOString()}],counts:{all:2,unread:1}}};
    if(name==='rb_my_featured_release')return {abortSignal:async()=>window.featureEnabled?{data:{upload_id:window.featuredId??null}}:{error:{code:'PGRST202'}}};
    if(name==='rb_set_featured_release'){
      if(params.p_expected_upload_id!==(window.featuredId??null))return {error:{code:'40001'}};
      window.featuredId=params.p_upload_id;
      window.featureAttempts.push(params);
      return {data:{upload_id:window.featuredId}};
    }
    if(name==='rb_release_publication_capability_v1')return {data:window.publicationEnabled===true};
    if(name==='rb_set_release_publication_v1'){
      window.publicationAttempts.push(params);
      if(window.publicationOffline)return {error:{code:'network'}};
      const upload=window.releaseRows.find(row=>row.id===params.p_upload_id && row.user_id==='isolated');
      const item=window.releaseCatalog[upload?.published_record?.table]?.find(row=>row.id===params.p_release_id && row.metadata.upload_id===upload.id);
      if(!item)return {error:{code:'42501'}};
      upload.visibility=params.p_publish?'public':'private';
      if(params.p_publish){delete upload.metadata.rb_unpublished_v1;delete item.metadata.rb_unpublished_v1;}
      else {upload.metadata.rb_unpublished_v1=true;item.metadata.rb_unpublished_v1=true;}
      return {data:{upload_id:upload.id, release_id:item.id, published:params.p_publish}};
    }
    if(name==='rb_release_edit_capability_v1')return {data:window.editEnabled===true};
    if(name==='rb_edit_release_details_v1'){
      window.editAttempts.push(params);
      if(window.editConflict)return {error:{code:'40001'}};
      if(window.editOffline)return {error:{code:'network'}};
      const upload=window.releaseRows.find(row=>row.id===params.p_upload_id);
      const table=upload.published_record.table;
      const item=window.releaseCatalog[table].find(row=>row.id===params.p_release_id && row.metadata.upload_id===upload.id);
      const titleKey=table==='radio_stations'?'station_name':'title';
      const textKey=table==='game_clips'?'caption':'description';
      if(item[titleKey]!==params.p_expected_title||item[textKey]!==params.p_expected_description)throw Error('Edit did not use the public values');
      item[titleKey]=upload.title=params.p_title;
      item[textKey]=upload.description=params.p_description;
      return {data:{upload_id:upload.id,release_id:item.id,title:upload.title,description:upload.description}};
    }
    if(name==='rb_upload_snapshot')return {data:{routes:[{route_key:'feed',section:'feed',is_public:true,bucket:'general-uploads'},{route_key:'gallery',section:'gallery',bucket:'gallery-media',is_public:true}],profile:{display_name:'Nova',username:'nova'},recent_uploads:[]}};
    throw Error('Unexpected call: '+name);
  },
  from(table){
    if(document.body.dataset.page==='upload'&&['uploads','music_tracks','podcast_episodes','radio_stations','game_clips'].includes(table)){
      if(table==='uploads')window.releaseReads=(window.releaseReads??0)+1;
      const rows=table==='uploads'?window.releaseRows??[]:window.releaseCatalog?.[table]??[];
      const equals=[],any=[];let range;
      return {select(){return this},eq(key,value){equals.push([key,value]);return this},in(key,values){any.push([key,values]);return this},order(){return this},range(from,to){range=[from,to];return this},abortSignal(){return this},
        then(ok,bad){
          const column=(row,key)=>key.includes('->>')?String(row[key.split('->>')[0]]?.[key.split('->>')[1]]):row[key];
          let data=rows.filter(row=>(table==='uploads'||row.metadata?.rb_unpublished_v1!==true)&&equals.every(([key,value])=>column(row,key)===value)&&any.every(([key,values])=>values.includes(row[key])));
          if(range)data=data.slice(range[0],range[1]+1);
          if(window.releaseOffline===table)return Promise.resolve({data:null,error:{message:'offline'}}).then(ok,bad);
          return Promise.resolve({data,error:null}).then(ok,bad);
        }};
    }
    return {select(){return this},eq(){return this},order(){return this},limit(){return this},abortSignal(){return this},maybeSingle(){return this},
    then(ok,bad){
      const failed=table==='creator_available_balances'&&window.balanceOffline;
      const data=table==='profiles'?{display_name:'Nova'}:table==='creator_page_settings'?{creator_title:'Nova Studio'}:table==='creator_available_balances'?{currency:'usd',available_cents:0}:[];
      return Promise.resolve({data:failed?null:data,count:0,error:failed?{message:'offline'}:null}).then(ok,bad);
    }};
  }
};
`;
const browser=await chromium.launch();
try{
 // Search with a local catalogue. No production history or user data.
 {
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const source=ts.transpileModule(readFileSync('apps/web/src/features/search/search.page.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText.replace(/import ['"][^'"]+\.css['"];?/g,'').replace(/from ['"][^'"]+['"]/g,"from '/mock'");
  const poster=ts.transpileModule(readFileSync('apps/web/src/features/game-poster.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText.replace(/^import .*$/gm,'');
  const fixture=`
   const GAMES=[{slug:'rich-chess',route:'/rich-chess'}];
   ${poster}
   export const getAuthSnapshot=()=>({ready:true,user:{id:'fixture'}});
   export const subscribeAuth=fn=>{fn(getAuthSnapshot());return ()=>{}};
   export const publicDiscovery=()=>{throw Error('unexpected guest')};
   window.actions=[];window.removed=0;
   const game={id:'chess',category:'gaming',title:'Rich Chess',target_url:'/gaming.html?game=rich-chess',score:5};
   export const supabase={
    from:()=>({select:()=>({eq:async()=>({data:[{id:'chess',visual:{symbol:'♛',tone_a:'#57d7ff',tone_b:'#161006'}}]})})}),
    channel(){return {on(){return this},subscribe(){}}},removeChannel(){window.removed++},
    async rpc(name,p){
     if(name==='rb_search_action'){window.actions.push(p.p_action);return {}}
     if(p.p_query==='offline'&&!window.failed){window.failed=true;return {error:true}}
     const matches=/chess/i.test(p.p_query);
     return {data:{featured:[game],results:matches?[game]:[],inventory:{gaming:1},counts:{gaming:matches?1:0}}}
    }
   };`;
  await page.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.origin!=='http://localhost')return route.abort();
   if(url.pathname==='/search.html')return route.fulfill({contentType:'text/html',body:'<!doctype html><div id="app" data-page-owner="rich-bizness-search-v3" data-page-epoch="1"></div>'});
   if(['/mock','/app.js'].includes(url.pathname))return route.fulfill({contentType:'text/javascript',body:url.pathname==='/mock'?fixture:source});
   return route.abort();
  });
  page.setDefaultTimeout(6500);
  await page.goto('http://localhost/search.html');
  await page.evaluate(async()=>{await (await import('/app.js')).mount()});
  const input=page.locator('#searchInput');
  await input.fill('chess');
  await page.waitForFunction(()=>location.search.includes('q=chess'));
  assert.equal(await page.locator('[data-game-art] use').first().getAttribute('href'),'/images/arcade.svg#rich-chess');
  assert.equal(await page.locator('[data-game-art] span').first().textContent(),'♛');
  assert.equal(await page.locator('#results .search-card').first().getAttribute('href'),'/gaming.html?game=rich-chess');
  assert.deepEqual(await page.evaluate(()=>window.actions),[]);
  await input.press('Enter');
  await page.waitForFunction(()=>window.actions.includes('record_query'));
  await input.fill('offline');
  await page.locator('#results .search-state button').click();
  await page.waitForFunction(()=>location.search.includes('q=offline'));
  assert.match(await page.locator('#results').innerText(),/no matches/i);
  await page.evaluate(async()=>{await window.__rbPageCleanup()});
  assert.equal(await page.evaluate(()=>window.removed),1);
  console.log('SEARCH_SYNC_PASS: art, destination, submitted history, retry, no matches and cleanup');
  await page.close();
 }
 // Local PCM tone and in-memory account. No network requests leave this fixture.
 {
  const size=8000*2*50;
  const wav=Buffer.alloc(44+size);
  wav.write('RIFF');wav.writeUInt32LE(36+size,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);
  wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);
  wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(size,40);
  for(let i=0;i<size/2;i++)wav.writeInt16LE(Math.round(900*Math.sin(i*2*Math.PI*330/8000)),44+i*2);
  const sampleVideo=Buffer.from('GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAAJdEU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHWTbuMU6uEElTDZ1OsggEjTbuMU6uEHFO7a1OsggJH7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmsCrXsYMPQkBNgIxMYXZmNjEuNy4xMDNXQYxMYXZmNjEuNy4xMDNEiYhAf0AAAAAAABZUrmvIrgEAAAAAAAA/14EBc8WIPUgItI7tvK+cgQAitZyDdW5kiIEAhoVWX1ZQOIOBASPjg4QF9eEA4JCwgSC6gSCagQJVsIRVuYEBElTDZ/tzc59jwIBnyJlFo4dFTkNPREVSRIeMTGF2ZjYxLjcuMTAzc3PWY8CLY8WIPUgItI7tvK9nyKFFo4dFTkNPREVSRIeUTGF2YzYxLjE5LjEwMSBsaWJ2cHhnyKFFo4hEVVJBVElPTkSHkzAwOjAwOjAwLjUwMDAwMDAwMAAfQ7Z1QJ7ngQCjvYEAAIAQAwCdASogACAAAEcIhYWIhYSIAgICdaoD+AP6AghZDL0A/v1u8//itYdZxf+K3//TZPFXjP/piwCjlYEAZACxAQAFEKwAGAAYWC/0AAhwAKOVgQDIALEBAAUQrAAYABhYL/QACHAAo5WBASwAsQEABRCsABgAGFgv9AAIcACjlYEBkACxAQAFEKwAGAAYWC/0AAhwABxTu2uRu4+zgQC3iveBAfGCAaPwgQM=','base64');
  const audioMock=`
   export const getAuthSnapshot=()=>({user:location.hash==='#guest'?null:{id:'test-listener'}});
   export const bindSectionIdentity=()=>({current:()=>true,dispose(){}});
   export const browserSessionId=()=> 'fixture';
   const rows=['one','two'].map(id=>({id,station_name:id,title:id,media_type:'audio',audio_url:location.origin+'/'+id+'.wav',stream_url:location.origin+'/'+id+'.wav'}));
   const episodes=[...rows.map((row,index)=>({...row,title:['Inside the Money Road Studio','The art of building from zero'][index],show_id:'show-'+index,show_title:['Rich Originals','Studio Stories'][index]})),{id:'video',title:'A video episode',show_id:'show-1',media_type:'video',video_url:location.origin+'/fixture.webm'}];
   const shows=[{id:'show-0',title:'A long show title for narrow phones'}, {id:'show-1',title:'Studio stories'}];
   window.actions=[];window.channels=new Set();
   export const supabase={
    channel(){const c={on(){return c},subscribe(){window.channels.add(c);return c}};return c},
    async removeChannel(c){window.channels.delete(c)},
    from(table){
     const filters={};
     return {select(){return this},eq(key,value){filters[key]=value;return this},async maybeSingle(){
      const id='11111111-2222-4333-8444-555555555555';
      window.exactLookup={table,filters};
      if(filters.id!==id)return {data:null,error:null};
      const audio=location.origin+'/two.wav';
      return {data:{id,title:'Exact published audio',station_name:'Exact published audio',audio_url:audio,stream_url:audio,media_type:'audio'},error:null};
     }};
    },
    async rpc(name,args){
     if(name.endsWith('_action')){window.actions.push(args.p_action);return {data:{session_id:'test-session'}}}
     return {data:{tracks:rows,episodes:location.hash==='#empty'?[]:episodes,shows,stations:rows,active_id:args.p_station_id||'one',comments:[],metrics:{}}};
    }
   };`;
  const playbackStats=ts.transpileModule(readFileSync('apps/web/src/core/media/playback-stats.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
  const managePlayback=ts.transpileModule(readFileSync('apps/web/src/core/media/release-playback.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
  const guestRoom=ts.transpileModule(readFileSync('apps/web/src/core/audio-room.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText.replace(/import ['"][^'"]+\.css['"];?/g,'');
  for(const room of ['music','podcast','radio']){
   const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   const src=ts.transpileModule(readFileSync('apps/web/src/pages/'+room+'/'+room+'.page.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText
     .replace(/import ['"][^'"]+\.css['"];?/g,'').replace(/from ['"]([^'"]+)['"]/g,(_,specifier)=>specifier.endsWith('/audio-room')?"from '/guest-room.js'":specifier.endsWith('/playback-stats')?"from '/playback-stats.js'":specifier.endsWith('/release-playback')?"from '/manage-playback.js'":"from '/mock'");
   const css=['styles/audio-room.css','styles/rich-sound.css',...(room==='podcast'?['pages/podcast/podcast-sound.css']:[])].map(path=>readFileSync('apps/web/src/'+path,'utf8')).join('\n');
   await page.route('**/*',route=>{
    const url=new URL(route.request().url()),path=url.pathname;
    if(url.origin!=='http://localhost')return route.abort();
    if(path==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:0;background:#030b10;color:white;font-family:system-ui}'+css+'</style><div id="app" data-page-owner="rich-bizness-'+room+'-v4" data-page-epoch="1"></div>'});
    if(path==='/mock'||path==='/app.js')return route.fulfill({contentType:'text/javascript',body:path==='/mock'?audioMock:src});
    if(path==='/manage-playback.js')return route.fulfill({contentType:'text/javascript',body:managePlayback});
    if(path==='/playback-stats.js')return route.fulfill({contentType:'text/javascript',body:playbackStats});
    if(path==='/guest-room.js')return route.fulfill({contentType:'text/javascript',body:guestRoom});
    if(path==='/fixture.webm')return route.fulfill({contentType:'video/webm',body:sampleVideo});
    if(path==='/one.wav'||path==='/two.wav'){
      const range=/^bytes=(\d+)-(\d*)$/.exec(route.request().headers().range??'');
      if(range){
        const start=Number(range[1]),end=Math.min(wav.length-1,range[2]?Number(range[2]):wav.length-1);
        if(start>end)return route.fulfill({status:416,headers:{'content-range':'bytes */'+wav.length}});
        return route.fulfill({status:206,contentType:'audio/wav',headers:{'accept-ranges':'bytes','content-range':'bytes '+start+'-'+end+'/'+wav.length},body:wav.subarray(start,end+1)});
      }
      return route.fulfill({contentType:'audio/wav',headers:{'accept-ranges':'bytes'},body:wav});
    }
    if(/^\/images\/districts\/[a-z-]+\.webp$/.test(path))return route.fulfill({contentType:'image/webp',path:'apps/web/public'+path});
    return route.abort();
   });
   await page.goto('http://localhost/');
   await page.evaluate(async()=>{await (await import('/app.js')).mount()});
   const media=room==='podcast'?'#podcastMedia':'#'+room+'Audio';
   const toggle=page.locator('#'+room+'Toggle');
   const playing=file=>page.waitForFunction(([selector,suffix])=>{const el=document.querySelector(selector);return el&&!el.paused&&el.currentTime>0.05&&el.currentSrc.endsWith(suffix)&&!el.error},[media,file],{timeout:10000});
   await toggle.click({timeout:8000});await playing('/one.wav');
   await toggle.click();await page.waitForFunction(s=>document.querySelector(s).paused,media);
   await page.locator('#'+room+'Next').click();await playing('/two.wav');
   if(room==='podcast'){
     await page.waitForFunction(()=>!document.querySelector('#podcastSeek').disabled);
     await page.locator('#podcastRate').selectOption('1.5');
     assert.equal(await page.locator(media).evaluate(el=>el.playbackRate),1.5);
     await page.locator('#podcastAhead30').click();
     await page.waitForFunction(se=>{const el=document.querySelector(se);return !el.seeking&&el.currentTime>=30&&el.currentTime<36;},media,{timeout:3000});
     await page.locator('#podcastBack15').click();
     await page.waitForFunction(se=>{const el=document.querySelector(se);return !el.seeking&&el.currentTime>=15&&el.currentTime<23;},media);
     await page.locator('#podcastSeek').evaluate(input=>{input.value='8';input.dispatchEvent(new Event('input',{bubbles:true}));});
     await page.waitForFunction(se=>{const el=document.querySelector(se);return !el.seeking&&el.currentTime>=8&&el.currentTime<12;},media);
     await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{window.copied=value;}}}));
     await page.locator('#podcastCopyMoment').click();
     const moment=await page.evaluate(()=>window.copied);
     assert.match(moment,/episode=two&t=\d+/);
     assert.equal(await page.locator('#podcastStatus').innerText().then(s=>s.startsWith('Link copied at ')),true);
     assert.equal(await page.locator('.sound-head nav [aria-current=page]').textContent(),'PODCAST');
     assert.equal(await page.locator('#episodeQueue .sound-card').count(),3);
     for(const [width,height] of [[320,650],[390,844],[430,932],[844,390],[1440,900]]) {
       await page.setViewportSize({width,height});
       const fit=await page.evaluate(()=>{
         const wrap=document.querySelector('.sound-wrap');
         const shell=document.querySelector('.sound-hero');
         const controls=[...document.querySelectorAll('.podcast-player-controls button')];
         return wrap.scrollWidth<=innerWidth+1&&shell.scrollWidth<=shell.clientWidth+1&&
           controls.every(btn=>btn.getBoundingClientRect().height>=44&&btn.getBoundingClientRect().right<=innerWidth+1);
       });
       assert.ok(fit,'Podcast must fit at '+width+'×'+height);
     }
     await page.setViewportSize({width:390,height:844});
     assert.ok(await page.locator('.podcast-show-tabs button').evaluateAll(buttons=>buttons.every(btn=>btn.scrollWidth<=btn.clientWidth+1)));
     await page.evaluate(()=>scrollTo(0,0));
     await page.screenshot({path:resolve(output,'podcast-sound.png')});
     await page.locator('[data-show=show-1]').click();
     assert.equal(await page.locator('#episodeQueue .sound-card').count(),2);
     await page.locator('[data-id=video]').click();
     const video=page.locator('video#podcastMedia');
     await video.waitFor();
     await video.evaluate(el=>el.readyState>=1||new Promise((resolve,reject)=>{
       el.addEventListener('loadedmetadata',resolve,{once:true});el.addEventListener('error',reject,{once:true});
     }));
     assert.ok(await video.evaluate(el=>el.controls&&el.playsInline&&el.videoWidth===32&&el.playbackRate===1.5));
     assert.match(await page.locator('#podcastStage a[href^="/watch"]').getAttribute('href'),/type=podcast&id=video/);
     console.log('PODCAST_SOUND_LAYOUT_PASS: shared shell, phone widths, episode filtering, real video controls and Watch link');
   }
   const result=await page.evaluate(async selector=>{
     const el=document.querySelector(selector);
     await window.__rbPageCleanup();
     return {stopped:el.paused&&!el.hasAttribute('src'),channels:window.channels.size,actions:window.actions};
   },media);
   assert.ok(result.stopped);assert.equal(result.channels,0);assert.deepEqual(errors,[]);
   if(room==='radio'){
     assert.equal(result.actions.filter(a=>a==='start_session').length,2);
     assert.equal(result.actions.filter(a=>a==='end_session').length,2);
   }else assert.ok(result.actions.includes('history'));
   console.log('AUDIO_TRANSPORT_PASS',room,'play, pause, next source, accounting and teardown');
   if(room==='podcast'){
     await page.goto('http://localhost/?episode=two&t=18');
     await page.evaluate(async()=>{await (await import('/app.js')).mount()});
     await page.waitForFunction(()=>{const m=document.querySelector('#podcastMedia');return m?.currentTime===18&&m.paused;});
     await page.evaluate(async()=>{await window.__rbPageCleanup()});
     await page.goto('http://localhost/#empty');
     await page.evaluate(async()=>{await (await import('/app.js')).mount()});
     assert.match(await page.locator('#podcastStage').innerText(),/No episodes published yet/);
     assert.equal(await page.locator('#podcastPlayer').isVisible(),false);
     await page.evaluate(async()=>{await window.__rbPageCleanup()});
     await page.goto('http://localhost/?guest=1#guest');
     await page.evaluate(async()=>{await (await import('/app.js')).mount()});
     assert.equal(await page.locator('.podcast-guest-features li').count(),3);
     assert.match(await page.locator('.rb-listen-in').getAttribute('href'),/tap-in\.html\?next=/);
     assert.equal(await page.locator('#podcastPlayer').count(),0);
     console.log('PODCAST_STUDIO_PASS: seek, skip, speed, timestamp copy/open, empty and guest states');
     await page.evaluate(async()=>{await window.__rbPageCleanup()});
   }
   const key={music:'track',podcast:'episode',radio:'id'}[room];
   await page.goto('http://localhost/?'+key+'=11111111-2222-4333-8444-555555555555');
   await page.evaluate(async()=>{await (await import('/app.js')).mount()});
   assert.equal(await page.evaluate(()=>window.exactLookup.filters.id),'11111111-2222-4333-8444-555555555555');
   assert.equal(await page.evaluate(()=>Object.values(window.exactLookup.filters).includes('public')||window.exactLookup.filters.is_public===true),true);
   assert.match(await page.locator('body').innerText(),/Exact published audio/);
   await page.locator('#'+room+'Toggle').click();
   await playing('/two.wav');
   await page.evaluate(async()=>{await window.__rbPageCleanup()});
   console.log('EXACT_AUDIO_LINK_PASS',room);
   await page.close();
  }
 }
 // Isolated Studio layout using the actual shell and styles.
 {
   const base='apps/web/src/features/avatar/avatar.characters';
   const source=readFileSync(base+'.page.ts','utf8');
   const markup=source.slice(source.indexOf('<main class="ac-shell">'),source.indexOf('<p id="acCompatibility"'));
   assert.ok(markup.startsWith('<main')&&!markup.includes('${'));
   const page=await browser.newPage({viewport:{width:390,height:844}});
   const css=readFileSync(base+'.css','utf8');
   await page.route('**/*',route=>{
     const path=new URL(route.request().url()).pathname;
     if(path==='/images/avatar-city-banner.png.jpeg')return route.fulfill({contentType:'image/jpeg',path:'images/avatar-city-banner.png.jpeg'});
     if(path!=='/')return route.abort();
     return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}body{margin:0;color:white;background:#04101a;font-family:system-ui}'+css+'</style><body data-page="avatar-characters"><div id="app">'+markup+'<section class="ac-workspace-panel"><h3>Character</h3><button>Hair, skin &amp; grooming</button></section></aside></section></main></div></body>'});
   });
   await page.goto('http://localhost/');
   await page.evaluate(()=>{
     document.querySelector('.ac-shell').dataset.editing='false';
     document.querySelector('#acPreviewName').textContent='Nova';
     document.querySelector('#acSyncStatus').textContent='Saved character loaded';
     document.querySelector('#acPreviewDetails').textContent='Medium · Street luxury';
     document.querySelector('#acRetryIdentity').hidden=true;
     for(const button of document.querySelectorAll('[data-view]'))button.disabled=true;
   });
   for(const width of [320,390,430]){
     await page.setViewportSize({width,height:844});
     for(const editing of [false,true]){
       await page.evaluate(editing=>{
         document.querySelector('.ac-shell').dataset.editing=String(editing);
         document.querySelector('#acWorkspace').hidden=!editing;
         document.querySelector('#acEdit').textContent=editing?'Full view':'Customize';
       },editing);
       assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'Studio overflow '+width);
       assert.equal(await page.locator('[data-workspace]:visible').count(),editing?3:0);
       if(editing){
         await page.locator('#acMoreTabs').evaluate(el=>el.hidden=false);
         assert.equal(await page.locator('[data-workspace]:visible').count(),6);
         await page.locator('#acMoreTabs').evaluate(el=>el.hidden=true);
       }
       if(width===390)await page.screenshot({path:resolve(output,editing?'avatar-edit.png':'avatar-view.png')});
     }
   }
   await page.close();
   console.log('STUDIO_LAYOUT_PASS');
 }
 for(const [name,owner,dir,styles] of [
   ['creator','rich-bizness-creator-v4','pages/creator',['creator-layout','creator']],
   ['creator-dimensions','rich-bizness-creator-dimensions-v3','pages/creator',['creator-layout','creator-dimensions']],
   ['notifications','rich-bizness-notifications-v2','features/communications',['communications','notifications-universe']],
   ['upload','rich-bizness-upload-v3','features/upload',['upload']]
 ]){
   const base='apps/web/src/'+dir+'/';
   const dimensionRoutes=ts.transpileModule(readFileSync('apps/web/src/pages/creator/dimension-routes.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
   // Keep the actual trim UI module; compiled media export is covered by browser-live-watch.
   const startGuide=ts.transpileModule(readFileSync('apps/web/src/core/onboarding/start-here.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
   const audienceGrowth=name==='creator'?ts.transpileModule(readFileSync(base+'audience-growth.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText:null;
   const localModules={'./audience-growth':'/audience-growth.js','../../core/onboarding/start-here':'/start-here.js','./dimension-routes':'/dimension-routes.js','./clip-editor':'/clip-editor.js','./upload-drafts':'/upload-drafts.js','./upload-formats':'/upload-formats.js','./my-releases':'/my-releases.js','./release-share':'/release-share.js','./upload-recovery':'/upload-recovery.js','./upload-receipt':'/upload-receipt.js'};
   const clipEditor=name==='upload'?ts.transpileModule(readFileSync(base+'clip-editor.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText.replace("./clip-caption-paint", "/clip-caption-paint.js"):null;
   const uploadDrafts=name==='upload'?ts.transpileModule(readFileSync(base+'upload-drafts.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText:null;
   const uploadFormats=name==='upload'?ts.transpileModule(readFileSync(base+'upload-formats.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText:null;
   const releasePlayback=ts.transpileModule(readFileSync('apps/web/src/core/media/release-playback.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
   const myReleases=name==='upload'?ts.transpileModule(readFileSync(base+'my-releases.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText.replaceAll('./release-share','/release-share.js').replaceAll('../../core/media/release-playback','/release-playback.js'):null;
   const shareLink=name==='upload'?ts.transpileModule(readFileSync(base+'release-share.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText:null;
   const uploadRecovery=name==='upload'?ts.transpileModule(readFileSync(base+'upload-recovery.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText:null;
   const uploadReceipt=name==='upload'?ts.transpileModule(readFileSync(base+'upload-receipt.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText:null;
   const clipCaptionPaint=name==='upload'?ts.transpileModule(readFileSync(base+'clip-caption-paint.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText:null;
   const src=ts.transpileModule(readFileSync(base+name+'.page.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText.replace(/import ['"][^'"]+\.css['"];?/g,'').replace(/from ['"]([^'"]+)['"]/g,(_,specifier)=>`from '${localModules[specifier]??'/mock'}'`);
   const creator=name==='creator'||name==='creator-dimensions';
   const xp=ts.transpileModule(readFileSync('apps/web/src/core/xp/xp-runtime.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText.replace(/from ['"]([^'"]+)['"]/g,(_,specifier)=>`from '${specifier==='../onboarding/start-here'?'/start-here.js':'/mock'}'`);
   const css='body{margin:0;background:#030b10;color:#fff;font-family:system-ui}*{box-sizing:border-box}'+(creator?readFileSync('apps/web/src/styles/xp-runtime.css','utf8'):'')+styles.map(f=>readFileSync(base+f+'.css','utf8')).join('\n');
   const page=await browser.newPage({viewport:{width:390,height:844}});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',route=>{
     const path=new URL(route.request().url()).pathname;
     if(path==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/style.css"><body data-page="'+name+'"><div id="app" data-page-owner="'+owner+'" data-page-epoch="1"></div></body>'});
     if(path==='/style.css')return route.fulfill({contentType:'text/css',body:css});
     if(path==='/audience-growth.js'&&audienceGrowth!==null)return route.fulfill({contentType:'text/javascript',body:audienceGrowth});
     if(path==='/dimension-routes.js')return route.fulfill({contentType:'text/javascript',body:dimensionRoutes});
     if(path==='/clip-editor.js'&&clipEditor!==null)return route.fulfill({contentType:'text/javascript',body:clipEditor});
     if(path==='/upload-drafts.js'&&uploadDrafts!==null)return route.fulfill({contentType:'text/javascript',body:uploadDrafts});
     if(path==='/upload-formats.js'&&uploadFormats!==null)return route.fulfill({contentType:'text/javascript',body:uploadFormats});
     if(path==='/upload-recovery.js'&&uploadRecovery!==null)return route.fulfill({contentType:'text/javascript',body:uploadRecovery});
     if(path==='/upload-receipt.js'&&uploadReceipt!==null)return route.fulfill({contentType:'text/javascript',body:uploadReceipt});
     if(path==='/release-share.js'&&shareLink!==null)return route.fulfill({contentType:'text/javascript',body:shareLink});
     if(path==='/release-playback.js')return route.fulfill({contentType:'text/javascript',body:releasePlayback});
     if(path==='/my-releases.js'&&myReleases!==null)return route.fulfill({contentType:'text/javascript',body:myReleases});
     if(path==='/clip-caption-paint.js'&&clipCaptionPaint!==null)return route.fulfill({contentType:'text/javascript',body:clipCaptionPaint});
     if(path==='/xp.js')return route.fulfill({contentType:'text/javascript',body:xp});
     if(path==='/start-here.js')return route.fulfill({contentType:'text/javascript',body:startGuide});
     if(path==='/mock'||path==='/app.js')return route.fulfill({contentType:'text/javascript',body:path==='/mock'?mock:src});
     if(path==='/images/districts/vault.webp'||path==='/images/districts/'+name+'.webp')return route.fulfill({contentType:'image/webp',path:'apps/web/public'+path});
     if(path==='/brand/icons/profile-placeholder.svg')return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 30"><circle cx="15" cy="15" r="15" fill="#365"/></svg>'});
     return route.abort();
   });
   await page.goto('http://localhost/');
   await page.evaluate(async()=>{
     window.balanceOffline=true;window.attempts=0;window.awards=0;
     window.access=['dash_businesses','movies','private_world'].map(dimension_key=>({
       id:dimension_key,dimension_key,status:'expired',metadata:{request_history:[{reason:'owner_requested_reset'}]}
     }));
     await (await import('/app.js')).mount();
   });
   if(creator){
     await page.evaluate(async()=>{await (await import('/xp.js')).mountXpRuntime({readOnly:true});});
     await page.locator('[data-creator-header] #rbXpToggle').waitFor();
     for(const width of [320,390,430,844,1440]){
       await page.setViewportSize({width,height:width===844?390:844});
       const fits=await page.evaluate(()=>{
         const toggle=document.getElementById('rbXpToggle').getBoundingClientRect();
         const title=document.querySelector('[data-creator-header] h1').getBoundingClientRect();
         const hero=document.querySelector('.creator-hero,.dimension-hero').getBoundingClientRect();
         return toggle.left>=title.right && toggle.right<=innerWidth && toggle.bottom<=hero.top &&
           [...document.querySelectorAll('.dimension-card,.creator-btn,.creator-tab,.dimension-btn')].every(el=>el.scrollWidth<=el.clientWidth+1);
       });
       assert.ok(fits,name+' level, controls or title overlap at '+width);
     }
     await page.setViewportSize({width:390,height:844});
     await page.locator('#rbXpToggle').click();
     await page.locator('#rbXpPanel').waitFor({state:'visible'});
     assert.match(await page.locator('#rbXpPanel').textContent(),/aren’t cash and can’t be withdrawn/);
     await page.locator('#rbXpClose').click();
   }
   if(name==='creator'){
     assert.deepEqual(await page.locator('#creatorTabs .creator-tab').evaluateAll(nodes=>nodes.map(node=>node.dataset.lane)),['overview','brand','content','audience','money','dimensions']);
     assert.match(await page.locator('#creatorStatus').textContent(),/Balances/);
     await page.evaluate(()=>{window.balanceOffline=false});
     await page.locator('#creatorRetry').click();
     await page.waitForFunction(()=>document.querySelector('#creatorStatus').textContent==='Studio up to date');
     assert.equal(await page.getByRole('link',{name:'MY RELEASES',exact:true}).getAttribute('href'),'/upload.html?view=releases');
     await page.getByRole('button',{name:'Audience',exact:true}).click();
     await page.getByRole('heading',{name:'Reach over time',exact:true}).waitFor();
     assert.match(await page.locator('.creator-audience-list').textContent(),/Discover Creators/);
     await page.getByRole('button',{name:'Money',exact:true}).click();
     await page.getByText('RECORDED EARNINGS',{exact:true}).waitFor();
     assert.match(await page.locator('#creatorContent').textContent(),/not a guarantee of payout eligibility/);
   }
   if(name==='notifications')assert.match(await page.locator('#noticeList').textContent(),/Nova/);
   if(name==='upload'){
     assert.ok(await page.locator('#routeKey option').count()>=2);
     assert.match(await page.locator('#routeHint').textContent(),/MP4/);
     await page.locator('#title').fill('Unsent working title');
     await page.evaluate(()=>{
       const uid=n=>'11111111-1111-4111-8111-'+String(n).padStart(12,'0');
       const routes=['music','podcast-audio','radio-audio','game-clips'];
       const tables=['music_tracks','podcast_episodes','radio_stations','game_clips'];
       window.releaseRows=[];window.releaseCatalog=Object.fromEntries(tables.map(table=>[table,[]]));
       for(let i=0;i<20;i++){
         const j=i%4,table=tables[j],id=uid(i),target=uid(i+100);
         const row={id,user_id:i===0?'other-owner':'isolated',route_key:routes[j],title:'Drop '+i,created_at:'2026-12-15T12:'+String(50-i).padStart(2,'0')+':00Z',visibility:'public',
           metadata:{publisher:'creator-media-v1'},published_record:{table,id:target,status:'published'}};
         window.releaseRows.push(row);
         if(i!==6)window.releaseCatalog[table].push({id:target,user_id:row.user_id,visibility:i===8?'private':'public',is_published:true,is_public:true,is_live:false,
           metadata:{upload_id:i===9?uid(999):id,recorded_show:true}});
       }
       for(const [table,rows] of Object.entries(window.releaseCatalog))for(const row of rows){
         const upload=window.releaseRows.find(u=>u.published_record.id===row.id);
         row[table==='radio_stations'?'station_name':'title']=upload.title;
         row[table==='game_clips'?'caption':'description']='Public copy for '+upload.title;
       }
       window.editAttempts=[];window.editEnabled=false;window.copied='';
       Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{if(window.failCopy)throw Error('blocked');window.copied=value;}}});
     });
     assert.equal(await page.evaluate(()=>window.releaseReads??0),0,'History must not load in the editor');
     await page.getByRole('button',{name:'My Releases',exact:true}).click();
     await page.locator('.release-card').first().waitFor();
     assert.equal(await page.locator('.release-card').count(),16);
     assert.equal(await page.getByRole('heading',{name:'Drop 0',exact:true}).count(),0);
     for(const [i,url] of [[1,'/podcast.html?episode='],[2,'/radio.html?id='],[3,'/watch.html?lane=gaming&type=game_clip&id='],[4,'/music.html?track=']]){
       const href=await page.getByRole('link',{name:'Play Drop '+i,exact:true}).getAttribute('href');
       assert.equal(href,url+'11111111-1111-4111-8111-'+String(i+100).padStart(12,'0'));
     }
     for(const i of [6,8,9])assert.equal(await page.getByRole('link',{name:'Play Drop '+i,exact:true}).count(),0);
     assert.equal(await page.getByRole('button',{name:/Edit details for/}).count(),0,'Writer must remain hidden before the migration');
     await page.evaluate(()=>{window.editEnabled=true;});
     await page.locator('#refreshReleases').click();
     await page.getByRole('button',{name:'Edit details for Drop 1',exact:true}).waitFor();
     for(const i of [6,8,9])assert.equal(await page.getByRole('button',{name:'Edit details for Drop '+i,exact:true}).count(),0);
     for(const i of [1,2,3,4]){
       const href=await page.getByRole('link',{name:'Play Drop '+i,exact:true}).getAttribute('href');
       await page.getByRole('button',{name:'Edit details for Drop '+i,exact:true}).click();
       const editor=page.getByRole('form',{name:'Edit details for Drop '+i});
       assert.equal(await editor.getByLabel('Description').inputValue(),'Public copy for Drop '+i);
       await editor.getByLabel('Title',{exact:true}).fill('Corrected '+i);
       await editor.getByLabel('Description').fill(i===4?'':'New public copy '+i);
       if(i===1){
         await page.setViewportSize({width:320,height:700});
         assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'Edit details overflow at 320px');
         await page.evaluate(()=>{window.editConflict=true;});
         await editor.getByRole('button',{name:'Save details'}).click();
         await editor.getByText(/Details changed somewhere else/).waitFor();
         assert.equal(await editor.getByLabel('Title',{exact:true}).inputValue(),'Corrected 1');
         await page.evaluate(()=>{window.editConflict=false;window.editOffline=true;});
         await editor.getByRole('button',{name:'Save details'}).click();
         await editor.getByText(/Couldn’t confirm the save/).waitFor();
         assert.equal(await editor.getByLabel('Description').inputValue(),'New public copy 1');
         await page.evaluate(()=>{window.editOffline=false;});
       }
       await editor.getByRole('button',{name:'Save details'}).click();
       await page.getByText('Details saved. Your playback link is unchanged.',{exact:true}).waitFor();
       assert.equal(await page.getByRole('link',{name:'Play Corrected '+i,exact:true}).getAttribute('href'),href);
     }
     assert.equal(await page.evaluate(()=>window.editAttempts.length),6);
     await page.getByRole('button',{name:'Edit details for Drop 5',exact:true}).click();
     await page.getByRole('form',{name:'Edit details for Drop 5'}).getByRole('button',{name:'Cancel'}).click();
     assert.equal(await page.evaluate(()=>window.editAttempts.length),6);
     assert.equal(await page.getByRole('button',{name:/^Feature on Profile:/}).count(),0);
     await page.evaluate(()=>{window.featureEnabled=true;window.featureAttempts=[];});
     await page.locator('#refreshReleases').click();
     const choose=title=>page.getByRole('button',{name:'Feature on Profile: '+title,exact:true});
     const first=choose('Corrected 1');
     await first.waitFor();
     for(const i of [6,8,9])assert.equal(await choose('Drop '+i).count(),0);
     await first.click();
     await page.getByRole('button',{name:'Featured on Profile: Corrected 1',exact:true}).waitFor();
     assert.equal(await page.getByRole('button',{name:/^Featured on Profile:/}).count(),1);
     await choose('Corrected 3').click();
     await page.getByRole('button',{name:'Featured on Profile: Corrected 3',exact:true}).waitFor();
     assert.equal(await page.getByRole('button',{name:/^Featured on Profile:/}).count(),1);
     await page.locator('#refreshReleases').click();
     await page.getByRole('button',{name:'Featured on Profile: Corrected 3',exact:true}).waitFor();
     await page.getByRole('button',{name:'Remove featured release',exact:true}).click();
     await page.getByText('Featured Release removed. The release is still published.',{exact:true}).waitFor();
     assert.equal(await page.getByRole('button',{name:/^Featured on Profile:/}).count(),0);
     assert.deepEqual(await page.evaluate(()=>window.featureAttempts),[
       {p_upload_id:'11111111-1111-4111-8111-000000000001',p_expected_upload_id:null},
       {p_upload_id:'11111111-1111-4111-8111-000000000003',p_expected_upload_id:'11111111-1111-4111-8111-000000000001'},
       {p_upload_id:null,p_expected_upload_id:'11111111-1111-4111-8111-000000000003'},
     ]);
     console.log('FEATURED_RELEASE_PASS: migration gate, eligible choices, one pick, reload, replace and removal without publishing');
     console.log('EDIT_RELEASE_DETAILS_PASS: migration gating, four save routes, unchanged links, conflict, uncertain save retains edit, cancel never writes');

     for(const i of [6,8,9])assert.equal(await page.getByRole('button',{name:'Share link for Drop '+i,exact:true}).count(),0);
     await page.evaluate(()=>{
       window.releaseShares=[];window.copyAttempts=0;
       Object.defineProperty(navigator,'share',{configurable:true,value:async payload=>{
         window.releaseShares.push(payload);
         if(window.cancelShare)throw new DOMException('Dismissed','AbortError');
       }});
       Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>!window.noShare});
       Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{
         window.copyAttempts++;
         if(window.failCopy)throw Error('blocked');
         window.copied=value;
       }}});
     });
     const shareRadio=page.getByRole('button',{name:'Share link for Corrected 2',exact:true});
     await shareRadio.click();
     assert.deepEqual(await page.evaluate(()=>window.releaseShares),[{title:'Corrected 2',url:'http://localhost/radio.html?id=11111111-1111-4111-8111-000000000102&rb_from=share'}]);
     await page.evaluate(()=>{window.cancelShare=true;});
     await shareRadio.click();
     assert.equal(await page.evaluate(()=>window.copyAttempts),0,'Dismissing the share sheet should not copy');
     await page.evaluate(()=>{window.noShare=true;});
     await shareRadio.click();
     await page.waitForFunction(()=>window.copied.includes('/radio.html?id='));
     assert.equal(await page.evaluate(()=>window.releaseShares.length),2);
     await page.evaluate(()=>{window.failCopy=true;});
     await page.getByRole('button',{name:'Share link for Corrected 3',exact:true}).click();
     await page.locator('#releaseCopyUrl').waitFor({state:'visible'});
     assert.match(await page.locator('#releaseCopyUrl').inputValue(),/watch.html\?lane=gaming/);
     await page.locator('#releaseCopyClose').click();
     await page.evaluate(()=>{window.failCopy=false;});
     console.log('MY_RELEASES_SHARE_PASS: current title, exact URL, cancel without copying, copy fallback, selectable link, and no links for unavailable releases');
     await page.getByRole('button',{name:'Copy link for Corrected 2',exact:true}).click();
     await page.waitForFunction(()=>window.copied.includes('/radio.html?id='));
     await page.evaluate(()=>{window.failCopy=true;});
     await page.getByRole('button',{name:'Copy link for Corrected 3',exact:true}).click();
     assert.match(await page.locator('#releaseCopyUrl').inputValue(),/watch.html\?lane=gaming/);
     await page.locator('#releaseCopyClose').click();
     assert.equal(await page.locator('#releaseCopyFallback').isVisible(),false);
     for(const width of [320,390,430]){
       await page.setViewportSize({width,height:844});
       assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'My Releases overflow at '+width);
     }
     assert.equal(await page.getByRole('button',{name:/^Unpublish /}).count(),0,'Unpublish stays off before migration');
     await page.evaluate(()=>{window.publicationEnabled=true;window.publicationAttempts=[];});
     await page.locator('#refreshReleases').click();
     const unpublish=page.getByRole('button',{name:'Unpublish Corrected 3',exact:true});
     const republish=page.getByRole('button',{name:'Republish Corrected 3',exact:true});
     await unpublish.waitFor();
     const clipLink=await page.getByRole('link',{name:'Play Corrected 3',exact:true}).getAttribute('href');
     for(const i of [6,8,9])assert.equal(await page.getByRole('button',{name:'Unpublish Drop '+i,exact:true}).count(),0);
     page.once('dialog',async dialog=>{
       assert.match(dialog.message(),/Direct file URLs and downloaded copies are not revoked/);
       await dialog.dismiss();
     });
     await unpublish.click();
     assert.equal(await page.evaluate(()=>window.publicationAttempts.length),0);
     await page.evaluate(()=>{window.publicationOffline=true;});
     page.once('dialog',dialog=>dialog.accept());
     await unpublish.click();
     await page.getByText('Couldn’t confirm the change. Refresh to see the current status.',{exact:true}).waitFor();
     assert.equal(await page.getByRole('link',{name:'Play Corrected 3',exact:true}).count(),1);
     await page.evaluate(()=>{window.publicationOffline=false;});
     page.once('dialog',dialog=>dialog.accept());
     await unpublish.click();
     await republish.waitFor();
     assert.equal(await page.getByRole('link',{name:'Play Corrected 3',exact:true}).count(),0);
     assert.equal(await page.getByRole('button',{name:'Share link for Corrected 3',exact:true}).count(),0);
     await page.locator('#refreshReleases').click();
     await republish.waitFor();
     page.once('dialog',dialog=>dialog.accept());
     await republish.click();
     await unpublish.waitFor();
     assert.equal(await page.getByRole('link',{name:'Play Corrected 3',exact:true}).getAttribute('href'),clipLink);
     console.log('RELEASE_PUBLICATION_PASS: capability gate, confirmation, cancel, error, persistent hidden state and original link after republish');
     await page.locator('#releaseNext').click();
     await page.getByRole('heading',{name:'Drop 19',exact:true}).waitFor();
     assert.equal(await page.locator('.release-card').count(),3);
     await page.locator('#releaseFilter').selectOption('radio');
     await page.getByRole('heading',{name:'Corrected 2',exact:true}).waitFor();
     assert.equal(await page.locator('.release-card').count(),5);
     await page.evaluate(()=>{window.releaseOffline='radio_stations';});
     await page.locator('#refreshReleases').click();
     await page.locator('[data-release-state=unknown]').first().waitFor();
     assert.equal(await page.locator('#releaseList a').count(),0);
     await page.evaluate(()=>{window.releaseOffline='uploads';});
     await page.locator('#refreshReleases').click();
     await page.getByText('Couldn’t load your releases. Try Refresh.',{exact:true}).waitFor();
     await page.getByRole('button',{name:'Create a release',exact:true}).click();
     assert.equal(await page.locator('#title').inputValue(),'Unsent working title');
     assert.equal(await page.locator('#releaseList').innerText(),'');
     await page.goto('http://localhost/?view=releases');
     await page.evaluate(async()=>{await (await import('/app.js')).mount();});
     await page.getByText(/^No releases yet/).waitFor();
     await page.getByRole('button',{name:'Create a release',exact:true}).click();
     console.log('MY_RELEASES_PASS: ownership, four exact play targets, unavailable records, copy fallback, paging, filter, retry, mobile layout and preserved editor');
     await page.addInitScript(()=>{
       const owner='isolated',catalog='11111111-2222-4333-8444-555555555555',upload='11111111-2222-4333-8444-555555555556';
       const mine={id:upload,user_id:owner,title:'Owner exact clip',route_key:'game-clips',visibility:'public',metadata:{publisher:'creator-media-v1'},published_record:{table:'game_clips',id:catalog,status:'published'}};
       window.releaseRows=[...Array.from({length:17},(_,i)=>({...mine,id:upload.slice(0,-2)+i.toString().padStart(2,'0'),title:'More recent',published_record:null})),mine];
       window.releaseCatalog={game_clips:[{id:catalog,user_id:owner,title:'Owner exact clip',caption:'Original caption',metadata:{upload_id:upload}}]};
       window.editEnabled=true;window.editAttempts=[];
     });
     await page.goto('http://localhost/?view=releases&manage_kind=gaming&manage_release=11111111-2222-4333-8444-555555555555');
     await page.evaluate(async()=>{await (await import('/app.js')).mount();});
     const quick=page.getByRole('form',{name:'Edit details for Owner exact clip'});
     await quick.waitFor();assert.equal(await quick.getByLabel('Title',{exact:true}).inputValue(),'Owner exact clip');
     assert.equal(await page.locator('#releaseList .release-card').count(),1);
     assert.deepEqual(await page.evaluate(()=>window.editAttempts),[]);
     await page.getByRole('button',{name:'Back to all releases',exact:true}).click();
     await page.getByRole('heading',{name:'More recent',exact:true}).first().waitFor();
     assert.equal(new URL(page.url()).searchParams.has('manage_release'),false);
     await page.goto('http://localhost/?view=releases&manage_kind=gaming&manage_release=99999999-2222-4333-8444-555555555555');
     await page.evaluate(async()=>{await (await import('/app.js')).mount();});
     await page.getByText('This release isn’t available to manage from this account.').waitFor();
     assert.equal(await page.locator('#releaseList form').count(),0);
     console.log('MANAGE_RELEASE_PASS: exact owned release outside first page, no save on open and unavailable guard.');

   }
   await page.evaluate(async n=>{const img=new Image();img.src='/images/districts/'+n+'.webp';await img.decode()},name==='creator-dimensions'?'vault':name);
   await page.screenshot({path:resolve(output,name+'.png')});
   if(name==='creator'){
     await page.locator('#creatorTabs [data-lane="brand"]').click();
     await page.locator('#creatorTitleInput').fill('My unsaved title');
     await page.evaluate(()=>dispatchEvent(new Event('online')));
     await page.waitForTimeout(400);
     assert.equal(await page.locator('#creatorTitleInput').inputValue(),'My unsaved title');
   }
   if(name==='creator-dimensions'){
     assert.equal(await page.locator('[data-request]').count(),4);
     assert.equal(await page.locator('[data-state=reset]').count(),3);
     assert.equal(await page.locator('[data-enter]').count(),0);
     assert.doesNotMatch(await page.locator('#app').innerText(),/vault unlocked/i);
     await page.locator('[data-request=movies]').click();
     await page.locator('#space-movies[data-state=pending]').waitFor();
     assert.equal(await page.locator('#space-movies button').count(),0);
     assert.equal(await page.evaluate(()=>window.attempts),1);
     await page.evaluate(()=>{window.failRequest=true;});
     await page.locator('[data-request=private_world]').click();
     assert.ok(await page.locator('[data-request=private_world]').isDisabled());
     assert.ok(await page.locator('[data-request=on_the_go]').isEnabled());
     await page.evaluate(()=>{window.offline=true;});
     await page.locator('#dimensionRefresh').click();
     await page.locator('#dimensionGrid:empty').waitFor({state:'attached'});
     await page.evaluate(()=>{window.offline=false;window.noPrice=true;window.access=[];});
     await page.locator('#dimensionRefresh').click();
     await page.locator('#space-movies').waitFor();
     assert.equal(await page.locator('#space-movies button').count(),0);
     assert.equal(await page.evaluate(()=>window.attempts),2);
     await page.evaluate(async()=>{
       window.__rbPageCleanup();history.replaceState(null,'','/?dimension=private_world&mode=enter');
       window.access=[{dimension_key:'private_world',id:'private',status:'active',expires_at:'2000-01-01'}];
       await (await import('/app.js')).mount();
     });
     assert.equal(await page.locator('.workspace-card').count(),0);
     assert.equal(await page.evaluate(()=>window.awards),0);
     await page.evaluate(()=>{window.access[0].expires_at=null;});
     await page.locator('#dimensionRefresh').click();
     await page.locator('.workspace-card').first().waitFor();
     assert.equal(await page.locator('.workspace-card').count(),4);
     assert.equal(await page.evaluate(()=>window.awards),1);
     await page.evaluate(()=>{window.access[0].status='revoked';});
     await page.locator('#dimensionRefresh').click();
     await page.locator('#space-private_world[data-state=revoked]').waitFor();
     assert.equal(await page.locator('.workspace-card').count(),0);
     const expected={
       on_the_go:['/on-the-go-dash.html?mode=provider','/on-the-go-dash.html?mode=customer#marketplace','/creator.html?lane=money','/edit-profile.html'],
       dash_businesses:['/rb-secret-door.html?room=businesses#organization-workspace','/store.html?view=sales','/upload.html?route=store-product','/notifications.html?filter=money'],
       private_world:['/meta.html','/messages.html','/live.html?studio=private','/avatar.html'],
       movies:['/watch.html','/live.html?studio=premiere','/upload.html?route=gallery','/notifications.html?filter=media'],
     };
     for(const [key,links] of Object.entries(expected)){
       await page.evaluate(async key=>{
         window.__rbPageCleanup();history.replaceState(null,'','/?dimension='+key+'&mode=enter');
         window.noPrice=false;
         window.access=[{dimension_key:key==='private_world'?'movies':'private_world',id:'other',status:'active'}];
         await (await import('/app.js')).mount();
       },key);
       assert.equal(await page.locator('.workspace-card').count(),0);
       await page.evaluate(key=>{window.access=[{dimension_key:key,id:key,status:'active'}];},key);
       await page.locator('#dimensionRefresh').click();
       await page.locator('.workspace-card').first().waitFor();
       assert.deepEqual(await page.locator('.workspace-card a').evaluateAll(items=>items.map(el=>el.getAttribute('href'))),links);
     }
     assert.equal(await page.evaluate(()=>window.attempts),2);
     await page.evaluate(()=>{window.access[0].payment_provider='stripe_test';});
     await page.locator('#dimensionRefresh').click();
     await page.locator('#space-movies[data-state=unverified]').waitFor();
     assert.equal(await page.locator('[data-checkout],.workspace-card').count(),0);
     console.log('CREATOR_TOOLS_PASS: 4 independent access checks, 16 destinations');
     console.log('CREATOR_ACCESS_PASS');
   }
   for(const width of [320,390,1024]){
     await page.setViewportSize({width,height:844});
     assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),name+' overflow '+width);
   }
   assert.deepEqual(errors,[]);await page.close();
   console.log('STUDIO_PANEL_PASS',name);
 }
}finally{await browser.close()}
