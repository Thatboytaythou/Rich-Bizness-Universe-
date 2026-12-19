type Action='ready'|'create'|'join'|'read'|'draw'|'play'|'next';
type Match={
  code:string;revision:number;phase:'waiting'|'play'|'complete';roundNo:number;you:0|1;waitingForFriend:boolean;
  hand:number[];counts:number[];legal:number[];top:number|null;color:number|null;turn:0|1;winner:number|null;
  lastAction:string|null;lastSeat:number|null;lastCount:number;notice?:string;
};
type Options={
  host:HTMLElement;account:()=>string|null;exit:()=>void;playing:(active:boolean)=>void;
  request:(action:Action,code:string|null,card:number|null,color:number|null,revision:number|null,signal:AbortSignal)=>PromiseLike<{data:unknown;error:unknown}>;
};
const codePattern=/^[0-9A-F]{8}$/;
const colors=['red','blue','green','gold'] as const;
const isCard=(n:unknown):n is number=>typeof n==='number'&&Number.isInteger(n)&&n>=0&&n<108;
const isSeat=(n:unknown):n is 0|1=>n===0||n===1;
const nonnegative=(n:unknown,limit=2147483647):n is number=>typeof n==='number'&&Number.isInteger(n)&&n>=0&&n<=limit;
const list=(v:unknown):v is number[]=>Array.isArray(v)&&v.length<=108&&v.every(isCard);
function matchFrom(data:unknown):Match|null{
  const m=data as Match|null;
  if(!m||typeof m!=='object'||typeof m.code!=='string'||!codePattern.test(m.code)||!nonnegative(m.revision)||
    !nonnegative(m.roundNo)||!['waiting','play','complete'].includes(m.phase)||!isSeat(m.you)||!isSeat(m.turn)||
    (m.winner!==null&&!isSeat(m.winner))||(m.lastSeat!==null&&!isSeat(m.lastSeat))||
    !nonnegative(m.lastCount,4)||typeof m.waitingForFriend!=='boolean'||
    !list(m.hand)||!list(m.legal)||!m.legal.every(c=>m.hand.includes(c))||!Array.isArray(m.counts)||
    m.counts.length!==2||m.counts[m.you]!==m.hand.length||!m.counts.every(v=>nonnegative(v,108))||
    (m.phase==='waiting'?(m.top!==null||m.color!==null):(!isCard(m.top)||!nonnegative(m.color,3))))return null;
  return m;
}
const title=(card:number)=>{
  if(card>=100)return card>=104?'Wild +4':'Wild';
  const n=card%25;
  return n<19?String(Math.floor((n+1)/2)):n<21?'Skip':n<23?'Reverse':'+2';
};
const cardColor=(card:number)=>card>=100?'wild':colors[Math.floor(card/25)];
const describe=(card:number)=>card>=100?title(card):cardColor(card)+' '+title(card);

export function mountColorClashInvite({host,account,exit,playing,request}:Options){
  host.innerHTML=`<section class="rcc-invite" aria-labelledby="ccInviteTitle"><header><div><small>RICH COLOR CLASH</small><h2 id="ccInviteTitle" tabindex="-1">Head-to-head invite</h2></div>
      <button class="rcc-btn" type="button" id="ccInviteExit">Return to Solo</button></header>
    <p>Two real players. No bots, no XP or leaderboard changes. Reverse and Skip give you another turn. Draw penalties are applied immediately.</p>
    <div id="ccInviteLobby"><a id="ccInviteSignIn" class="rcc-btn" href="/tap-in.html?next=%2Frich-color-clash.html%3Fmode%3Dinvite" hidden>Tap In to play</a>
      <label for="ccInviteCode">Invite code</label><input class="rcc-input" id="ccInviteCode" maxlength="8" autocomplete="off" spellcheck="false" autocapitalize="characters">
      <div class="rcc-invite-actions"><button type="button" class="rcc-btn primary" id="ccInviteCreate">Create match</button>
      <button type="button" class="rcc-btn" id="ccInviteJoin">Join match</button>
      <button type="button" class="rcc-btn" id="ccInviteReconnect" hidden>Reconnect</button>
      <button type="button" class="rcc-btn" id="ccInviteRetry" hidden>Retry connection</button></div>
    </div>
    <p class="rcc-log" id="ccInviteStatus" role="status"></p>
    <section hidden id="ccInviteMatch" aria-label="Invite match">
      <div class="rcc-invite-actions"><strong id="ccRoomCode"></strong><button type="button" class="rcc-btn" id="ccCopyCode">Copy code</button>
      <button type="button" class="rcc-btn" id="ccCheckMatch">Check match</button></div>
      <p id="ccInviteTurn" aria-live="polite"></p><p id="ccInviteOpponent"></p>
      <div id="ccInviteTop" class="rcc-invite-top"></div>
      <div id="ccInviteWild" aria-label="Choose wild color" hidden><p>Choose the wild color</p>
        <div class="rcc-invite-actions">${colors.map((c,i)=>`<button type="button" class="rcc-btn" data-invite-color="${i}">${c}</button>`).join('')}</div>
        <button type="button" class="rcc-btn" id="ccCancelWild">Cancel</button>
      </div>
      <div id="ccInviteHand" class="rcc-invite-hand" aria-label="Your private hand"></div>
      <div class="rcc-invite-actions"><button type="button" class="rcc-btn primary" id="ccInviteDraw">Draw card</button>
      <button type="button" class="rcc-btn primary" id="ccInviteNext" hidden>Start next round</button></div>
    </section></section>`;
  const q=<T extends HTMLElement>(id:string)=>host.querySelector<T>('#'+id)!;
  const lobby=q('ccInviteLobby'),board=q('ccInviteMatch'),status=q('ccInviteStatus'),hand=q('ccInviteHand'),wild=q('ccInviteWild');
  const input=q<HTMLInputElement>('ccInviteCode');
  const button=(id:string)=>q<HTMLButtonElement>(id);
  let person:string|null=null,match:Match|null=null,generation=0,open=false,ready=false,busy=false,uncertain=false,pendingWild:number|null=null;
  let timer:number|undefined,job:AbortController|undefined;
  const key=()=>person?'rb.color-clash.invite.v1:'+encodeURIComponent(person):'';
  const saved=()=>{try{const code=person?localStorage.getItem(key())??'':'';return codePattern.test(code)?code:'';}catch{return '';}};
  const report=(message:string)=>{status.textContent=message;};
  const canMove=()=>!!match&&match.phase==='play'&&match.turn===match.you&&!busy&&!uncertain;
  const paint=()=>{
    const m=match,allowed=canMove();
    lobby.hidden=!!m;board.hidden=!m;q('ccInviteSignIn').hidden=!!person;
    input.disabled=!person||busy;button('ccInviteReconnect').hidden=!saved();
    button('ccInviteRetry').hidden=!!ready||!person;button('ccInviteRetry').disabled=busy;
    for(const id of ['ccInviteCreate','ccInviteJoin','ccInviteReconnect'])button(id).disabled=!ready||busy;
    playing(m?.phase==='play');
    if(!m)return;
    q('ccRoomCode').textContent='Match '+m.code;
    q('ccInviteTurn').textContent=m.phase==='waiting'?'Waiting for your friend to join.':
      m.phase==='complete'?(m.winner===null?'Round tied.':m.winner===m.you?'You won this round.':'Your friend won this round.'):
      m.turn===m.you?'Your turn.':'Your friend’s turn.';
    const last=m.lastAction==='draw'?(m.lastCount?' drew and passed.':' passed.'):
      m.lastAction==='draw2'||m.lastAction==='draw4'?' played a draw penalty.':
      m.lastAction?' played a card.':'';
    q('ccInviteOpponent').textContent=m.waitingForFriend?'Share the code with one friend.':
      `Round ${m.roundNo} · Friend: ${m.counts[1-m.you]} cards${last?' · '+(m.lastSeat===m.you?'You':'Friend')+last:''}`;
    const top=m.top,color=m.color;
    q('ccInviteTop').innerHTML=top===null||color===null?'':`<div class="rcc-card ${colors[color]}" aria-label="Top card: ${describe(top)}; active color: ${colors[color]}">${title(top)}</div><strong>Active color: ${colors[color]}</strong>`;
    wild.hidden=pendingWild===null||!allowed;
    button('ccCheckMatch').disabled=busy;
    button('ccInviteDraw').disabled=!allowed||pendingWild!==null;
    button('ccInviteNext').hidden=m.you!==0||m.phase!=='complete';button('ccInviteNext').disabled=busy||uncertain;
    hand.innerHTML=m.hand.map(card=>`<button type="button" class="rcc-card ${cardColor(card)}" data-invite-card="${card}" aria-label="${describe(card)}" ${allowed&&pendingWild===null&&m.legal.includes(card)?'':'disabled'}>${title(card)}</button>`).join('');
  };
  const send=async(action:Action,code:string|null=match?.code??null,card:number|null=null,color:number|null=null)=>{
    if(!open||!person||person!==account()||busy)return;
    if(action!=='ready'&&action!=='create'&&(!code||!codePattern.test(code))){report('Enter the eight-character code.');return;}
    const token=generation, owner=person;const current=()=>open&&generation===token&&account()===owner;
    busy=true;
    const ac=new AbortController();job=ac;const timeout=window.setTimeout(()=>ac.abort(),8500);
    let repaint=action!=='read'||uncertain;
    if(repaint){report(action==='ready'?'Checking invite play…':'Checking the match…');paint();}
    try{
      const {data,error}=await request(action,code,card,color,match?.revision??null,ac.signal);
      if(!current())return;
      if(error||ac.signal.aborted)throw error??Error('Timeout');
      if(action==='ready'){
        ready=(data as {ready?:boolean}|null)?.ready===true;
        report(ready?'Create a match or enter your friend’s code.':'Invite play is not available here. Solo still works.');
        return;
      }
      const update=matchFrom(data);
      if(!update){match=null;pendingWild=null;uncertain=false;repaint=true;report('Match unavailable. Check the code or create a new match.');return;}
      if(action!=='create'&&update.code!==code)throw Error('Unexpected match');
      repaint=repaint||!match||update.revision!==match.revision;
      if(repaint)pendingWild=null;
      match=update;uncertain=false;
      try{localStorage.setItem(key(),match.code);}catch{/* You can use the code manually instead. */}
      if(update.notice&&typeof update.notice==='string')report(update.notice);
      else if(repaint)report('Match connected.');
    }catch{
      if(!current())return;
      pendingWild=null;uncertain=true;repaint=true;
      if(action==='ready'){ready=false;report('Invite play couldn’t connect. Retry or return to Solo.');}
      else report('Connection interrupted. Check the match before trying another move.');
    }finally{
      window.clearTimeout(timeout);
      if(current()){busy=false;job=undefined;if(repaint)paint();}
    }
  };
  const refresh=()=>{if(open&&match&&document.visibilityState==='visible')void send('read');};
  button('ccInviteExit').onclick=exit;
  button('ccInviteRetry').onclick=()=>void send('ready');
  button('ccInviteCreate').onclick=()=>void send('create');
  button('ccInviteJoin').onclick=()=>void send('join',input.value.trim().toUpperCase());
  button('ccInviteReconnect').onclick=()=>void send('join',saved());
  button('ccInviteDraw').onclick=()=>{if(canMove()&&pendingWild===null)void send('draw');};
  button('ccInviteNext').onclick=()=>{if(match?.you===0&&match.phase==='complete'&&!uncertain)void send('next');};
  button('ccCheckMatch').onclick=refresh;
  button('ccCancelWild').onclick=()=>{const card=pendingWild;pendingWild=null;paint();hand.querySelector<HTMLButtonElement>(`[data-invite-card="${card}"]`)?.focus();};
  hand.onclick=e=>{
    const control=(e.target as Element).closest<HTMLButtonElement>('[data-invite-card]'),card=Number(control?.dataset.inviteCard);
    if(!control||control.disabled||!canMove()||!match?.legal.includes(card))return;
    if(card>=100){pendingWild=card;paint();wild.querySelector<HTMLButtonElement>('[data-invite-color]')?.focus();}
    else void send('play',match.code,card);
  };
  wild.onclick=e=>{
    const control=(e.target as Element).closest<HTMLButtonElement>('[data-invite-color]');
    if(!control||pendingWild===null||!canMove())return;
    const card=pendingWild;pendingWild=null;void send('play',match?.code??null,card,Number(control.dataset.inviteColor));
  };
  button('ccCopyCode').onclick=async()=>{
    if(!match)return;const code=match.code;
    try{await navigator.clipboard.writeText(code);if(open&&match?.code===code)report('Invite code copied.');}
    catch{if(open&&match?.code===code)report('Share this invite code: '+code);}
  };
  const hide=()=>{
    open=false;generation++;job?.abort();job=undefined;window.clearInterval(timer);
    window.removeEventListener('online',refresh);document.removeEventListener('visibilitychange',refresh);
    host.hidden=true;person=null;match=null;ready=false;busy=false;uncertain=false;pendingWild=null;input.value='';playing(false);
  };
  const show=()=>{
    hide();open=true;person=account();host.hidden=false;paint();q('ccInviteTitle').focus({preventScroll:true});
    if(!person){report('Tap In to create or join a match. Solo still works offline.');return;}
    timer=window.setInterval(refresh,2400);window.addEventListener('online',refresh);document.addEventListener('visibilitychange',refresh);
    void send('ready');
  };
  return {show,hide};
}
