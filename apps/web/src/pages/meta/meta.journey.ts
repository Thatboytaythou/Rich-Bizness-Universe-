import {DISTRICTS,districtHref,type District} from '../../features/avatar/world.catalog';
import {ROUTES} from '../../core/config/routes';

const places={
  personal:{title:'Residence',tag:'01 / Your home base',description:'Try on a fit and look out over Money Road.',action:'Enter Residence',image:'/images/avatar-city-banner.png.jpeg'},
  city:{title:'Living City',tag:'02 / Out on the avenue',description:'Walk Money Road and find the city’s social and commerce spots.',action:'Enter City',image:'/images/travel-city.png.jpeg'},
  creative:{title:'Creative District',tag:'03 / Make something',description:'Find recording, gallery, and broadcast spaces.',action:'Enter Creative District',image:'/images/districts/air-studio.webp'}
} satisfies Record<District,{title:string;tag:string;description:string;action:string;image:string}>;
const order=['personal','city','creative'] as const;
const tabs=[['destinations','Destinations'],['exchange','World Exchange'],['careers','Careers']] as const;
export type NexusTab=typeof tabs[number][0];

export function journeyTabs(){
 return `<div class="meta-journey-tabs" role="tablist" aria-label="World Nexus views">${tabs.map(([id,name])=>`<button id="nexusTab-${id}" type="button" role="tab" aria-controls="nexusPanel-${id}" aria-selected="${id==='destinations'}" tabindex="${id==='destinations'?'0':'-1'}">${name}</button>`).join('')}</div>`;
}

export function journeyDestinations(worlds:readonly {slug:string;access_type:string}[]){
 return `<section id="nexusPanel-destinations" class="meta-journey-view" role="tabpanel" aria-labelledby="nexusTab-destinations"><div class="meta-journey-heading"><div><span>THE MONEY ROAD MAP</span><h2>Where to?</h2><p>Same Rich ID. Same character. Pick your next stop.</p></div><a class="meta-journey-edit" href="${ROUTES.avatarCharacters}">Edit look</a></div><div class="meta-journey-grid">${order.map(key=>{
  const spot=places[key],available=worlds.some(world=>world.slug===DISTRICTS[key].slug&&world.access_type==='public');
  const copy=`<img src="${spot.image}" alt="" decoding="async"><div class="meta-journey-copy"><small>${spot.tag}</small><h3>${spot.title}</h3><p>${spot.description}</p><span class="meta-journey-go">${available?spot.action+' <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M2 10 10 2m-6 0h6v6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>':'Currently unavailable'}</span></div>`;
  return available?`<a data-nexus-district="${key}" class="meta-journey-card" href="${districtHref(key)}">${copy}</a>`:`<article class="meta-journey-card unavailable">${copy}</article>`;
 }).join('')}</div></section>`;
}

export function mountJourneyTabs(root:HTMLElement,initial:NexusTab,onTab:(id:NexusTab)=>void){
 const buttons=tabs.map(([id])=>root.querySelector<HTMLButtonElement>('#nexusTab-'+id)!);
 const panels=tabs.map(([id])=>root.querySelector<HTMLElement>('#nexusPanel-'+id)!);
 const select=(id:NexusTab,focus=false)=>{
  tabs.forEach(([key],i)=>{
   const button=buttons[i],panel=panels[i];if(!button||!panel)return;
   const selected=id===key;button.tabIndex=selected?0:-1;button.setAttribute('aria-selected',String(selected));panel.hidden=!selected;if(selected&&focus)button.focus();
  });
  onTab(id);
 };
 tabs.forEach(([id],i)=>{
  const button=buttons[i];if(!button)return;
  button.onclick=()=>select(id,true);
  button.onkeydown=e=>{
   let next:number;
   if(e.key==='ArrowRight')next=(i+1)%tabs.length;
   else if(e.key==='ArrowLeft')next=(i+tabs.length-1)%tabs.length;
   else if(e.key==='Home')next=0;
   else if(e.key==='End')next=tabs.length-1;
   else return;
   e.preventDefault();const choice=tabs[next];if(choice)select(choice[0],true);
  };
 });
 select(initial);
}
