type Action='ready'|'create'|'join'|'read'|'bid'|'play'|'next';
type Play={seat:number;card:number};
type Table={
  code:string;revision:number;phase:'waiting'|'bid'|'play'|'complete';handNo:number;you:0|1;
  seats:string[];hand:number[];counts:number[];legal:number[];bids:number[];won:number[];score:number[];bags:number[];
  turn:number;trick:Play[];lastTrick:Play[];lastWinner:number|null;notice?:string;
};
type Options={
  host:HTMLElement;account:()=>string|null;
  request:(action:Action,code:string,value:number|null,revision:number|null,signal:AbortSignal)=>PromiseLike<{data:unknown;error:unknown}>;
  onExit:()=>void;onPlaying:(active:boolean)=>void;onReady:(ready:boolean)=>void;
};
const codeRule=/^[0-9A-F]{8}$/;
const ranks=['2','3','4','5','6','7','8','9','10','J','Q','K','A'];
const suits=['♣','♦','♥','♠'];
const suitNames=['Clubs','Diamonds','Hearts','Spades'];
const rankNames:Record<string,string>={J:'Jack',Q:'Queen',K:'King',A:'Ace'};
const cardName=(card:number)=>{
  const rank=ranks[card%13]??'';
  return (rankNames[rank]??rank)+' of '+suitNames[Math.floor(card/13)];
};
const face=(card:number)=>ranks[card%13]+String(suits[Math.floor(card/13)]);
const red=(card:number)=>card>=13&&card<39?' red':'';
const integers=(v:unknown,len:number,min:number,max:number)=>Array.isArray(v)&&v.length===len&&v.every(x=>Number.isInteger(x)&&x>=min&&x<=max);
const cards=(v:unknown)=>Array.isArray(v)&&v.length<=13&&v.every(x=>Number.isInteger(x)&&x>=0&&x<52);
const plays=(v:unknown)=>Array.isArray(v)&&v.length<=4&&v.every(x=>Number.isInteger(x?.seat)&&x.seat>=0&&x.seat<=3&&cards([x.card]));
function tableFrom(value:unknown):Table|null {
  const t=value as Table|null;
  if(!t||typeof t!=='object'||!codeRule.test(t.code)||!['waiting','bid','play','complete'].includes(t.phase)||
   !integers([t.revision,t.handNo],2,0,2147483647)||(t.you!==0&&t.you!==1)||
   !integers([t.turn],1,0,3)||!cards(t.hand)||!cards(t.legal)||!t.legal.every(c=>t.hand.includes(c))||
   !integers(t.counts,4,0,13)||t.counts[t.you]!==t.hand.length||!integers(t.bids,4,-1,13)||
   !integers(t.won,4,0,13)||!integers(t.score,2,-2147483648,2147483647)||!integers(t.bags,2,0,9)||
   !Array.isArray(t.seats)||t.seats.length!==4||t.seats[0]!=='player'||!['player','open'].includes(t.seats[1]??'')||
   t.seats[2]!=='bot'||t.seats[3]!=='bot'||!plays(t.trick)||!plays(t.lastTrick)||
   (t.lastWinner!==null&&!integers([t.lastWinner],1,0,3)))return null;
  return t;
}

export function mountSpadesInvite({host,account,request,onExit,onPlaying,onReady}:Options){
  host.innerHTML=`<section class="rsr-card rsr-invite" aria-labelledby="spadesInviteTitle">
    <header><div><small>RICH SPADES ROYALE</small><h2 id="spadesInviteTitle" tabindex="-1">Invite table</h2></div><button type="button" class="rsr-btn" id="spadesExit">Return to Solo</button></header>
    <p>Two real players on opposing teams, one bot partner each. Unranked: no XP, leaderboard, or Solo save changes.</p>
    <div id="spadesLobby"><a id="spadesInviteSignIn" class="rsr-btn" hidden>Tap In to play</a>
      <label for="spadesInviteCode">Invite code</label><input id="spadesInviteCode" class="rsr-input" maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false">
      <div class="rsr-controls"><button type="button" id="spadesCreate" class="rsr-btn primary">Create table</button>
      <button type="button" id="spadesJoin" class="rsr-btn">Join table</button><button type="button" id="spadesRetry" class="rsr-btn" hidden>Retry connection</button><button type="button" id="spadesResume" class="rsr-btn" hidden>Reconnect</button></div>
    </div>
    <p id="spadesInviteStatus" role="status" class="rsr-turn"></p>
    <section id="spadesMatch" aria-label="Spades match" hidden>
      <div class="rsr-invite-toolbar"><strong id="spadesCode"></strong><button type="button" id="spadesCopyCode" class="rsr-btn">Copy code</button>
      <button type="button" id="spadesRefresh" class="rsr-btn">Check table</button></div>
      <p id="spadesPhase"></p><ol id="spadesSeats" class="rsr-invite-seats"></ol>
      <p id="spadesScore" class="rsr-online-score"></p><div class="rsr-online-felt"><p id="spadesTrick" class="rsr-invite-trick"></p><div id="spadesTrickCards" class="rsr-trick" aria-label="Played cards"></div></div>
      <div id="spadesBids" class="rsr-bid"></div><div id="spadesHand" class="rsr-invite-hand" aria-label="Your private hand"></div>
      <button type="button" id="spadesNext" class="rsr-btn primary" hidden>Deal next hand</button>
    </section></section>`;
  const q=<T extends HTMLElement>(id:string)=>host.querySelector<T>('#'+id)!;
  const lobby=q('spadesLobby'),match=q('spadesMatch'),status=q('spadesInviteStatus'),input=q<HTMLInputElement>('spadesInviteCode');
  const join=q<HTMLButtonElement>('spadesJoin'),create=q<HTMLButtonElement>('spadesCreate'),resume=q<HTMLButtonElement>('spadesResume'),retry=q<HTMLButtonElement>('spadesRetry');
  const signIn=q<HTMLAnchorElement>('spadesInviteSignIn'),refresh=q<HTMLButtonElement>('spadesRefresh'),next=q<HTMLButtonElement>('spadesNext');
  const hand=q('spadesHand'),bids=q('spadesBids');
  signIn.href='/tap-in.html?next='+encodeURIComponent('/rich-spades-royale.html?mode=invite');
  let active=false,ready=false,busy=false,uncertain=false,epoch=0,table:Table|null=null,owner:string|null=null;
  let timer:number|undefined,controller:AbortController|undefined;
  const recoveryKey=()=>owner?'rb.spades.invite.v1:'+encodeURIComponent(owner):'';
  const remembered=()=>{
    try{const code=localStorage.getItem(recoveryKey())??'';return codeRule.test(code)?code:'';}catch{return '';}
  };
  const remember=(code:string)=>{
    try{if(owner)localStorage.setItem(recoveryKey(),code);}catch{/* Share the code to reconnect when storage is disabled. */}
  };
  const seatName=(seat:number)=>seat===table?.you?'You':seat<2?(table?.seats[seat]==='open'?'Open seat':'Friend'):
    (seat%2===table?.you?'Your bot partner':'Rival bot');
  const paint=()=>{
    const t=table;
    lobby.hidden=!!t;match.hidden=!t;signIn.hidden=!!owner;
    create.disabled=join.disabled=resume.disabled=busy||!ready;
    input.disabled=!owner||busy;resume.hidden=!owner||!remembered();retry.hidden=!owner||ready;retry.disabled=busy;
    onPlaying(!!t&&t.phase==='play');
    if(!t)return;
    q('spadesCode').textContent='Table '+t.code;
    refresh.disabled=busy;
    q('spadesPhase').textContent=t.phase==='waiting'?'Share this code. Waiting for your friend to join.':
      t.phase==='bid'?(t.bids[t.you]===-1?'Choose your bid.':'Bid saved. Waiting for your friend.'):
      t.phase==='play'?(t.turn===t.you?'Your turn.':'Waiting for '+seatName(t.turn)+'.'):'Hand complete.';
    q('spadesSeats').innerHTML=t.seats.map((_,seat)=>`<li class="${t.phase==='play'&&t.turn===seat?'rsr-current':''}"><strong>${seatName(seat)}</strong> · ${t.counts[seat]} cards · bid ${t.bids[seat]===-1?'–':t.bids[seat]} · ${t.won[seat]} tricks</li>`).join('');
    q('spadesScore').textContent=`Hand ${t.handNo||1} · Your team ${t.score[t.you]} (${t.bags[t.you]} bags) · Rival team ${t.score[1-t.you]} (${t.bags[1-t.you]} bags)`;
    const shown=t.trick.length?t.trick:t.lastTrick, trickLabel=t.trick.length?'Current trick':t.lastWinner===null?'No trick yet':'Last trick: '+seatName(t.lastWinner)+' won';
    q('spadesTrick').textContent=trickLabel+(shown.length?' · '+shown.map(p=>seatName(p.seat)+' '+face(p.card)).join(' · '):'');
    q('spadesTrickCards').innerHTML=[2,1,3,0].map(relative=>{const seat=(relative+t.you)%4,p=shown.find(x=>x.seat===seat);return p?'<div class="rsr-played rsr-pos'+relative+red(p.card)+'"><small>'+seatName(seat)+'</small><b>'+face(p.card)+'</b></div>':'<div class="rsr-empty rsr-pos'+relative+'">'+seatName(seat)+'</div>'}).join('');
    const mayAct=!busy&&!uncertain;
    bids.innerHTML=t.phase==='bid'&&t.bids[t.you]===-1?Array.from({length:14},(_,n)=>`<button type="button" class="rsr-btn" data-invite-bid="${n}" ${mayAct?'':'disabled'}>${n===0?'NIL':n}</button>`).join(''):'';
    hand.innerHTML=t.hand.map(card=>`<button type="button" data-invite-card="${card}" class="rsr-cardface${red(card)}" aria-label="${cardName(card)}" ${mayAct&&t.legal.includes(card)?'':'disabled'}><span class="rsr-rank">${ranks[card%13]}</span><span class="rsr-suit">${suits[Math.floor(card/13)]}</span><small>${face(card)}</small></button>`).join('');
    next.hidden=t.phase!=='complete'||t.you!==0;next.disabled=!mayAct;
  };
  const sync=async(action:Action,code='',value:number|null=null)=>{
    if(!active||!owner||account()!==owner||busy)return;
    if(action!=='ready'&&action!=='create'&&!codeRule.test(code)){status.textContent='Enter the eight-character invite code.';return;}
    const generation=epoch, requestedOwner=owner;
    busy=true;
    const work=new AbortController();controller=work;
    const timeout=window.setTimeout(()=>work.abort(),8500);
    const current=()=>active&&epoch===generation&&account()===requestedOwner;
    // Polls do not rebuild the board or steal focus unless the revision changed.
    const passive=action==='read'&&!uncertain;
    if(!passive){status.textContent=action==='ready'?'Checking invite tables…':action==='read'?'Checking the table…':'Waiting for confirmation…';paint();}
    let repaint=!passive;
    try{
      const {data,error}=await request(action,code,value,table?.revision??null,work.signal);
      if(!current())return;
      if(error||work.signal.aborted)throw error??new Error('Timeout');
      if(action==='ready'){
        ready=Boolean((data as {ready?:boolean}|null)?.ready);
        onReady(ready);
        status.textContent=ready?'Create a table or enter your friend’s code.':'Invite play is not available here. Solo still works.';
        return;
      }
      const nextTable=tableFrom(data);
      if(!nextTable){
        table=null;uncertain=false;repaint=true;
        status.textContent='That table isn’t available. Check the code or create one.';
        return;
      }
      if(action!=='create'&&nextTable.code!==code)throw new Error('Table mismatch');
      repaint=repaint||uncertain||!table||nextTable.revision!==table.revision;
      table=nextTable;uncertain=false;remember(table.code);
      if(nextTable.notice)status.textContent=nextTable.notice;
      else if(repaint)status.textContent='Table connected.';
    }catch{
      if(!current())return;
      uncertain=true;repaint=true;
      if(action==='ready'){ready=false;onReady(false);status.textContent='Invite play could not connect. Return to Solo or check again.';}
      else status.textContent='Connection interrupted. Check the table before trying a move again.';
    }finally{
      window.clearTimeout(timeout);
      if(current()){busy=false;controller=undefined;if(repaint)paint();}
    }
  };
  const refreshTable=()=>{if(active&&table&&document.visibilityState==='visible')void sync('read',table.code);};
  q('spadesExit').onclick=onExit;
  create.onclick=()=>void sync('create');
  join.onclick=()=>void sync('join',input.value.trim().toUpperCase());
  resume.onclick=()=>{const code=remembered();if(code)void sync('join',code);};
  retry.onclick=()=>void sync('ready');
  refresh.onclick=refreshTable;
  next.onclick=()=>{if(table&&!uncertain)void sync('next',table.code);};
  bids.onclick=e=>{const button=(e.target as Element).closest<HTMLButtonElement>('[data-invite-bid]');if(table&&button&&!button.disabled&&!uncertain)void sync('bid',table.code,Number(button.dataset.inviteBid));};
  hand.onclick=e=>{const button=(e.target as Element).closest<HTMLButtonElement>('[data-invite-card]');if(table&&button&&!button.disabled&&!uncertain)void sync('play',table.code,Number(button.dataset.inviteCard));};
  q('spadesCopyCode').onclick=async()=>{if(!table)return;const code=table.code;
    try{await navigator.clipboard.writeText(code);if(active&&table?.code===code)status.textContent='Invite code copied.';}
    catch{if(active&&table?.code===code)status.textContent='Share this invite code: '+code;}
  };
  const close=()=>{
    active=false;epoch++;controller?.abort();controller=undefined;
    window.clearInterval(timer);window.removeEventListener('online',refreshTable);document.removeEventListener('visibilitychange',refreshTable);
    host.hidden=true;owner=null;table=null;ready=false;busy=false;uncertain=false;input.value='';
    onPlaying(false);
  };
  const open=()=>{
    close();active=true;owner=account();host.hidden=false;paint();q('spadesInviteTitle').focus({preventScroll:true});
    if(!owner){status.textContent='Tap In to create or join an invite table. Solo works without an account.';return;}
    timer=window.setInterval(refreshTable,2400);
    window.addEventListener('online',refreshTable);document.addEventListener('visibilitychange',refreshTable);
    void sync('ready');
  };
  return {open,close};
}
