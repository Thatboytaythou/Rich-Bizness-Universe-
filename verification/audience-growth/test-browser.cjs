const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const ts=require(process.env.RB_TS_PATH||'typescript');
const {chromium}=require(process.env.RB_PLAYWRIGHT_PATH||'playwright');
const home='apps/web/src/pages/creator/';
const x=(f)=>ts.transpileModule(fs.readFileSync(home+f,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
const src=x('creator.page.ts').replace(/from ['"](?!\.\/audience-growth)[^'"]+['"]/g,"from '/mock.js'").replace(/import ['"][^'"]+\.css['"];?/g,'');
const mock=`
export const dimensions={},dimensionKeys=[],entryPath=()=>'/';
export const getAuthSnapshot=()=>({user:{id:'2234'}});export const mountEliteCapabilities=()=>()=>{};
export const creatorBasics='',moneyBoundary='',xpMoneyBoundary='';
window.dbWrites=[];
let pref=null, brand={};
export const supabase={async removeChannel(){},auth:{},channel(){return{on(){return this;},subscribe(){return this;}};},
 from(table){
  if(table==='creator_page_settings')return {select(){return this;},eq(){return this;},abortSignal(){return this;},maybeSingle(){return {data:brand,error:null};},upsert(row){window.dbWrites.push(row);brand=row;return {data:row,error:null};}};
  const data=table==='profiles'?{id:'2234',avatar_url:'/private-avatar.jpg',banner_url:'/my-banner.webp'}:null;
  const r={data,count:0,error:null};return {select(){return this;},eq(){return this;},order(){return this;},limit(){return this;},abortSignal(){return this;},maybeSingle(){return r;},then(resolve){return Promise.resolve(r).then(resolve);}};
 },rpc(name,args){return {async abortSignal(){
  if(name==='rb_save_audience_preferences'){pref={focus:args.p_focus,niche:args.p_niche,cadence:args.p_cadence,area:args.p_area};return {data:true,error:null};}
  if(name==='rb_release_playback_snapshot')return {data:[{release:{title:'Night Shift <fixture>',table:'music_tracks'},opens:12,plays:7,sources:[{source:'following',opens:8,plays:4},{source:'share',opens:4,plays:3}]}],error:null};
  if(name==='rb_audience_growth_snapshot')return {data:{preferences:pref,timeline:[{day:'2026-12-18',profile_opens:3,play_links:2}],sources:[{source:'discover',profile_opens:3,play_links:2}],areas:[{area:'charlotte',audience:10},{area:'london',audience:1}],new_active_follows:1,repeat_viewers:1},error:null};
  return {data:null,error:null};
 }}}};
`;
const html='<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/style.css"><div id="app" data-page-owner="rich-bizness-creator-v4" data-page-epoch="1"></div><script type="module">import {mount} from "/creator.js"; mount();</script>';
const server=http.createServer((req,res)=>{
 const p=new URL(req.url,'http://localhost').pathname;
 const m={'/creator.js':src,'/mock.js':mock,'/audience-growth':x('audience-growth.ts')};
 if(p in m)return res.writeHead(200,{'Content-Type':'text/javascript'}).end(m[p]);
 if(p==='/style.css')return res.writeHead(200,{'Content-Type':'text/css'}).end(fs.readFileSync(home+'creator.css'));
 if(p==='/creator.html')return res.writeHead(200,{'Content-Type':'text/html'}).end(html);
 if(p.endsWith('.svg')||p.endsWith('.webp')||p.endsWith('.jpg'))return res.writeHead(200,{'Content-Type':'image/svg+xml'}).end('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"/>');
 res.writeHead(404).end();
});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
try{
 browser=await chromium.launch({headless:true,...(process.env.RB_CHROME_PATH?{executablePath:process.env.RB_CHROME_PATH}:{}),args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];page.setDefaultTimeout(5000);page.on('pageerror',e=>{errors.push(String(e));console.error(String(e));});page.on('console',m=>{if(m.type()==='error')console.error(m.text());});
 const origin='http://127.0.0.1:'+server.address().port;await page.goto(origin+'/creator.html');
 const money=page.locator('.creator-card').filter({hasText:'Money Position'}),brand=page.locator('.creator-card').filter({hasText:'Brand Command'});
 await money.waitFor();assert.match(await money.locator('img').getAttribute('src'),/creator-money\.svg$/);
 assert.match(await brand.locator('img').getAttribute('src'),/my-banner\.webp$/);
 await page.getByRole('button',{name:'Brand',exact:true}).click();
 await page.locator('#wallpaperPreset').selectOption('/images/districts/vault.webp');
 assert.match(await page.locator('#creatorHero').evaluate(e=>e.style.getPropertyValue('--creator-hero')),/vault\.webp/);
 await page.locator('#pageTheme').selectOption('neon');
 assert.equal(await page.locator('#creatorHero').getAttribute('data-studio-theme'),'neon');
 assert.deepEqual(await page.evaluate(()=>window.dbWrites),[]);
 page.on('dialog',d=>d.accept());
 await page.getByRole('button',{name:'Audience',exact:true}).click();
 await page.getByRole('heading',{name:'Reach over time'}).waitFor({state:'attached'});
 assert.match(await page.locator('.creator-audience-list').first().textContent(),/Discover Creators/);
 await page.getByRole('heading',{name:'Release playback'}).waitFor();
 await page.getByText('Night Shift <fixture>',{exact:true}).click();
 assert.match(await page.locator('[aria-labelledby=creator-playback-title]').textContent(),/12 link openers · 7 10-second/);
 assert.match(await page.locator('[aria-labelledby=creator-playback-title]').textContent(),/Following/);
 assert.match(await page.locator('[aria-labelledby=creator-playback-title]').textContent(),/Shared link/);
 assert.match(await page.locator('.creator-audience-list').last().textContent(),/Charlotte metro/);
 assert.doesNotMatch(await page.locator('.creator-audience-list').last().textContent(),/London/);
 await page.locator('[name=focus]').selectOption('repeat');await page.locator('[name=niche]').selectOption('podcast');
 await page.locator('[name=cadence]').evaluate(e=>{ e.value='2'; e.dispatchEvent(new Event('input',{bubbles:true})); });await page.locator('[name=area]').selectOption('charlotte');
 await page.getByRole('button',{name:'Save growth rules',exact:true}).click();
 await page.getByText('Growth rules saved.').waitFor({state:'attached'});await page.getByText(/2 releases per week/).waitFor({state:'attached'});
 assert.equal(await page.locator('[name=area]').inputValue(),'charlotte');assert.deepEqual(errors,[]);
 console.log('Creator Studio browser PASS: neutral Money art, own Brand art, wallpaper/theme preview without write, audience chart, threshold and growth settings save.');
}finally{await browser?.close();server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
