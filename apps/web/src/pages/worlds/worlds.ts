import {mountXpRuntime} from '../../core/xp/xp-runtime';
import '../../styles/xp-runtime.css';
import {initializeAuth,subscribeAuth} from '../../core/auth/auth-store';
import './worlds.css';
import {mountOrganizationDirectory} from './organization-directory';
const room=new URLSearchParams(location.search).get('room');
const app=document.querySelector<HTMLElement>('#app')!;
const businesses=['Enterprise','Corporations','Franchises','Cooperatives','Unions','Foundations','Fundraisers','Small businesses','Startups','Local businesses','Independent workers'];
const media: [string,string,string][]=[['Tubi','Free movies and TV','https://tubitv.com/'],['Pluto TV','Free live channels','https://pluto.tv/'],['The Roku Channel','Free TV and movies','https://therokuchannel.roku.com/'],['Plex','Free TV and movies','https://www.plex.tv/'],['Netflix','Subscription movies and TV','https://www.netflix.com/'],['Prime Video','Movies and TV','https://www.primevideo.com/'],['Disney+','Movies and TV','https://www.disneyplus.com/'],['Hulu','Movies and TV','https://www.hulu.com/'],['YouTube','Creator cinema and live channels','https://www.youtube.com/'],['Project Gutenberg','Public domain books (check local rights)','https://www.gutenberg.org/'],['LibriVox','Public domain audiobooks (check local rights)','https://librivox.org/'],['Fire TV','Device ecosystem','https://www.amazon.com/firetv'],['Roku','Device ecosystem','https://www.roku.com/']];
const rooms=[['businesses','Businesses','Organization directory and local business network'],['movie-room','Global Entertainment','Official media destinations'],['on-the-go-dash','On The Go Dash','Mobility and local services'],['private-worlds','Private Worlds','Verified entitlement required']] as const;
const academy = room === 'womens-academy';
const known = academy || rooms.some(([key]) => key === room);
const link=(href:string,label:string)=>{const a=document.createElement('a');a.href=href;a.textContent=label;return a;};
let lastIdentity:string|undefined;
let stopWatching = () => {};

function render(uid: string | null, ready: boolean) {
  stopWatching();
  app.replaceChildren();
  app.dataset.room=known&&room?room:'directory';
  const nav = document.createElement('nav');
  nav.setAttribute('aria-label','World navigation');
  nav.append(link('/rb-secret-door.html','World directory'), link('/creator-dimensions.html','Creator Secret Door'), link('/creator.html','Creator command'));
  const heading = document.createElement('h1');
  heading.textContent = !room ? 'Rich Bizness Worlds' : academy ? 'Women’s Academy'
    : (rooms.find(([key]) => key === room)?.[1] ?? 'Unknown world');
  app.append(link('/portal.html','Omni Portal'), nav, heading);

  if (!known) {
    const list = document.createElement('section');
    for (const [key,title,description] of rooms) {
      const card = document.createElement('article'), titleNode = document.createElement('h2'), copy = document.createElement('p');
      card.dataset.world=key;
      titleNode.textContent = title; copy.textContent = description;
      card.append(titleNode,copy,link('/rb-secret-door.html?room='+key,'Explore world'));
      list.append(card);
    }
    app.append(list);
    if (uid) {
      const lifecycle = new AbortController();
      const channel = 'BroadcastChannel' in window ? new BroadcastChannel('rb-learning-preference') : null;
      let academySlot: HTMLElement | undefined;
      const refreshDoor = () => {
        academySlot?.remove();
        const slot = document.createElement('article');
        slot.hidden = true;slot.dataset.world='womens-academy';
        academySlot = slot;
        list.append(slot);
        void import('./academy').then(({addAcademyDoor}) => {
          if (slot.isConnected) void addAcademyDoor(slot, uid);
        });
      };
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) refreshDoor();
      }, {signal: lifecycle.signal});
      if (channel) channel.onmessage = refreshDoor;
      stopWatching = () => { lifecycle.abort(); channel?.close(); };
      refreshDoor();
    }
    return;
  }
  if (!uid) {
    const note = document.createElement('p');
    note.textContent = ready ? 'Tap In with Rich ID to enter.' : 'Checking Rich ID…';
    app.append(note);
    if (ready) app.append(link('/tap-in.html?next='+encodeURIComponent('/rb-secret-door.html?room='+room),'Tap In'));
    return;
  }
  if (academy) {
    const root = document.createElement('div'); root.className = 'academy'; app.append(root);
    const lifecycle = new AbortController();
    const channel = 'BroadcastChannel' in window ? new BroadcastChannel('rb-learning-preference') : null;
    const refreshAccess = () => {
      if (document.hidden || !root.isConnected) return;
      const content = document.createElement('div'); root.replaceChildren(content);
      void import('./academy').then(({mountAcademy}) => { if (content.isConnected) void mountAcademy(content,uid); });
    };
    // A changed preference must take effect on another open tab. Keep unsaved work
    // on ordinary tab switches, and recheck eligibility before revealing the form.
    let check = 0;
    document.addEventListener('visibilitychange', async () => {
      const revision = ++check;
      root.hidden = true;
      if (document.hidden) return;
      const {canReadAcademy} = await import('./academy');
      const allowed = await canReadAcademy(root,uid);
      if (revision !== check || !root.isConnected) return;
      if (!allowed || !root.querySelector('form')) refreshAccess();
      root.hidden = false;
    }, {signal:lifecycle.signal});
    if (channel) channel.onmessage = refreshAccess;
    stopWatching = () => { lifecycle.abort(); channel?.close(); stopWatching = () => {}; };
    refreshAccess();
    return;
  }
  if (room === 'on-the-go-dash') { app.append(link('/on-the-go-dash.html','Open Dash')); return; }
  if (room === 'private-worlds') {
    app.append(link('/creator-dimensions.html?dimension=private_world&mode=enter','Check verified creator access'));
    return;
  }
  const isBusiness = room === 'businesses';
  const note = document.createElement('p');
  note.textContent = isBusiness ? 'Explore business categories and your organization workspace.' : 'Official media destinations. Availability and subscriptions vary by region.';
  const input = document.createElement('input'); input.type = 'search'; input.placeholder = 'Search this world';
  input.setAttribute('aria-label','Search this world');
  const list = document.createElement('section');
  app.append(note,input,list);
  function filter() {
    list.replaceChildren();
    const rows: [string,string,string][] = isBusiness ? businesses.map(name => [name,'Organization category','']) : media;
    for (const [name,description,url] of rows) {
      if (!(name+' '+description).toLowerCase().includes(input.value.toLowerCase())) continue;
      const card = document.createElement('article'), title = document.createElement('h2'), copy = document.createElement('p');
      title.textContent = name; copy.textContent = description; card.append(title,copy);
      if (url) { const service = link(url,'Open official service'); service.target='_blank'; service.rel='noopener noreferrer'; card.append(service); }
      list.append(card);
    }
  }
  input.oninput = filter; filter();
  if (isBusiness) {
    const orgRoot = document.createElement('div'); orgRoot.id='organization-workspace';
    app.append(link('/on-the-go-dash.html','Explore local delivery and clientele'),orgRoot); mountOrganizationDirectory(orgRoot);
  }
}
const unsubscribe = subscribeAuth(state => {
  const identity = state.ready ? state.user?.id ?? 'guest' : 'checking';
  if (identity === lastIdentity) return;
  lastIdentity = identity;
  render(state.ready ? state.user?.id ?? null : null, state.ready);
  if (state.ready) void mountXpRuntime({readOnly:true}).catch(() => console.warn('[Rich XP] World progression unavailable'));
  else void window.__rbXpRuntime?.cleanup();
});
window.addEventListener('pagehide', () => { unsubscribe(); stopWatching(); app.replaceChildren(); }, {once:true});
window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
void initializeAuth();
