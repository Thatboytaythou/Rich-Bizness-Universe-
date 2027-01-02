// Run with node scripts/check-game-control-plan.mjs from the repository root.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const sql=readFileSync('scripts/rehearsals/game-control-catalog.sql','utf8');
const rows=[...sql.matchAll(/^\('([a-z-]+)', '([^']+)'::jsonb, '([^']+)'::jsonb\)/gm)];
assert.equal(rows.length,6);
assert.equal(new Set(rows.map(r=>r[1])).size,6);
let count=0;
for(const [,slug,oldText,newText] of rows){
 const src=readFileSync('apps/web/src/pages/games/'+slug+'.page.ts','utf8');
 const prev=JSON.parse(oldText), next=JSON.parse(newText);
 assert.ok(prev.touch && next.touch);
 assert.ok(next.keyboard.length>0);
 assert.equal(new Set(next.mobile).size,next.mobile.length);
 for(const key of next.mobile){
   if(slug==='studio-showdown'&&/^lane[0-3]$/.test(key)){
     assert.ok(src.includes('data-lane="${i}"'));
   }else{
     assert.ok(['id','data-a','data-act','data-action','data-key','data-control','data-move'].some(attr=>src.includes(attr+'="'+key+'"')),slug+' missing control '+key);
   }
   count++;
 }
 for(const sym of ['createRoom','createArcadePersistence','game_scores'])assert.ok(src.includes(sym),slug+' missing '+sym);
}
assert.equal(count,55);
assert.ok(sql.trimEnd().endsWith('rollback;'));
console.log('Six catalog entries, 55 control references, rollback guard present');
