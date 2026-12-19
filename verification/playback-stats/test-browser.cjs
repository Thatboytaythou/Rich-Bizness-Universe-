const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {createServer}=require('node:http');
const ts=require(process.env.RB_TS_PATH||'typescript');
const {chromium}=require(process.env.RB_PLAYWRIGHT_PATH||'playwright');
const moduleJs=ts.transpileModule(readFileSync('apps/web/src/core/media/playback-stats.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
const length=8000*30,data=Buffer.alloc(44+length,128);
data.write('RIFF');data.writeUInt32LE(36+length,4);data.write('WAVEfmt ',8);data.writeUInt32LE(16,16);
data.writeUInt16LE(1,20);data.writeUInt16LE(1,22);data.writeUInt32LE(8000,24);data.writeUInt32LE(8000,28);
data.writeUInt16LE(1,32);data.writeUInt16LE(8,34);data.write('data',36);data.writeUInt32LE(length,40);
const first='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
const server=createServer((req,res)=>{
 const {pathname}=new URL(req.url,'http://127.0.0.1');
 if(pathname==='/wav'){
  const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'');
  if(!range)return res.writeHead(200,{'content-type':'audio/wav','content-length':data.length,'accept-ranges':'bytes'}).end(data);
  const start=Number(range[1]),end=Math.min(data.length-1,range[2]?Number(range[2]):data.length-1);
  if(start>end)return res.writeHead(416,{'content-range':'bytes */'+data.length}).end();
  return res.writeHead(206,{'content-type':'audio/wav','accept-ranges':'bytes','content-range':`bytes ${start}-${end}/${data.length}`,'content-length':end-start+1}).end(data.subarray(start,end+1));
 }
 if(pathname==='/module.js')return res.writeHead(200,{'content-type':'text/javascript'}).end(moduleJs);
 res.writeHead(200,{'content-type':'text/html'}).end(`<audio controls src="/wav"></audio><button>Play</button><script type="module">
 import {createPlaybackStats} from '/module.js';
 const player=document.querySelector('audio'); window.events=[];
 window.stats=createPlaybackStats(async e=>{events.push(e);return {error:null};},()=>true);
 stats.bind(player,'music_tracks','${first}');
 document.querySelector('button').onclick=()=>player.play();
 </script>`);
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 let browser;
 try{
  browser=await chromium.launch({headless:true,...(process.env.RB_CHROME_PATH?{executablePath:process.env.RB_CHROME_PATH}:{}),args:['--no-sandbox']});
  const page=await browser.newPage({viewport:{width:390,height:844}});
  await page.goto('http://127.0.0.1:'+server.address().port+'/?track='+first+'&rb_from=following');
  await page.waitForFunction(()=>window.events?.length===1&&document.querySelector('audio').readyState>=2);
  assert.deepEqual(await page.evaluate(()=>events),[{p_catalog:'music_tracks',p_release_id:first,p_kind:'link-open',p_source:'following'}]);
  await page.evaluate(()=>{document.querySelector('audio').currentTime=12;});
  await page.waitForFunction(()=>{const a=document.querySelector('audio');return !a.seeking&&Math.abs(a.currentTime-12)<.2;});
  assert.equal(await page.evaluate(()=>events.length),1);
  await page.getByRole('button',{name:'Play',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('audio').currentTime>14,null,{timeout:6000});
  assert.equal(await page.evaluate(()=>events.length),1);
  await page.waitForFunction(()=>window.events.some(x=>x.p_kind==='qualified-play'),{},{timeout:18000});
  assert.deepEqual((await page.evaluate(()=>events)).at(-1),{p_catalog:'music_tracks',p_release_id:first,p_kind:'qualified-play',p_source:'following'});
  await page.evaluate(next=>window.stats.bind(document.querySelector('audio'),'music_tracks',next),other);
  assert.equal(await page.evaluate(()=>events.length),2);
  await page.evaluate(()=>{window.stats.dispose();document.querySelector('audio').pause();});
  console.log('Playback browser PASS: tagged open, seek excluded, 10 seconds of real media, no inherited tag on queue changes.');
 }finally{await browser?.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
