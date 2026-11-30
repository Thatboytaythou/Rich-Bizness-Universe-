import { getAuthSnapshot, subscribeAuth } from '../../core/auth/auth-store';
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
        <small>RICH BIZNESS LLC</small>
        <strong>UNIVERSE</strong>
      </a>
      <a class="rb-home__enter" href="${primaryHref}">${primaryLabel}</a>
    </header>

    <section class="rb-home__stage">
      <div class="rb-home__copy">
        <p class="rb-home__eyebrow">ONE IDENTITY • ONE UNIVERSE</p>
        <h1>BUILD IT.<br><span>OWN IT.</span><br>LIVE RICH.</h1>
        <p class="rb-home__lead">Your creator identity, 3D avatar, live rooms, music, gaming, store, sports and Meta all connect through one Rich Bizness universe.</p>
        <div class="rb-home__actions">
          <a class="primary" href="${primaryHref}">${primaryLabel}</a>
          <a href="/profile.html">PROFILE</a>
          <a href="/avatar.html">AVATAR</a>
        </div>
      </div>

      <a class="rb-home__gateway" href="${primaryHref}" aria-label="${primaryLabel}">
        <span class="rb-home__gateway-glow" aria-hidden="true"></span>
        <strong>RB</strong>
        <small>${primaryLabel}</small>
      </a>
    </section>
  </main>`;

  const unsubscribe=subscribeAuth(state=>{
    if(!isCurrent())return;
    if(redirectTimer!==undefined){window.clearTimeout(redirectTimer);redirectTimer=undefined;}
    if(state.ready&&state.user&&state.session){
      const userId=state.user.id;
      redirectTimer=window.setTimeout(()=>{
        const latest=getAuthSnapshot();
        if(isCurrent()&&latest.ready&&latest.session&&latest.user?.id===userId)location.replace('/portal.html');
      },0);
    }
    const signedIn=Boolean(state.user),href=signedIn?'/portal.html':'/tap-in.html?next=%2Fportal.html',label=signedIn?'ENTER UNIVERSE':'TAP IN';
    for(const link of app.querySelectorAll<HTMLAnchorElement>('.rb-home__enter,.rb-home__actions .primary,.rb-home__gateway')){link.href=href;if(link.classList.contains('rb-home__gateway')){link.setAttribute('aria-label',label);const small=link.querySelector('small');if(small)small.textContent=label;}else link.textContent=label;}
  });
  const cleanup=()=>{if(disposed)return;disposed=true;if(redirectTimer!==undefined)window.clearTimeout(redirectTimer);unsubscribe();};
  (window as Window&{__rbPageCleanup?:(()=>void|Promise<void>)|null}).__rbPageCleanup=cleanup;
  window.addEventListener('pagehide',cleanup,{once:true});
}
