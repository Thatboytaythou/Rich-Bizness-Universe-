import {normalizeLook,type CharacterLook} from './avatar.character.config';
import {ELITE_COLLECTIONS,type Collection} from './avatar.elite.catalog';
import type {CharacterConfig} from './avatar.identity';

const STARTERS=['emerald-legacy','onyx-executive','midnight-motion'] as const satisfies readonly Collection[];
const starterLabels={
  'emerald-legacy':'Streetwear',
  'onyx-executive':'Tailored',
  'midnight-motion':'Performance'
} as const;

export function lookTitle(look:CharacterLook):string {
  return ELITE_COLLECTIONS[look.collection as Collection]?.title??look.outfit.toUpperCase()+' OUTFIT';
}

export function lobbyClosetMarkup():string {
  return `<details class="al-closet" id="alCloset"><summary>Try on a look <small>Free starter outfits</small></summary>
    <div class="al-closet-options" role="group" aria-label="Starter outfits">
      ${STARTERS.map(id=>`<button type="button" class="al-closet-fit" data-fit="${id}" aria-pressed="false" disabled>
        <span>${ELITE_COLLECTIONS[id].title}</span><small>${starterLabels[id]}</small></button>`).join('')}
    </div>
    <div class="al-closet-actions">
      <button id="alRestoreFit" type="button" disabled>Back to saved look</button>
      <button id="alSaveFit" type="button" disabled>Wear &amp; Save</button>
    </div>
    <p id="alClosetStatus" role="status">Pick a look to try it on. Nothing changes until you save.</p>
  </details>`;
}

type ClosetActions={
  current:()=>boolean;
  preview:(candidate:CharacterConfig)=>Promise<void>;
  restore:(saved:CharacterConfig)=>void;
  save:(candidate:CharacterConfig)=>Promise<CharacterConfig>;
};

export function mountLobbyCloset(root:HTMLElement,initial:CharacterConfig,actions:ClosetActions):void {
  const closet=root.querySelector<HTMLDetailsElement>('#alCloset')!;
  const options=[...closet.querySelectorAll<HTMLButtonElement>('[data-fit]')];
  const restore=closet.querySelector<HTMLButtonElement>('#alRestoreFit')!;
  const save=closet.querySelector<HTMLButtonElement>('#alSaveFit')!;
  const status=closet.querySelector<HTMLElement>('#alClosetStatus')!;
  const instruction=status.textContent!;
  let saved=initial,draft:CharacterConfig|undefined;
  let busy=false;
  const sync=()=>{
    const locked=busy||!actions.current();
    for(const button of options){
      button.disabled=locked;
      button.setAttribute('aria-pressed',String(draft?.look.collection===button.dataset.fit));
    }
    save.disabled=restore.disabled=locked||!draft;
    closet.setAttribute('aria-busy',String(busy));
  };
  const reset=()=>{
    if(draft){actions.restore(saved);draft=undefined;}
    status.textContent=instruction;
    sync();
  };
  for(const [i,button] of options.entries()){
    button.onclick=async()=>{
      if(busy||!closet.open||!actions.current())return;
      const collection=STARTERS[i];
      if(!collection)return;
      const candidate={...saved,look:normalizeLook({...saved.look,collection,designerCut:'collection',designerPalette:'collection',designerAccent:'collection',designerFootwear:'collection'})};
      busy=true;status.textContent='Fitting '+ELITE_COLLECTIONS[collection].title+'…';sync();
      try{
        await actions.preview(candidate);
        draft=candidate;
        if(!closet.open){reset();return;}
        status.textContent='Trying on '+lookTitle(candidate.look)+' · not saved';
      }catch(error){
        if(!closet.open)reset();
        else status.textContent=(error instanceof Error?error.message:'This outfit could not be fitted.')+' · No changes saved.';
      }finally{busy=false;sync();}
    };
  }
  restore.onclick=()=>{if(!busy&&actions.current())reset();};
  closet.ontoggle=()=>{if(!closet.open&&!busy)reset();};
  save.onclick=async()=>{
    if(busy||!draft||!actions.current())return;
    busy=true;status.textContent='Saving to Rich ID…';sync();
    try{saved=await actions.save(draft);draft=undefined;status.textContent='Saved to Rich ID. You’ll wear '+lookTitle(saved.look)+' in the City.';}
    catch(error){status.textContent=error instanceof Error?error.message:'Could not confirm save. Reopen the Lobby to verify.';if(!closet.open)reset();}
    finally{busy=false;sync();}
  };
  sync();
}
