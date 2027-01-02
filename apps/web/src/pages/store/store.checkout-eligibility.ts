type BagProduct={id:string;price_cents:number|null;currency:string|null;is_digital:boolean|null;fulfillment_type:string|null};
type BagRow={product_id:string;quantity:number;price_cents:number;currency:string};
const amount=(n:number)=>Number.isSafeInteger(n)&&n>0&&n<=99999999;
/** Advisory UI only. The authenticated server still decides eligibility and verifies every amount. */
export function assessStoreBag(rows:BagRow[],products:BagProduct[],catalogReady:boolean){
 if(!catalogReady)return {eligible:false,reason:'Refresh the catalog to verify these products.',invalidIds:[] as string[],refreshIds:[] as string[]};
 if(!rows.length)return {eligible:false,reason:'Add a product to your bag.',invalidIds:[] as string[],refreshIds:[] as string[]};
 if(rows.length>100)return {eligible:false,reason:'This bag exceeds the checkout limit.',invalidIds:[] as string[],refreshIds:[] as string[]};
 const missing=rows.filter(r=>!products.some(p=>p.id===r.product_id)).map(r=>r.product_id);
 if(missing.length)return {eligible:false,reason:'Remove unavailable products before checkout.',invalidIds:missing,refreshIds:[] as string[]};
 const stale=rows.filter(r=>{const p=products.find(p=>p.id===r.product_id)!;return Number(p.price_cents)!==r.price_cents||String(p.currency||'usd').toLowerCase()!==String(r.currency||'usd').toLowerCase()}).map(r=>r.product_id);
 if(stale.length)return {eligible:false,reason:'Refresh changed product prices before checkout.',invalidIds:stale,refreshIds:stale};
 const unsupported=rows.filter(r=>{const p=products.find(p=>p.id===r.product_id)!;return p.is_digital!==true||(p.fulfillment_type??'digital')!=='digital'||String(r.currency).toLowerCase()!=='usd';}).map(r=>r.product_id);
 if(unsupported.length)return {eligible:false,reason:'Online checkout currently supports USD digital products only. Physical and other products cannot be paid for here yet.',invalidIds:unsupported,refreshIds:[] as string[]};
 const total=rows.reduce((sum,r)=>sum+r.quantity*r.price_cents,0);
 if(!amount(total)||total<50||rows.some(r=>!amount(r.price_cents)||!Number.isSafeInteger(r.quantity)||r.quantity<1||r.quantity>99))return {eligible:false,reason:'The bag amount or quantity is not supported.',invalidIds:[] as string[],refreshIds:[] as string[]};
 return {eligible:true,reason:'Digital bag is eligible for a payment availability check.',invalidIds:[] as string[],refreshIds:[] as string[]};
}
