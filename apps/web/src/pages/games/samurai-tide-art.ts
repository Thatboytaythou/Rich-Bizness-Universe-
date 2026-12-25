import {tideEffects,tideSchools,type Tide,type TideWire} from './samurai-tide.ts';
export function drawTide(c:CanvasRenderingContext2D,state:Tide,t:number,x:number,y:number,floor:number,still:boolean,compact=false){
 const tau=2*Math.PI
 function line(col:string,w:number){c.strokeStyle=col;c.lineWidth=w;c.stroke()}
 function ring(X:number,Y:number,r:number,h:number,col:string,w=1){
  c.beginPath();c.ellipse(X,Y,r,h,0,0,tau);line(col,w)
 }
 if(t<state.until){
  c.save();c.translate(x,floor-y)
  const u=still?0:(t%600)/600
  ring(0,0,18+u*6,3,'#48bfff',1.6)
  ring(0,-1,15,2,'#edffff')
  for(let i=0;i<(compact?5:10);i++){
   const h=((i*.37+u)%1)
   c.fillStyle=i%2?'#a2faff':'#449aff';c.fillRect((i%2?1:-1)*(12+5*Math.sin(i*4)),1-18*h,1.5,3)
  }
  c.font='bold 7px monospace';c.textAlign='center';c.fillStyle='#0e2835';c.fillRect(-19,5,38,10);c.fillStyle='#c5faff';c.fillText('TIDE '+Math.ceil((state.until-t)/1000)+'s',0,12);
  c.restore()
 }
 const b=state.burst
 if(!b||t<b.at||t-b.at>=520)return
 const life=(t-b.at)/520,u=still?.34:life,q=1-(1-u)**3,col=tideEffects[b.kind].color
 c.save();c.translate(b.x,floor-b.y);c.globalAlpha=Math.min(1,(1-life)*1.9)
 c.lineJoin='round';c.lineCap='round'
 ring(0,0,12+q*40,3+q*4,'#87edff',2)
 if(b.kind==='light'){
  for(let i=-2;i<=2;i++){
   const X=i*18*q
   c.beginPath();c.moveTo(0,0)
   for(let j=1;j<=8;j++)c.lineTo(X*j/8+6*Math.sin(i*5+j*8+Math.floor(u*9)),(-70+14*Math.abs(i))*j/8)
   line('#297dff99',7);line(col,3);line('#ffffff',1.2)
  }
 }else if(b.kind==='fire'){
  for(let i=-5;i<=5;i+=compact?2:1){
   const X=i*7*q,Y=-(12+q*(54-6*Math.abs(i)))
   c.beginPath();c.moveTo(i*2,0);c.quadraticCurveTo(X-8,Y*.6,X,Y)
   line('#ff561ca0',6);line(col,3);line('#fff6b4',1)
   for(let j=0;j<(compact?1:3);j++){
    const r=3+q*(6+j)
    c.fillStyle=j?'#defaff5a':'#ffffffbc';c.beginPath()
    c.arc(X+Math.sin(i*8+j)*6,Y-j*6,r,0,tau);c.fill()
   }
  }
 }else if(b.kind==='air'||b.kind==='dark'){
  for(let i=0;i<7;i++){
   const r=(b.kind==='air'?i+1:7-i)*4+6
   c.beginPath();c.ellipse(0,-q*i*9,r,5,i*.07,u*9+i,u*9+i+4.7)
   line(col,3);line('#fff',.75)
  }
 }else{
  for(let i=-4;i<=4;i+=compact?2:1){
   const X=i*9*q,Y=-q*(28+16*Math.cos(i*3))
   c.beginPath();c.moveTo(X,0)
   if(b.kind==='earth')c.bezierCurveTo(X+14,-10,X-13,Y,X*.4,Y)
   if(b.kind==='water'){c.lineTo(X+5,Y);c.lineTo(X-5,0);c.closePath();c.fillStyle='#2e8eff88';c.fill()}
   if(b.kind==='summoner'){c.moveTo(X,Y-18);c.lineTo(X*.6,-8);c.lineTo(X-5,Y-12)}
   if(b.kind==='necromancer'){c.quadraticCurveTo(X*2,Y*.7,X,Y);ring(X,Y,3,4,col)}
   line(col,2.7);line('#fff',.8)
  }
 }
 c.font='bold 9px system-ui';c.textAlign='center';c.strokeStyle='#101626';c.lineWidth=3;c.strokeText(tideEffects[b.kind].name,0,-46-q*10);c.fillStyle=col;c.fillText(tideEffects[b.kind].name,0,-46-q*10);
 c.restore()
}

// Both seats draw the same host-confirmed position and age. The owner index
// identifies the attacking seat, so its mark is drawn on the opposing fighter.
export function paintTides(c:CanvasRenderingContext2D,wire:readonly TideWire[],actors:readonly {x:number;y:number}[],now:number,floor:number,still:boolean,compact:boolean,elapsed=0){
 for(const [side,remaining,kind,x,y,age] of wire){
  const target=actors[side===0?1:0];if(!target)continue;
  const until=now+Math.max(0,remaining*100-elapsed),burst=kind>=0&&tideSchools[kind]?{kind:tideSchools[kind]!,x,y,at:now-age*10-elapsed}:null;
  drawTide(c,{until,ready:0,source:'',burst},now,target.x,target.y,floor,still,compact);
 }
}
