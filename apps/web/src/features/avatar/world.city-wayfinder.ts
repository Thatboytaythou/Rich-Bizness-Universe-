import type { Bounds, WorldAction } from './world.catalog';

type Point = { x: number; z: number };
const bearings = ['ahead','front right','right','back right','behind','back left','left','front left'] as const;

export function cityBearing(position: Point, target: Point, yaw: number) {
  const dx = target.x - position.x, dz = target.z - position.z;
  const heading = Math.atan2(-dx, -dz);
  const angle = Math.atan2(Math.sin(yaw - heading), Math.cos(yaw - heading));
  const bearing = bearings[(Math.round(angle / (Math.PI / 4)) + 8) % 8];
  return { heading, angle, bearing, distance: Math.hypot(dx, dz) };
}

export function cityMapPoint(point: Point, bounds: Bounds) {
  const clamp = (n: number) => Math.min(1, Math.max(0, n));
  return {
    x: 12 + 176 * clamp((bounds.maxZ - point.z) / (bounds.maxZ - bounds.minZ)),
    y: 10 + 34 * clamp((point.x - bounds.minX) / (bounds.maxX - bounds.minX)),
  };
}

export const cityWayfinderMarkup = `<div class="al-city-nav" id="alCityNav" hidden>
  <div class="al-city-nav-bar">
    <button type="button" id="alCityMapToggle" aria-expanded="false" aria-controls="alCityMap">City map</button>
    <button type="button" id="alCityBearing" hidden><span aria-hidden="true" class="al-city-arrow">↑</span><span><strong></strong><small></small></span></button>
  </div>
  <section id="alCityMap" class="al-city-map" aria-label="Money Road destinations" hidden>
    <div class="al-city-map-head"><strong>Money Road</strong><small><span aria-hidden="true">●</span> You · N →</small></div>
    <svg viewBox="0 0 200 54" aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMid meet">
      <rect x="9" y="9" width="182" height="36" rx="12" class="al-city-map-block"/>
      <path d="M12 27h176" class="al-city-map-road"/>
      <line id="alCityMapTrack" visibility="hidden"/>
      <g id="alCityMapPins"></g>
      <circle id="alCityMapPlayer" cx="12" cy="27" r="3.5"/>
    </svg>
    <div id="alCityMapGates" class="al-city-map-gates"></div>
    <button type="button" id="alCityClear" hidden>Clear waypoint</button>
  </section>
  <span id="alCityNavStatus" class="al-city-nav-sr" role="status"></span>
</div>`;

export function mountCityWayfinder(root: HTMLElement, actions: readonly WorldAction[], bounds: Bounds, spawn: Point, orient: (yaw:number)=>void, signal: AbortSignal) {
  const nav = root.querySelector<HTMLElement>('#alCityNav');
  if (!nav) return null;
  const query = <T extends Element>(id: string) => nav.querySelector<T>(id)!;
  const toggle = query<HTMLButtonElement>('#alCityMapToggle'), bearing = query<HTMLButtonElement>('#alCityBearing');
  const map = query<HTMLElement>('#alCityMap'), gates = query<HTMLDivElement>('#alCityMapGates');
  const player = query<SVGCircleElement>('#alCityMapPlayer'), track = query<SVGLineElement>('#alCityMapTrack');
  const clear = query<HTMLButtonElement>('#alCityClear'), pins = query<SVGGElement>('#alCityMapPins');
  const arrow = bearing.querySelector<HTMLElement>('.al-city-arrow')!, name = bearing.querySelector('strong')!, distance = bearing.querySelector('small')!;
  const status = query<HTMLElement>('#alCityNavStatus'), entries = new Map<string,{button:HTMLButtonElement;pin:SVGCircleElement}>();
  let selected:WorldAction|undefined, position = spawn, yaw = 0, activeGate:string|undefined, nextUpdate = 0;
  let wasAtGate = false;
  const customPin=document.createElementNS('http://www.w3.org/2000/svg','circle');customPin.setAttribute('r','4');customPin.setAttribute('visibility','hidden');pins.append(customPin);
  const open = (value: boolean) => { map.hidden = !value; toggle.setAttribute('aria-expanded',String(value)); };
  const place = (node:SVGCircleElement,p:Point) => {
    const at = cityMapPoint(p,bounds);
    node.setAttribute('cx',at.x.toFixed(1));
    node.setAttribute('cy',at.y.toFixed(1));
  };
  const update = () => {
    if (!map.hidden) {
      place(player,position);
      if (selected) {
        const from=cityMapPoint(position,bounds), to=cityMapPoint(selected,bounds);
        track.setAttribute('x1',from.x.toFixed(1));track.setAttribute('y1',from.y.toFixed(1));
        track.setAttribute('x2',to.x.toFixed(1));track.setAttribute('y2',to.y.toFixed(1));
      }
    }
    if (!selected) return;
    const info = cityBearing(position,selected,yaw);
    const atGate = activeGate === selected.id, custom=!entries.has(selected.id);
    if (atGate !== wasAtGate) {
      status.textContent = atGate ? (custom?'At '+selected.label+'. Pick up the parcel when ready.':'At '+selected.label+' gate. Use Enter when ready.') : 'Tracking '+selected.label+'.';
      wasAtGate = atGate;
    }
    const label = atGate ? (custom?'Ready for pickup':'At the gate') : Math.max(1,Math.round(info.distance))+' m · '+info.bearing;
    if (distance.textContent !== label) distance.textContent = label;
    arrow.style.transform = 'rotate('+Math.round(info.angle*180/Math.PI)+'deg)';
    bearing.setAttribute('aria-label',selected.label+', '+label+'. Face waypoint');
  };
  const select = (action?: WorldAction) => {
    selected = action;wasAtGate = false;
    for (const [id,entry] of entries) {
      const picked = action?.id === id;
      entry.button.setAttribute('aria-pressed',String(picked));
      entry.pin.classList.toggle('is-tracked',picked);
    }
    const showCustom=!!action&&!entries.has(action.id);if(action&&showCustom){place(customPin,action);customPin.classList.add('is-tracked');}
    customPin.setAttribute('visibility',showCustom?'visible':'hidden');
    track.setAttribute('visibility',action?'visible':'hidden');
    clear.hidden = bearing.hidden = !action;
    if (action) name.textContent = action.label;
    status.textContent = action ? 'Waypoint set for '+action.label+'.' : 'Waypoint cleared.';
    update();
  };
  actions.forEach((action,i)=>{
    const pin=document.createElementNS('http://www.w3.org/2000/svg','circle');
    pin.setAttribute('r','4');place(pin,action);pins.append(pin);
    const button=document.createElement('button');
    button.type='button';button.setAttribute('aria-pressed','false');
    const number=document.createElement('span');number.textContent=String(i+1).padStart(2,'0');number.setAttribute('aria-hidden','true');
    button.append(number,document.createTextNode(action.label));
    button.addEventListener('click',()=>{select(action);open(false);bearing.focus({preventScroll:true});},{signal});
    entries.set(action.id,{button,pin});gates.append(button);
  });
  toggle.addEventListener('click',()=>{open(map.hidden);update();},{signal});
  clear.addEventListener('click',()=>{select();toggle.focus({preventScroll:true});},{signal});
  bearing.addEventListener('click',()=>{
    if (selected && activeGate!==selected.id) orient(cityBearing(position,selected,yaw).heading);
  },{signal});
  nav.addEventListener('keydown',event=>{
    if (event.key==='Escape'&&!map.hidden) { event.stopPropagation();open(false);toggle.focus({preventScroll:true}); }
  },{signal});
  place(player,spawn);
  return {
    tick(now:number,p:Point,heading:number,gate?:string) {
      if(nav.hidden) nav.hidden=false;
      if(now<nextUpdate && gate===activeGate) return;
      nextUpdate=now+125;position={x:p.x,z:p.z};yaw=heading;activeGate=gate;
      if(selected||!map.hidden) update();
    },
    get targetId() { return selected?.id; },
    trackAction(action:WorldAction){select(action);},
    clearActions(ids:string[]){if(selected&&ids.includes(selected.id))select();},
    hide() { nav.hidden=true; },
  };
}
