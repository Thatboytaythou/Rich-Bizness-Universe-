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

const {familyMoves}=await import('../apps/web/src/pages/games/samurai-family-combat.ts');
const {incompatiblePixel}=await import('../apps/web/src/pages/games/samurai-pixel-net.ts');
for(const pose of Object.keys(familyMoves)){
 const actors=[{...actor,pose,wind:pose,hint:'family-air'},{...actor,pose,wind:pose,hint:'family-water'}];
 const b=encodePixel(id,10,{type:'frame',frame:{...busyFrame,actors}});
 assert.ok(b.length<=1200);
 assert.equal(receivePixel(b,'host','guest',id,9).frame.actors[1].wind,pose);
}
const old=new TextEncoder().encode(JSON.stringify({v:15,match:id,seq:9,...input}));
assert.equal(receivePixel(old,'guest','host',id,8),null);
assert.equal(incompatiblePixel(old,'guest','host',id),true);
assert.equal(incompatiblePixel(old,'host','host',id),false);
assert.equal(incompatiblePixel(old,'guest','host','different'),false);
assert.equal(incompatiblePixel(wire,'guest','host',id),false);
console.log('FAMILY_NET_PASS validated eight signature poses, bounded snapshots and safe mixed-version rejection');

const art={slot:6,span:73,delay:100,resolved:false};
const visual={stamp:1,kind:'fire',x:10,y:12,face:1,impact:false,ultimate:false,art};
const visualPacket=encodePixel(id,10,{type:'frame',frame:{...frame,fx:[visual]}});
assert.deepEqual(receivePixel(visualPacket,'host','guest',id,9).frame.fx[0].art,art);
for(const bad of [{...art,slot:10},{...art,span:131},{...art,delay:801},{...art,resolved:'yes'},null]){
 assert.equal(receivePixel(encodePixel(id,10,{type:'frame',frame:{...frame,fx:[{...visual,art:bad}]}}),'host','guest',id,9),null);
}
const owned={...art,owner:1,delay:0};
assert.deepEqual(receivePixel(encodePixel(id,10,{type:'frame',frame:{...frame,fx:[{...visual,art:owned}]}}),'host','guest',id,9).frame.fx[0].art,owned);
for(const owner of [-1,2,'host'])assert.equal(receivePixel(encodePixel(id,10,{type:'frame',frame:{...frame,fx:[{...visual,art:{...owned,owner}}]}}),'host','guest',id,9),null);
const dense=encodePixel(id,9999999,{type:'frame',frame:{...busyFrame,fx:busyFrame.fx.map(x=>({...x,art}))}});
assert.ok(dense.length<=1200);assert.ok(receivePixel(dense,'host','guest',id,8));
console.log('ART_FX_NET_PASS exact slot, bounded travel and timing, invalid visual rejection, packet size',dense.length);
const learned={...owned,slot:3,linked:true,pulse:2,spent:5};
const learnedPacket=encodePixel(id,10,{type:'frame',frame:{...frame,fx:[{...visual,art:learned}]}});
assert.deepEqual(receivePixel(learnedPacket,'host','guest',id,9).frame.fx[0].art,learned);
for(const bad of [{...learned,pulse:4},{...learned,spent:16},{...learned,linked:'yes'}])assert.equal(receivePixel(encodePixel(id,10,{type:'frame',frame:{...frame,fx:[{...visual,art:bad}]}}),'host','guest',id,9),null);
const denseLearned=encodePixel(id,9999999,{type:'frame',frame:{...busyFrame,fx:busyFrame.fx.map(x=>({...x,art:learned}))}});
assert.ok(denseLearned.length<=1200);assert.ok(receivePixel(denseLearned,'host','guest',id,8));
console.log('LEARNED_MOTION_NET_PASS bounded per-pulse hit state and linked casts',denseLearned.length);

const contactFrame={...busyFrame,actors:[{...detailed,contact:{stamp:149999,kind:'high',power:.8,physical:[322,102,-1,'high-hand']}},{...detailed,contact:{stamp:149999,kind:'low',power:.9,physical:[44,145,1,'low-kick']}}]};
const contactWire=encodePixel(id,9999999,{type:'frame',frame:contactFrame});
assert.ok(contactWire.length<=1200);
assert.deepEqual(receivePixel(contactWire,'host','guest',id,8).frame.actors.map(a=>a.contact.physical),contactFrame.actors.map(a=>a.contact.physical));
for(const physical of [[-1,3,1,'high-hand'],[5,999,-1,'low-hand'],[5,3,0,'high-kick'],[5,3,1,'fake'],[5.2,3,1,'low-kick'],[5,3,1,'high-hand',4]]){
 assert.equal(receivePixel(encodePixel(id,9,{type:'frame',frame:{...frame,actors:[{...actor,contact:{stamp:1,kind:'high',power:.5,physical}},actor]}}),'host','guest',id,8),null);
}
console.log('PHYSICAL_NET_PASS authoritative mirrored contact anchors and bounded snapshots',contactWire.length);

for(const [kind,slot,pulse,spent] of [['water',2,0,1],['air',8,4,31],['fire',7,2,7],['light',8,2,7],['fire',6,0,1]]){
 const art={...owned,slot,pulse,spent},fx={...visual,kind,art},packet=encodePixel(id,10,{type:'frame',frame:{...frame,fx:[fx]}});
 assert.deepEqual(receivePixel(packet,'host','guest',id,9).frame.fx[0].art,art);
 for(const invalid of [{...art,pulse:pulse+1},{...art,spent:spent+1}])assert.equal(receivePixel(encodePixel(id,10,{type:'frame',frame:{...frame,fx:[{...fx,art:invalid}]}}),'host','guest',id,9),null);
}
console.log('AUTHORED_PULSE_NET_PASS exact bounds for shared spike contact, 5 needles, 3 spin/storm contacts and single projectiles');

// Optional host-only extension hint. Older v16 peers still see the existing
// end-air pose and finishers; new peers see the extra live branch.
const extActor={...actor,pose:'air-volley',hint:'end-air',airExtend:true};
const extFrame={...busyFrame,actors:[extActor,{...extActor,hint:'family-air'}]};
const extPacket=encodePixel(id,9999999,{type:'frame',frame:extFrame});
assert.ok(extPacket.length<=1200,'Crowded extension packet stays bounded');
const receivedExt=receivePixel(extPacket,'host','guest',id,8);
assert.equal(receivedExt.frame.actors[0].airExtend,true);assert.equal(receivedExt.frame.actors[1].airExtend,true);
for(const invalid of [{...extActor,airExtend:'true'},{...extActor,airExtend:false},{...extActor,hint:'none'}]){
 assert.equal(receivePixel(encodePixel(id,9999999,{type:'frame',frame:{...extFrame,actors:[invalid,actor]}}),'host','guest',id,8),null);
}
console.log('AIR_EXTENSION_WIRE_PASS optional validated hint, existing pose and actions, both seats and bounded packet');
