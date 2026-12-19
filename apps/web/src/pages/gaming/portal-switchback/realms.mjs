export const REALMS=Object.freeze([
 Object.freeze({id:'city',name:'Rooftop Launch',short:'Rooftops',at:0,palette:0}),
 Object.freeze({id:'cloud',name:'Cloud Ruins',short:'Ruins',at:12,palette:3}),
 Object.freeze({id:'orbit',name:'Orbital Tunnel',short:'Orbit',at:23,palette:1}),
 Object.freeze({id:'sea',name:'Prism Sea',short:'Prism Sea',at:34,palette:4}),
 Object.freeze({id:'vault',name:'Gold Vault',short:'Vault',at:45,palette:2}),
]);
export function realmIndex(t){
 for(let i=REALMS.length-1;i>0;i--)if(t>=REALMS[i].at)return i;
 return 0;
}
export const realmAt=t=>REALMS[realmIndex(t)];
export function approach(t,seconds=3){
 const next=REALMS[realmIndex(t)+1];
 return next&&next.at-t<=seconds?next:null;
}
export const displayProgress=(t,i)=>Math.max(0,Math.min(100,(t-REALMS[i].at)/((REALMS[i+1]?.at??60)-REALMS[i].at)*100));
