import {createReplayPlayer,listReplays,deleteReplay,type ReplayRecord} from './samurai-match-replay';
const seconds=(ms:number)=>Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0');
export function createReplayPanel(root:HTMLElement,scope:()=>string){
 const dialog=document.createElement('dialog');dialog.className='rs-game-guide rs-replay-dialog';dialog.id='havocReplay';dialog.setAttribute('aria-labelledby','havocReplayTitle');
 dialog.innerHTML='<div class="rs-guide-top"><div><small>HAVOC ARCHIVE · ON THIS DEVICE</small><h2 id="havocReplayTitle">Match replays</h2></div><button class="rs-btn" data-replay-close>Close</button></div><p class="rs-log" data-replay-status>Completed fights are captured from the actual arena. Recovered fights may be partial.</p><div class="rs-board" data-replay-list></div><section data-replay-view hidden><div class="rs-replay-hud"><span data-replay-hp></span><b data-replay-clock></b><span data-replay-aura></span></div><canvas width="384" height="176" aria-label="Recorded Havoc fight"></canvas><label>Replay timeline<input type="range" data-replay-seek min="0" max="0" value="0" step="any"></label><div class="rs-grid"><button class="rs-btn primary" data-replay-play>Play</button><label>Speed <select data-replay-speed><option value="0.5">½×</option><option value="1" selected>1×</option><option value="2">2×</option></select></label><button class="rs-btn" data-replay-delete>Delete local replay</button></div></section>';
 root.append(dialog);
 const $=<T extends HTMLElement=HTMLElement>(q:string)=>dialog.querySelector<T>(q)!;
 const status=$('[data-replay-status]'),view=$('[data-replay-view]'),seek=$<HTMLInputElement>('[data-replay-seek]'),play=$<HTMLButtonElement>('[data-replay-play]');
 let current:ReplayRecord|null=null,owner='',generation=0;
 const player=createReplayPlayer($<HTMLCanvasElement>('canvas'),(f,elapsed,duration,playing)=>{
  $('[data-replay-hp]').textContent='HP '+Math.round(f.hp[0])+' / '+Math.round(f.hp[1]);$('[data-replay-clock]').textContent=seconds(elapsed)+' / '+seconds(duration);$('[data-replay-aura]').textContent='Aura '+Math.round(f.aura[0])+' / '+Math.round(f.aura[1])+' · '+f.timer+'s remaining';
  seek.max=String(duration);seek.value=String(elapsed);play.textContent=playing?'Pause':'Play';
 });
 async function refresh(){
  const token=++generation;owner=scope();current=null;player.clear();view.hidden=true;$('[data-replay-list]').replaceChildren();status.textContent='Loading local fight archive…';
  try{const items=await listReplays(owner);if(token!==generation||owner!==scope()||!dialog.open)return;
   status.textContent=items.length?'Choose a recorded fight. Local archive · no ranked result or XP.':'No finished fights recorded on this device yet.';
   for(const record of items){const button=document.createElement('button');button.className='rs-btn';button.type='button';button.dataset.replayId=record.id;button.textContent=record.title+' · '+seconds(record.frames.at(-1)!.at-record.frames[0]!.at)+(record.partial?' · Partial':'')+' · '+new Date(record.created).toLocaleDateString();button.onclick=()=>{if(owner!==scope())return;current=record;view.hidden=false;player.load(record);};$('[data-replay-list]').append(button);}
  }catch{if(token===generation)status.textContent='Replay storage is unavailable on this browser.';}
 }
 $('[data-replay-close]').onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>{generation++;current=null;player.clear();view.hidden=true;$('[data-replay-list]').replaceChildren();});
 play.onclick=()=>player.toggle();seek.oninput=()=>player.seek(Number(seek.value));$<HTMLSelectElement>('[data-replay-speed]').onchange=e=>player.speed(Number((e.target as HTMLSelectElement).value));
 $('[data-replay-delete]').onclick=async()=>{if(!current||owner!==scope())return;const id=current.id;try{await deleteReplay(owner,id);if(dialog.open)await refresh();}catch{status.textContent='Could not delete this local replay.';}};
 return {open(){if(!dialog.open){dialog.showModal();void refresh();}},refresh(){if(dialog.open)void refresh();},close(){if(dialog.open)dialog.close();else player.clear();}};
}
