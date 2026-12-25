import type {Form} from './samurai-stage-three.ts'
import {paintDragon} from './samurai-summon-art.ts'
type C=CanvasRenderingContext2D
const colors={
 fire:['#fff3a3','#ff8522','#9e2032'],water:['#f1ffff','#61deff','#324cc8'],
 air:['#f4ffcb','#42ffd2','#147893'],summoner:['#fff3ec','#ff90f4','#65299a']
} as const
const tau=Math.PI*2
// Local coordinates are anchored at the fighter's feet or the final contact.
export function paintThird(c:C,key:Form,x:number,y:number,face:number,age:number,still:boolean,compact:boolean,contact:boolean){
 if(age<0||age>=960)return
 const [white,light,deep]=colors[key],p=still?.32:age/960
 const grow=1-(1-Math.min(1,p*4+.25))**3,fade=Math.min(1,(960-age)/320)
 c.save();c.translate(x,y);c.scale(face,1);c.globalAlpha*=fade;c.lineJoin='round'
 const line=(ink:string,w:number)=>{c.strokeStyle=ink;c.lineWidth=w;c.stroke()}
 const leaf=(X:number,Y:number,dx:number,dy:number,width:number)=>{
  const f=width/(Math.hypot(dx,dy)||1),a=-dy*f,b=dx*f
  c.beginPath();c.moveTo(X,Y);c.lineTo(X+dx*.34+a,Y+dy*.34+b);c.lineTo(X+dx,Y+dy)
  c.lineTo(X+dx*.6-a,Y+dy*.6-b);c.closePath();c.fillStyle=deep;c.fill();line(light,1)
  c.beginPath();c.moveTo(X,Y);c.lineTo(X+dx*.34+a,Y+dy*.34+b);c.lineTo(X+dx,Y+dy)
  c.fillStyle=light;c.fill();c.beginPath();c.moveTo(X,Y);c.lineTo(X+dx*.9,Y+dy*.9);line(white,.9)
 }
 const arc=(X:number,Y:number,r:number,h:number,a:number,tilt:number)=>{
  c.beginPath();c.ellipse(X,Y,r,h,tilt,a,a+4.55);line(deep,3.5);line(light,2);line(white,.75)
 }
 if(!contact){
  // Crest and mantles sit behind the character to preserve face and hand detail.
  const flap=Math.sin(p*tau*1.6)*5
  for(const side of [-1,1]){
   for(let i=0;i<(compact?3:5);i++){
    const dx=key==='air'?47-i*5:key==='fire'?(i%2?21:34)-i:key==='water'?20-i*2:15+i*3
    const dy=key==='water'?-36+i*11:key==='air'?-30+i*12:key==='summoner'?-36+i*10:-25+i*10
    leaf(side*8,-26+i*2,side*dx*grow,(dy+flap)*grow,key==='air'?4:5)
   }
  }
  if(key==='summoner')for(let i=0;i<5;i++){
   const theta=i*tau/5+p*3;arc(Math.cos(theta)*29,-27+Math.sin(theta)*25,5,5,theta,0)
  }
  if(key==='fire')for(const side of [-1,1])leaf(side*6,-39,side*9,-21*grow,4)
  else if(key==='air')arc(0,-51,17,4,p*7,.05)
  else for(let i=-2;i<=2;i++)leaf(i*4,-45,i*2,-(i%2?8:13)*grow,2.5)
  arc(0,-2,26,5,p*6,0)
 }else if(key==='fire'){
  const a=p*4.4
  arc(0,-25,38*grow,29*grow,a,-.6)
  c.save();c.translate(9+Math.sin(a)*14,-18-grow*28);c.rotate(-1.12+p*1.5)
  paintDragon(c,0,0,1,grow,p*8,still,compact);c.restore()
 }else if(key==='water'){
  for(let i=-3;i<=3;i++){
   if(!i||compact&&Math.abs(i)===2)continue
   leaf(i*4,1,i*9*grow,-(73-12*Math.abs(i))*grow,8)
  }
  for(let i=0;i<3;i++)arc(0,-7-i*12,30-i*4,6,p*8+i*2,i%2?.22:-.22)
 }else if(key==='air'){
  for(let i=0;i<(compact?4:7);i++){
   const yy=(i*11+p*68)%78
   arc(0,-yy,9+yy*.42*grow,5+yy*.04,p*11+i,-.29)
  }
  for(const side of [-1,1])leaf(0,-12,side*37*grow,-57*grow,3)
 }else{
  // Four spectral fox masks dive inward on the slam.
  const a=p*5
  for(let i=0;i<4;i++){
   const X=Math.cos(a+i*tau/4)*(44-17*p),Y=-33+Math.sin(a+i*tau/4)*19+13*p
   leaf(X,Y+10,-10,-23,5);leaf(X,Y+10,10,-23,5)
   c.fillStyle=white;c.fillRect(X-6,Y-5,12,10);c.fillStyle=deep
   c.fillRect(X-5,Y,4,2);c.fillRect(X+1,Y,4,2)
  }
  arc(0,-3,44*grow,7,a,0);arc(0,-7,30*grow,5,-a,.12)
 }
 if(!compact&&!still)for(let i=0;i<14;i++){
  const a=i*2.4+p,rad=(contact?44:32)*grow
  c.fillStyle=i%2?light:white
  c.fillRect(Math.round(Math.cos(a)*rad),Math.round(-25+Math.sin(a)*rad*.65-p*18),1.6,3)
 }
 c.restore()
}
