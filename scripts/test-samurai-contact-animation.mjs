import assert from 'node:assert/strict';
import {createArticulatedFighters} from '../apps/web/src/pages/games/samurai-pixel-fighter.ts';

function sample(view,age=0,reduced=false){
 const ink=[];
 const c=new Proxy({}, {get(_,method){return (...args)=>ink.push([method,...args]);}});
 const draw=createArticulatedFighters(c,120);
 const v={x:50,y:0,face:1,...view};
 draw(v,0,200,reduced);
 if(age){ink.length=0;draw(v,0,200+age,reduced);}
 return ink.filter(([name])=>name==='lineTo'||name==='quadraticCurveTo');
}
const fetchRecoil=kind=>sample({pose:'hit',contact:{kind,power:1,at:200}});
assert.notDeepEqual(fetchRecoil('high'),fetchRecoil('low'),'High and low attacks visibly move different body parts');
assert.notDeepEqual(fetchRecoil('high'),fetchRecoil('air'));
assert.notDeepEqual(sample({pose:'guard',contact:{kind:'guard',power:1,at:200}}),sample({pose:'guard'}));
const strike=sample({pose:'quick'});
assert.ok(strike.some(([name,x,y])=>name==='lineTo'&&x===27&&y===-26),'The hand reaches extension on the contact frame');
assert.ok(strike.some(([name])=>name==='quadraticCurveTo'),'Motion accent follows the hand');
assert.ok(!sample({pose:'quick'},120).some(([name])=>name==='quadraticCurveTo'),'Motion accent expires');
assert.ok(!sample({pose:'quick'},0,true).some(([name])=>name==='quadraticCurveTo'),'No flash trail in reduced motion');
assert.deepEqual(sample({pose:'hit',contact:{kind:'high',power:1,at:200}},0,true),sample({pose:'hit'},0,true));
console.log('Samurai animation PASS: immediate extension, high/low/air and guard recoil, short stroke accents, reduced-motion behavior.');
const {starter,challenger,stylePresets,elementalPresets,appearances,safeFighter}=await import('../apps/web/src/pages/games/samurai-pixel-roster.ts');
const {fighterArt}=await import('../apps/web/src/pages/games/samurai-fighter-art.ts');
const profiles=[starter,challenger,...stylePresets,...elementalPresets];assert.equal(profiles.length,13);
const identities=new Set(profiles.map(p=>fighterArt(p).head));assert.equal(identities.size,13,'Each canonical fighter has a different head silhouette');
assert.equal(new Set(profiles.map(p=>fighterArt(p).armor)).size,13);
for(const profile of profiles)assert.ok(fighterArt(profile).title.length>10);
const custom=safeFighter({id:'test-custom',name:'Custom',style:'sentinel',palette:'ice',form:'bare hands',appearance:'element:fire',skinTone:'deep'});
assert.equal(custom.appearance,'element:fire');assert.equal(custom.skinTone,'deep');assert.equal(fighterArt(custom).head,'flame');assert.equal(custom.style,'sentinel');
const legacy=safeFighter({id:'legacy',name:'Legacy',style:'flash',palette:'mint',form:'aura edge'});assert.equal(legacy.name,'Legacy');assert.equal(legacy.appearance,undefined);
const invalid=safeFighter({...custom,appearance:'fake',skinTone:'fake'});assert.equal(invalid.appearance,undefined);assert.equal(invalid.skinTone,undefined);
assert.equal(appearances.length,13);
for(const pose of ['fusion-cast','fusion-sky','fusion-ground']){
 assert.notDeepEqual(sample({pose},32),sample({pose},190),pose+' has a visible anticipation-to-contact transition');
 assert.notDeepEqual(sample({pose},190),sample({pose},420),pose+' has visible recovery');
 assert.ok(!sample({pose},190,true).some(([name])=>name==='quadraticCurveTo'),'No extra motion trail in reduced motion');
}
assert.notDeepEqual(sample({pose:'fusion-sky'},190),sample({pose:'fusion-ground'},190));
assert.notDeepEqual(sample({pose:'idle',profile:stylePresets[0]},90),sample({pose:'idle',profile:stylePresets[1]},90),'Distinct stances even independent of color');
console.log('SAMURAI_CHARACTER_ART_PASS 13 distinct head/armor silhouettes, legacy customization, independent style, fusion anticipation/contact/recovery');
const {directionalArt,directionalArts}=await import('../apps/web/src/pages/games/samurai-directional-arts.ts');
assert.equal(directionalArt('quick',true,0),'dragon-upper');
assert.equal(directionalArt('heavy',true,1),'cyclone-heel');
assert.equal(directionalArt('low-strike',false,-1),'fade-palm');
assert.equal(directionalArt('low-strike',false,1),null);
assert.equal(directionalArt('quick',false,0),null);
for(const pose of Object.keys(directionalArts)){
 assert.notDeepEqual(sample({pose:'wind',windKind:pose,windProgress:0}),sample({pose:'wind',windKind:pose,windProgress:1}));
 assert.notDeepEqual(sample({pose}),sample({pose},180));
 assert.ok(!sample({pose},0,true).some(([kind])=>kind==='quadraticCurveTo'),'Reduced motion respected for '+pose);
}
console.log('SAMURAI_DIRECTIONAL_ANIMATION_PASS real anticipation, extension and recovery for each art');
const {forgeWireId,forgeWireProfile}=await import('../apps/web/src/pages/games/samurai-forge-wire.ts');
const wireCustom=forgeWireProfile(forgeWireId(custom));
assert.deepEqual(sample({pose:'idle',profile:custom}),sample({pose:'idle',profile:wireCustom}),'Private wire fighter renders precisely the saved custom silhouette');

// Confirm startup is a true chamber -> accelerating release, not a single
// teleporting contact pose. Every limb reaches the same authoritative frame.
for(const [move,tip] of [['quick',[27,-26]],['low-strike',[24,-15]],['heavy',[32,-29]],['low-kick',[31,-4]]]){
 const frames=[0,.25,.52,.75,1].map(windProgress=>sample({pose:'wind',windKind:move,windProgress}));
 for(let i=1;i<frames.length;i++)assert.notDeepEqual(frames[i],frames[i-1],move+' wind stage '+i+' visibly changes');
 assert.ok(frames[4].some(([name,x,y])=>name==='lineTo'&&x===tip[0]&&y===tip[1]),move+' reaches contact before resolution');
 assert.ok(sample({pose:move}).some(([name,x,y])=>name==='lineTo'&&x===tip[0]&&y===tip[1]),move+' contact has continuity');
 assert.notDeepEqual(sample({pose:move},20),sample({pose:move},100),move+' follows through and recovers');
}
const schoolReleases=new Set();
for(const school of ['earth','water','air','fire','light','dark','necromancer','summoner']){
 const cast={at:200,end:600,beats:[{at:330,school}]};
 const gather=sample({pose:'special',cast},50),release=sample({pose:'special',cast},130),recover=sample({pose:'special',cast},260);
 assert.notDeepEqual(gather,release,school+' actual release gesture');
 assert.notDeepEqual(release,recover,school+' actual recovery');
 schoolReleases.add(JSON.stringify(release));
}
assert.equal(schoolReleases.size,8,'Eight distinct physical casting gestures');
const twoBeat={at:200,end:600,beats:[{at:300,school:'fire'},{at:470,school:'water'}]};
assert.notDeepEqual(sample({pose:'fusion-cast',cast:twoBeat},100),sample({pose:'fusion-cast',cast:twoBeat},270),'Fusion choreographs both real elemental beats');
console.log('HAVOC_MOTION_PASS four continuous startup/contact/recovery sequences, eight physical spell gestures and two-beat fusion.');
