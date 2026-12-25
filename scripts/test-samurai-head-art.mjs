import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {fighterArt} from '../apps/web/src/pages/games/samurai-fighter-art.ts';
import {starter,challenger,stylePresets,elementalPresets,palettes,skinTones} from '../apps/web/src/pages/games/samurai-pixel-roster.ts';
import {paintHead} from '../apps/web/src/pages/games/samurai-fighter-materials.ts';
const profiles=[starter,challenger,...stylePresets,...elementalPresets];
function render(profile,skin,scarf=0,awake=false){
 const calls=[],box=(...args)=>calls.push(['box',...args]),stroke=(...args)=>calls.push(['stroke',...args]);
 const identity=fighterArt(profile),[vivid,deep]=palettes[profile.palette];
 paintHead(box,stroke,0,0,identity,skin,vivid,deep,scarf,awake);
 for(const call of calls)for(const v of call.slice(1))if(typeof v==='number')assert.ok(Number.isFinite(v),'No invalid head geometry');
 return JSON.stringify(calls);
}
const renders=new Set();
const hashes=[];
for(const p of profiles){
 const id=fighterArt(p),flat=render(p,id.skin);
 renders.add(flat);assert.notEqual(flat,render(p,id.skin,2,true),p.name+' retains original scarf and awakening');
 assert.notEqual(render(p,skinTones.porcelain),render(p,skinTones.deep),p.name+' retains skin-tone customization');
 hashes.push(createHash('sha256').update(flat).digest('hex'));
}
assert.equal(renders.size,13,'Every actual head has independent data');
// Fingerprints of the pre-redesign head draw commands, verified for the entire roster.
assert.deepEqual(hashes,["fd80d80cbfed933f3333e41cf1dfb5360fa11d01f591d7730497fb07dca10696","c8d2264fcf7516a6a6def52a969a6909d7476307b814d47ba2cc5d6bcd8d3f72","1af08d310dbb929cd56e027d642c6a30e88e09ee26906da0dfc11bbb84f980a4","eb77f262245efd63f04bb27dc265be3e832e88c58ca435888a3ce3ef90454df2","bd8e387474c1dabc873067d6b32df9edd26737374607216f7c22db9e65ac96cb","1ecabba945cc4f40b5f3af005e32d527ab201aa23f9e68cb30abfdad45510acc","65937adf0f01c337c0ce3b8a0fede36d43578579ba0e2fc942b34ed618111149","cd50ebdde74f8cd7415cc784ab62dec97721d7b3928189456a7f933ea138d989","f5ecd8afde991db239bb0f97ca887230c335d7022f4b2c402dc48199be5405a0","9068262c1b46a9ed6978c97b0cf05fe8e1c6b810fe3b069a9150a178c58c95a6","dfc2ab38303e7eec1cb82455e25ad662e095278d6ad7de78d7ab4801e1e93cfb","35e25ed53e49e48e1a81944fc37bd52f1c789ef5c365b02e988a79ae869db8a2","108bfe58d27ec3a951b3706ee9faddea83ef5871b443caa04e0ee70e6871cee2"],'Original face geometry and colors must never drift');
console.log('SAMURAI_HEAD_ART_PASS 13 original faces, original scarf and awakening, skin-tone options retained');
