// Read-only evidence: a registered entry is not a runtime health or gameplay pass.
type Dict=Record<string,unknown>;
const record=(v:unknown):v is Dict=>!!v&&typeof v==='object'&&!Array.isArray(v);
export const validRelease=(v:unknown):v is string=>typeof v==='string'&&/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(v);
type Entry={entry:string;owner:string;revision:string};
export function readReleaseEntry(v:unknown):Entry|null{
 if(!record(v)||typeof v.entry!=='string'||!(/^[a-z0-9-]+\.html$/).test(v.entry)||typeof v.owner!=='string'||!(/^[a-z0-9-]+$/).test(v.owner)||typeof v.revision!=='string'||!(/^[a-f0-9]{12}$/).test(v.revision))return null;
 return {entry:v.entry,owner:v.owner,revision:v.revision};
}
export function inspectSectionRelease(v:unknown,expected:readonly string[]){
 const valid=record(v)&&v.schema===1&&validRelease(v.release)&&record(v.entries);
 const release=valid&&record(v)&&validRelease(v.release)?v.release:null;
 const index=new Map<string,Entry[]>();let invalid=0;
 if(valid&&record(v)&&record(v.entries))for(const row of Object.values(v.entries)){
   const entry=readReleaseEntry(row);if(!entry){invalid++;continue;}
   const list=index.get(entry.entry)??[];list.push(entry);index.set(entry.entry,list);
 }
 const names=[...new Set(expected)].sort();
 const expectedSet=new Set(names);
 const entries=names.map(entry=>{
   const rows=index.get(entry)??[];const row=rows.length===1?rows[0]:undefined;
   return {entry,state:!valid||rows.length>1?'invalid':row?'registered':'missing',owner:row?.owner??null,revision:row?.revision??null} as const;
 });
 const unexpected=[...index.keys()].filter(name=>!expectedSet.has(name)).sort();
 return {release,entries,unexpected,invalid,complete:!!release&&invalid===0&&unexpected.length===0&&entries.every(row=>row.state==='registered')};
}
