// A visual-only wire representation. Strip all unrecognized fields and custom
// player-provided names/identifiers at both upload and playback boundaries.
// Bounds prevent malformed or adversarial replays from driving the renderer.
export const REPLAY_RAW_MAX=7_300_000,REPLAY_B64_MAX=1_800_000;
const schools=['earth','water','air','fire','light','dark','necromancer','summoner'];
const poses=['idle','walk','dash','guard','guard-low','crouch','wind','jump','flight','hit','knockdown','blade-bind','quick','heavy','low-strike','low-kick','high-kick','launcher','air-follow','special','fusion-cast','fusion-sky','fusion-ground','blade','vault-dive','vault-cut','falling-fang','rift-elbow','rush-entry','chase-strike','ember-draw','flame-cleave','tide-riposte','undertow-lift','spirit-clash','astral-echo','gale-rush','air-volley','sky-chase-strike','throw','throw-release','throw-wind','counter','air-dash','reversal','perfect','rift-drive','guard-slip','comet-rise','comet-crash','crescent-reversal','slip-cut','iron-break','return-strike','sky-breaker','sky-launcher','tide-breaker','moon-breaker','moon-cut','sky-rift','ground-rift'];
poses.push('air-follow','air-volley','anchor-palm','astral-echo','blade','blade-bind','chase-strike','comet-crash','comet-heel','comet-rise','crosswind','cyclone-heel','dash','dragon-upper','ember-draw','fade-palm','falling-fang','family-air','family-fire','family-spirit','family-water','flame-cleave','flash-cut','flash-return','flight','fusion-cast','fusion-ground','fusion-sky','gale-rush','guard','guard-launch','heavy','hit','idle','iron-break','jump','knockdown','launcher','low-kick','low-strike','mirror-palm','moon-breaker','orbit-slam','palm','phantom-sweep','quick','rift-elbow','rift-throw','rush-entry','rush-finish','rush-low','sky-chase-strike','skyfall','special','spirit-clash','spring-kick','tide-riposte','twin-palm','typhoon-drop','undertow-lift','vault-cut','vault-dive','wind');
const names={'original':'Rich Ninja','rival':'Shadow Rival','style:flash':'Flash Fist','style:iron':'Iron Orbit','style:comet':'Comet Step','element:earth':'Terra Vanguard','element:water':'Jadah','element:air':'Avia','element:fire':'Ashton','element:light':'Dawn Sentinel','element:dark':'Void Specter','element:necromancer':'Grave Warden','element:summoner':'Reagan'};
const gestures=['stomp','cast-ball','rolling','spin','blade','pull','thunder','beam','scatter','wall','kick','ward','heal','summon','phase','palm'];
const impact=['strike','heavy','guard','perfect','counter','aura','wave'];
const physical=['high-hand','low-hand','high-kick','low-kick'];
const styles=['balanced','flash','sentinel','comet'],palettes=['mint','ember','violet','gold','ice','rose','shadow','lime'],forms=['aura edge','pulse gloves','orbit staff','bare hands'];
const tones=['porcelain','warm','bronze','amber','umber','deep'];
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const n=(v,min,max)=>{if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)throw Error('Invalid replay number');return Math.round(v*1000)/1000};
const integer=(v,min,max)=>{if(!Number.isInteger(v)||v<min||v>max)throw Error('Invalid replay integer');return v};
const one=(v,list)=>{if(!list.includes(v))throw Error('Invalid replay shape');return v};
const face=v=>one(v,[-1,1]);
const side=v=>one(v,[0,1]);
const t=v=>n(v,-10000,1e9);
const b=v=>{if(typeof v!=='boolean')throw Error('Invalid replay flag');return v};
const arr=(v,max,fn)=>{if(!Array.isArray(v)||v.length>max)throw Error('Invalid replay array');return v.map(fn)};
const tuple=(v,size)=>{if(!Array.isArray(v)||v.length!==size)throw Error('Invalid replay tuple');return v};
const record=v=>{if(!obj(v))throw Error('Invalid replay object');return v};
const only=(v,key,fn,out)=>{if(v[key]!==undefined&&v[key]!==null)out[key]=fn(v[key]);};
const withNullable=(v,key,fn,out)=>{if(v[key]===null)out[key]=null;else only(v,key,fn,out);};
const profile=(p,index)=>{
 p=record(p);
 const known=typeof p.id==='string'&&Object.hasOwn(names,p.id);
 const out={id:known?p.id:'custom-'+(index+1),name:known?names[p.id]:'Custom Fighter '+(index+1),style:one(p.style,styles),palette:one(p.palette,palettes),form:one(p.form,forms)};
 only(p,'appearance',x=>one(x,Object.keys(names)),out);only(p,'skinTone',x=>one(x,tones),out);
 return out;
};
const contact=c=>{c=record(c);const out={at:t(c.at),kind:one(c.kind,['high','low','air','guard','guard-low']),power:n(c.power,0,20)};
 only(c,'physical',a=>{a=tuple(a,4);return [n(a[0],-100,500),n(a[1],-200,400),face(a[2]),one(a[3],physical)]},out);return out;};
const cast=c=>{c=record(c);const out={at:t(c.at),end:t(c.end),beats:arr(c.beats,32,a=>{a=record(a);const out={at:t(a.at),school:one(a.school,schools)};only(a,'gesture',x=>one(x,gestures),out);return out})};only(c,'slot',x=>integer(x,0,9),out);only(c,'ultimate',b,out);return out;};
const footwork=v=>{v=record(v);return {phase:n(v.phase,-100,100),footA:n(v.footA,-500,800),footB:n(v.footB,-500,800),plantA:b(v.plantA),plantB:b(v.plantB)}};
const fighter=(v,i)=>{
 v=record(v);const x={x:n(v.x,-100,500),y:n(v.y,-100,400),face:face(v.face),pose:poses.includes(v.pose)?v.pose:'idle'};
 only(v,'seat',a=>one(a,['P1','P2']),x);only(v,'profile',p=>profile(p,i),x);
 withNullable(v,'awakened',a=>one(a,schools),x);withNullable(v,'castSchool',a=>one(a,schools),x);
 for(const k of ['stage3','evolved','movingAttack','reverseDash','articulated','diveClosing','contactHeld'])only(v,k,b,x);
 only(v,'windProgress',a=>n(a,-1,2),x);only(v,'windKind',a=>poses.includes(a)?a:'idle',x);
 withNullable(v,'contact',contact,x);withNullable(v,'cast',cast,x);only(v,'verticalSpeed',a=>n(a,-3000,3000),x);only(v,'footwork',footwork,x);
 return x;
};
const effect=e=>{e=record(e);const out={x:n(e.x,-100,500),y:n(e.y,-200,400),start:t(e.start),power:n(e.power,0,20),kind:one(e.kind,impact)};
 only(e,'face',face,out);only(e,'art',a=>one(a,['uppercut','heel','fade']),out);only(e,'physical',a=>one(a,physical),out);only(e,'burst',a=>one(a,['fracture','shatter','crater','reversal','knockout']),out);return out;};
// Keep the five authored contact variants without copying arbitrary event fields.
const clashSlots=new Map([['steam',['fire',6]],['gale',['fire',6]],['ground',['light',5]],['surge',['light',5]],['eclipse',['light',7]]]);
const art=a=>{a=record(a);const out={slot:integer(a.slot,-1,9),span:n(a.span,0,1000),delay:n(a.delay,0,20000),resolved:b(a.resolved)};
 only(a,'owner',side,out);only(a,'linked',b,out);only(a,'pulse',x=>integer(x,0,64),out);only(a,'spent',x=>integer(x,0,1000000),out);return out;};
const disc=e=>{e=record(e);const out={kind:one(e.kind,schools),x:n(e.x,-100,500),y:n(e.y,-200,400),at:t(e.at),face:face(e.face),impact:b(e.impact)};
 only(e,'ultimate',b,out);only(e,'art',art,out);
 if(out.art&&(e.art.steam!==undefined||e.art.clash!==undefined)){
  const steam=e.art.steam!==undefined;
  const pair=clashSlots.get(steam?'steam':e.art.clash);
  if((steam?(e.art.steam!==true||e.art.clash!==undefined):e.art.clash==='steam')||
     !pair||pair[0]!==out.kind||pair[1]!==out.art.slot||out.art.owner===undefined||
     !out.art.resolved||out.art.pulse!==0||out.impact||out.ultimate)throw Error('Invalid replay clash');
  if(steam)out.art.steam=true;
  else out.art.clash=e.art.clash;
 }
 return out;};
const gate=v=>{v=record(v);return {integrity:integer(v.integrity,0,2),hitAt:t(v.hitAt)}};
const terrain=v=>{if(v===null)return null;v=record(v);return {left:gate(v.left),right:gate(v.right),floor:arr(v.floor,4,m=>{m=record(m);return{x:n(m.x,-100,500),at:t(m.at),force:n(m.force,0,20)}}),props:tuple(v.props,2).map(gate)}};
const hit=v=>{v=record(v);return {x:n(v.x,-100,500),y:n(v.y,-200,400),start:t(v.start),damage:n(v.damage,0,300),broken:integer(v.broken,0,3),side:side(v.side)}};
const puppet=p=>{p=record(p);return {side:side(p.side),x:n(p.x,-100,500),face:face(p.face),strike:b(p.strike),remaining:n(p.remaining,0,31000)}};
const tide=a=>{a=tuple(a,6);return [side(a[0]),integer(a[1],0,30),integer(a[2],-1,7),n(a[3],-100,500),n(a[4],-200,400),integer(a[5],0,52)]};
const finish=a=>{a=tuple(a,8);return [side(a[0]),integer(a[1],0,7),n(a[2],-100,500),n(a[3],-200,400),face(a[4]),integer(a[5],1,3),n(a[6],0,100),integer(a[7],0,96)]};
const frame=f=>{
 f=record(f);const a=tuple(f.args,19),fighters=tuple(a[0],2).map(fighter);
 return {at:t(f.at),hp:tuple(f.hp,2).map(v=>n(v,0,300)),aura:tuple(f.aura,2).map(v=>n(v,0,100)),timer:n(f.timer,0,240),
  args:[fighters,t(a[1]),b(a[2]),arr(a[3],16,effect),integer(a[4],0,20),arr(a[5],64,disc),b(a[6]),integer(a[7],0,0xffffffff),terrain(a[8]),a[9]===null?null:one(a[9],schools),n(a[10],0,10),arr(a[11],32,hit),integer(a[12],1,4),arr(a[13],8,puppet),arr(a[14],2,tide),n(a[15],0,10000),arr(a[16],2,finish),b(a[17]),integer(a[18],1,4)]};
};
const id=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function canonicalCloudReplay(input){
 const r=record(input);if(r.version!==1||typeof r.id!=='string'||!id.test(r.id))throw Error('Invalid replay identity');
 const frames=arr(r.frames,2300,frame);
 if(frames.length<2||frames.some((f,i)=>i>0&&f.at<=frames[i-1].at))throw Error('Invalid replay timing');
 const elapsed=frames[frames.length-1].at-frames[0].at;
 if(elapsed<1||elapsed>240000)throw Error('Invalid replay duration');
 const first=frames[0].args[0];
 return {version:1,id:r.id.toLowerCase(),created:integer(r.created,0,8e12),title:'Havoc replay · '+first.map((v,i)=>v.profile?.name??('Fighter '+(i+1))).join(' vs '),partial:b(r.partial),frames};
}
