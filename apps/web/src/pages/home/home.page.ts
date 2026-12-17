import { getAuthSnapshot, subscribeAuth } from '../../core/auth/auth-store';
import {creatorBasics,moneyBoundary,xpBasics,xpMoneyBoundary} from '../../core/onboarding/start-here';
import './home.css';

const HOME_OWNER='rich-bizness-home-v1';

export async function mountHomePage():Promise<void>{
  const app=document.querySelector<HTMLDivElement>('#app');
  if(!app)throw new Error('Missing #app mount');
  const mountEpoch=app.dataset.pageEpoch??'';
  let disposed=false;
  let redirectTimer:number|undefined;
  const isCurrent=()=>!disposed&&app.dataset.pageEpoch===mountEpoch&&app.dataset.pageOwner===HOME_OWNER;
  if(!isCurrent())return;

  const signedIn=Boolean(getAuthSnapshot().user);
  const primaryHref=signedIn?'/portal.html':'/tap-in.html?next=%2Fportal.html';
  const primaryLabel=signedIn?'ENTER UNIVERSE':'TAP IN';

  app.innerHTML=`<main class="rb-home" data-rb-universe-art="cinematic">
    <div class="rb-home__bg" aria-hidden="true"></div>
    <div class="rb-home__shade" aria-hidden="true"></div>

    <header class="rb-home__topbar">
      <a class="rb-home__brand" href="/" aria-label="Rich Bizness home">
        <svg aria-hidden="true" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="24" cy="24" r="21"/><path d="M11 18l7 5 6-12 6 12 7-5-3 13H14zM16 35h16"/><path fill="currentColor" d="m24 21 2 4-2 3-2-3z"/></svg>
        <small>RICH BIZNESS LLC</small>
        <strong>UNIVERSE</strong>
      </a>
      <nav aria-label="Explore"><a href="/watch.html">Watch</a><a href="/music.html">Music</a><a href="/gaming.html">Gaming</a></nav>
      <a class="rb-home__enter" href="${primaryHref}">${primaryLabel}</a>
    </header>

    <section class="rb-home__stage">
      <div class="rb-home__copy">
        <p class="rb-home__eyebrow">ONE IDENTITY &nbsp; / &nbsp; ONE UNIVERSE</p>
        <h1>Build it.<br class="wide"> Own it.<br><span>Live Rich.</span></h1>
        <p class="rb-home__lead">Create your avatar, go live, and discover music, games and worlds made by the community.</p>
        <div class="rb-home__actions">
          <a class="primary" href="${primaryHref}">${primaryLabel}</a>
          <a href="/profile.html"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="7.5" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>Profile</a>
          <a href="/avatar.html"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10"/></svg>Avatar</a>
        </div>
        <a class="rb-home__start-link" href="#start-here">New here? Start here ↓</a>
      </div>

      <a class="rb-home__gateway" href="${primaryHref}" aria-label="${primaryLabel}">
        <span class="rb-home__gateway-glow" aria-hidden="true"></span>
        <i aria-hidden="true"></i>
        <small>${primaryLabel}</small>
      </a>
    </section>
  </main>
  <section class="rb-start" id="start-here" aria-labelledby="rbStartTitle">
    <header><small>RICH BIZNESS · FIRST MOVES</small><h2 id="rbStartTitle" tabindex="-1">Start in the Universe.</h2><p>One Rich ID for your avatar, progress, and creator workspace. Here’s what to do first.</p></header>
    <div class="rb-start__grid">
      <article><b>01 / YOUR IDENTITY</b><h3>Tap in</h3><p>Create a Rich ID and follow the verification steps. Already a member? Sign in with your existing Rich ID.</p><a data-rb-start-access href="${signedIn?'/portal.html':'/tap-in.html?mode=signup&next=%2Fportal.html'}">${signedIn?'Enter Universe':'Create a Rich ID'}</a></article>
      <article><b>02 / YOUR PROGRESS</b><h3>Build your Rich Level</h3><p>${xpBasics}</p><p>${xpMoneyBoundary}</p></article>
      <article><b>03 / YOUR FIRST RELEASE</b><h3>Build an audience</h3><p>${creatorBasics}</p><a href="/upload.html">Open Upload</a></article>
    </div>
    <aside class="rb-start__money"><div><strong>How earning money works</strong><p>${moneyBoundary}</p></div><a href="/creator.html?lane=money">Creator Money</a></aside>
  </section>
  <section class="rb-originals" aria-label="Explore Rich Bizness">
    <header><h2>Explore the <em>Universe.</em></h2><a href="/gallery.html#originals">Originals ↗</a></header>
    <div><a href="/gaming.html"><img loading="lazy" decoding="async" src="/images/acarde-city.png.jpeg" alt=""><span>Gaming</span></a>
    <a href="/meta.html"><img loading="lazy" decoding="async" src="/images/meta-verse-elite.png.jpeg" alt=""><span>Meta</span></a>
    <a href="/avatar-characters.html"><img loading="lazy" decoding="async" src="/images/avatar-city-banner.png.jpeg" alt=""><span>Avatar Studio</span></a>
    <a href="/music.html"><img loading="lazy" decoding="async" src="/images/GTA-STUDIO.png.jpeg" alt=""><span>Music</span></a>
    <a href="/sports.html"><img loading="lazy" decoding="async" src="/images/sports-logo.png.jpeg" alt=""><span>Sports</span></a>
    <a href="/on-the-go-dash.html"><img loading="lazy" decoding="async" src="/images/travel-city.png.jpeg" alt=""><span>On The Go Dash</span></a></div>
  </section>`;

  const startHeading=app.querySelector<HTMLElement>('#rbStartTitle');
  const showStart=()=>{if(isCurrent()&&location.hash==='#start-here'&&startHeading){app.querySelector('#start-here')?.scrollIntoView({block:'start'});startHeading.focus({preventScroll:true});}};
  window.addEventListener('hashchange',showStart);
  if(location.hash==='#start-here')requestAnimationFrame(showStart);
  const unsubscribe=subscribeAuth(state=>{
    if(!isCurrent())return;
    if(redirectTimer!==undefined){window.clearTimeout(redirectTimer);redirectTimer=undefined;}
    if(state.ready&&state.user&&state.session){
      const userId=state.user.id;
      if(location.hash!=='#start-here')redirectTimer=window.setTimeout(()=>{
        if(location.hash==='#start-here')return;
        const latest=getAuthSnapshot();
        if(isCurrent()&&latest.ready&&latest.session&&latest.user?.id===userId)location.replace('/portal.html');
      },0);
    }
    const start=app.querySelector<HTMLAnchorElement>('[data-rb-start-access]');
    if(start){start.href=state.user?'/portal.html':'/tap-in.html?mode=signup&next=%2Fportal.html';start.textContent=state.user?'Enter Universe':'Create a Rich ID';}
    const signedIn=Boolean(state.user),href=signedIn?'/portal.html':'/tap-in.html?next=%2Fportal.html',label=signedIn?'ENTER UNIVERSE':'TAP IN';
    for(const link of app.querySelectorAll<HTMLAnchorElement>('.rb-home__enter,.rb-home__actions .primary,.rb-home__gateway')){link.href=href;if(link.classList.contains('rb-home__gateway')){link.setAttribute('aria-label',label);const small=link.querySelector('small');if(small)small.textContent=label;}else link.textContent=label;}
  });
  const cleanup=()=>{if(disposed)return;disposed=true;if(redirectTimer!==undefined)window.clearTimeout(redirectTimer);window.removeEventListener('hashchange',showStart);unsubscribe();};
  (window as Window&{__rbPageCleanup?:(()=>void|Promise<void>)|null}).__rbPageCleanup=cleanup;
  window.addEventListener('pagehide',cleanup,{once:true});
}
