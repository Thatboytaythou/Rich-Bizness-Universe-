// Local static servers need every original URL. On Vercel exact rewrites preserve those URLs.
import assert from 'node:assert/strict';
import {readFileSync,unlinkSync} from 'node:fs';
import {resolve,extname} from 'node:path';

const dir=resolve('apps/web/dist');
const {rewrites}=JSON.parse(readFileSync('vercel.json','utf8'));
const image = /^\/(?:character-assets|images\/brand)\/[a-z0-9_./-]+\.(?:png|jpg)$/i;
const aliases=rewrites.filter(r=>image.test(r.source));
const sources=new Set(aliases.map(r=>r.source));
assert.equal(sources.size,aliases.length,'Repeated image alias');
const file=path=>{
  assert.ok(image.test(path) && !path.includes('..') && !path.includes('//'));
  return resolve(dir,'.'+path);
};
let size=0;
for(const {source,destination} of aliases){
  assert.ok(!sources.has(destination),'Image rewrites must resolve in one hop');
  assert.equal(extname(source),extname(destination));
  const original=readFileSync(file(source));
  assert.ok(original.length && original.equals(readFileSync(file(destination))), 'Image alias differs: '+source);
  size+=original.length;
}
if(process.env.VERCEL==='1'){
  for(const source of sources)unlinkSync(file(source));
}
console.log('Shared images: '+sources.size+' exact aliases verified, '+size+' duplicate bytes '+(process.env.VERCEL==='1'?'removed from Vercel output':'retained for local static hosting'));
