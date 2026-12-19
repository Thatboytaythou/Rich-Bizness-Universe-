export const DAILY='daily';
export const MEDALS=[{label:'Gold',target:11500},{label:'Silver',target:6500},{label:'Bronze',target:3000}];
const DAY_MS=86400000;
export const DAILY_STORE='rb.portal-dash.daily.v1';
export function dailyCircuit(now=Date.now()){
 const id=new Date(now).toISOString().slice(0,10);
 const day=Math.floor(now/DAY_MS);
 // Same deterministic obstacle sequence for all devices on this UTC date.
 const seed=Math.imul(day+19417,2654435761)>>>0;
 return {id,seed};
}
export const medal=(cleared,score)=>cleared?MEDALS.find(t=>score>=t.target)?.label??'Clear':'DNF';
const valid=/^\d{4}-\d{2}-\d{2}$/;
function clean(record){
 if(!record||!Number.isInteger(record.score)||record.score<0||record.score>100000||typeof record.cleared!=='boolean')return null;
 return {score:record.score,cleared:record.cleared};
}
export function readDayRecords(text){
 if(typeof text!=='string'||text.length>7500)return {};
 try{
  const p=JSON.parse(text);if(!p||typeof p!=='object'||Array.isArray(p))return {};
  return Object.fromEntries(Object.entries(p).filter(([k,v])=>valid.test(k)&&clean(v)).sort(([a],[b])=>a.localeCompare(b)).slice(-21).map(([k,v])=>[k,clean(v)]));
 }catch{return {};}
}
export function saveDayRecord(records,id,record){
 const next=clean(record);
 if(!valid.test(id)||!next)return records;
 const current=records[id];
 if(current&&(current.cleared&&!next.cleared||current.cleared===next.cleared&&current.score>=next.score))return records;
 return readDayRecords(JSON.stringify({...records,[id]:next}));
}
export function dailyResult(id,score,cleared){
 const label=medal(cleared,score);
 return 'Portal Dash · Daily Circuit '+id+' UTC — '+score.toLocaleString('en-US')+' pts · '+(label==='DNF'?'Did not finish':label==='Clear'?'Course cleared':label+' medal');
}
