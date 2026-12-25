import {confirmPixelResult,getPixelHistory,getPixelStandings,pixelStandingName,PIXEL_STANDINGS_NOTE} from './samurai-pixel-results';
type Receipt={id:string;owner:string;hp:[number,number];run:number;round:number};
export function createRankingPanel(root:HTMLElement,scope:()=>string){
 const panel=document.createElement('section');panel.className='rs-lobby-part rs-ranking-panel';panel.id='havocStandings';
 panel.innerHTML='<h3>Rift league · casual standings</h3><p class="rs-log" data-rank-note></p><div data-rank-result hidden><strong data-rank-receipt></strong><button class="rs-btn primary" data-rank-confirm>Confirm this result</button><p class="rs-log" data-rank-confirm-status role="status"></p></div><details data-rank-details><summary>Rankings &amp; match history</summary><button class="rs-btn" data-rank-refresh>Refresh standings</button><p class="rs-log" data-rank-status role="status"></p><div class="rs-board" data-rank-board></div><h3>My agreed matches</h3><div class="rs-board" data-rank-history></div></details>';
 const actions=root.querySelector('#pixelStartSlot');if(actions)actions.before(panel);else root.append(panel);
 const $=<T extends HTMLElement=HTMLElement>(q:string)=>panel.querySelector<T>(q)!;
 $('[data-rank-note]').textContent=PIXEL_STANDINGS_NOTE;
 let receipt:Receipt|null=null,generation=0,confirmGeneration=0;
 const confirm=$<HTMLButtonElement>('[data-rank-confirm]'),status=$('[data-rank-confirm-status]'),details=$<HTMLDetailsElement>('[data-rank-details]'),refreshButton=$<HTMLButtonElement>('[data-rank-refresh]');
 const row=(parent:HTMLElement,parts:string[])=>{const element=document.createElement('article');for(const [i,part] of parts.entries()){const child=document.createElement(i===0?'b':i===parts.length-1?'strong':'span');child.textContent=part;element.append(child);}parent.append(element);};
 async function refresh(){
  const token=++generation,owner=scope(),board=$('[data-rank-board]'),history=$('[data-rank-history]'),message=$('[data-rank-status]');
  refreshButton.disabled=true;board.replaceChildren();history.replaceChildren();message.textContent='Loading online records…';
  try{
   const [rank,results]=await Promise.all([getPixelStandings(),getPixelHistory()]);
   if(token!==generation||owner!==scope())return;
   message.textContent=rank.mine?'Your standing: #'+rank.mine.rank+' · '+rank.mine.points+' points':rank.standings.length?'Public casual rankings':'No agreed public results yet.';
   for(const r of rank.standings)row(board,['#'+r.rank,pixelStandingName(r.alias)+(r.mine?' · You':'')+' · '+r.wins+'W '+r.losses+'L '+r.draws+'D',r.points+' pts']);
   if(!results.length)row(history,['No agreed matches yet.']);
   for(const r of results)row(history,[r.outcome.toUpperCase(),pixelStandingName(r.opponent_alias)+' · '+r.my_hp+'–'+r.opponent_hp,r.counted?'Counted':r.queue_kind==='private'?'Private':'Casual']);
  }catch(e){if(token===generation&&owner===scope())message.textContent=e instanceof Error?e.message:'Online records unavailable.';}
  finally{if(token===generation)refreshButton.disabled=false;}
 }
 details.ontoggle=()=>{if(details.open)void refresh();};refreshButton.onclick=()=>void refresh();
 confirm.onclick=async()=>{
  const r=receipt,token=++confirmGeneration;if(!r||r.owner!==scope())return;
  confirm.disabled=true;status.textContent='Submitting your confirmation…';
  try{
   const result=await confirmPixelResult(r.id,r.hp[0],r.hp[1],r.run,r.round);
   if(token!==confirmGeneration||receipt!==r||r.owner!==scope())return;
   status.textContent=result.state==='pending'?'Waiting for the other player to confirm. Tap again to check.':result.state==='agreed'?result.counted?'Both agreed · casual ranking updated.':'Both agreed · match history saved, no ranking points.':result.state==='disputed'?'The players reported different outcomes. No ranking points counted.':'This online room already has an agreed result.';
   confirm.textContent=result.state==='pending'?'Check confirmation':'Result recorded';confirm.disabled=result.state!=='pending';
   if(details.open)void refresh();
  }catch(e){if(token===confirmGeneration&&receipt===r&&r.owner===scope()){status.textContent=e instanceof Error?e.message:'Confirmation unavailable. Try again.';confirm.disabled=false;}}
 };
 return {
  show(next:Receipt){if(receipt?.id===next.id&&receipt.run===next.run&&receipt.round===next.round)return;receipt=next;confirmGeneration++;$('[data-rank-result]').hidden=false;$('[data-rank-receipt]').textContent='Final health · '+Math.round(next.hp[0])+'–'+Math.round(next.hp[1]);confirm.textContent='Confirm this result';confirm.disabled=false;status.textContent='Confirm only if this matches the fight you played.';},
  clear(){receipt=null;confirmGeneration++;$('[data-rank-result]').hidden=true;status.textContent='';},
  reset(){receipt=null;generation++;confirmGeneration++;$('[data-rank-result]').hidden=true;details.open=false;status.textContent='';$('[data-rank-board]').replaceChildren();$('[data-rank-history]').replaceChildren();$('[data-rank-status]').textContent='';refreshButton.disabled=false;}
 };
}
