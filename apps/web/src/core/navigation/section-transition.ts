import './section-transition.css';
// Runs independently of page ownership. Never delay a route, capture page content,
// intercept navigation, change authentication, or hide the application.
const app=document.getElementById('app'),body=document.body;
const protectedPages=new Set(['home','portal','tap-in']);
const reduced=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;
let done=false,observer:MutationObserver|undefined,overlay:HTMLElement|undefined,timer=0;
const stop=(status='complete')=>{observer?.disconnect();window.clearTimeout(timer);overlay?.remove();overlay=undefined;if(body.dataset.rbSectionTransition)body.dataset.rbTransitionState=status;};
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
 reveal();
 window.addEventListener('pagehide',()=>{done=true;stop('ended');},{once:true});
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&overlay)stop('skipped');});
 reduced?.addEventListener?.('change',()=>{if(reduced.matches&&overlay)stop('skipped');});
 // Browser fallback is immediate visibility; no animation is required for navigation.
}
