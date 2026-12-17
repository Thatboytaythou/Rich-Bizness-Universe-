export const CITY_POWERS = [
  {id:'flight',label:'Flight',hint:'Lift off and steer',duration:5.8,color:0xa9d8ff},
  {id:'fire',label:'Fire',hint:'Spiral of rising embers',duration:1.62,color:0xff6a28},
  {id:'water',label:'Water',hint:'Arc of falling droplets',duration:1.75,color:0x53cfff},
  {id:'air',label:'Air',hint:'Wind-assisted leap',duration:1.45,color:0xc0fff1},
  {id:'earth',label:'Earth',hint:'Rising stone ring',duration:1.65,color:0xcd9963},
  {id:'speed',label:'Speed',hint:'Burst of faster movement',duration:4.2,color:0xffd073},
  {id:'lightning',label:'Lightning',hint:'Branching electric arcs',duration:1.30,color:0xa99dff},
  {id:'light',label:'Light',hint:'Gold halo and rays',duration:1.60,color:0xffe3a1},
] as const;
export type CityPower = typeof CITY_POWERS[number];
export type CityPowerId = CityPower['id'];
type Active = { power:CityPower; age:number };
export const FLIGHT_CEILING=3.35;
export function createCityPowerController() {
  let active:Active|null=null, recovery=0, landing=false;
  return {
    get active(){return active;},
    get flying(){return active?.power.id==='flight';},
    get landing(){return landing;},
    get speed(){return active?.power.id==='speed';},
    get cooling(){return recovery>0;},
    start(id:CityPowerId, grounded:boolean) {
      if(active||landing||recovery>0||!grounded) return false;
      const power=CITY_POWERS.find(p=>p.id===id);
      if(!power) return false;
      active={power,age:0};return true;
    },
    end() {
      if(!active) return;
      if(active.power.id==='flight') landing=true;
      active=null;recovery=.48;
    },
    tick(dt:number) {
      const step=Number.isFinite(dt)?Math.max(0,Math.min(.075,dt)):0;
      recovery=Math.max(0,recovery-step);
      if(active){active.age+=step;if(active.age>=active.power.duration)this.end();}
    },
    vertical(height:number,dt:number) {
      const step=Number.isFinite(dt)?Math.max(0,Math.min(.075,dt)):0;
      if(this.flying) return Math.min(FLIGHT_CEILING,height+step*2.6);
      const y=Math.max(0,height-step*3.1);if(y===0)landing=false;
      return y;
    },
  };
}
export const cityPowerMarkup=`<section id="alPowerDeck" class="al-power-deck" aria-label="City powers" hidden>
  <header><div><small>MONEY ROAD / MOVEMENT &amp; EFFECTS</small><strong>City powers</strong></div><button type="button" id="alPowerClose" aria-label="Close City powers">Close</button></header>
  <div class="al-power-grid">${CITY_POWERS.map((p,i)=>`<button type="button" data-city-power="${p.id}" style="--ability:#${p.color.toString(16).padStart(6,'0')}"><span aria-hidden="true">${['↑','✹','◒','≋','◆','»','ϟ','✦'][i]}</span><span><strong>${p.label}</strong><small>${p.hint}</small></span></button>`).join('')}</div>
  <p>Personal effects. No damage or advantage over other players.</p>
</section><p id="alPowerCue" class="al-power-cue" role="status" hidden></p>`;

export function mountCityPowerDeck(root:HTMLElement,start:(id:CityPowerId)=>boolean,signal:AbortSignal) {
  const panel=root.querySelector<HTMLElement>('#alPowerDeck')!, cue=root.querySelector<HTMLElement>('#alPowerCue')!;
  const toggle=root.querySelector<HTMLButtonElement>('[data-action="power"]')!;
  const setOpen=(open:boolean)=>{panel.hidden=!open;toggle.setAttribute('aria-expanded',String(open));};
  const dismiss=()=>{setOpen(false);toggle.focus({preventScroll:true});};
  panel.querySelector<HTMLButtonElement>('#alPowerClose')!.addEventListener('click',dismiss,{signal});
  panel.addEventListener('keydown',e=>{if(e.key==='Escape')dismiss();},{signal});
  panel.querySelectorAll<HTMLButtonElement>('[data-city-power]').forEach(button=>button.addEventListener('click',()=>{
    if(start(button.dataset.cityPower as CityPowerId))dismiss();
    else {cue.textContent='Land and let the current power finish first.';cue.hidden=false;}
  },{signal}));
  return {
    toggle(){ if(!panel.hidden){dismiss();return;}setOpen(true);panel.querySelector<HTMLButtonElement>('[data-city-power]')?.focus({preventScroll:true}); },
    setCue(text:string){if(cue.textContent!==text)cue.textContent=text;cue.hidden=!text;},
    setFlight(active:boolean) {const label=active?'Land':'Powers';if(toggle.textContent!==label)toggle.textContent=label;},
    close(){setOpen(false);},
  };
}
