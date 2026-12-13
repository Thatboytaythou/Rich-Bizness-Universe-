import {dimensions,dimensionKeys,entryPath,worldPath} from '../creator/dimension-routes';
import '../creator/creator-layout.css';
import {mountXpRuntime} from '../../core/xp/xp-runtime';
import '../../styles/xp-runtime.css';
import {initializeAuth,subscribeAuth} from '../../core/auth/auth-store';
import './worlds.css';
import {mountOrganizationDirectory} from './organization-directory';
const room=new URLSearchParams(location.search).get('room');
const app=document.querySelector<HTMLElement>('#app')!;
const businesses=['Enterprise','Corporations','Franchises','Cooperatives','Unions','Foundations','Fundraisers','Small businesses','Startups','Local businesses','Independent workers'];
const media: [string,string,string][]=[['Tubi','Free movies and TV','https://tubitv.com/'],['Pluto TV','Free live channels','https://pluto.tv/'],['The Roku Channel','Free TV and movies','https://therokuchannel.roku.com/'],['Plex','Free TV and movies','https://www.plex.tv/'],['Netflix','Subscription movies and TV','https://www.netflix.com/'],['Prime Video','Movies and TV','https://www.primevideo.com/'],['Disney+','Movies and TV','https://www.disneyplus.com/'],['Hulu','Movies and TV','https://www.hulu.com/'],['YouTube','Creator cinema and live channels','https://www.youtube.com/'],['Project Gutenberg','Public domain books (check local rights)','https://www.gutenberg.org/'],['LibriVox','Public domain audiobooks (check local rights)','https://librivox.org/'],['Fire TV','Device ecosystem','https://www.amazon.com/firetv'],['Roku','Device ecosystem','https://www.roku.com/']];
const current=dimensionKeys.find(key=>dimensions[key].room===room);
const academy = room === 'womens-academy';
const known = academy || !!current;
const link=(href:string,label:string)=>{const a=document.createElement('a');a.href=href;a.textContent=label;return a;};
let lastIdentity:string|undefined;
let stopWatching = () => {};

function render(uid: string | null, ready: boolean) {
  stopWatching();
  app.replaceChildren();
  app.dataset.room=known&&room?room:'directory';
  const header=document.createElement('header');
  header.dataset.creatorHeader='';
  const back=link(known?'/rb-secret-door.html':'/portal.html','←');
  back.setAttribute('aria-label',known?'Back to world directory':'Back to Portal');
  const heading=document.createElement('h1');
  heading.textContent=academy?'Women’s Academy':current?dimensions[current].world:'Rich Bizness Worlds';
  header.append(back,heading);app.append(header);
  const nav=document.createElement('nav');
  nav.setAttribute('aria-label','World navigation');
  if(known)nav.append(link('/rb-secret-door.html','World directory'));
  nav.append(link('/creator-dimensions.html','Creator Secret Door'),link('/creator.html','Creator Studio'));
  app.append(nav);
  if (!known) {
    const list = document.createElement('section');
    list.className='world-directory';
    for (const key of dimensionKeys) {
      const item=dimensions[key];
      const card = document.createElement('article'), titleNode = document.createElement('h2'), copy = document.createElement('p');
      card.dataset.world=item.room;
      card.style.setProperty('--cover','url("'+item.art+'")');
      titleNode.textContent=item.world;
      copy.textContent=item.description;
      const explore=link(worldPath(key),'Explore world');
      explore.setAttribute('aria-describedby','label-'+key);
      titleNode.id='label-'+key;
      card.append(titleNode,copy,explore);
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
  if (!current) return;
  const detail=dimensions[current];
  const banner=document.createElement('div');
  banner.className='world-banner';
  banner.style.setProperty('--cover','url("'+detail.art+'")');
  const description=document.createElement('p');
  description.textContent=detail.description;
  banner.append(description);
  if(current==='on_the_go'){
    banner.append(link('/on-the-go-dash.html','Find a service'),link('/on-the-go-dash.html?mode=provider','Provider mode'));
  }else if(current==='movies'){
    banner.append(link('/watch.html','Open Watch'));
  }else if(current==='dash_businesses'){
    banner.append(link('#organization-workspace','Registration and teams'));
  }
  banner.append(link(entryPath(current),current==='private_world'?'Check Private World access':detail.label+' creator tools'));
  app.append(banner);
  if(current==='on_the_go'||current==='private_world')return;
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
    if(location.hash==='#organization-workspace'){
      orgRoot.tabIndex=-1;
      orgRoot.focus({preventScroll:true});
      orgRoot.scrollIntoView({block:'start'});
    }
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
