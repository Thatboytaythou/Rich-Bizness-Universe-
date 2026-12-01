import './section-transition.css';
// Runs independently of page ownership. Never delay a route, capture page content,
// intercept navigation, change authentication, or hide the application.
const app=document.getElementById('app'),body=document.body;
const protectedPages=new Set(['home','portal','tap-in']);
const reduced=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;
let done=false,observer:MutationObserver|undefined,overlay:HTMLElement|undefined,timer=0,frame=0;let removeListeners=()=>{};
const stop=(status='complete')=>{observer?.disconnect();window.clearTimeout(timer);window.cancelAnimationFrame(frame);overlay?.remove();overlay=undefined;removeListeners();if(body.dataset.rbSectionTransition)body.dataset.rbTransitionState=status;};
const reveal=()=>{
 if(done||!app||!body.dataset.rbSectionTransition||protectedPages.has(body.dataset.page??'')||app.hidden||!app.childElementCount)return;
 // The page may still be loading private content; never snapshot or obscure it.
 done=true;observer?.disconnect();
 if(reduced?.matches||document.hidden){stop('skipped');return;}
 const effect=document.createElement('div');effect.className='rb-section-reveal';effect.setAttribute('aria-hidden','true');overlay=effect;
 body.dataset.rbTransitionState='preparing';effect.style.pointerEvents='none';body.append(effect);
 let started=false;const prepare=()=>{if(overlay!==effect)return;if(reduced?.matches||document.hidden){stop('skipped');return;}if(getComputedStyle(effect).getPropertyValue('--rb-section-fx-ready').trim()!=='1'){frame=window.requestAnimationFrame(prepare);return;}effect.dataset.rbPlaying='true';body.dataset.rbTransitionState='active';};
 effect.addEventListener('animationstart',()=>{started=true;body.dataset.rbTransitionRendered='true';},{once:true});effect.addEventListener('animationend',()=>stop(started?'complete':'skipped'),{once:true});timer=window.setTimeout(()=>stop(started?'complete':'skipped'),900);frame=window.requestAnimationFrame(prepare);
};
if(app&&body.dataset.rbSectionTransition&&!protectedPages.has(body.dataset.page??'')){
 if(reduced?.matches){done=true;stop('skipped');}else{
 body.dataset.rbTransitionState='waiting';
 if(typeof MutationObserver==='function'){observer=new MutationObserver(reveal);observer.observe(app,{childList:true,attributes:true,attributeFilter:['hidden']});}
 const onExit=()=>{done=true;stop('ended');};const onVisibility=()=>{if(document.hidden&&overlay)stop('skipped');};const onReduced=()=>{if(reduced?.matches&&overlay)stop('skipped');};
 removeListeners=()=>{window.removeEventListener('pagehide',onExit);document.removeEventListener('visibilitychange',onVisibility);reduced?.removeEventListener?.('change',onReduced);};
 window.addEventListener('pagehide',onExit,{once:true});document.addEventListener('visibilitychange',onVisibility);reduced?.addEventListener?.('change',onReduced);
 reveal();
 // Browser fallback is immediate visibility; no animation is required for navigation.
 }
}

// Standalone entries do not go through main.ts. Reuse the existing section-update
// owner in quiet mode; never insert a refresh banner into an active game.
const sectionPage=body.dataset.page??'';
const standaloneHealth=(body.dataset.rbVisual==='game'&&sectionPage!=='avatar-free-roam')||['secret-world','on-the-go-dash'].includes(sectionPage);
if(standaloneHealth){
 let closed=false,disposeHealth:(()=>void)|undefined;
 window.addEventListener('pagehide',()=>{closed=true;disposeHealth?.();},{once:true});
 void import('../section-update/runtime').then(({mountSectionUpdates})=>{
   if(!closed)disposeHealth=mountSectionUpdates(sectionPage,{quiet:true});
 }).catch(()=>{if(!closed)body.dataset.rbSectionHealth='monitor-unavailable';});
}

// Only enable gameplay-aware navigation for controllers that publish explicit
// start/end state. Do not guess activity from a button label or canvas presence.
const standaloneGameplayNavigation=['money-road-runner','crown-connect-four'].includes(sectionPage);
if(standaloneGameplayNavigation){
 let closed=false;
 window.addEventListener('pagehide',()=>{closed=true;},{once:true});
 void import('./omni-mini').then(({mountOmniMini})=>{
   if(!closed)mountOmniMini(sectionPage,false,true);
 }).catch(()=>{});
}
