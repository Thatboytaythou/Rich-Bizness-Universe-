// Local static servers need every original URL. On Vercel exact rewrites preserve those URLs.
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {readFileSync,unlinkSync,readdirSync} from 'node:fs';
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

const hashes=new Map();
for(const folder of ['images','character-assets']){
 for(const name of readdirSync(resolve(dir,folder),{recursive:true})){
  const path='/'+folder+'/'+name;
  if(!/\.(png|jpe?g|webp)$/i.test(name))continue;
  if(sources.has(path)){
   assert.notEqual(process.env.VERCEL,'1','Alias still packaged: '+path);
   continue;
  }
  const digest=createHash('sha256').update(readFileSync(resolve(dir,folder,name))).digest('hex');
  assert.ok(!hashes.has(digest),'Duplicate packaged images: '+path+' and '+hashes.get(digest));
  hashes.set(digest,path);
 }
}
console.log('Unique packaged images verified:',hashes.size);
