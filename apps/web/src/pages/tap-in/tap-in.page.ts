import { safeInternalRoute, onboardingEntry } from '@rb/config/routes';
import { getAuthSnapshot, subscribeAuth, initializeAuth } from '../../core/auth/auth-store';
import { supabase } from '../../core/supabase/client';
import {startHereUrl} from '../../core/onboarding/start-here';
import './tap-in.elite.css';

const OWNER = 'rich-bizness-tap-in-v2';
async function authDeadline<T>(request: PromiseLike<T>,ms=15000):Promise<T>{
 let timer=0;try{return await Promise.race([request,new Promise<never>((_,reject)=>{timer=window.setTimeout(()=>reject(new Error('Connection took too long. Check your connection and try again.')),ms);})]);}finally{window.clearTimeout(timer);}
}
const usernameFrom = (value: string) => value.trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 32) || 'rich_member';

export async function mountTapInPage(): Promise<void> {
  const app = document.querySelector<HTMLDivElement>('#app');
  if (!app) throw new Error('Missing #app mount');
  const mountEpoch = app.dataset.pageEpoch ?? '';
  let disposed = false;
  const isCurrent = () => !disposed && app.dataset.pageEpoch === mountEpoch && app.dataset.pageOwner === OWNER;
  if (app.dataset.pageOwner !== OWNER) return;

  const params = new URLSearchParams(location.search);
  const rawNext=safeInternalRoute(params.get('next'));
  const target=new URL(rawNext,location.origin);
  const next=target.origin===location.origin&&!/^\/tap-in(?:\.html)?\/?$/i.test(target.pathname)?target.pathname+target.search+target.hash:'/portal.html';
  const startInSignup=params.get('mode')==='signup';
  const recoveryMode = params.get('mode') === 'recovery'||new URLSearchParams(location.hash.slice(1)).get('type')==='recovery';
  const reason = params.get('reason');
  // Render the gateway before attempting any navigation.

  const controller = new AbortController();
  const { signal } = controller;
  let redirectTimer = 0;
  let unsubscribeAuth: (()=>void)|undefined;
  let navigating=false;

  app.innerHTML = `
    <main class="auth-shell" data-auth-state="ready">
      <div class="auth-media" aria-hidden="true"></div>
      <div class="auth-grid" aria-hidden="true"></div>
      <div class="auth-atmosphere" aria-hidden="true"><i></i><i></i><i></i></div>
      <a class="auth-back" href="/" aria-label="Back to Rich Bizness home">←</a>
      <section class="auth-visual">
        <div class="auth-mark"><span>RB</span><b></b><i></i></div>
        <p>Rich Bizness LLC</p>
        <h1>Your universe<br> awaits.</h1>
        <span class="auth-visual-copy">Your avatar, saved games and conversations travel with your Rich ID.</span>
        <div class="auth-route-strip"><span>PROFILE LOCK</span><span>AVATAR</span><span>WE LIT 🔥</span><span>STORE</span><span>META</span></div>
      </section>
      <section class="auth-card">
        <div class="auth-card-scan" aria-hidden="true"></div>
        <header>
          <p class="eyebrow">Rich ID · Secure access</p>
          <h2 id="rbAccessTitle">${recoveryMode ? 'Reset your password' : 'Sign in to Rich Bizness'}</h2>
          <span id="rbAccessIntro">${recoveryMode ? 'Choose a new password for your Rich ID.' : 'Use your email and password to enter the Universe.'}</span>
        </header>
        ${recoveryMode ? `
          <form id="recoveryForm" class="auth-form">
            <label>New password<div class="auth-input"><input id="newPassword" type="password" minlength="8" autocomplete="new-password" required placeholder="Enter password"><button type="button" data-toggle-password="newPassword" aria-controls="newPassword" aria-label="Show password" aria-pressed="false">SHOW</button></div></label>
            <button id="recoverySubmit" class="auth-primary" type="submit">LOCK IT IN</button>
          </form>
        ` : `
          <div class="auth-tabs" role="tablist" aria-label="Rich ID access mode">
            <button id="rbSignInTab" class="active" type="button" role="tab" aria-selected="true" aria-controls="rbAccessPanel" data-auth-mode="signin">SIGN IN</button>
            <button id="rbSignUpTab" type="button" role="tab" aria-selected="false" aria-controls="rbAccessPanel" tabindex="-1" data-auth-mode="signup">CREATE RICH ID</button>
          </div>
          <div id="rbAccessPanel" role="tabpanel" aria-labelledby="rbSignInTab">
          <form id="authForm" class="auth-form">
            <label id="displayNameLabel" hidden>Display name<div class="auth-input"><input id="displayName" name="displayName" autocomplete="name" maxlength="80" placeholder="Your display name"></div></label>
            <label>Email<div class="auth-input"><input id="email" name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="none" spellcheck="false" required placeholder="you@example.com"></div></label>
            <label>Password<div class="auth-input"><input id="password" name="password" type="password" required autocomplete="current-password" placeholder="Enter your password"><button type="button" data-toggle-password="password" aria-controls="password" aria-label="Show password" aria-pressed="false">SHOW</button></div></label>
            <button id="submitButton" class="auth-primary" type="submit">SIGN IN</button>
            <button id="recoverButton" class="auth-link" type="button">Forgot password?</button>
          </form>
          </div>
        `}
        <p id="authStatus" class="auth-status" role="status" aria-live="polite">${reason === 'session' ? 'YOUR SESSION EXPIRED — TAP BACK IN' : 'SECURE GATEWAY READY'}</p>
        ${recoveryMode?'':'<button type="button" id="rbResumeSession" class="auth-link auth-resume">Continue existing session</button>'}
        ${recoveryMode?'':`<p class="auth-start-help"><a href="${startHereUrl}">New here? Get the Rich Bizness starter guide.</a></p>`}
        <details class="auth-support"><summary>Connection &amp; support</summary><div class="auth-support-content"><p class="auth-release-label">Access design · Nexus 2</p>
          <small>ACCESS RELEASE • rich-id-single-layer-4</small>
          <small id="rbAccessNetwork" aria-live="polite">Connection: waiting for request</small>
          <small id="rbAccessTouch">Touch: ready</small>
          
          <a href="" style="color:#e3ce86">Reload secure gateway</a>
        </div></details>
        <footer><span>PROFILE LOCK</span><i></i><span>VERIFIED SESSION</span><i></i><span>RICH LEVEL</span><i></i><span>EMPIRE</span></footer>
      </section>
    </main>`;

  const shell = app.querySelector<HTMLElement>('.auth-shell');
  const status = app.querySelector<HTMLParagraphElement>('#authStatus');
  if (!shell || !status) throw new Error('Tap In gateway failed to mount');

  // The route owner replaces the in-flow startup panel; no overlay remains.
  const net=app.querySelector<HTMLElement>('#rbAccessNetwork');
  const showNetwork=()=>{if(net)net.textContent='Connection: '+(document.body.dataset.rbAccessNetwork??'waiting for request');};
  window.addEventListener('rb-access-network',showNetwork,{signal});
  showNetwork();
  const touch=app.querySelector<HTMLElement>('#rbAccessTouch');
  app.addEventListener('click',event=>{
    const target=event.target instanceof Element?event.target.closest('button,a,input'):null;
    if(touch&&target)touch.textContent='Touch: '+(target.id||target.tagName.toLowerCase())+' received';
  },{capture:true,signal});
  const setStatus = (message: string, error = false, busy = false) => {
    if (!isCurrent()) return;
    status.textContent = message;
    status.dataset.error = String(error);
    shell.dataset.authState = error ? 'error' : busy ? 'busy' : 'ready';
  };

  const cleanup = () => {
    if (disposed) return;
    disposed = true;
    controller.abort();
    if (redirectTimer) window.clearTimeout(redirectTimer);
    unsubscribeAuth?.();
  };
  (window as Window & { __rbPageCleanup?: (() => void | Promise<void>) | null }).__rbPageCleanup = cleanup;
  window.addEventListener('pagehide', cleanup, { once: true });
  // Do not dispose on beforeunload; cancelled navigation must leave the form functional.

  app.querySelectorAll<HTMLButtonElement>('[data-toggle-password]').forEach((button) => {
    button.addEventListener('click', () => {
      if (!isCurrent()) return;
      const input = app.querySelector<HTMLInputElement>(`#${button.dataset.togglePassword}`);
      if (!input) return;
      input.type = input.type === 'password' ? 'text' : 'password';
      button.textContent = input.type === 'password' ? 'SHOW' : 'HIDE';
      button.setAttribute('aria-pressed', String(input.type === 'text'));
    }, { signal });
  });

  if (recoveryMode) {
    const form = app.querySelector<HTMLFormElement>('#recoveryForm');
    const password = app.querySelector<HTMLInputElement>('#newPassword');
    const submit = app.querySelector<HTMLButtonElement>('#recoverySubmit');
    if (!form || !password || !submit) throw new Error('Recovery form failed to mount');
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!isCurrent() || submit.disabled || navigating || !form.reportValidity()) return;
      submit.disabled = true;
      setStatus('LOCKIN’ YOUR NEW ACCESS...', false, true);
      try {const auth=await authDeadline(initializeAuth(),12000);if(!isCurrent())return;if(!auth.ready||!auth.user){setStatus('Recovery session unavailable. Open your recovery email link again.',true);return;}const {error}=await authDeadline(supabase.auth.updateUser({password:password.value}));if(!isCurrent())return;if(error)return setStatus(error.message,true);navigating=true;setStatus('ACCESS LOCKED — YOU TAPPED IN');redirectTimer=window.setTimeout(()=>{if(isCurrent())location.replace(next);},500);}
      catch(error){setStatus(error instanceof Error?error.message:'Unable to update password. Try again.',true);}finally{if(isCurrent()&&!navigating)submit.disabled=false;}
    }, { signal });
    return;
  }

  let mode: 'signin' | 'signup' = 'signin';
  let pending = false;
  const form = app.querySelector<HTMLFormElement>('#authForm');
  const email = app.querySelector<HTMLInputElement>('#email');
  const password = app.querySelector<HTMLInputElement>('#password');
  const displayName = app.querySelector<HTMLInputElement>('#displayName');
  const displayNameLabel = app.querySelector<HTMLElement>('#displayNameLabel');
  const submitButton = app.querySelector<HTMLButtonElement>('#submitButton');
  const recoverButton = app.querySelector<HTMLButtonElement>('#recoverButton');
  if (!form || !email || !password || !displayName || !displayNameLabel || !submitButton || !recoverButton) throw new Error('Tap In form failed to mount');

  const enter=(destination=next)=>{
    if(!isCurrent()||navigating)return;
    navigating=true;setStatus('RICH ID VERIFIED — ENTERING YOUR UNIVERSE');
    submitButton.disabled=true;recoverButton.disabled=true;
    // Keep an actual link available even if Safari defers automatic navigation.
    const link=document.createElement('a');link.href=destination;link.textContent='ENTER YOUR UNIVERSE';link.className='auth-primary';link.style.cssText='display:grid;place-items:center;margin-top:12px';status.after(link);
    redirectTimer=window.setTimeout(()=>{if(isCurrent())location.replace(destination);},150);
  };
  const resume=app.querySelector<HTMLButtonElement>('#rbResumeSession');
  resume?.addEventListener('click',async()=>{
    if(!isCurrent()||pending||navigating)return;
    pending=true;resume.disabled=true;submitButton.disabled=true;recoverButton.disabled=true;
    setStatus('CHECKING EXISTING RICH ID...',false,true);
    try{
      const current=await authDeadline(initializeAuth(),12000);
      if(!isCurrent())return;
      if(!current.session||!current.user){setStatus('No verified session found. Tap in with your email and password.',true);return;}
      const verified=await authDeadline(supabase.auth.getUser(current.session.access_token),10000);
      if(verified.error||!verified.data.user){setStatus('Session could not be verified. Sign in again.',true);return;}
      enter();
    }catch{setStatus('Session check timed out. Reload this gateway or sign in again.',true);}
    finally{pending=false;if(isCurrent()&&!navigating){resume.disabled=false;submitButton.disabled=false;recoverButton.disabled=false;}}
  },{signal});
  unsubscribeAuth=subscribeAuth((current)=>{
    // Never redirect within an SDK auth event callback.
    if(current.session&&current.user&&reason!=='session'&&!pending)window.setTimeout(()=>{if(!pending&&!navigating&&getAuthSnapshot().ready&&getAuthSnapshot().user?.id===current.user?.id&&getAuthSnapshot().session)enter();},0);
  });
  const modeTabs = Array.from(app.querySelectorAll<HTMLButtonElement>('[data-auth-mode]'));
  const modePanel = app.querySelector<HTMLElement>('#rbAccessPanel');
  const title = app.querySelector<HTMLElement>('#rbAccessTitle');
  const intro = app.querySelector<HTMLElement>('#rbAccessIntro');
  const reveal = app.querySelector<HTMLButtonElement>('[data-toggle-password="password"]');
  const chooseMode = (button: HTMLButtonElement, focus = false) => {
    if (!isCurrent() || pending || navigating) return;
    const selected = button.dataset.authMode === 'signup' ? 'signup' : 'signin';
    if (mode !== selected) {
      // Keep the email, but do not carry a typed or revealed password into the other flow.
      password.value = '';
      password.type = 'password';
      if (reveal) { reveal.textContent = 'SHOW'; reveal.setAttribute('aria-pressed', 'false'); }
    }
    mode = selected;
    const signup = mode === 'signup';
    for (const tab of modeTabs) {
      const active = tab === button;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
    }
    if (focus) button.focus();
    modePanel?.setAttribute('aria-labelledby', button.id);
    if (title) title.textContent = signup ? 'Create your Rich ID' : 'Sign in to Rich Bizness';
    if (intro) intro.textContent = signup ? 'Set up one account for your avatar, saves and creator tools.' : 'Use your email and password to enter the Universe.';
    displayNameLabel.hidden = !signup;
    displayName.required = signup;
    password.autocomplete = signup ? 'new-password' : 'current-password';
    password.minLength = signup ? 8 : 0;
    password.placeholder = signup ? 'At least 8 characters' : 'Enter your password';
    recoverButton.hidden = signup;
    if (resume) resume.hidden = signup;
    submitButton.textContent = signup ? 'CREATE MY RICH ID' : 'SIGN IN';
    setStatus(signup ? 'We’ll ask you to verify your email.' : reason === 'session' ? 'Your session expired. Sign in again.' : 'Ready to sign in.');
  };
  modeTabs.forEach((button, index) => {
    button.addEventListener('click', () => chooseMode(button), { signal });
    button.addEventListener('keydown', event => {
      const target = event.key === 'Home' ? 0 : event.key === 'End' ? modeTabs.length - 1 :
        event.key === 'ArrowRight' ? (index+1)%modeTabs.length :
        event.key === 'ArrowLeft' ? (index+modeTabs.length-1)%modeTabs.length : -1;
      const nextTab = modeTabs[target];
      if (nextTab && !pending && !navigating) { event.preventDefault(); chooseMode(nextTab, true); }
    }, { signal });
  });
  const initialTab = modeTabs.find(button => button.dataset.authMode === (startInSignup ? 'signup' : 'signin'));
  if (initialTab) chooseMode(initialTab);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!isCurrent() || pending || navigating || !form.reportValidity()) return;
    if(touch)touch.textContent='Touch: sign-in submitted';
    pending = true;
    submitButton.disabled = true;
    recoverButton.disabled = true;
    setStatus(mode === 'signup' ? 'BUILDIN’ YOUR RICH ID...' : 'VERIFYIN’ YOUR RICH ID...', false, true);

    const credentials = { email: email.value.trim().toLowerCase(), password: password.value };
    const chosenName = displayName.value.trim();
    const username = usernameFrom(chosenName || (credentials.email.split('@')[0]??'member'));
    const destination=mode==='signup'?onboardingEntry(next):next;
    try {
      const result=await authDeadline(mode==='signup'
        ? supabase.auth.signUp({...credentials,options:{emailRedirectTo:`${location.origin}/tap-in.html?next=${encodeURIComponent(destination)}`,data:{display_name:chosenName,username}}})
        : supabase.auth.signInWithPassword(credentials));
      if(!isCurrent())return;
      if(result.error)return setStatus(result.error.message,true);
      if(!result.data.session)return setStatus(mode==='signup'?'Check your email and open the confirmation link. It takes you to Complete Rich ID before you enter.':'No verified session returned. Please try again.',mode!=='signup');
      // No database, XP or profile request belongs in the login critical path.
      setStatus('RICH ID ACCEPTED — OPENING DESTINATION');
      enter(destination);
    }catch(error){
      if(!isCurrent())return;
      setStatus('Sign-in did not complete. '+(document.body.dataset.rbAccessNetwork??'No auth request reached the browser network layer.')+' — retry or continue an existing session.',true);
    }finally{pending=false;if(isCurrent()&&!navigating){submitButton.disabled=false;recoverButton.disabled=false;}}
  }, { signal });

  recoverButton.addEventListener('click', async () => {
    if (!isCurrent() || pending || navigating || mode !== 'signin') return;
    if (!email.validity.valid) { setStatus('Enter a valid email to get a password reset link.', true); email.focus(); return; }
    pending = true;
    recoverButton.disabled = true;
    submitButton.disabled = true;
    setStatus('SENDING YOUR GET-BACK-IN LINK...', false, true);
    const redirect = `${location.origin}/tap-in.html?mode=recovery&next=${encodeURIComponent(next)}`;
    try{const {error}=await authDeadline(supabase.auth.resetPasswordForEmail(email.value.trim().toLowerCase(),{redirectTo:redirect}));if(isCurrent())setStatus(error?.message??'CHECK YOUR EMAIL — YOUR LINK ON THE WAY',Boolean(error));}catch(error){setStatus(error instanceof Error?error.message:'Unable to send recovery link. Try again.',true);}finally{pending=false;if(isCurrent()&&!navigating){recoverButton.disabled=false;submitButton.disabled=false;}}
  }, { signal });
}
