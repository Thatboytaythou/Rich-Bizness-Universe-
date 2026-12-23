import assert from 'node:assert/strict';
import {AccessToken,TokenVerifier} from 'livekit-server-sdk';
import {pixelGrant} from '../api/games/samurai-pixel-token.js';
import {encodePixel,receivePixel} from '../apps/web/src/pages/games/samurai-pixel-net.ts';
const id='00000000-0000-4000-8000-00000000009a';
const epoch=Date.parse('2026-12-20T00:00:00Z');
const rpc={id,code:'123456ABCDEF',seat:'host',expires_at:'2026-12-20T00:30:00Z',room:'untrusted'};
const grant=pixelGrant(rpc,epoch);
assert.equal(grant.room,'samurai-pixel-'+id);
assert.equal(grant.ttl,120);
assert.equal(grant.grant.canPublish,false);
assert.equal(grant.grant.canPublishData,true);
assert.equal(grant.grant.roomAdmin,false);
assert.equal(grant.grant.canUpdateOwnMetadata,false);
const fixtureKey='pixel-fixture',fixtureSecret='local-test-only-not-a-real-livekit-secret';
const token=new AccessToken(fixtureKey,fixtureSecret,{identity:grant.seat,ttl:grant.ttl});
token.addGrant(grant.grant);
const checked=await new TokenVerifier(fixtureKey,fixtureSecret).verify(await token.toJwt());
assert.equal(checked.sub,'host');
assert.equal(checked.video?.room,'samurai-pixel-'+id);
assert.equal(checked.video?.canPublishData,true);
assert.equal(checked.video?.canPublish,false);
assert.equal(checked.video?.canSubscribe,false);

assert.equal(pixelGrant({...rpc,seat:'spectator'},epoch),null);
assert.equal(pixelGrant({...rpc,expires_at:'2026-12-20T00:00:00Z'},epoch),null);
const input={type:'input',fighter:'style:flash',build:{school:'fire',skills:1023,slot:9},axis:-.5,crouch:true,actions:[{action:'guard',axis:0,crouch:true},{action:'low-kick',axis:-1,crouch:false}]};
const wire=encodePixel(id,7,input);
assert.equal(receivePixel(wire,'guest','host',id,6).axis,-.5);
assert.equal(receivePixel(wire,'guest','host',id,6).actions[1].axis,-1,'Directional input retained separately from live axis');
const legacy=new TextEncoder().encode(JSON.stringify({v:10,match:id,seq:7,...input}));
assert.equal(receivePixel(legacy,'guest','host',id,6),null,'Older incompatible protocol cannot enter advanced combat');
assert.equal(receivePixel(wire,'guest','host',id,7),null,'duplicate ignored');
assert.equal(receivePixel(wire,'host','host',id,6),null,'self or wrong sender ignored');
assert.equal(receivePixel(wire,'guest','host','different',6),null,'wrong match ignored');
assert.equal(receivePixel(wire,'guest','guest',id,6),null,'guest only accepts host frames');
for(const invalid of [{...input,build:{school:'fire',skills:1,slot:9}},{...input,build:{school:'fire',skills:1023,slot:10}},{...input,build:{school:'none',skills:0,slot:0}},{...input,build:{school:'arbitrary',skills:0}},{...input,build:{school:'earth',skills:512}},{...input,build:{school:'none',skills:1}},{...input,fighter:'untrusted'},{...input,axis:2},{...input,actions:['unknown']},{...input,actions:[{action:'quick',axis:2,crouch:false}]},{...input,actions:[{action:'quick',axis:0,crouch:'false'}]},{...input,actions:[input.actions[0],input.actions[0]]},{...input,crouch:'true'}])
 assert.equal(receivePixel(encodePixel(id,7,invalid),'guest','host',id,6),null);
const actor={x:120,y:0,face:1,pose:'idle',fighter:'original',hint:'none',combo:0,rush:0,school:'earth',skills:1023,slot:9,fp:-1,fc:0,sc:Array(11).fill(0),cd:[0,0,0,0,0],wind:'',progress:0,reverse:false,contact:null};
const frame={actors:[actor,{...actor,x:264,face:-1}],p1:100,p2:93,a1:14,a2:0,remaining:83,phase:'live',fx:[]};
assert.equal(receivePixel(encodePixel(id,8,{type:'frame',frame}),'host','guest',id,7).frame.p2,93);
const sweep={...frame,actors:[{...actor,pose:'phantom-sweep'},{...actor,pose:'knockdown'}]};
assert.equal(receivePixel(encodePixel(id,8,{type:'frame',frame:sweep}),'host','guest',id,7).frame.actors[1].pose,'knockdown');
assert.equal(receivePixel(encodePixel(id,8,{type:'frame',frame:{...frame,p2:101}}),'host','guest',id,7),null);
assert.equal(receivePixel(encodePixel(id,8,{type:'frame',frame:{...frame,actors:[{...actor,hint:'fake'},actor]}}),'host','guest',id,7),null);
assert.equal(receivePixel(encodePixel(id,8,{type:'frame',frame:{...frame,actors:[{...actor,progress:3},actor]}}),'host','guest',id,7),null);
assert.equal(receivePixel(new Uint8Array(1201),'host','guest',id,7),null);
assert.equal(receivePixel(encodePixel(id,8,{type:'frame',frame:{...frame,fx:[{stamp:1,kind:'fire',x:10,y:12,face:1,impact:true,ultimate:true}]}}),'host','guest',id,7).frame.fx[0].kind,'fire');
assert.equal(receivePixel(encodePixel(id,8,{type:'frame',frame:{...frame,fx:[{stamp:1,kind:'none',x:10,y:12,face:1,impact:true,ultimate:true}]}}),'host','guest',id,7),null);
console.log('SAMURAI_PIXEL_NET_PASS: scoped data grant, seat direction, match IDs, sequence, packet size and payload bounds.');
const direct={...input,actions:[{action:'skill-7',axis:0,crouch:false},{action:'skill-next',axis:0,crouch:false}]};
assert.equal(receivePixel(encodePixel(id,9,direct),'guest','host',id,8).actions[0].action,'skill-7');
assert.equal(receivePixel(encodePixel(id,9,{...direct,actions:[{action:'skill-10',axis:0,crouch:false}]}),'guest','host',id,8),null);
const detailed={...actor,x:383.9,y:175.9,pose:'sky-chase-strike',fighter:'element:necromancer',hint:'escape',school:'necromancer',slot:9,fp:7,fc:65,cd:[120,50,65,120,60],sc:Array(11).fill(46),wind:'sky-chase-strike',progress:.99,contact:{stamp:149999,kind:'guard-low',power:.99}};
const busyFrame={...frame,actors:[detailed,detailed],fx:Array.from({length:3},(_,i)=>({stamp:99998+i,kind:'necromancer',x:384,y:176,face:-1,impact:true,ultimate:true}))};
const busyWire=encodePixel(id,9999999,{type:'frame',frame:busyFrame});assert.ok(busyWire.length<=1200,'Maximum realistic full cooldown frame fits data channel: '+busyWire.length);
assert.ok(receivePixel(busyWire,'host','guest',id,8),'Bounded cooldown frame accepted');
assert.equal(receivePixel(encodePixel(id,9,{type:'frame',frame:{...frame,actors:[{...actor,sc:[99]},actor]}}),'host','guest',id,8),null);
console.log('SKILL_NET_PASS authorized action list and 11 bounded cooldown fields; full frame bytes',busyWire.length);
const fusionInput={...input,actions:[{action:'fusion-water',axis:0,crouch:false}]};
assert.equal(receivePixel(encodePixel(id,9,fusionInput),'guest','host',id,8).actions[0].action,'fusion-water');
assert.equal(receivePixel(encodePixel(id,9,{...fusionInput,actions:[{action:'fusion-infinite',axis:0,crouch:false}]}),'guest','host',id,8),null);
assert.equal(receivePixel(encodePixel(id,9,{type:'frame',frame:{...frame,actors:[{...actor,fc:71},actor]}}),'host','guest',id,8),null);
assert.equal(receivePixel(encodePixel(id,9,{type:'frame',frame:{...frame,actors:[{...actor,fp:0},actor]}}),'host','guest',id,8),null);
console.log('FUSION_NET_PASS bounded action names and shared fusion cooldown');

for(const pose of ['fusion-cast','fusion-sky','fusion-ground'])assert.ok(receivePixel(encodePixel(id,9,{type:'frame',frame:{...frame,actors:[{...actor,pose},actor]}}),'host','guest',id,8),'Synchronized new combat pose '+pose);
console.log('SAMURAI_FUSION_POSE_PACKET_PASS all three new animated poses');

for(const pose of ['dragon-upper','cyclone-heel','fade-palm'])assert.ok(receivePixel(encodePixel(id,9,{type:'frame',frame:{...frame,actors:[{...actor,pose,wind:pose},actor]}}),'host','guest',id,8),'Directional pose protected '+pose);

assert.ok(receivePixel(encodePixel(id,9,{type:'frame',frame:{...frame,actors:[{...actor,combo:12},actor]}}),'host','guest',id,8));
assert.equal(receivePixel(encodePixel(id,9,{type:'frame',frame:{...frame,actors:[{...actor,combo:100},actor]}}),'host','guest',id,8),null);
const {forgeWireId,forgeWireProfile,isForgeWireId,FORGE_VARIATIONS}=await import('../apps/web/src/pages/games/samurai-forge-wire.ts');
const {starter,appearances,styles,palettes,forms,skinTones,stylePresets,elementalPresets}=await import('../apps/web/src/pages/games/samurai-pixel-roster.ts');
const ids=new Set();
for(const appearance of appearances)for(const style of Object.keys(styles))for(const palette of Object.keys(palettes))for(const form of forms)for(const skinTone of ['',...Object.keys(skinTones)]){
 const local={id:'private-device-profile',name:'My secret local name',appearance,style,palette,form,...(skinTone?{skinTone}:{})};
 const wire=forgeWireId(local);assert.ok(isForgeWireId(wire));assert.ok(!ids.has(wire),'Collision-free appearance encoding');ids.add(wire);
 const result=forgeWireProfile(wire);for(const key of ['appearance','style','palette','form','skinTone'])assert.equal(result[key],local[key]);
 assert.equal(result.id,wire);assert.notEqual(result.name,local.name);
}
assert.equal(ids.size,FORGE_VARIATIONS);
for(const preset of [starter,...stylePresets,...elementalPresets])assert.equal(forgeWireProfile(forgeWireId(preset)).appearance,preset.id);
for(const bad of ['forge:', 'forge:00','forge:001','forge:ZZ','forge:zzzz','forge:-1','forge:'+FORGE_VARIATIONS.toString(36),'forge:custom-name','local-private-id',{id:'forge:1',speed:10000}]){
 assert.equal(isForgeWireId(bad),false);assert.equal(receivePixel(encodePixel(id,7,{...input,fighter:bad}),'guest','host',id,6),null);
}
const custom=[...ids].at(-1);
assert.equal(receivePixel(encodePixel(id,7,{...input,fighter:custom}),'guest','host',id,6).fighter,custom);
const customFrame={...busyFrame,actors:busyFrame.actors.map((a,i)=>({...a,fighter:custom,pose:i?'twin-palm':'comet-heel',hint:i?'palm':'heel'}))};
const forgePacket=encodePixel(id,9999999,{type:'frame',frame:customFrame});
assert.ok(forgePacket.length<=1200);assert.ok(receivePixel(forgePacket,'host','guest',id,8));
console.log('SAMURAI_FORGE_WIRE_PASS',ids.size,'unique exact appearances, no local identity leakage, both seats and packet size',forgePacket.length);
for(const [pose,hint] of [['rift-elbow','elbow'],['air-volley','end-air'],['air-volley','end-crash']]){
 const f={...frame,actors:[{...actor,pose,wind:pose,hint},actor]};
 assert.equal(receivePixel(encodePixel(id,9,{type:'frame',frame:f}),'host','guest',id,8).frame.actors[0].hint,hint);
}
assert.equal(receivePixel(new TextEncoder().encode(JSON.stringify({v:11,match:id,seq:7,...input})),'guest','host',id,6),null);
console.log('SAMURAI_CHAIN_WIRE_PASS new animations and confirmed branches; prior protocol rejected');

for(const [pose,hint] of [['chase-strike','chase-strike'],['rush-entry','rush-low'],['rush-low','rush-finish'],['rush-finish','none']]){
 const verified=receivePixel(encodePixel(id,9,{type:'frame',frame:{...frame,actors:[{...actor,pose,wind:pose,hint,rush:3},actor]}}),'host','guest',id,8);
 assert.equal(verified.frame.actors[0].rush,3);assert.equal(verified.frame.actors[0].pose,pose);
}
assert.equal(receivePixel(encodePixel(id,9,{type:'frame',frame:{...frame,actors:[{...actor,rush:4},actor]}}),'host','guest',id,8),null);
assert.equal(receivePixel(new TextEncoder().encode(JSON.stringify({v:12,match:id,seq:7,...input})),'guest','host',id,6),null);
console.log('SAMURAI_MOBILITY_WIRE_PASS both-seat rush charge, chase and all three rush poses; invalid charges rejected');

const crowded={...busyFrame,actors:busyFrame.actors.map(a=>({...a,rush:3,hint:'crosswind-chase'}))};const crowdedWire=encodePixel(id,9999999,{type:'frame',frame:crowded});
assert.ok(crowdedWire.length<=1200);
const crowdedRead=receivePixel(crowdedWire,'host','guest',id,8).frame;
assert.equal(crowdedRead.actors[0].rush,3);assert.equal(crowdedRead.actors[1].hint,'crosswind-chase');assert.equal(crowdedRead.p1,crowded.p1);
console.log('SAMURAI_MOBILITY_SIZE_PASS full combat state fits even with crowded FX',crowdedWire.length);
