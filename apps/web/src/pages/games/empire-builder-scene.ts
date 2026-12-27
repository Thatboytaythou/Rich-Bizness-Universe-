import {SIZE,WIDTH,BUILDINGS,armyPath,attackPath,adjacent,forecast,terrain,type State,type Action,type Faction,type Unit} from './empire-builder-engine';
type Point={x:number;y:number};
type EventKind='construction'|'upgrade'|'march'|'battle'|'harvest'|'research'|'recruit'|'trade'|'rival';
export type CityEvent={kind:EventKind;tile:number;path:number[];title:string;faction:'player'|'enemy';won?:boolean;strength?:number;defense?:number;losses?:number};
const owned=(s:State,i:number)=>s.board[i]?.owner==='player';
export function cityEvents(before:State,after:State,action?:Action):CityEvent[]{
 const events:CityEvent[]=[];
 const add=(kind:EventKind,tile:number,title:string,path:number[]=[tile],faction:'player'|'enemy'='player')=>events.push({kind,tile,title,path,faction});
 if(action?.type==='attack'){
  const f=forecast(before,action.tile,action.tactic);
  if(f){events.push({kind:'battle',tile:action.tile,path:attackPath(before,action.tile),title:after.board[action.tile]?.owner==='player'?'VICTORY • '+BUILDINGS[before.board[action.tile]!.type as keyof typeof BUILDINGS].name:'ASSAULT REPELLED',faction:'player',won:after.board[action.tile]?.owner==='player',strength:f.strength,defense:f.defense,losses:Math.max(0,before.army-after.army)});}
 }else if(action?.type==='march')add('march',action.tile,'ARMY DEPLOYED',armyPath(before,action.tile));
 else if(action?.type==='trade'){const market=after.board.findIndex(t=>t.owner==='player'&&t.type==='market');add('trade',after.capital,'TRADE CARAVAN DELIVERED',armyPath({...after,armyPosition:market},after.capital));}
 else if(action?.type==='recruit')add('recruit',after.armyPosition,'REINFORCEMENTS ARRIVE',armyPath(after,after.board.findIndex(t=>t.owner==='player'&&t.type==='barracks')).reverse());
 else if(action?.type==='research')add('research',after.board.findIndex(t=>t.owner==='player'&&t.type==='lab'),'TECHNOLOGY RESEARCHED');
 if(after.turn>before.turn)add('harvest',after.capital,'HARVEST • TREASURY COLLECTED');
 for(let i=0;i<SIZE;i++){
  const a=before.board[i]!,b=after.board[i]!;
  if(a.owner==='neutral'&&b.owner!=='neutral')add('construction',i,b.owner==='player'?'DISTRICT CONSTRUCTED':'RIVAL EXPANSION',[i],b.owner);
  else if(a.owner===b.owner&&a.level<b.level)add('upgrade',i,'DISTRICT UPGRADED',[i],b.owner==='enemy'?'enemy':'player');
  else if(a.owner==='player'&&b.owner==='enemy'){const from=adjacent(i).find(j=>before.board[j]?.owner==='enemy'||after.board[j]?.owner==='enemy');add('rival',i,'RIVAL CAPTURED DISTRICT '+(i+1),from===undefined?[i]:[from,i],'enemy');}
  else if(!action&&a.owner==='enemy'&&b.owner==='player'){const f=forecast(before,i);events.push({kind:'battle',tile:i,path:attackPath(before,i),title:'DISTRICT CONQUERED',faction:'player',won:true,strength:f?.strength??0,defense:f?.defense??0,losses:Math.max(0,before.army-after.army)});}
 }
 if(!action&&before.armyPosition!==after.armyPosition&&!events.some(e=>e.kind==='battle'))add('march',after.armyPosition,'ARMY DEPLOYED',armyPath(before,after.armyPosition));
 if(!action&&after.army>before.army)add('recruit',after.armyPosition,'REINFORCEMENTS ARRIVE');
 if(!action&&after.research.length>before.research.length)add('research',after.board.findIndex(t=>t.owner==='player'&&t.type==='lab'),'TECHNOLOGY RESEARCHED');
 return events.filter(e=>e.tile>=0&&e.tile<SIZE).slice(0,8);
}
const ease=(t:number)=>t*t*(3-2*t);
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const palette=(f:'player'|'enemy')=>f==='player'?{cloak:'#46b88a',light:'#bbe8b7',dark:'#174b42'}:{cloak:'#c65a4e',light:'#ffbc9a',dark:'#683337'};
const colorResource={bank:'#f5d479',farm:'#b5df7d',mine:'#8bd8e4',mill:'#b5df7d',forge:'#f6a866',market:'#f1c77d',lab:'#b5d4f8'};
function ellipse(c:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,color:string){c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fill();}
function line(c:CanvasRenderingContext2D,points:Point[],color:string,width:number){if(points.length<2)return;c.strokeStyle=color;c.lineWidth=width;c.lineCap='round';c.lineJoin='round';c.beginPath();c.moveTo(points[0]!.x,points[0]!.y);for(const p of points.slice(1))c.lineTo(p.x,p.y);c.stroke();}
function humanoid(c:CanvasRenderingContext2D,x:number,y:number,s:number,f:'player'|'enemy',phase:number,face=1,kind:Unit|'worker'='infantry',strike=0){
 const p=palette(f),step=Math.sin(phase)*2,dy=Math.cos(phase)*.4;c.save();c.translate(x,y);c.scale(s*face,s);
 ellipse(c,0,1.2,4.2,1.35,'#09151095');c.translate(0,dy);
 if(kind==='siege'){c.fillStyle='#5e4328';c.fillRect(-5,-5,10,4);ellipse(c,-3,0,2.4,2.4,'#242822');ellipse(c,3,0,2.4,2.4,'#242822');line(c,[{x:-2,y:-5},{x:5,y:-10-strike*2}],'#c7a777',2.8);ellipse(c,5,-10-strike*2,1.8,1.8,'#b4b19b');c.restore();return;}
 if(kind==='cavalry'){ellipse(c,-.5,-3,5.5,3.2,'#755337');ellipse(c,4.6,-5,2.1,2.8,'#9a7550');for(const i of [-3,3])line(c,[{x:i,y:-2},{x:i+Math.sin(phase+i)*2,y:2}],'#3b2922',1.5);c.translate(0,-4);}
 else{line(c,[{x:-1.35,y:-3},{x:-1.5+step,y:0}],'#253137',1.4);line(c,[{x:1.35,y:-3},{x:1.5-step,y:0}],'#253137',1.4);}
 c.fillStyle=kind==='worker'?'#bd9a65':p.cloak;c.beginPath();c.moveTo(-2.5,-8);c.lineTo(2.5,-8);c.lineTo(3.2,-3);c.lineTo(-3.1,-3);c.fill();
 line(c,[{x:-2.4,y:-7.5},{x:0,y:-6.7},{x:2.4,y:-7.5}],p.light,.9);
 ellipse(c,0,-10.1,2.1,2.4,'#d6b18c');c.fillStyle=kind==='worker'?'#8d6b43':'#b8c5bd';c.beginPath();c.arc(0,-10.7,2.4,Math.PI,0);c.fill();
 line(c,[{x:2,y:-7},{x:3.7+strike*2,y:-5}],p.dark,1.6);
 if(kind==='worker'){line(c,[{x:3.5,y:-5},{x:5,y:-2}],'#c1a473',1.2);c.fillStyle='#b9a185';c.fillRect(4.3,-2.8,2,1.2);}
 else{ellipse(c,-2.5,-5.4,2.1,2.9,p.dark);line(c,[{x:3.5,y:-5},{x:4.5+strike*5,y:-10+strike*4}],'#e8e3c7',1);ellipse(c,-2.4,-5.5,.8,.8,p.light);}
 c.restore();
}
function wagon(c:CanvasRenderingContext2D,x:number,y:number,s:number,phase:number){
 c.save();c.translate(x,y);c.scale(s,s);ellipse(c,0,1,7,2,'#06120d88');ellipse(c,5,-2.5,3,2.3,'#936d45');line(c,[{x:4,y:-2},{x:4+Math.sin(phase),y:1}],'#5c3829',1.2);c.fillStyle='#654828';c.fillRect(-6,-6,8,5);c.fillStyle='#d6a95d';c.fillRect(-5,-5,6,3);ellipse(c,-4,0,2,2,'#292c24');ellipse(c,0,0,2,2,'#292c24');c.restore();
}
function spark(c:CanvasRenderingContext2D,x:number,y:number,phase:number,r:number,color:string,count=10){c.save();c.globalAlpha=1-phase;for(let i=0;i<count;i++){const a=i*Math.PI*2/count,d=r*(phase+.12);line(c,[{x:x+Math.cos(a)*d,y:y+Math.sin(a)*d*.6},{x:x+Math.cos(a)*(d+3),y:y+Math.sin(a)*(d+3)*.6}],color,1.4);}c.restore();}
function text(c:CanvasRenderingContext2D,label:string,x:number,y:number,size:number,color='#fbeab4'){c.font='700 '+size+'px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';c.strokeStyle='#111d19';c.lineWidth=2;c.strokeText(label,x,y);c.fillStyle=color;c.fillText(label,x,y);}
export function createLivingCity(canvas:HTMLCanvasElement,board:HTMLElement){
 const context=canvas.getContext('2d');if(!context){canvas.dataset.sceneActive='false';return {update:(_s:State,_a:boolean)=>{},play:(_e:CityEvent[])=>{},destroy:()=>{}};}const ctx:CanvasRenderingContext2D=context;
 let current:State|null=null,active=false,visible=true,disposed=false,raf=0,last=0,frames=0,width=0,height=0,points:Point[]=[],cell=0,delay=0;
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');let effects:{event:CityEvent;start:number;duration:number}[]=[];
 const observer=new ResizeObserver(()=>{resize();draw(performance.now());schedule();});observer.observe(board);
 const visibility=new IntersectionObserver(e=>{visible=e[0]?.isIntersecting??false;if(visible)schedule();else stop();});visibility.observe(board);
 const visibilityChange=()=>{if(document.hidden)stop();else schedule();};document.addEventListener('visibilitychange',visibilityChange);
 const reducedChange=()=>{stop();draw(performance.now());schedule();};reduce.addEventListener('change',reducedChange);
 function resize(){const bounds=board.getBoundingClientRect();width=Math.max(1,bounds.width);height=Math.max(1,bounds.height);const dpr=Math.min(devicePixelRatio||1,1.5,Math.sqrt(420000/(width*height)));canvas.width=Math.max(1,Math.floor(width*dpr));canvas.height=Math.max(1,Math.floor(height*dpr));canvas.style.width=width+'px';canvas.style.height=height+'px';points=Array.from(board.querySelectorAll<HTMLElement>('[data-tile]')).map(el=>{const r=el.getBoundingClientRect();return {x:r.left-bounds.left+r.width/2,y:r.top-bounds.top+r.height/2};});cell=points.length>1?Math.abs(points[1]!.x-points[0]!.x):width/WIDTH;canvas.dataset.pixelBudget=String(canvas.width*canvas.height);}
 function stop(){if(raf)cancelAnimationFrame(raf);raf=0;}
 function schedule(){if(!raf&&!disposed&&visible&&!document.hidden&&!reduce.matches&&(active||effects.length))raf=requestAnimationFrame(t=>{raf=0;if(t-last>=30){last=t;draw(t);}schedule();});}
 function pos(path:number[],progress:number):Point|null{const a=path.map(i=>points[i]).filter((p):p is Point=>!!p);if(!a.length)return null;if(a.length===1)return a[0]!;const d=Math.min(a.length-1-.0001,Math.max(0,progress)*(a.length-1)),i=Math.floor(d),f=d-i;return {x:mix(a[i]!.x,a[i+1]!.x,f),y:mix(a[i]!.y,a[i+1]!.y,f)};}
 function sceneBattle(e:CityEvent,f:number){
  const panelW=width-12,panelH=Math.min(132,height*.52),x=6,y=height-panelH-6,center=x+panelW/2;
  ctx.save();ctx.beginPath();ctx.roundRect(x,y,panelW,panelH,4);ctx.clip();
  const sky=ctx.createLinearGradient(0,y,0,y+panelH);sky.addColorStop(0,'#293e40');sky.addColorStop(.48,'#ad9770');sky.addColorStop(1,'#384b36');ctx.fillStyle=sky;ctx.fillRect(x,y,panelW,panelH);
  ctx.fillStyle='#3e5247';ctx.beginPath();ctx.moveTo(x,y+panelH*.52);for(let i=0;i<=10;i++)ctx.lineTo(x+panelW*i/10,y+panelH*(.33+.1*Math.sin(i*2.1)));ctx.lineTo(x+panelW,y+panelH);ctx.lineTo(x,y+panelH);ctx.fill();
  ctx.fillStyle='#6f7250';ctx.fillRect(x,y+panelH*.72,panelW,panelH*.28);line(ctx,[{x,y:y+panelH*.78},{x:x+panelW,y:y+panelH*.78}],'#d6bc7680',1);
  // Enemy fort is a front-facing original battlefield silhouette.
  ctx.fillStyle='#43504a';ctx.fillRect(x+panelW*.69,y+panelH*.39,panelW*.24,panelH*.25);for(let j=0;j<5;j++)ctx.fillRect(x+panelW*(.69+j*.05),y+panelH*.33,panelW*.028,panelH*.11);
  ctx.fillStyle='#9d7054';ctx.fillRect(x+panelW*.725,y+panelH*.47,panelW*.055,panelH*.17);ctx.fillStyle='#333a36';ctx.fillRect(x+panelW*.8,y+panelH*.46,panelW*.04,panelH*.14);
  const march=ease(Math.min(1,f/.42)),clash=f>.4&&f<.78,retreat=f>.78?ease((f-.78)/.22):0;
  const left=mix(x+panelW*.12,center-18,march)-(e.won?0:retreat*panelW*.2),right=mix(x+panelW*.87,center+17,march)+(e.won?retreat*panelW*.22:0);
  for(let i=0;i<4;i++){const depth=i%2*8;humanoid(ctx,left-i*11,y+panelH*.78+depth,1.65,'player',f*35+i,1,i===3&&current?.units.siege?'siege':i===2&&current?.units.cavalry?'cavalry':'infantry',clash?Math.max(0,Math.sin(f*50+i)):0);humanoid(ctx,right+i*11,y+panelH*.78+depth,1.65,'enemy',f*35+i,-1,'infantry',clash?Math.max(0,Math.sin(f*47+i)):0);}
  if(clash){spark(ctx,center,y+panelH*.69,(f*11)%1,24,'#ffe7a0',13);spark(ctx,center+8,y+panelH*.79,(f*7)%1,21,'#ee825d',8);}
  ctx.fillStyle='#111c19db';ctx.fillRect(x,y,panelW,23);text(ctx,f<.4?'ARMY ADVANCING':f<.78?'DISTRICT CLASH':e.title,center,y+12,11);
  text(ctx,'FORCE '+(e.strength??0)+'  •  DEFENCE '+(e.defense??0)+'  •  LOSSES '+(e.losses??0),center,y+panelH-9,9);
  ctx.restore();ctx.strokeStyle='#e3c17d';ctx.lineWidth=1.5;ctx.beginPath();ctx.roundRect(x,y,panelW,panelH,4);ctx.stroke();
 }
 function draw(now:number){
  if(!current||disposed)return;if(!points.length)resize();if(!points.length)return;ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);ctx.clearRect(0,0,width,height);
  const scale=Math.max(.58,Math.min(1.65,cell/48)),time=reduce.matches||!active?0:now/1000;let workers=0;
  for(let i=0;i<SIZE;i++){const tile=current.board[i]!,p=points[i];if(!p)continue;
   if(terrain(i)==='river'){for(let j=0;j<2;j++){const flow=(time*.38+j*.52+i*.11)%1;ctx.globalAlpha=.18+.16*Math.sin(flow*Math.PI);line(ctx,[{x:p.x-cell*.43+flow*cell*.6,y:p.y-cell*.27+j*cell*.18},{x:p.x-cell*.18+flow*cell*.6,y:p.y-cell*.15+j*cell*.18}],'#a3e3d5',.75*scale);ctx.globalAlpha=1;}}
   if(tile.owner==='neutral'||tile.type==='empty')continue;
   const f=tile.owner,resource=colorResource[tile.type as keyof typeof colorResource];
   if(resource){workers++;const theta=time*(.9+i%4*.1)+i*1.7;humanoid(ctx,p.x+Math.cos(theta)*cell*.26,p.y+cell*.29+Math.sin(theta)*cell*.12,scale*.7,f,theta*8,Math.sin(theta)>0?1:-1,'worker');if(tile.type==='market'||tile.type==='bank')wagon(ctx,p.x+Math.sin(theta)*cell*.28,p.y+cell*.34,scale*.61,time*7);if(tile.type==='forge'){for(let j=0;j<3;j++){const u=(time*.55+j/3)%1;ctx.globalAlpha=.35*(1-u);ellipse(ctx,p.x+cell*.19+u*5,p.y-cell*(.31+u*.32),1.6+u*3,1.4+u*2,'#e0d7b5');ctx.globalAlpha=1;}}}
   if(tile.type==='tower'||tile.type==='hq'||tile.type==='outpost'){const wind=Math.sin(time*5+i)*cell*.035;line(ctx,[{x:p.x+cell*.29,y:p.y-cell*.3},{x:p.x+cell*.29,y:p.y-cell*.46}],'#d7bc83',.8);ctx.fillStyle=palette(f).cloak;ctx.beginPath();ctx.moveTo(p.x+cell*.29,p.y-cell*.46);ctx.lineTo(p.x+cell*.44+wind,p.y-cell*.42);ctx.lineTo(p.x+cell*.29,p.y-cell*.37);ctx.fill();}
  }
  const moving=effects.some(x=>['march','battle'].includes(x.event.kind)&&now>=x.start&&now<x.start+x.duration);
  const player=points[current.armyPosition];if(player&&current.army>0&&!moving){const kinds:Unit[]=[...Array(Math.min(4,current.units.infantry)).fill('infantry'),...Array(Math.min(2,current.units.cavalry)).fill('cavalry'),...Array(Math.min(2,current.units.siege)).fill('siege')];for(const [j,k] of kinds.entries())humanoid(ctx,player.x+((j%4)-1.5)*cell*.15,player.y+cell*.38+Math.floor(j/4)*cell*.095,scale*.83,'player',time*5+j,1,k);ctx.fillStyle='#172a20';ctx.fillRect(player.x-cell*.19,player.y+cell*.39,cell*.38,8*scale);text(ctx,String(current.army),player.x,player.y+cell*.39+4*scale,7*scale);}
  const rivalTile=current.board[current.rivalCapital]?.owner==='enemy'?current.rivalCapital:current.board.findIndex(t=>t.owner==='enemy'&&t.type==='barracks');
  const enemy=points[rivalTile];if(enemy&&current.enemyArmy>0)for(let j=0;j<Math.min(4,current.enemyArmy);j++)humanoid(ctx,enemy.x+(j-1.5)*cell*.16,enemy.y+cell*.36,scale*.75,'enemy',time*4+j,-1);
  if(!reduce.matches){
   for(const fx of effects){if(now<fx.start)continue;const f=Math.min(1,(now-fx.start)/fx.duration),e=fx.event,p=points[e.tile];if(!p||f>=1)continue;
    if(e.kind==='march'||e.kind==='battle'||e.kind==='rival'){const q=pos(e.path,ease(Math.min(1,f/.62)));if(q){line(ctx,e.path.map(i=>points[i]!).filter(Boolean),e.faction==='player'?'#a9e5ac9e':'#e999789e',1.6*scale);for(let j=0;j<4;j++)humanoid(ctx,q.x+(j-1.5)*5*scale,q.y+j%2*4*scale,scale*1.05,e.faction,f*45+j,1,'infantry');}if(e.kind==='battle')sceneBattle(e,f);else if(f>.62)spark(ctx,p.x,p.y,(f-.62)/.38,cell*.6,'#e9c87f');}
    else if(e.kind==='construction'||e.kind==='upgrade'){ctx.save();ctx.globalAlpha=1-f;ctx.strokeStyle='#f4d38c';ctx.lineWidth=1.3*scale;ctx.strokeRect(p.x-cell*.4,p.y-cell*.4,cell*.8,cell*.8);for(let k=0;k<3;k++)line(ctx,[{x:p.x-cell*.36,y:p.y+cell*.3-k*cell*.19},{x:p.x+cell*.34,y:p.y+cell*.3-k*cell*.19}],'#d4ae67',1.1);humanoid(ctx,p.x-cell*.22,p.y+cell*.32,scale,'player',f*30,1,'worker');ctx.restore();spark(ctx,p.x,p.y-cell*.07,f,cell*.72,'#ffe9ad',14);}
    else if(e.kind==='harvest'){for(let i=0;i<SIZE;i++){const t=current.board[i]!,color=colorResource[t.type as keyof typeof colorResource];if(t.owner!=='player'||!color)continue;const route=armyPath({...current,armyPosition:i},current.capital);const q=pos(route,f);if(q)wagon(ctx,q.x,q.y,scale*.8,f*45);}}
    else if(e.kind==='trade'||e.kind==='recruit'){const q=pos(e.path,ease(f));if(q){if(e.kind==='trade')wagon(ctx,q.x,q.y,scale*1.1,f*50);else for(let j=0;j<3;j++)humanoid(ctx,q.x+(j-1)*4*scale,q.y,scale,'player',f*40+j);}}
    else if(e.kind==='research'){spark(ctx,p.x,p.y,f,cell*.8,'#b2e9ff',18);}
    if(e.kind!=='battle'&&e.kind!=='harvest'&&f<.95){ctx.globalAlpha=Math.min(1,(1-f)*4);text(ctx,e.kind==='construction'?'BUILD':e.kind==='upgrade'?'UPGRADE':e.kind==='rival'?'RIVAL':e.kind==='march'?'MARCH':e.kind.toUpperCase(),p.x,p.y-cell*.36-f*7,8*scale);ctx.globalAlpha=1;}
   }
  }
  effects=effects.filter(x=>now<x.start+x.duration);canvas.dataset.sceneFrames=String(++frames);canvas.dataset.sceneWorkers=String(workers);canvas.dataset.sceneArmyTile=String(current.armyPosition);canvas.dataset.sceneActive=String(active&&!reduce.matches&&visible&&!document.hidden);
 }
 function update(s:State,isActive:boolean){current=s;active=isActive;if(!active){effects=[];stop();}if(!points.length)resize();draw(performance.now());schedule();}
 function play(events:CityEvent[]){if(!events.length||reduce.matches||disposed)return;const now=performance.now();delay=0;for(const event of events){const duration=event.kind==='battle'?2100:event.kind==='march'?1050:1100;effects.push({event,start:now+delay,duration});delay+=event.kind==='battle'?duration:140;}effects=effects.slice(-10);canvas.dataset.sceneEvent=events[0]!.kind;draw(now);schedule();}
 function destroy(){disposed=true;stop();observer.disconnect();visibility.disconnect();document.removeEventListener('visibilitychange',visibilityChange);reduce.removeEventListener('change',reducedChange);}
 return {update,play,destroy};
}
