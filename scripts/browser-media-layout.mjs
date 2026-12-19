// Actual gallery reconciliation helper and actual Watch CSS, no live backend.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const require=createRequire(resolve(process.env.RB_BROWSER_PREFIX??'.','package.json'));
const {chromium,webkit}=require('playwright'),ts=require('typescript');
const base='apps/web/src/';
const css=['styles/deep-sections.css','pages/gallery/gallery.css','styles/broadcast-cinema-podcast.css','features/watch/watch.css','styles/media-containment.css'];
const src=ts.transpileModule(readFileSync(base+'pages/gallery/gallery.media.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
const postEditor=ts.transpileModule(readFileSync(base+'core/media/edit-post.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText.replace(/import ['"][^'"]+\.css['"];?/g,'');
const commentControls=ts.transpileModule(readFileSync(base+'core/media/feed-comment-controls.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText.replace(/import ['"][^'"]+\.css['"];?/g,'');
const gallerySource=ts.transpileModule(readFileSync(base+'pages/gallery/gallery.page.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText.replace(/from ['"][^'"]*(browser-capabilities|auth-store|section-identity|supabase\/client)['"]/g,"from '/gallery-mock'").replace(/import ['"][^'"]+\.css['"];?/g,'').replace('../../core/media/edit-post','/post-editor').replace('../../core/media/feed-comment-controls','/comment-controls').replace(/from ['"]\.\/gallery.media['"]/,"from '/helper'");
const galleryMock=`const one='11111111-1111-4111-8111-111111111111',two='two';window.calls=[];window.handlers={};window.invalid=false;window.count=0;window.commentBody='Original visual comment';window.hold=false;window.release=null;export const getAuthSnapshot=()=>({user:location.search.includes('guest=')?null:{id:'owner'}});export const browserSessionId=()=> 'fixture';export const bindSectionIdentity=()=>({current:()=>true,dispose(){}});export const supabase={from(table){const filter={};return {select(){return this;},eq(k,v){filter[k]=v;return this;},or(v){filter.moderation=v;return this;},async maybeSingle(){
window.calls.push({name:'exact-gallery',args:{table,...filter}});
if(window.revoked||filter.id==='55555555-5555-4555-8555-555555555559')return {data:null};
return {data:{id:filter.id,user_id:'owner',title:'Archived Gallery visual',media_type:'image',media_url:'/portrait.svg',
section:filter.id.endsWith('7')?'feed':'gallery',visibility:filter.id.endsWith('8')?'private':'public',moderation_state:filter.id.endsWith('6')?'blocked':'clear'}};},update(patch){return {eq(){return this},is(){return this},select(){return this},async maybeSingle(){window.galleryBody=patch.body;return {data:{id:one,body:patch.body}};}}}}},async rpc(name,args){window.calls.push({name,args});const mine='44444444-4444-4444-8444-444444444444';if(name==='rb_feed_owned_comment_ids_v1')return {data:args.p_post_id===one&&args.p_ids.includes(mine)?[mine]:[]};if(name==='rb_feed_manage_comment_v1'){if(args.p_post_id!==one||args.p_comment_id!==mine)return {error:{code:'40001'}};if(args.p_action==='edit')window.commentBody=args.p_body;else window.commentDeleted=true;return {data:{id:mine,action:args.p_action,body:args.p_body,comment_count:args.p_action==='delete'?0:null}};}if(name==='rb_gallery_snapshot')return {data:window.invalid?{}:{rows:[{id:one,user_id:'owner',title:'First visual',body:window.galleryBody??'Original caption',media_url:'/portrait.svg',media_type:'image',like_count:window.count,comment_count:window.commentDeleted?0:1},{id:two,user_id:'owner',title:'Second visual',media_url:'/portrait.svg',media_type:'image'}],comments:args.p_active_id&&!(args.p_active_id===one&&window.commentDeleted)?[{id:args.p_active_id===one?mine:'comment-'+args.p_active_id,display_name:'Fixture',created_at:'2026-11-30T00:00:00Z',body:window.commentBody}]:[],metrics:{}},error:null};if(window.hold&&args.p_action==='comment')await new Promise(r=>window.release=r);return {data:{},error:null};},channel(){const c={on(k,f,cb){window.handlers[f.table]=cb;return c;},subscribe(){return c;}};return c;},async removeChannel(){}};`;
const galleryHtml='<html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/style0"><link rel="stylesheet" href="/style1"></head><body><div id="app" data-page-owner="rich-bizness-gallery-v3" data-page-epoch="1"></div><script type="module">import {mount} from "/gallery-source";mount();</script></body></html>';
const html='<html><head><meta name="viewport" content="width=device-width,initial-scale=1">'+css.map((_,i)=>'<link rel="stylesheet" href="/style'+i+'">').join('')+'</head><body><div id="app"><div class="gallery-universe"><div id="grid" class="deep-grid gallery-grid"></div><div id="viewer" class="gallery-lightbox-media"></div></div><main class="media-ultimate watch-universe"><section id="watchHero" class="media-ultimate__hero"><video id="watchPlayer" class="media-ultimate__hero-media" controls playsinline preload="none"></video><div class="media-ultimate__hero-copy"><h2>Cinema fixture</h2><button>WATCH NOW</button></div></section></main></div><script type="module">import * as api from "/helper";window.api=api;</script></body></html>';
const server=createServer((req,res)=>{const p=new URL(req.url,'http://127.0.0.1').pathname;if(p==='/'){res.writeHead(200,{'Content-Type':'text/html'});res.end(html);}else if(p==='/gallery.html'){res.writeHead(200,{'Content-Type':'text/html'});res.end(galleryHtml);}else if(p==='/gallery-source'||p==='/gallery-mock'){res.writeHead(200,{'Content-Type':'text/javascript'});res.end(p==='/gallery-source'?gallerySource:galleryMock);}else if(p==='/originals'){res.writeHead(200,{'Content-Type':'text/javascript'});res.end(ts.transpileModule(readFileSync(base+'pages/gallery/originals.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText);}else if(p==='/comment-controls'){res.writeHead(200,{'Content-Type':'text/javascript'});res.end(commentControls);}else if(p==='/post-editor'){res.writeHead(200,{'Content-Type':'text/javascript'});res.end(postEditor);}else if(p==='/helper'){res.writeHead(200,{'Content-Type':'text/javascript'});res.end(src);}else if(/^\/style[0-4]$/.test(p)){res.writeHead(200,{'Content-Type':'text/css'});res.end(readFileSync(base+css[Number(p.slice(-1))]));}else if(p==='/portrait.svg'){res.writeHead(200,{'Content-Type':'image/svg+xml'});res.end('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="300"><rect width="100" height="300" fill="green"/></svg>');}else{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
try{for(const [name,engine] of [['chromium',chromium],['webkit',webkit]].filter(([name])=>!process.env.RB_FEED_ENGINE||name===process.env.RB_FEED_ENGINE)){const browser=await engine.launch({headless:true});try{const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());await p.goto(origin);await p.waitForFunction(()=>!!window.api);const result=await p.evaluate(async()=>{
 const {setGalleryVisual,reconcileGalleryGrid}=window.api,grid=document.querySelector('#grid'),viewer=document.querySelector('#viewer'),markup=n=>'<article class="deep-card gallery-card" data-visual-id="one"><div class="deep-card-media" data-visual-key="image-1"><img src="/portrait.svg"></div><div class="deep-card-body">'+n+' likes</div></article>';
 reconcileGalleryGrid(grid,markup(0));const thumbnail=grid.querySelector('img');await thumbnail.decode();reconcileGalleryGrid(grid,markup(8));const stable=thumbnail===grid.querySelector('img')&&grid.textContent.includes('8 likes');
 setGalleryVisual(viewer,'video-a','<video controls preload="none"></video>');const video=viewer.querySelector('video'),before=viewer.getBoundingClientRect().height;const repeated=setGalleryVisual(viewer,'video-a','<video controls preload="none"></video>');const same=video===viewer.querySelector('video');video.dispatchEvent(new Event('error'));const after=viewer.getBoundingClientRect().height;const fallback=viewer.textContent.includes('VISUAL SOURCE UNAVAILABLE');setGalleryVisual(viewer,'video-a','<video controls preload="none"></video>');const retained=viewer.textContent.includes('VISUAL SOURCE UNAVAILABLE');
 const player=document.querySelector('#watchPlayer'),copy=document.querySelector('#watchHero > .media-ultimate__hero-copy'),bounds=player.getBoundingClientRect(),copyBounds=copy.getBoundingClientRect();const fit=getComputedStyle(player).objectFit;
 return{stable,same,repeated,before,after,fallback,retained,fit,playerHeight:bounds.height,copyOverlap:Math.max(0,bounds.bottom-copyBounds.top)};
 });assert.ok(result.stable&&result.same&&!result.repeated&&result.fallback&&result.retained);assert.ok(result.before>100&&Math.abs(result.after-result.before)<1);assert.equal(result.fit,'contain');assert.ok(result.playerHeight>100&&result.copyOverlap<1);assert.deepEqual(errors,[]);console.log('Actual Gallery and Watch media layout '+name+' PASS: '+JSON.stringify(result));await p.goto(origin+'/gallery.html');await p.waitForFunction(()=>!!window.handlers.feed_posts);await p.locator('[data-visual-id="11111111-1111-4111-8111-111111111111"] [data-open]').first().click();await p.locator('#viewerTitle').waitFor({state:'visible'});await p.waitForFunction(()=>document.querySelector('#comments [data-comment-id] p')?.textContent==='Original visual comment');await p.evaluate(()=>{window.savedComment=document.querySelector('#comments [data-comment-id]');window.savedAge=window.savedComment.querySelector('span').textContent;const now=Date.now.bind(Date);Date.now=()=>now()+172800000;window.commentBody='Edited visual comment';window.handlers.feed_comments();});await p.waitForFunction(()=>document.querySelector('#comments [data-comment-id] p')?.textContent==='Edited visual comment');assert.ok(await p.evaluate(()=>window.savedComment===document.querySelector('#comments [data-comment-id]')&&window.savedComment.querySelector('span').textContent!==window.savedAge));await p.evaluate(()=>{window.savedVisual=document.querySelector('#viewerMedia img');});
 await p.getByRole('button',{name:'Edit caption',exact:true}).click();
 const editor=p.getByRole('dialog',{name:'Edit post'});
 await editor.getByLabel('Post text or caption').fill('New Gallery caption');
 await editor.getByRole('button',{name:'Save changes'}).click();
 await p.getByText('New Gallery caption',{exact:true}).waitFor();
 assert.ok(await p.evaluate(()=>window.savedVisual===document.querySelector('#viewerMedia img')&&window.savedComment===document.querySelector('#comments [data-comment-id]')));
 console.log('Gallery edit caption PASS '+name+': same visual, comments and title retained.');
 await p.getByRole('button',{name:'Edit comment',exact:true}).click();
 const commentEditor=p.getByRole('dialog',{name:'Edit comment'});
 await commentEditor.getByLabel('Comment text').fill('New shared Gallery comment');
 await commentEditor.getByRole('button',{name:'Save comment'}).click();
 await p.locator('#comments').getByText('New shared Gallery comment',{exact:true}).waitFor();
 assert.ok(await p.evaluate(()=>window.savedComment===document.querySelector('#comments [data-comment-id]')));
 p.once('dialog',d=>d.accept());
 await p.getByRole('button',{name:'Delete comment',exact:true}).click();
 await p.locator('#comments [data-comment-id]').waitFor({state:'detached'});
 await p.locator('#viewerMeta').getByText('◌ 0',{exact:true}).waitFor();
 assert.ok(await p.evaluate(()=>window.savedVisual===document.querySelector('#viewerMedia img')));
 console.log('Gallery comment controls PASS '+name+': shared edit/delete and synchronized count without replacing visual.');

 await p.locator('#commentInput').fill('First submitted comment');await p.evaluate(()=>{window.hold=true;});await p.locator('#commentForm button').click();await p.waitForFunction(()=>!!window.release);await p.locator('#nextViewer').click();await p.waitForFunction(()=>document.querySelector('#viewerTitle')?.textContent==='Second visual');await p.locator('#commentInput').fill('Second unsent draft');await p.evaluate(()=>{window.hold=false;window.release();});await p.waitForFunction(()=>document.querySelector('#commentForm button')?.disabled===false);assert.equal(await p.locator('#commentInput').inputValue(),'Second unsent draft');await p.locator('#closeViewer').click();await p.evaluate(()=>{window.invalid=true;window.handlers.feed_posts();});await p.waitForFunction(()=>document.querySelector('#status')?.textContent.includes('previous visuals retained'));assert.equal(await p.locator('[data-visual-id]').count(),2);await p.evaluate(()=>{window.invalid=false;window.count=9;window.handlers.feed_posts();});await p.waitForFunction(()=>document.querySelector('[data-visual-id="11111111-1111-4111-8111-111111111111"] .deep-card-meta')?.textContent.includes('9'));assert.deepEqual(errors,[]);console.log('Actual Gallery controller '+name+' PASS: cross-visual draft isolation, malformed snapshot recovery and realtime refresh');
 const old='55555555-5555-4555-8555-555555555555';
 for(const guest of [false,true]){
   await p.goto(origin+'/gallery.html?id='+old+(guest?'&guest=yes':''));
   await p.locator('#viewerTitle').getByText('Archived Gallery visual',{exact:true}).waitFor();
   const calls=await p.evaluate(()=>window.calls);
   assert.deepEqual(calls.find(c=>c.name==='exact-gallery').args,
     {table:'feed_posts',id:old,section:'gallery',visibility:'public',moderation:'moderation_state.is.null,moderation_state.in.(clear,approved)'});
   if(guest){
     assert.equal(calls.length,1);
     assert.equal(await p.locator('#viewerLike,#viewerSave,#commentForm,#grid').count(),0);
   }else{
     await p.waitForFunction(()=>!!window.handlers.feed_posts);
     await p.evaluate(()=>{window.revoked=true;window.handlers.feed_posts();});
     await p.locator('#sharedVisualStatus').getByText(/isn’t available/).waitFor();
     assert.equal(await p.locator('#viewerMedia img,#viewerMedia video').count(),0);
   }
 }
 for(const digit of ['6','7','8','9']){
   await p.goto(origin+'/gallery.html?guest=yes&id='+old.slice(0,-1)+digit);
   await p.getByText('This shared visual isn’t available to view.',{exact:true}).waitFor();
   assert.equal(await p.locator('#viewerMedia img,#viewerMedia video').count(),0);
   assert.equal(await p.evaluate(()=>window.calls.length),1);
 }
 await p.goto(origin+'/gallery.html?guest=yes');
 await p.getByText('TAP IN FOR COMMUNITY',{exact:true}).waitFor();
 assert.equal(await p.evaluate(()=>window.calls.length),0);
 assert.deepEqual(errors,[]);
 console.log('GALLERY_EXACT_LINK_PASS '+name+': old public member/guest link, exact filters, revoke, blocked, private and missing, no guest public catalog request');
}finally{await browser.close();}}}finally{await new Promise(r=>server.close(r));}
