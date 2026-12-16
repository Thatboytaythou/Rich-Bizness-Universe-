import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import proxy from '../release-preview-proxy.js';
import { loadPlaybackTemplate, lookupPublicRelease, releasePreviewHandler, renderReleasePreview } from '../api/release-preview.js';
import { RELEASE_PREVIEWS, RELEASE_ORIGIN, releasePlaybackUrl } from '../packages/config/src/release-preview.js';

const id='11111111-2222-4333-8444-555555555555';
const project='https://fixture.supabase.co';
const pub='sb_publishable_offline_fixture';
const config=JSON.parse(await readFile(new URL('../vercel.json',import.meta.url),'utf8'));
assert.equal(config.proxy.entrypoint,'release-preview-proxy.js');
assert.equal(config.functions['api/release-preview.js'].includeFiles,'apps/web/dist/{music,podcast,radio,watch}.html');
const connection={url:project,pub};
const select=(req,method='GET')=>proxy(new Request(new URL(req,RELEASE_ORIGIN),{method})).headers;
const getFixture=async (spec,built)=>readFile(new URL('../apps/web/'+(built?'dist/':'')+spec.page+'.html',import.meta.url),'utf8');
const built=process.env.RB_PREVIEW_BUILT==='1';

for(const [kind,spec] of Object.entries(RELEASE_PREVIEWS)){
 const release=releasePlaybackUrl(kind,id);
 assert.ok(config.proxy.matcher.includes('/'+spec.page+'.html'));
 assert.ok(config.proxy.matcher.includes('/'+spec.page));
 for(const pathname of [release.pathname,release.pathname.replace(/\.html$/,'')]){
  const next=new URL(select(pathname+release.search).get('x-middleware-rewrite'));
  assert.equal(next.pathname,'/api/release-preview');
  assert.deepEqual(Object.fromEntries(next.searchParams.entries()),{kind,id});
 }
 const cover=project+'/storage/v1/object/public/'+spec.coverBuckets[0]+'/release.jpg';
 const row={id,[spec.title]:'New <name> & artist',[spec.description]:'Ready for "the show".',[spec.art[0]]:cover,
   visibility:'public',is_published:true,is_public:true,is_live:false,recorded:true};
 const lookup=async(k,a)=>lookupPublicRelease(k,a,{
  connection,fetch:async (u,opts)=>{
   assert.equal(u.origin,project);assert.equal(u.pathname,'/rest/v1/'+spec.table);
   assert.equal(u.searchParams.get('id'),'eq.'+id);
   assert.equal(u.searchParams.get('limit'),'1');
   assert.deepEqual(opts.headers,{apikey:pub});
   assert.doesNotMatch(u.searchParams.get('select'),/\b(?:user_id|audio_url|clip_url)\b/);
   if(kind==='music'||kind==='podcast')assert.equal(u.searchParams.get('visibility'),'eq.public');
   if(kind==='radio')assert.equal(u.searchParams.get('metadata->>recorded_show'),'eq.true');
   return new Response(JSON.stringify([row]),{status:200});
  }
 });
 const req={method:'GET',query:{kind,id},headers:{cookie:'dummy-cookie',authorization:'dummy-session'}};
 const result={headers:{},setHeader(k,v){this.headers[k]=v;},end(value){this.body=value;}};
 await releasePreviewHandler({loadTemplate:s=>getFixture(s,built),lookup,connection})(req,result);
 assert.equal(result.statusCode,200);
 assert.match(result.headers['Cache-Control'],/no-store/);
 assert.match(result.body,/property="og:title" content="New &lt;name&gt; &amp; artist"/);
 assert.match(result.body,/Ready for &quot;the show&quot;\./);
 assert.ok(result.body.includes('content="'+cover+'"'));
 assert.ok(result.body.includes('content="'+release.href.replaceAll('&','&amp;')+'"'));
 const template=await getFixture(spec,built);
 assert.equal(result.body.split('</head>')[1],template.split('</head>')[1],'Player body must be identical');
 assert.deepEqual(result.body.match(/<script\b[^>]+>/g),template.match(/<script\b[^>]+>/g),'Player scripts must be identical');
 if(built){
  const {width,height,format}=await sharp(new URL('../apps/web/dist/images/release-preview/'+kind+'.jpg',import.meta.url).pathname).metadata();
  assert.deepEqual({width,height,format},{width:1200,height:630,format:'jpeg'});
 }
 const fallback=renderReleasePreview(template,kind,id,{...row,[spec.art[0]]:'https://untrusted.invalid/image.jpg'},project);
 assert.ok(!fallback.includes('untrusted.invalid'));
 assert.ok(fallback.includes('/images/release-preview/'+kind+'.jpg'));
 for(const inaccessible of [{...row,id:id.replace('1111','9999')},null,
   ...(kind==='music'||kind==='podcast'?[{...row,visibility:'private'},{...row,is_published:false}]:[]),
   ...(kind==='radio'?[{...row,is_live:true},{...row,recorded:false},{...row,is_public:false}]:[])]){
  const html=renderReleasePreview(template,kind,id,inaccessible,project);
  assert.ok(!html.includes('New &lt;name&gt;') && !html.includes(cover));
 }
}
for(const url of ['/','/watch','/watch?type=live_recording&id='+id,
 '/watch?lane=gaming&type=game_clip&id=bad','/radio?station='+id+'&id='+id,
 '/music?track='+id+'&track='+id,'/music?track='+id+'&__rb_no_preview=1','/store?id='+id,
 '/music?track=not-a-release']){
 assert.equal(select(url).get('x-middleware-next'),'1',url);
}
assert.equal(select('/music?track='+id,'POST').get('x-middleware-next'),'1');
assert.equal(await lookupPublicRelease('music',id,{connection:{url:project,pub:'sb_secret_not_for_previews'},fetch:()=>assert.fail('Privileged lookup')}),null);
assert.equal(await lookupPublicRelease('music',id,{connection,fetch:async()=>new Response(null,{status:401})}),null);
const bundledFallback=await loadPlaybackTemplate(RELEASE_PREVIEWS.music,{
 environment:'production',read:async()=>{throw new Error('absent');},
 request:async (u,opts)=>{
   assert.equal(u.href,RELEASE_ORIGIN+'/music');
   assert.deepEqual(opts.headers,{accept:'text/html'});
   return new Response(await getFixture(RELEASE_PREVIEWS.music,built),{headers:{'content-type':'text/html'}});
 }
});
assert.ok(bundledFallback.includes('data-page="music"'));
const result={headers:{},setHeader(k,v){this.headers[k]=v;},end(value){this.body=value;}};
const unavailable=releasePreviewHandler({loadTemplate:async()=>{throw new Error('missing packaged HTML');},lookup:()=>assert.fail()});
await unavailable({method:'GET',query:{kind:'music',id}},result);
assert.equal(result.statusCode,302);
const fallback=new URL(result.headers.Location);
assert.equal(fallback.searchParams.get('track'),id);
assert.equal(select(fallback.pathname+fallback.search).get('x-middleware-next'),'1');
const head=releasePreviewHandler({loadTemplate:s=>getFixture(s,built),lookup:async()=>null});
await head({method:'HEAD',query:{kind:'music',id}},result);
assert.equal(result.statusCode,200);
assert.equal(result.body,undefined);
console.log('RELEASE_PREVIEWS_PASS: four original playback routes, plain-text cards, cover privacy, safe fallback, identical player shells'+(built?', and generated 1200×630 JPEGs':''));
