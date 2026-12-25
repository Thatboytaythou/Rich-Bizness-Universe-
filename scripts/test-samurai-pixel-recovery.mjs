import assert from 'node:assert/strict';
import {encodeSavedMatch,decodeSavedMatch,savedSeatMatches} from '../apps/web/src/pages/games/samurai-pixel-recovery.ts';
import {freshHavocGates} from '../apps/web/src/pages/games/samurai-havoc-gates.ts';
import {freshFinisher} from '../apps/web/src/pages/games/samurai-cinematic-finisher.ts';
import {freshTide} from '../apps/web/src/pages/games/samurai-tide.ts';
const owner='98fa0222-1111-4111-8111-111111111111',id='98fa0111-1111-4111-8111-111111111111',code='A12B34C56DEF',at=Date.now();
const b={school:'fire',skills:1023,slot:-1},body={x:150,y:0,vy:0,face:1,pose:'special',profile:{id:'element:fire'},busy:6100,stun:0,guard:0,guardLow:false,crouch:false,dash:0,airUntil:0,nextFlight:0,slide:0,slideUntil:0,dashCurve:false,chainFrom:null,chainAt:0,chainUntil:0,openUntil:0,pending:null,queue:null};
const power={...b,nextFusion:0,fusionPartner:-1,nextSpell:6500,skillClock:{global:0,slots:Array(11).fill(0)},nextUltimate:0,nextAwake:0,awakeUntil:0,awakeStage:0,awakeStarted:0,braceUntil:0,parryUntil:0,phaseUntil:0,parryPower:0,dodgeAura:0,nextSpirit:0,pulses:[{at:6010,delay:120,damage:17,reach:80,x:150,face:1,kind:'fire',target:'near',push:9,stun:230,hitHeal:0,burnCount:0,burnDamage:0,castName:'Solar Cataclysm'}]};
const saved={version:1,at,owner,id,code,seat:'host',source:'public',pick:'element:fire',build:b,host:{active:true,finished:false,link:[4294967294,1,6,1],seq:135,tick:5900,p1:85,p2:90,energy1:0,energy2:40,timer:145,fighters:[body,{...body,x:180,face:-1,profile:{id:'rival'}}],powers:[power,{...power,pulses:[]}],peerPick:'rival',peerBuild:b,terrain:freshHavocGates(),tides:[freshTide(),freshTide()],finishers:[freshFinisher(),freshFinisher()],puppets:[],arsenal:[],learned:[],fusion:[null,null],fusionSerial:0,effects:[],elementFx:[],matchFx:[],matchFxSerial:0,combos:[{hits:0,until:0},{hits:0,until:0}],rush:[0,0]}};
const encoded=encodeSavedMatch(saved);assert.ok(encoded);assert.deepEqual(decodeSavedMatch(encoded,at),saved);
assert.ok(savedSeatMatches(saved,{ownerId:owner,id,code,seat:'host'}));assert.equal(savedSeatMatches(saved,{ownerId:id,id,code,seat:'host'}),false);assert.equal(savedSeatMatches(saved,{ownerId:owner,id,code,seat:'guest'}),false);
assert.equal(decodeSavedMatch(encoded,at+31*60_000),null);assert.equal(decodeSavedMatch('x'.repeat(200000),at),null);
for(const bad of [{...saved,host:{...saved.host,seq:1e8}},{...saved,host:{...saved.host,link:[0,1,6,1]}},{...saved,host:{...saved.host,powers:[{...power,pulses:Array(19).fill(power.pulses[0])},power]}},{...saved,host:{...saved.host,terrain:{}}},{...saved,seat:'guest'},{...saved,owner:'not-a-rich-id'}]){
 assert.equal(decodeSavedMatch(JSON.stringify(bad),at),null);
}
const guest={...saved,seat:'guest',host:null};assert.deepEqual(decodeSavedMatch(encodeSavedMatch(guest),at),guest);
console.log('PIXEL_RECOVERY_PASS owner and seat binding, exact authoritative host snapshot, guest contains no authority, malformed and stale rejection.');
