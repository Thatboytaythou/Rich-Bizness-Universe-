import {creatorBasics,moneyBoundary,startHereUrl,xpBasics,xpMoneyBoundary} from '../../core/onboarding/start-here';
import './avatar.tokyo-guide.css';

type GuideReply={text:string;label?:string;href?:string};
const guide={
  xp:{text:xpBasics+' '+xpMoneyBoundary,label:'Open the starter guide',href:startHereUrl},
  earnings:{text:creatorBasics+' '+moneyBoundary,label:'Open Creator Money',href:'/creator.html?lane=money'},
  relay:{text:'Start the Money Road Relay, cross the three checkpoints in order, then land inside the finish ring. Flying over it won’t count. Your best time stays in this browser.',label:'Find the relay',href:'#rbMoneyRoadRelay'},
  delivery:{text:'Tap Start delivery and follow the City Map to the Money Road vendor. Pick up the parcel on foot, enter the Creative District gate and deliver it at the recording console.',label:'Find Studio Delivery',href:'#rbMoneyRoadDelivery'},
  social:{text:'Tap Join public lobby to share your position with other signed-in members. To talk, open City chat and tap Join chat. Street locals are simulated, not other players.',label:'Find City Lobby',href:'#alCityLobby'},
  avatar:{text:'Open Avatar Studio and choose Customize. Use Wardrobe to build a fit and Fitting Room to see it from the front, side or back. Try-ons don’t replace your saved look unless you save.',label:'Open Avatar Studio',href:'/avatar-characters.html'},
  upload:{text:'Choose your media in Upload, preview your edits, then publish when you’re ready. To recover an interrupted upload, use the same browser, account and original file.',label:'Open My Releases',href:'/upload.html?view=releases'},
  powers:{text:'Tap Powers below the City scene. Flight, Speed and Air change how you move. Fire, Water, Earth, Lightning and Light are visual effects. Use Land to come back down from Flight.',label:'Find City controls',href:'#alTokyoEntry'},
  performance:{text:'Open Travel & character and use the City graphics controls. Try Lower Power if movement feels jumpy; switch to Sharper when the City runs smoothly. You don’t need to reset your avatar.'},
  account:{text:'For account controls, go to Profile → Settings → Account & Security. Never enter a password, payment number or verification code here.',label:'Open Account & Security',href:'/settings.html#security'},
  store:{text:'Store checkout isn’t open yet. There’s no payment step to complete in this guide.'},
  news:{text:'Studio Delivery and Money Road Relay are available in Living City. Avatar Studio has a fitting room and mix-and-match wardrobe. Upload can recover supported interrupted uploads.',label:'See Money Road Relay',href:'#rbMoneyRoadRelay'},
  upcoming:{text:'There’s no confirmed release date to share here. I can show you what’s available today, but I won’t guess what’s shipping next.'},
} satisfies Record<string,GuideReply>;
const routes:[RegExp,keyof typeof guide][]=[
  [/\b(coming soon|coming next|roadmap|when.*(release|launch)|future|plans|next upgrade)\b/,'upcoming'],
  [/\b(earn\w* money|mak\w* money|monetiz\w*|monetis\w*|payout\w*|revenue|creator money|withdraw\w*)\b/,'earnings'],
  [/\b(xp|rich level|level up|rich points|coins)\b/,'xp'],
  [/\b(relay|checkpoint|race|finish ring|best time)\b/,'relay'],
  [/\b(deliver\w*|vendor|parcel|mission|recording console)\b/,'delivery'],
  [/\b(lag\w*|slow|graphics|performance|freeze|freez\w+|jumpy|stutter\w*|sharper|fps)\b/,'performance'],
  [/\b(powers?|fly|flight|land|speed|jump|lightning|fire|water|earth)\b/,'powers'],
  [/\b(lobby|chat|friends?|talk|multiplayer|together|social)\b/,'social'],
  [/\b(avatar|fit|fitting|character|clothes|wardrobe|outfit)\b/,'avatar'],
  [/\b(upload\w*|publish\w*|resume|recover|trim|captions?|my releases)\b/,'upload'],
  [/\b(sign[ -]?(in|out)|password|account|rich id|login|logout)\b/,'account'],
  [/\b(store|checkout|pay\w*|wallpaper|purchase|refund)\b/,'store'],
  [/\b(what.?s new|updates?|latest|recent|upgrades?)\b/,'news'],
];
export function tokyoReply(question:string):GuideReply{
 const input=question.normalize('NFKC').toLowerCase().trim();
 const match=routes.find(([pattern])=>pattern.test(input));
 return match?guide[match[1]]:{text:'I don’t have an answer for that yet. Ask about XP, creator earnings, the City, avatars, uploads, or what’s new.'};
}

export function mountTokyoGuide(trigger:HTMLButtonElement,signal:AbortSignal,onOpen:(open:boolean)=>void){
 const dialog=document.createElement('dialog');
 dialog.className='rb-tokyo';
 dialog.setAttribute('aria-labelledby','rbTokyoTitle');
 dialog.setAttribute('aria-describedby','rbTokyoPrivacy');
 dialog.innerHTML=`
  <div class="rb-tokyo-head"><span class="rb-tokyo-mark" aria-hidden="true">✦</span><div><small>MONEY ROAD · CITY GUIDE</small><h2 id="rbTokyoTitle">Tokyo</h2></div><button type="button" data-tokyo-close aria-label="Close Tokyo guide" autofocus>✕</button></div>
  <p class="rb-tokyo-intro" id="rbTokyoPrivacy">Ask about Rich Bizness. This guide uses built-in answers and keeps your questions on this screen.</p>
  <div class="rb-tokyo-quick" role="group" aria-label="Quick questions"><button type="button">How do I run the relay?</button><button type="button">Join the City lobby</button><button type="button">What’s new?</button><button type="button">Coming soon</button><button type="button">How does XP work?</button><button type="button">How can I make money?</button></div>
  <ol class="rb-tokyo-log" role="log" aria-label="Tokyo answers"></ol>
  <form class="rb-tokyo-form"><label for="rbTokyoQuestion">Ask Tokyo</label><div><input id="rbTokyoQuestion" placeholder="What do you need help with?" type="text" inputmode="text" maxlength="240" autocomplete="off"><button type="submit">Ask</button></div></form>`;
 document.body.append(dialog);
 const log=dialog.querySelector<HTMLOListElement>('.rb-tokyo-log')!;
 const input=dialog.querySelector<HTMLInputElement>('input')!;
 const close=dialog.querySelector<HTMLButtonElement>('[data-tokyo-close]')!;
 const ask=(value:string)=>{
   const question=value.trim().slice(0,240);
   if(!question)return;
   const echo=document.createElement('li');echo.className='rb-tokyo-user';echo.textContent=question;
   const response=document.createElement('li');response.className='rb-tokyo-answer';
   const name=document.createElement('strong');name.textContent='Tokyo';
   const answer=tokyoReply(question);const body=document.createElement('p');body.textContent=answer.text;
   response.append(name,body);
   if(answer.href&&answer.label){const a=document.createElement('a');a.href=answer.href;a.textContent=answer.label;response.append(a);}
   log.append(echo,response);
   while(log.children.length>16){log.firstElementChild?.remove();log.firstElementChild?.remove();}
   log.scrollTop=log.scrollHeight;
 };
 close.onclick=()=>dialog.close();
 dialog.querySelectorAll<HTMLButtonElement>('.rb-tokyo-quick button').forEach(button=>{button.onclick=()=>ask(button.textContent??'');});
 dialog.querySelector('form')!.onsubmit=event=>{event.preventDefault();ask(input.value);input.value='';};
 let target:HTMLElement|null=null;
 dialog.addEventListener('click',event=>{
   const link=(event.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#"]');
   if(!link)return;
   const dest=document.getElementById(link.hash.slice(1));if(!dest)return;
   event.preventDefault();target=dest;dialog.close();
 },{signal});
 dialog.addEventListener('close',()=>{
   onOpen(false);
   if(target){
     const dest=target;target=null;
     const focus=dest.matches('button,a')?dest:dest.querySelector<HTMLElement>('button:not([disabled]),a[href]');
     dest.scrollIntoView({block:'start'});focus?.focus({preventScroll:true});
   }else trigger.focus({preventScroll:true});
   input.value='';log.replaceChildren();
 },{signal});
 signal.addEventListener('abort',()=>{if(dialog.open)dialog.close();onOpen(false);dialog.remove();},{once:true});
 return {open(){if(signal.aborted||dialog.open)return;dialog.showModal();onOpen(true);close.focus({preventScroll:true});}};
}
