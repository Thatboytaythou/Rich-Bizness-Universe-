/** Fictional arcade economy only. No real trades, funds, or investment data. */
export type Quote={key:string;name:string;price:number;history:number[];vol:number};
export type Holding={qty:number;avg:number};
export type Rival={id:string;name:string;style:'momentum'|'value'|'balanced';cash:number;holdings:Record<string,number>;moves:number;last:string};
export type PendingOrder={id:number;asset:string;type:'limit'|'stop';qty:number;trigger:number};
export type TapeEvent={day:number;title:string;detail:string;kind:'news'|'trade'|'mission'|'risk'};
export const initialRivals=():Rival[]=>[
 {id:'onyx',name:'ONYX CAPITAL',style:'momentum',cash:10000,holdings:{},moves:0,last:'Watching momentum'},
 {id:'jade',name:'JADE SYNDICATE',style:'value',cash:10000,holdings:{},moves:0,last:'Scanning discounts'},
 {id:'voss',name:'VOSS EXCHANGE',style:'balanced',cash:10000,holdings:{},moves:0,last:'Building a diversified desk'}
];
export const finite=(v:unknown,fallback=0,min=0,max=1e9)=>typeof v==='number'&&Number.isFinite(v)?Math.max(min,Math.min(max,v)):fallback;
export const rivalWorth=(r:Rival,quotes:Quote[])=>r.cash+quotes.reduce((v,a)=>v+(r.holdings[a.key]??0)*a.price,0);
export const momentum=(a:Quote)=>{const from=a.history.at(-6)??a.price;return (a.price-from)/Math.max(4,from)};
/** Each rival holds its own actual inventory, pays fees and can lose capital. */
export function stepRivals(rivals:Rival[],quotes:Quote[],tick:number,difficulty:number){
 for(let n=0;n<rivals.length;n++){
  const r=rivals[n]!;
  if((tick+n)%(Math.max(2,5-difficulty))!==0)continue;
  const mark=rivalWorth(r,quotes);
  const ranked=[...quotes].sort((a,b)=>{const signal=(q:Quote)=>r.style==='momentum'?momentum(q):r.style==='value'?-momentum(q):-(r.holdings[q.key]??0)*q.price/Math.max(1,mark)+momentum(q)*.25;return signal(b)-signal(a)});
  let chosen=ranked[0]!;
  const weakest=ranked[ranked.length-1]!;
  const overexposed=quotes.find(a=>(r.holdings[a.key]??0)*a.price>mark*(.46-.035*difficulty));
  const sell=overexposed??(momentum(weakest)<-.025&&r.style!=='value'?weakest:null);
  if(sell&&(r.holdings[sell.key]??0)>0){const q=Math.min(r.holdings[sell.key]!,Math.max(1,Math.ceil(r.holdings[sell.key]!*.23)));r.cash+=q*sell.price-Math.min(q*sell.price,Math.max(2,q*sell.price*.005));r.holdings[sell.key]!-=q;r.moves++;r.last='Sold '+q+' '+sell.name;continue;}
  if(r.style==='balanced')chosen=ranked[(tick+n)%Math.min(3,ranked.length)]!;
  const budget=Math.min(r.cash*.25,mark*(.17+.025*difficulty),Math.max(0,mark*.40-(r.holdings[chosen.key]??0)*chosen.price));
  const qty=Math.max(0,Math.floor((budget-2)/(chosen.price*1.005)));
  if(qty>0){const fee=Math.max(2,qty*chosen.price*.005),cost=qty*chosen.price+fee;if(cost<=r.cash){r.cash-=cost;r.holdings[chosen.key]=(r.holdings[chosen.key]??0)+qty;r.moves++;r.last='Bought '+qty+' '+chosen.name;}}
 }
}
export function restoreRivals(raw:unknown,quotes:Quote[]):Rival[]{
 const base=initialRivals();if(!Array.isArray(raw))return base;
 return base.map(r=>{const saved=raw.find(x=>x&&typeof x==='object'&&x.id===r.id);if(!saved)return r;const h=saved.holdings&&typeof saved.holdings==='object'?saved.holdings:{};return {...r,cash:finite(saved.cash,10000),moves:Math.floor(finite(saved.moves)),last:typeof saved.last==='string'?saved.last.slice(0,90):r.last,holdings:Object.fromEntries(quotes.map(a=>[a.key,Math.floor(finite(h[a.key],0,0,100000))]))};});
}
export function restoreOrders(raw:unknown,quotes:Quote[]):PendingOrder[]{
 if(!Array.isArray(raw))return [];const ids=new Set<number>();
 return raw.slice(0,8).flatMap(o=>{if(!o||typeof o!=='object'||!quotes.some(q=>q.key===o.asset)||!['limit','stop'].includes(o.type)||!Number.isSafeInteger(o.id)||o.id<1||ids.has(o.id)||!Number.isSafeInteger(o.qty)||o.qty<1||o.qty>10000||typeof o.trigger!=='number'||!Number.isFinite(o.trigger)||o.trigger<4||o.trigger>1e8)return [];ids.add(o.id);return [{id:o.id,asset:o.asset,type:o.type,qty:o.qty,trigger:o.trigger} as PendingOrder]});
}
export const orderTriggered=(o:PendingOrder,q:Quote)=>q.key===o.asset&&q.price<=o.trigger;
export const campaignGoal=(day:number)=>day<8?{title:'OPENING BELL',target:12000,desc:'Grow your portfolio to 12,000 credits'}:day<16?{title:'SECTOR TAKEOVER',target:15000,desc:'Reach 15,000 credits as rivals expand'}:day<24?{title:'CAPITAL WAR',target:19000,desc:'Build 19,000 credits before the final stretch'}:{title:'CLOSING BELL',target:23000,desc:'Finish the season above the leading rival'};
/** Price candles from actual ticks, rather than fake decorative bars. */
export function candles(history:number[],size=3){
 const bounded=history.slice(-72),result:{open:number;high:number;low:number;close:number;volume:number}[]=[];
 for(let i=0;i<bounded.length;i+=size){const group=bounded.slice(i,i+size),open=group[0]!,close=group.at(-1)!;result.push({open,close,high:Math.max(...group),low:Math.min(...group),volume:group.reduce((n,v,k)=>n+(k?Math.abs(v-group[k-1]!):0),0)});}
 return result;
}
