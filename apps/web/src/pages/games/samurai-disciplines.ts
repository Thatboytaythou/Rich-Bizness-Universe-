// Fantasy combat used only in Training and Chaos. Run upgrades are ephemeral.
export const disciplines={
 earth:{label:'Earth',spell:'Faultline',force:'Aftershock',flow:'Bedrock',color:'#f0bd72',edge:'#8d6049',summary:'Brace against hits and send a quake along the floor.'},
 water:{label:'Water',spell:'Undertow',force:'High Tide',flow:'Wellspring',color:'#86efff',edge:'#287dba',summary:'Recover health and catch the rival in a low wave.'},
 air:{label:'Air',spell:'Skybreak',force:'Gale Edge',flow:'Jetstream',color:'#d1fff1',edge:'#53a894',summary:'Take flight and surge forward with an aerial strike.'},
 fire:{label:'Fire',spell:'Cinder Rush',force:'Wildfire',flow:'Quick Fuse',color:'#ffae63',edge:'#d84537',summary:'Step in. A clean hit leaves two delayed embers.'},
 light:{label:'Light',spell:'Dawn Guard',force:'Sunblade',flow:'Long Dawn',color:'#fff2a2',edge:'#cba158',summary:'Send a flash forward and cancel the next hit inside a short window.'},
 dark:{label:'Dark',spell:'Night Slip',force:'Void Edge',flow:'Deep Phase',color:'#d5adff',edge:'#604292',summary:'Backstep through an attack and strike from the edge.'},
 necromancer:{label:'Necromancer',spell:'Grave Echo',force:'Bone Choir',flow:'Grave Step',color:'#d4f3ad',edge:'#668361',summary:'Mark the ground. A revenant strikes that spot after a delay.'},
 summoner:{label:'Summoner',spell:'Spirit Pact',force:'Twin Fangs',flow:'Long Leash',color:'#ffbaf5',edge:'#9360aa',summary:'Call a wisp for three passes. Stay near enough for it to hit.'},
} as const;
export type Discipline=keyof typeof disciplines;
export type Branch='force'|'flow';
export type Affinity={force:number;flow:number;points:number;milestones:number};
export const freshAffinity=():Affinity=>({force:0,flow:0,points:0,milestones:0});
export const stagesToEarn=[3,5,8,12] as const;
export function earnAffinity(s:Affinity,wave:number):boolean{
 const i=stagesToEarn.findIndex(w=>w===wave);
 if(i<0||(s.milestones&(1<<i)))return false;
 s.milestones|=1<<i;s.points++;return true;
}
export function spendAffinity(s:Affinity,branch:Branch,sandbox:boolean):boolean{
 if(s[branch]>=2||!sandbox&&s.points<1)return false;
 s[branch]++;if(!sandbox)s.points--;return true;
}
type Target='forward'|'ground'|'spot'|'near'|'burn';
export type SpellPulse={delay:number;damage:number;reach:number;target:Target;push:number};
type CastPlan={cost:number;recovery:number;cooldown:number;step:number;lift:number;heal:number;brace:number;parry:number;phase:number;pulses:SpellPulse[]};
export function spellPlan(key:Discipline,s:Affinity):CastPlan{
 const f=s.force,g=s.flow;
 const plan:CastPlan={cost:60-g*5,recovery:240-g*25,cooldown:2400-g*220,step:0,lift:0,heal:0,brace:0,parry:0,phase:0,pulses:[]};
 const add=(delay:number,damage:number,reach:number,target:Target,push=0)=>plan.pulses.push({delay,damage:damage+f*2,reach,target,push});
 switch(key){
  case 'earth': plan.brace=610+g*170;add(175,17,71,'ground',19+f*5);break;
  case 'water': plan.heal=10+g*5;add(145,12,82,'forward',9);break;
  case 'air': plan.lift=850+g*190;plan.step=31+g*9;add(155,13,64,'forward',8);break;
  case 'fire': plan.step=21;plan.cooldown-=g*130;add(120,16,61,'forward',13);break;
  case 'light': plan.parry=430+g*180;add(145,12,78,'forward',5);break;
  case 'dark': plan.phase=320+g*125;plan.step=-(24+g*7);add(170,16,92,'forward',5);break;
  case 'necromancer': add(520-g*70,24,28+f*7,'spot',15);break;
  case 'summoner': for(const at of [220,540,860])add(at,6,64+g*14,'near',3);break;
 }
 return plan;
}
export type DisciplineFx={kind:Discipline;x:number;y:number;at:number;face:number;impact:boolean};
export function drawDisciplineFx(c:CanvasRenderingContext2D,fx:DisciplineFx,now:number,reduced:boolean){
 const age=now-fx.at;if(age<0||age>=620)return;
 const p=age/620,{color,edge}=disciplines[fx.kind];
 const extent=reduced?.45:.75+p;
 const rect=(x:number,y:number,w:number,h:number,ink:string)=>{c.fillStyle=ink;c.fillRect(Math.round(x*extent),Math.round(y*extent),w,h);};
 c.save();c.translate(Math.round(fx.x),Math.round(fx.y));c.scale(fx.face,1);
 c.globalAlpha=(1-p)*.78;c.strokeStyle=color;c.lineWidth=fx.impact?2:1;
 switch(fx.kind){
  case 'earth': for(let i=0;i<6;i++)rect(i*9-9,-(i%3)*4,6,9+i%3*2,i%2?edge:color);break;
  case 'water':
   c.beginPath();c.moveTo(-11,-1);c.quadraticCurveTo(10,-27*extent,38*extent,-7);c.stroke();
   for(let i=0;i<5;i++)rect(i*9,-3+i%2*4,5,2,i%2?edge:color);break;
  case 'air':
   for(let i=0;i<3;i++){c.beginPath();c.ellipse(5,-i*10,11+i*4,4+i,0,0,Math.PI*2);c.stroke();}break;
  case 'fire': for(let i=0;i<7;i++){rect(i*6-12,-3-i%3*6,5,9,i%2?edge:color);if(!reduced)rect(i*6-11,-14-i%3*7,2,4,color);}break;
  case 'light': c.beginPath();c.moveTo(-16,0);c.lineTo(0,-21);c.lineTo(16,0);c.lineTo(0,16);c.closePath();c.stroke();rect(-2,-7,4,13,color);break;
  case 'dark': for(let i=0;i<5;i++)rect(i*11-19,-14+i%2*10,9,5,i%2?color:edge);c.strokeRect(-13,-13,16,18);break;
  case 'necromancer': rect(-12,2,24,3,edge);rect(-8,-16,16,14,edge);rect(-5,-17,10,8,color);rect(-3,-14,2,2,'#202834');rect(2,-14,2,2,'#202834');rect(-5,-5,10,4,color);break;
  case 'summoner':
   for(let i=0;i<3;i++){const angle=i*2.1+(reduced?0:p*4);const x=Math.cos(angle)*20,y=Math.sin(angle)*10-6;rect(x-5,y-3,10,6,edge);rect(x-3,y-2,6,4,color);}break;
 }
 c.restore();
}
