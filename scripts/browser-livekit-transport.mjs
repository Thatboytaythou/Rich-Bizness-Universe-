// Real two-browser WebRTC transport, isolated self-hosted LiveKit, synthetic video only.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {AccessToken, RoomServiceClient} from 'livekit-server-sdk';
import {processClassroomRevocations} from '../apps/api/_shared/classroom-revocations.js';
import {build} from 'esbuild';
const require=createRequire(resolve(process.env.RB_BROWSER_PREFIX??'.','package.json'));
const {chromium}=require('playwright');
const url='ws://127.0.0.1:7880';
const bundle=(await build({stdin:{contents:"import * as LK from 'livekit-client';window.LK=LK;",resolveDir:resolve('apps/web')},bundle:true,write:false,platform:'browser',format:'iife',logLevel:'silent'})).outputFiles[0].text;
const server=createServer((req,res)=>{if(req.url==='/sdk.js'){res.writeHead(200,{'Content-Type':'application/javascript'});res.end(bundle);}else{res.writeHead(200,{'Content-Type':'text/html'});res.end('<html><body><script src="/sdk.js"></script></body></html>');}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
let browser;
const rooms=new RoomServiceClient('http://127.0.0.1:7880','devkey','secret');
async function token(identity){const t=new AccessToken('devkey','secret',{identity,ttl:'3m'});t.addGrant({roomJoin:true,room:'rb-local-media-test',canPublish:true,canSubscribe:true,canPublishData:false});return t.toJwt();}
try{
 await rooms.createRoom({name:'rb-local-media-test',emptyTimeout:60,maxParticipants:2});
 browser=await chromium.launch({headless:true,args:['--autoplay-policy=no-user-gesture-required','--disable-features=WebRtcHideLocalIpsWithMdns']});
 const pages=await Promise.all([browser.newPage(),browser.newPage()]);
 for(let i=0;i<2;i++){
  const page=pages[i];await page.goto(origin);await page.waitForFunction(()=>!!window.LK);
  await page.evaluate(async({url,token})=>{const {Room,RoomEvent}=window.LK;window.room=new Room({adaptiveStream:false,dynacast:false});window.room.on(RoomEvent.TrackSubscribed,(track,_publication,participant)=>{if(track.kind==='video'){const v=track.attach();v.autoplay=true;v.muted=true;v.playsInline=true;v.dataset.peer=participant.identity;document.body.append(v);void v.play().catch(()=>{});}});await window.room.connect(url,token,{rtcConfig:{iceServers:[]}});},{url,token:await token('fixture-'+i)});
 }
 for(let i=0;i<2;i++)await pages[i].evaluate(async i=>{const canvas=document.createElement('canvas');canvas.width=160;canvas.height=120;const ctx=canvas.getContext('2d');const draw=()=>{ctx.fillStyle=i?'rgb(20,190,40)':'rgb(200,30,40)';ctx.fillRect(0,0,160,120);};draw();window.drawTimer=setInterval(draw,50);window.localTrack=canvas.captureStream(20).getVideoTracks()[0];await window.room.localParticipant.publishTrack(window.localTrack,{source:window.LK.Track.Source.Camera,simulcast:false});},i);
 for(let i=0;i<2;i++){
  await pages[i].waitForFunction(peer=>{const v=document.querySelector('video[data-peer="'+peer+'"]');return v&&v.videoWidth>0&&v.readyState>=2;},'fixture-'+(1-i),{timeout:30000});
  const pixel=await pages[i].evaluate(()=>{const v=document.querySelector('video[data-peer]'),c=document.createElement('canvas');c.width=c.height=1;const ctx=c.getContext('2d');ctx.drawImage(v,0,0,1,1);return Array.from(ctx.getImageData(0,0,1,1).data);});
  assert.ok(i===0?pixel[1]>pixel[0]+50:pixel[0]>pixel[1]+50,'Remote decoded color must match the other participant');
 }
 // Exercise the actual production-candidate cleanup function against the
 // disposable LiveKit server. The ordinary transport test above is unchanged.
 const classroom='rich-call-classroom-fixture';
 await rooms.createRoom({name:classroom,emptyTimeout:60,maxParticipants:2});
 const classroomTokens=await Promise.all([0,1].map(async i=>{const t=new AccessToken('devkey','secret',{identity:'classroom-'+i,ttl:'30s'});t.addGrant({roomJoin:true,room:classroom,canPublish:true,canSubscribe:true,canPublishData:false});return t.toJwt();}));
 for(const p of pages)await p.evaluate(async()=>{clearInterval(window.drawTimer);window.localTrack.stop();await window.room.disconnect();});
 for(let i=0;i<2;i++)await pages[i].evaluate(async({url,token})=>{window.room=new window.LK.Room();await window.room.connect(url,token,{rtcConfig:{iceServers:[]}});},{url,token:classroomTokens[i]});
 assert.equal((await rooms.listParticipants(classroom)).length,2);
 let acknowledged=false;
 const call_id='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
 const admin={rpc:async(name,args)=>{if(name==='rb_classroom_pending_revocations')return {data:[{call_id,room_name:classroom}]};assert.equal(name,'rb_classroom_ack_revocation');assert.deepEqual(args,{p_call:call_id,p_room:classroom});acknowledged=true;return {data:true};}};
 assert.deepEqual(await processClassroomRevocations(admin,rooms),{processed:1,failed:0});assert.equal(acknowledged,true);
 for(const p of pages)await p.waitForFunction(()=>window.room.state==='disconnected',undefined,{timeout:15000});
 assert.equal((await rooms.listRooms([classroom])).length,0);
 // auto_create=false is an explicit isolated server setting, not a production claim.
 const claims=JSON.parse(Buffer.from(classroomTokens[0].split('.')[1],'base64url').toString());
 assert.ok(claims.exp>Math.floor(Date.now()/1000),'Replay token must be unexpired at the attempt');
 const replay=await pages[0].evaluate(async({url,token})=>{
   const oldRoom=new window.LK.Room();
   let accepted=false;
   try{await oldRoom.connect(url,token,{rtcConfig:{iceServers:[]},maxRetries:0});accepted=true;}catch{}
   finally{await oldRoom.disconnect().catch(()=>{});}
   return accepted;
 },{url,token:classroomTokens[0]});
 assert.equal(replay,false,'Retired classroom must not be auto-created by an old token');
 assert.equal((await rooms.listRooms([classroom])).length,0);
 console.log('Real isolated classroom server deletion PASS: two participants forcibly disconnected, cleanup acknowledged, cached-token replay denied with auto_create=false.');
 console.log('Real isolated LiveKit transport PASS: two independent Chromium participants, bidirectional published/decoded video, explicit disconnect.');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
