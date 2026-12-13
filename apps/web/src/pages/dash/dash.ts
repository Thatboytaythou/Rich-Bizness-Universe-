import {mountXpRuntime} from '../../core/xp/xp-runtime';
import '../../styles/xp-runtime.css';
import {initializeAuth,subscribeAuth} from '../../core/auth/auth-store';
import '../creator/creator-layout.css';
import './dash.css';
import {mountDashBookings,services as categories} from './dash-bookings';
const services=['Rides','Food delivery','Package delivery','Grocery shopping','Local services','Business deliveries','Roadside assistance','Moving and hauling','Personal errands'];
const app=document.querySelector<HTMLElement>('#app')!;
app.innerHTML=`<header data-creator-header><a href="/portal.html" aria-label="Back to Portal">←</a><h1>On The Go Dash</h1></header><nav class="dash-links"><a href="/rb-secret-door.html">World directory</a><a href="#marketplace">Marketplace</a></nav><section><p id="identity" role="status">Checking Rich ID…</p><a id="dashSignIn" href="/tap-in.html?next=%2Fon-the-go-dash.html">Tap In</a><div class="modes"><button id="customer" aria-pressed="true">Customer</button><button id="provider" aria-pressed="false">Provider</button></div><h2 id="mode">Find a service</h2><label>Search services<input id="search" type="search" placeholder="What do you need?"></label><div id="services" class="services"></div></section><section><h2>Location & availability</h2><p id="status" role="status">Offline • GPS off</p><button id="online" disabled>Enable GPS / go online locally</button><button id="offline">Go offline</button><p>Location stays on this device. Look for businesses and manage quotes in the marketplace.</p></section><section><h2>Booking preferences</h2><label>Pickup or service address<input id="pickup" autocomplete="off"></label><label>Destination or details<input id="destination" autocomplete="off"></label><label>Pricing<select><option>Automatic estimate</option><option>Provider price</option><option>Request a quote</option></select></label><label>Matching<select><option>Nearby available providers</option><option>Choose preferred provider</option></select></label><button disabled>Booking unavailable until backend verified</button></section>`;
const el=<T extends HTMLElement>(id:string)=>document.getElementById(id) as T;
let watch:number|null=null,revision=0,member=false,selected='';
function stop(message='Offline • GPS off'){revision++;if(watch!==null)navigator.geolocation.clearWatch(watch);watch=null;el('status').textContent=message;el<HTMLButtonElement>('online').disabled=!member; }
const signIn=el<HTMLAnchorElement>('dashSignIn');
signIn.href='/tap-in.html?next='+encodeURIComponent('/on-the-go-dash.html'+location.search+location.hash);
function render(){const q=el<HTMLInputElement>('search').value.trim().toLowerCase();el('services').replaceChildren(...services.filter(s=>s.toLowerCase().includes(q)).map(s=>{const b=document.createElement('button');b.textContent=s;b.setAttribute('aria-pressed',String(selected===s));b.onclick=()=>{selected=s;render();
  const category=app.querySelector<HTMLSelectElement>('#marketplace select');
  const key=categories[services.indexOf(s)];
  if(category&&key){category.value=key;category.dispatchEvent(new Event('change'));}
  };return b;}));}
el('search').addEventListener('input',render);render();
for(const id of ['customer','provider'])el(id).onclick=()=>{stop();el('customer').setAttribute('aria-pressed',String(id==='customer'));el('provider').setAttribute('aria-pressed',String(id==='provider'));el('mode').textContent=id==='customer'?'Find a service':'Find clientele';};
if (new URLSearchParams(location.search).get('mode') === 'provider') el<HTMLButtonElement>('provider').click();
el('offline').onclick=()=>stop();
el('online').onclick=()=>{if(!member)return;stop();if(!navigator.geolocation||!window.isSecureContext){stop('GPS requires a secure supported browser');return;}const current=revision;el<HTMLButtonElement>('online').disabled=true;el('status').textContent='Requesting GPS permission…';watch=navigator.geolocation.watchPosition(p=>{if(current!==revision)return;el('status').textContent='Online locally • GPS accuracy '+Math.round(p.coords.accuracy)+' m • not visible to others';},e=>{if(current===revision)stop(e.code===1?'GPS permission denied • offline':'GPS unavailable • offline');},{enableHighAccuracy:false,maximumAge:15000,timeout:15000});};
let xpIdentity:string|undefined;
const unsubscribe=subscribeAuth(s=>{const identity=s.ready?(s.user?.id??'guest'):'checking';if(identity!==xpIdentity){xpIdentity=identity;if(s.ready)void mountXpRuntime({readOnly:true}).catch(()=>console.warn('[Rich XP] Dash progression unavailable'));else void window.__rbXpRuntime?.cleanup();}member=!!s.user&&s.ready;signIn.hidden=member;el('identity').textContent=member?'Rich ID signed in':s.ready?'Tap In required':'Checking Rich ID…';if(!member)stop();else el<HTMLButtonElement>('online').disabled=watch!==null;});
mountDashBookings(app);
const market=el('marketplace');
market.tabIndex=-1;
if(location.hash==='#marketplace'){market.focus({preventScroll:true});market.scrollIntoView({block:'start'});}
market.querySelector('select')?.addEventListener('change',event=>{
  selected=services[categories.indexOf((event.target as HTMLSelectElement).value)]??'';
  render();
});
void initializeAuth();document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});window.addEventListener('pagehide',()=>{stop();unsubscribe();},{once:true});

window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
