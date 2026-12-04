import {readFile,writeFile,mkdir,access,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {inspectSectionRelease} from '../apps/web/src/core/section-update/release-evidence.ts';
const root=process.cwd(),src=resolve(root,'apps/web/src'),registry=await readFile(resolve(src,'route-loader.ts'),'utf8');
const sections={},owners=new Set();
const rows=[...registry.matchAll(/^  (?:'([^']+)'|([\w-]+)): guardedRegistration\(\{([^\n]+)\}\),?$/gm)];
if(!rows.length)throw Error('No registered section owners');
for(const [,quoted,bare,body] of rows){
  const page=quoted||bare,owner=body.match(/owner: '([^']+)'/)?.[1],module=body.match(/loadModule: \(\) => import\('\.(\/[^']+)'\)/)?.[1];
  if(!owner||!module||owners.has(owner))throw Error('Invalid or duplicate owner: '+page);
  owners.add(owner);
  const source=await readFile(resolve(src,'.'+module+'.ts'),'utf8');
  sections[page]={owner,revision:createHash('sha256').update(source).digest('hex').slice(0,12)};
}
for(const page of ['home','portal','profile','avatar','avatar-characters','meta','store'])if(!sections[page])throw Error('Missing core section '+page);
// Inventory every real HTML entry, including standalone game owners, without altering registration.
const entries={};
const web=resolve(root,'apps/web');
for(const filename of (await readdir(web)).filter(name=>name.endsWith('.html')).sort()){
  const html=await readFile(resolve(web,filename),'utf8');
  const page=html.match(/\bdata-page=["']([^"']+)["']/)?.[1];
  const module=html.match(/<script[^>]+src=["'](\/src\/[^"']+\.ts)["']/)?.[1];
  if(!page||!module||entries[page])throw Error('Invalid or duplicate HTML identity: '+filename);
  const controller=await readFile(resolve(web,module.slice(1)),'utf8');
  entries[page]={entry:filename,owner:sections[page]?.owner??page,revision:createHash('sha256').update(html).update(controller).update(sections[page]?.revision??'').digest('hex').slice(0,12)};
}
if(Object.keys(entries).length!==56)throw Error('Expected all 56 V1 HTML entries');
const sha=process.env.VERCEL_GIT_COMMIT_SHA;
const release=sha&&/^[a-f0-9]{40}$/.test(sha)?sha:createHash('sha256').update(registry).update(JSON.stringify(sections)).update(JSON.stringify(entries)).digest('hex');
const dir=resolve(root,'apps/web/public');await mkdir(dir,{recursive:true});
const manifest={schema:1,release,sections,entries};
const expected=Object.values(entries).map(row=>row.entry);
const evidence=inspectSectionRelease(manifest,expected);
assert.ok(evidence.complete&&evidence.entries.length===56,'Incomplete release diagnostics');
assert.equal(inspectSectionRelease({...manifest,release:'wrong'},expected).complete,false);
const [first]=Object.keys(entries);
const missing={...entries};delete missing[first];
assert.equal(inspectSectionRelease({...manifest,entries:missing},expected).entries.filter(row=>row.state==='missing').length,1);
assert.equal(inspectSectionRelease({...manifest,entries:{...entries,duplicate:entries[first]}},expected).complete,false);
assert.equal(inspectSectionRelease({...manifest,entries:{...entries,[first]:{...entries[first],revision:'broken'}}},expected).invalid,1);
await writeFile(resolve(dir,'rb-section-release.json'),JSON.stringify(manifest));
console.log('Section update contract verified: '+Object.keys(sections).length+' registered owners, '+Object.keys(entries).length+' HTML entries / '+release.slice(0,12));
