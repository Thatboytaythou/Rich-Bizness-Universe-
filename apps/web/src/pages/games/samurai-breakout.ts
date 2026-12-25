export type Burst='fracture'|'shatter'|'crater'|'reversal'|'knockout';
export const WALL_PUSH=19;
export const wallIntent=(gap:number,integrity:number)=>gap>=0&&gap<WALL_PUSH&&integrity===2;
// Called only after the ordinary once-per-round Aura Break passes.
export function reverseLaunch(age:number,gap:number,altitude:number,separation:number){
 return age>=0&&age<=110&&gap<=36&&altitude>=1&&separation<=16;
}
export function drawBurst(c:CanvasRenderingContext2D,kind:Burst,x:number,y:number,face:number,age:number,compact:boolean){
 if(age<0||age>=400)return;
 const t=age/400,q=1-(1-t)**3,fade=(1-t)**1.6;
 const floor=kind==='crater',wall=kind==='fracture'||kind==='shatter',ko=kind==='knockout';
 const ink=ko?'#ff4354':wall?'#ffad40':floor?'#70dfff':'#32ffc4';
 c.save();c.translate(x,y);c.scale(face,1);
 if(ko)c.rotate(-.28);
 if(wall)c.rotate(Math.PI/2);
 c.globalAlpha=fade;c.strokeStyle=ink;c.lineWidth=2;
 c.beginPath();c.ellipse(0,0,8+q*(ko?75:46),3+q*(floor||wall?6:29),0,0,Math.PI*2);c.stroke();
 if(!compact){
  c.lineWidth=.8;c.strokeStyle='#fffae9';
  c.beginPath();c.ellipse(0,0,5+q*36,2+q*(floor||wall?4:24),0,0,Math.PI*2);c.stroke();
 }
 const count=compact?8:kind==='shatter'||ko?26:16;
 for(let i=0;i<count;i++){
  const a=wall||floor?-Math.PI*(i+.5)/count:i*2*Math.PI/count;
  const r=4+q*(18+i*17%29)*(kind==='fracture'?.68:ko?1.55:1);
  const dx=Math.cos(a),dy=Math.sin(a),u=r*dx,v=r*dy+(floor?38*t*t:0);
  if(floor&&v>2)continue;
  const w=i%3===0?2.15:.85,len=(ko||kind==='reversal'?20:8)*(1-t);
  c.fillStyle=i%3===1?'#fffce2':ink;c.beginPath();c.moveTo(u,v);
  c.lineTo(u-dx*len+dy*w,v-dy*len-dx*w);
  c.lineTo(u-dx*len*.7-dy*w,v-dy*len*.7+dx*w);c.closePath();c.fill();
 }
 if(ko){
  c.fillStyle='#fff8da';
  for(const k of [-1,1]){c.beginPath();c.moveTo(k*7,0);c.lineTo(k*100,0);c.lineTo(k*20,3);c.fill();}
 }
 c.restore();
}
