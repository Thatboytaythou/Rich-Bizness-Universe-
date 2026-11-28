import './section-transition.css';
// Runs independently of page ownership. Never delay a route, capture page content,
// intercept navigation, change authentication, or hide the application.
const app=document.getElementById('app'),body=document.body;
const protectedPages=new Set(['home','portal','tap-in']);
const reduced=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;
let done=false,observer:MutationObserver|undefined,overlay:HTMLElement|undefined,timer=0;let removeListeners=()=>{};
const stop=(status='complete')=>{observer?.disconnect();window.clearTimeout(timer);overlay?.remove();overlay=undefined;removeListeners();if(body.dataset.rbSectionTransition)body.dataset.rbTransitionState=status;};
const reveal=()=>{
 if(done||!app||!body.dataset.rbSectionTransition||protectedPages.has(body.dataset.page??'')||app.hidden||!app.childElementCount)return;
 // The page may still be loading private content; never snapshot or obscure it.
 done=true;observer?.disconnect();
 if(reduced?.matches||document.hidden){stop('skipped');return;}
 const effect=document.createElement('div');effect.className='rb-section-reveal';effect.setAttribute('aria-hidden','true');overlay=effect;
 body.dataset.rbTransitionState='active';body.append(effect);
 effect.addEventListener('animationend',()=>stop(),{once:true});timer=window.setTimeout(()=>stop(),600);
};
if(app&&body.dataset.rbSectionTransition&&!protectedPages.has(body.dataset.page??'')){
 body.dataset.rbTransitionState='waiting';
 if(typeof MutationObserver==='function'){observer=new MutationObserver(reveal);observer.observe(app,{childList:true,attributes:true,attributeFilter:['hidden']});}
 const onExit=()=>{done=true;stop('ended');};const onVisibility=()=>{if(document.hidden&&overlay)stop('skipped');};const onReduced=()=>{if(reduced?.matches&&overlay)stop('skipped');};
 removeListeners=()=>{window.removeEventListener('pagehide',onExit);document.removeEventListener('visibilitychange',onVisibility);reduced?.removeEventListener?.('change',onReduced);};
 window.addEventListener('pagehide',onExit,{once:true});document.addEventListener('visibilitychange',onVisibility);reduced?.addEventListener?.('change',onReduced);
 reveal();
 // Browser fallback is immediate visibility; no animation is required for navigation.
}
