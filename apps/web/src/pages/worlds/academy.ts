import { getAuthSnapshot, subscribeAuth } from '../../core/auth/auth-store';
import type { PrivateCallSession } from '../../core/livekit/private-call';
import { supabase } from '../../core/supabase/client';
import { secureId, fetchJsonWithTimeout } from '../../core/lifecycle/browser-capabilities';

export const academyRoute = '/rb-secret-door.html?room=womens-academy';

function element<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

function active(root: HTMLElement, uid: string) {
  const auth = getAuthSnapshot();
  return root.isConnected && auth.ready && auth.user?.id === uid;
}

async function preference(uid: string) {
  const { data, error } = await supabase.from('rb_learning_preferences')
    .select('gender').eq('user_id', uid).maybeSingle();
  if (error) throw error;
  return data?.gender ?? 'undisclosed';
}

export async function canReadAcademy(root: HTMLElement, uid: string) {
  try { return await preference(uid) === 'female' && active(root,uid); }
  catch { return false; }
}

export async function addAcademyDoor(root: HTMLElement, uid: string) {
  try {
    if (await preference(uid) !== 'female' || !active(root, uid)) return;
    const card = element('article'), link = element('a', 'Enter classes');
    link.href = academyRoute;
    card.append(element('h2', 'Women’s Academy'), element('p', 'Classes and your private project workbook.'), link);
    root.append(card);
  } catch { /* The four existing worlds remain available during an academy outage. */ }
}

export async function mountLearningPreferences(root: HTMLElement, uid: string) {
  const message = element('p', 'Loading your private preference…');
  message.setAttribute('role', 'status');
  root.replaceChildren(message);
  let current;
  try { current = await preference(uid); }
  catch {
    if (active(root, uid)) {
      message.textContent = 'Learning preferences are unavailable.';
      const retry = element('button', 'Try again');
      retry.onclick = () => void mountLearningPreferences(root, uid);
      root.append(retry);
    }
    return;
  }
  if (!active(root, uid)) return;
  const label = element('label', 'Self-described gender '), select = element('select');
  for (const [value, name] of [['undisclosed','Prefer not to state'],['female','Woman / female'],['male','Man / male'],['nonbinary','Nonbinary'],['another','Another gender']]) {
    select.add(new Option(name, value));
  }
  select.value = String(current);
  label.append(select);
  const save = element('button', 'Save private preference'), door = element('a', 'Enter Women’s Academy');
  save.type = 'button';
  door.href = academyRoute;
  door.hidden = current !== 'female';
  root.replaceChildren(label, element('p', 'Women’s Academy opens when you select Woman / female. This preference stays off your public profile.'), save, message, door);
  message.textContent = '';
  save.onclick = async () => {
    if (!active(root, uid) || save.disabled) return;
    save.disabled = select.disabled = true;
    try {
      const { error } = await supabase.from('rb_learning_preferences').upsert({ user_id: uid, gender: select.value });
      if (error) throw error;
      if (!active(root, uid)) return;
      door.hidden = select.value !== 'female';
      message.textContent = 'Preference saved.';
      if ('BroadcastChannel' in window) {
        const channel = new BroadcastChannel('rb-learning-preference');
        channel.postMessage('changed');
        channel.close();
      }
    } catch { if (active(root, uid)) message.textContent = 'Save could not be confirmed. Reopen your profile to check.'; }
    finally { if (active(root, uid)) save.disabled = select.disabled = false; }
  };
}

type Lesson = { id:string; category:string; title:string; lesson:string; worked_example:string; project:string; prompts:string[] };
type Project = { class_id:string; goal:string; work:string; next_step:string; finished:boolean; revision:string };

// Local practice tools do not write financial or XP records.
function pricingPractice() {
  const section = element('section');
  section.append(element('h3','Interactive pricing practice'), element('p','Enter example amounts in dollars. This is a learning exercise, not a payment or financial record.'));
  const inputFor = (name:string, initial:string) => {
    const label = element('label',name), input = element('input');
    input.type = 'number'; input.min = '0'; input.max = '100000000'; input.step = '0.01';
    input.value = initial;
    label.append(input); section.append(label); return input;
  };
  const inputs = [inputFor('Selling price','18'),inputFor('Cost per sale','6'),inputFor('Fixed costs','48')] as const;
  const output = element('p'); output.setAttribute('role','status');
  const money = (cents:number) => (cents/100).toLocaleString('en-US',{style:'currency',currency:'USD'});
  const calculate = () => {
    if (inputs.some(input => !input.value || !input.validity.valid || !Number.isFinite(input.valueAsNumber))) {
      output.textContent = 'Enter three valid non-negative amounts.'; return;
    }
    const cents = (input:HTMLInputElement) => Math.round(input.valueAsNumber*100);
    const [price,cost,fixed] = [cents(inputs[0]),cents(inputs[1]),cents(inputs[2])];
    const contribution = price-cost;
    output.textContent = contribution > 0
      ? 'Contribution per sale: '+money(contribution)+'. Break-even sales: '+Math.ceil(fixed/contribution)+'.'
      : 'Contribution per sale: '+money(contribution)+'. No positive contribution; revise the offer before estimating break-even.';
  };
  inputs.forEach(input => input.addEventListener('input',calculate));
  section.append(output); calculate(); return section;
}

function cashPractice() {
  const section = element('section');
  section.append(element('h3','Interactive cash calendar'),element('p','Practice with fictional cash amounts. A receipt that arrives after a bill cannot cover that bill on time.'));
  const makeAmount = (labelText:string,value:string) => {
    const label = element('label',labelText), input = element('input');
    input.type='number'; input.min='0'; input.max='100000000'; input.step='0.01'; input.value=value;
    label.append(input); section.append(label); return input;
  };
  const opening=makeAmount('Monday opening cash','60');
  const bill=makeAmount('Tuesday supply bill','40');
  const receipt=makeAmount('Friday customer receipt','50');
  const output=element('p'); output.setAttribute('role','status');
  const money=(cents:number)=>(cents/100).toLocaleString('en-US',{style:'currency',currency:'USD'});
  const calculate=()=>{
    if ([opening,bill,receipt].some(input=>!input.value||!input.validity.valid||!Number.isFinite(input.valueAsNumber))) {
      output.textContent='Enter three valid non-negative amounts.'; return;
    }
    const start=Math.round(opening.valueAsNumber*100), afterBill=start-Math.round(bill.valueAsNumber*100);
    const closing=afterBill+Math.round(receipt.valueAsNumber*100);
    output.textContent='Tuesday balance: '+money(afterBill)+'. Friday closing balance: '+money(closing)+'. '+(afterBill<0?'Cash shortfall before Friday: '+money(-afterBill)+'.':'No cash shortfall in this example.');
  };
  [opening,bill,receipt].forEach(input=>input.addEventListener('input',calculate));
  section.append(output); calculate(); return section;
}

function completionLinks(lesson: Lesson) {
  const section = element('section');
  section.append(element('h3','Your next steps'),element('p','Your project is saved privately to your Rich ID. This is self-completed coursework, not an independently verified certificate or an XP award.'));
  if (lesson.category === 'Business and money skills') {
    section.append(element('p','Explore these existing tools when you are ready. Your workbook is not automatically shared or published.'));
    const destinations = [
      ['/rb-secret-door.html?room=businesses','Explore business organizations'],
      ['/store.html','Explore the Store'],
      ['/creator.html','Explore Creator tools'],
      ['/on-the-go-dash.html','Explore On The Go Dash']
    ] as const;
    for (const [href,label] of destinations) {
      const link = element('a',label); link.href = href; section.append(link);
    }
  }
  return section;
}

const reviewMode = () => new URLSearchParams(location.search).get('mode') === 'review';
const reviewId = (value:unknown):value is string => typeof value==='string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

function classroomPanel(uid:string,requestId:string){
  const root=element('section'),status=element('p','No verified classroom selected.'),join=element('button','Join private classroom'),surface=element('div');
  status.setAttribute('role','status');join.type='button';join.disabled=true;
  root.append(element('h4','Private video classroom'),element('p','Free verified instructor sessions. Camera and microphone remain off until you enable them.'),status,join,surface);
  let allowed=false, epoch=0, pending=false, session:PrivateCallSession|undefined, callId:string|undefined, cleanup:(()=>void)|undefined;
  const stop=(message:string)=>{
    epoch++;pending=false;callId=undefined;
    cleanup?.();cleanup=undefined;
    const previous=session;session=undefined;
    if(previous)void previous.close();
    surface.replaceChildren();status.textContent=message;
    join.disabled=!allowed;
  };
  const lookup=async()=>{
    const controller=new AbortController(),timer=window.setTimeout(()=>controller.abort(),4000);
    try{
      const {data,error}=await supabase.rpc('rb_learning_classroom_access',{p_request:requestId}).abortSignal(controller.signal);
      if(error||!data||typeof data!=='object'||Array.isArray(data)||!reviewId(data.call_id)||!reviewId(data.thread_id))return undefined;
      return data.call_id;
    }catch{return undefined;}finally{window.clearTimeout(timer);}
  };
  const setAllowed=(value:boolean)=>{
    allowed=value;
    if(!value){stop('Classroom access is not available.');return;}
    if(!session&&!pending){join.disabled=false;status.textContent='Check for an authorized classroom before joining.';}
  };
  join.onclick=async()=>{
    if(!allowed||pending||session||!active(root,uid))return;
    pending=true;join.disabled=true;
    const attempt=++epoch,valid=()=>allowed&&attempt===epoch&&active(root,uid)&&!document.hidden;
    const end=(message:string)=>{if(attempt===epoch)stop(message);};
    const media=element('div');surface.replaceChildren(media);
    try{
      status.textContent='Verifying classroom access…';
      const selected=await lookup();
      if(!valid())return end('Classroom access check cancelled.');
      if(!selected)return end('No verified private classroom is available.');
      callId=selected;
      let checking=false;
      const check=async()=>{
        if(!valid()){end('Classroom closed because the session changed.');return;}
        if(checking)return;checking=true;
        try{const current=await lookup();if(attempt===epoch&&(!valid()||current!==callId))end('Classroom access revoked or unavailable.');}
        finally{checking=false;}
      };
      const watch=new AbortController();
      const disconnect=()=>end('Classroom closed because the page or identity changed.');
      document.addEventListener('visibilitychange',()=>{if(document.hidden)disconnect();else void check();},{signal:watch.signal});
      window.addEventListener('pagehide',disconnect,{signal:watch.signal});
      const timer=window.setInterval(()=>void check(),5000);
      const unsubscribe=subscribeAuth(()=>{if(!valid())disconnect();});
      cleanup=()=>{watch.abort();window.clearInterval(timer);unsubscribe();};
      const {connectPrivateCall}=await import('../../core/livekit/private-call');
      if(!valid())return end('Classroom connection cancelled.');
      const connected=await connectPrivateCall({callId:selected,kind:'video',surface:media,valid,onStatus:message=>{if(valid())status.textContent=message;},onClosed:()=>end('Classroom disconnected.')});
      if(!valid()){await connected.close();return;}
      session=connected;pending=false;
    }catch{end('Private classroom connection could not be verified.');}
  };
  return {root,setAllowed};
}

function mentorPanel(uid:string,requestId:string,instructor:boolean){
  const section=element('section'),status=element('p','Checking mentorship availability…'),change=element('button'),refresh=element('button','Refresh mentorship status'),contact=element('a','Open Rich Messages');
  status.setAttribute('role','status');change.type=refresh.type='button';change.hidden=contact.hidden=true;
  section.append(element('h4','Optional mentorship'),element('p','Both participants must agree. This does not share coursework, start a video call or override messaging privacy.'),status,change,refresh,contact);
  const classroom=classroomPanel(uid,requestId);section.append(classroom.root);
  let busy=false,accepted=false;
  const update=async(accept?:boolean)=>{
    if(busy||!active(section,uid))return;
    busy=true;change.disabled=refresh.disabled=true;contact.hidden=true;
    if(accept===false)classroom.setAllowed(false);
    try{
      const {data,error}=await supabase.rpc('rb_learning_mentor_consent',{p_request:requestId,...(accept===undefined?{}:{p_accept:accept})});
      if(!active(section,uid))return;
      if(error||!data||typeof data!=='object'||Array.isArray(data))throw Error('Unconfirmed mentorship');
      if(accept===false){
        // Consent is already durably withdrawn. Delivery failure must not undo it.
        try{
          const {data:{session}}=await supabase.auth.getSession();
          if(session?.user.id===uid&&active(section,uid)){
            const result=await fetchJsonWithTimeout('/api/live/classroom-revocation-delivery',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},body:JSON.stringify({requestId})},8000);
            if(!result.response.ok||result.payload.ok!==true)throw Error('cleanup pending');
          }
        }catch{if(active(section,uid))section.dataset.cleanupPending='true';}
      }
      if(!active(section,uid))return;
      if(data.available!==true){classroom.setAllowed(false);change.hidden=true;status.textContent='Mentorship is not available for this assignment.';return;}
      accepted=instructor?data.instructor_accepted===true:data.learner_accepted===true;
      classroom.setAllowed(data.learner_accepted===true&&data.instructor_accepted===true);
      change.hidden=instructor&&data.learner_accepted!==true;
      change.textContent=accepted?'Withdraw mentorship consent':instructor?'Accept mentorship request':'Request mentorship';
      if(section.dataset.cleanupPending==='true'&&accept===false)status.setAttribute('aria-description','Server media cleanup is pending.');
      status.textContent=data.learner_accepted===true&&data.instructor_accepted===true?'Both participants agreed. Existing messaging and call protections still apply.':data.learner_accepted===true?'Waiting for instructor consent.':'No mentorship requested.';
      if(data.learner_accepted===true&&data.instructor_accepted===true&&reviewId(data.peer)&&data.peer!==uid){contact.href='/messages.html?to='+encodeURIComponent(data.peer);contact.hidden=false;}
    }catch{classroom.setAllowed(false);if(active(section,uid)){change.hidden=true;status.textContent='Mentorship status unavailable. Refresh before trying again.';}}
    finally{busy=false;if(active(section,uid))change.disabled=refresh.disabled=false;}
  };
  change.onclick=()=>void update(!accepted);refresh.onclick=()=>void update();
  // Never navigate using a stale previously disclosed peer. Recheck server consent.
  contact.onclick=async event=>{
    event.preventDefault();
    if(busy||!active(section,uid)||contact.hidden)return;
    await update();
    if(active(section,uid)&&!contact.hidden)location.assign(contact.href);
  };
  return {section,load:()=>void update()};
}

function mountLearnerReview(section:HTMLElement,uid:string,lesson:Lesson,project:()=>Project|undefined,unchanged:()=>boolean) {
  const panel=element('section'), status=element('p','Checking review and certificate status…');
  const submit=element('button','Submit saved project for instructor review'), refresh=element('button','Refresh review status');
  submit.type=refresh.type='button'; submit.disabled=true; status.setAttribute('role','status');
  panel.append(element('h3','Instructor review'),element('p','Optional: submitting shares only this saved project version with an assigned reviewer. No payment or XP award is made by submitting.'),status,submit,refresh);
  section.append(panel);
  let busy=false, mentor:HTMLElement|undefined;
  const attachMentor=(id:string)=>{mentor?.remove();const view=mentorPanel(uid,id,false);mentor=view.section;panel.append(mentor);view.load();};
  const load=async()=>{
    if(busy||!active(panel,uid))return;
    busy=true;submit.disabled=refresh.disabled=true;
    mentor?.remove();mentor=undefined;
    try {
      const certificate=await supabase.from('rb_learning_certificates').select('id,request_id,class_id,issued_at').eq('user_id',uid).eq('class_id',lesson.id).maybeSingle();
      if(!active(panel,uid))return;
      if(certificate.error)throw certificate.error;
      if(certificate.data && reviewId(certificate.data.id) && certificate.data.class_id===lesson.id){
        status.textContent='Verified Rich Bizness certificate: '+certificate.data.id;
        if(reviewId(certificate.data.request_id))attachMentor(certificate.data.request_id);
        return;
      }
      const saved=project();
      if(!saved?.finished){status.textContent='Finish and save this project before requesting review.';return;}
      const request=await supabase.from('rb_learning_review_requests').select('id,revision').eq('user_id',uid).eq('class_id',lesson.id).eq('revision',saved.revision).maybeSingle();
      if(!active(panel,uid)||project()?.revision!==saved.revision)return;
      if(request.error)throw request.error;
      if(request.data&&reviewId(request.data.id)){status.textContent='Saved version submitted for instructor review.';attachMentor(request.data.id);return;}
      status.textContent='This saved version is ready to submit.';submit.disabled=false;
    } catch {if(active(panel,uid))status.textContent='Review service unavailable. Your saved project is unchanged.';}
    finally {busy=false;if(active(panel,uid))refresh.disabled=false;}
  };
  submit.onclick=async()=>{
    const saved=project();
    if(busy||submit.disabled||!saved?.finished||!active(panel,uid))return;
    if(!unchanged()){status.textContent='Save your current answers before submitting for review.';return;}
    busy=true;submit.disabled=refresh.disabled=true;
    try {
      const {data,error}=await supabase.from('rb_learning_review_requests').insert({user_id:uid,class_id:lesson.id,revision:saved.revision,goal:saved.goal,work:saved.work,next_step:saved.next_step}).select('id,revision').maybeSingle();
      if(!active(panel,uid))return;
      if(error||!data||!reviewId(data.id)||data.revision!==saved.revision)throw Error('Unconfirmed review');
      status.textContent='Saved version submitted for instructor review.';attachMentor(data.id);
    }catch{if(active(panel,uid))status.textContent='Submission not confirmed. Refresh status before retrying.';}
    finally{busy=false;if(active(panel,uid))refresh.disabled=false;}
  };
  refresh.onclick=()=>void load();
  return load;
}

async function mountInstructorReview(container:HTMLElement,uid:string){
  const root=element('div');container.replaceChildren(root);
  const status=element('p','Checking assigned reviews…');status.setAttribute('role','status');
  const reload=element('button','Refresh assigned reviews');reload.type='button';
  root.replaceChildren(element('h2','Assigned instructor reviews'),status,reload);
  reload.onclick=()=>void mountInstructorReview(container,uid);
  try{
    const {data:assignments,error}=await supabase.from('rb_learning_review_assignments').select('request_id').eq('instructor_id',uid).eq('active',true).limit(50);
    if(!active(root,uid))return;
    if(error)throw error;
    const ids=(assignments??[]).map(row=>row.request_id).filter(reviewId);
    if(!ids.length){status.textContent='No active instructor assignments.';return;}
    const {data:requests,error:requestError}=await supabase.from('rb_learning_review_requests').select('id,user_id,class_id,goal,work,next_step').in('id',ids);
    if(!active(root,uid))return;
    if(requestError)throw requestError;
    const rows=(requests??[]).filter(row=>ids.includes(row.id)&&row.user_id!==uid);
    status.textContent=rows.length?'Review submitted snapshots. Approve only work you have assessed.':'No active instructor assignments.';
    for(const row of rows){
      const card=element('article'), approve=element('button','Approve reviewed project'), result=element('p');
      approve.type='button';result.setAttribute('role','status');
      card.append(element('h3',String(row.class_id)),element('h4','Goal'),element('p',String(row.goal)),element('h4','Work'),element('p',String(row.work)),element('h4','Next step'),element('p',String(row.next_step)),approve,result);
      approve.onclick=async()=>{
        if(approve.disabled||!active(card,uid))return;
        approve.disabled=true;
        try{
          const {data,error}=await supabase.rpc('rb_learning_approve_review',{p_request:row.id});
          if(!active(card,uid))return;
          if(error||!reviewId(data))throw Error('Unconfirmed approval');
          result.textContent='Certificate issuance confirmed.';
        }catch{if(active(card,uid))result.textContent='Approval not confirmed. Refresh assigned reviews before retrying.';}
      };
      root.append(card);
      const mentor=mentorPanel(uid,row.id,true);card.append(mentor.section);mentor.load();
    }
  }catch{if(active(root,uid))status.textContent='Assigned reviews unavailable.';}
}

export async function mountAcademy(root: HTMLElement, uid: string) {
  if(reviewMode()){await mountInstructorReview(root,uid);return;}
  const message = element('p', 'Checking class access…');
  message.setAttribute('role', 'status');
  root.replaceChildren(message);
  try {
    const { data: lessons, error } = await supabase.from('rb_learning_classes')
      .select('id, category, title, lesson, worked_example, project, prompts').order('position');
    if (error) throw error;
    if (!active(root, uid)) return;
    if (!lessons.length) {
      message.textContent = 'No classes are available with your current preference.';
      const link = element('a', 'Edit private learning preferences'); link.href = '/edit-profile.html#learningPreferences';
      root.append(link); return;
    }
    const { data: projects, error: projectError } = await supabase.from('rb_learning_projects')
      .select('class_id,goal,work,next_step,finished,revision').eq('user_id', uid);
    if (projectError) throw projectError;
    if (!active(root, uid)) return;
    const saved = new Map((projects as Project[]).map(project => [project.class_id, project]));
    root.replaceChildren();
    const reviewLink=element('a','Assigned instructor reviews');reviewLink.href=academyRoute+'&mode=review';root.append(reviewLink);
    let category = '', group = root;
    for (const lesson of lessons as Lesson[]) {
      if (category !== lesson.category) {
        category = lesson.category; group = element('section');
        group.append(element('h2', category)); root.append(group);
      }
      const card = element('details'), title = element('summary'), form = element('form');
      let existing = saved.get(lesson.id);
      const setTitle = () => { title.textContent = lesson.title + (existing?.finished ? ' · Completed' : existing ? ' · Draft' : ''); };
      setTitle();
      card.append(title, element('p', lesson.lesson), element('h3','Worked example'), element('p',lesson.worked_example),
        element('h3','Your project'),element('p',lesson.project),form);
      if (lesson.id === 'first-offer') card.insertBefore(pricingPractice(),form);
      if (lesson.id === 'cash-calendar') card.insertBefore(cashPractice(),form);
      const nextSteps = completionLinks(lesson); nextSteps.hidden = !existing?.finished;
      const fields = (['goal','work','next_step'] as const).map((key, index) => {
        const label = element('label',lesson.prompts[index]), input = element('textarea');
        input.name = key; input.maxLength = 2000; input.rows = 3; input.value = existing?.[key] ?? '';
        label.append(input); form.append(label); return input;
      });
      const draft = element('button','Save draft'), finish = element('button','Finish project'), status = element('p');
      draft.type = finish.type = 'submit'; status.setAttribute('role','status');
      form.append(draft, finish, status); card.append(nextSteps); group.append(card);
      const refreshReview=mountLearnerReview(nextSteps,uid,lesson,()=>existing,()=>!!existing&&fields.every(input=>input.value.trim()===existing?.[input.name as 'goal'|'work'|'next_step']));
      if(existing?.finished)void refreshReview();
      form.onsubmit = async event => {
        event.preventDefault();
        if (draft.disabled || !active(root,uid)) return;
        const finished = event.submitter === finish;
        const [goal,work,next_step] = fields.map(input => input.value.trim());
        if (finished && fields.some(input => !input.value.trim())) {
          status.textContent = 'Answer all three project prompts to finish.'; fields.find(input => !input.value.trim())?.focus(); return;
        }
        const changes = {goal,work,next_step,finished,revision:secureId()};
        const table = supabase.from('rb_learning_projects');
        draft.disabled = finish.disabled = true;
        fields.forEach(input => { input.disabled = true; });
        try {
          const request = existing
            ? table.update(changes).eq('user_id',uid).eq('class_id',lesson.id).eq('revision',existing.revision)
            : table.insert({...changes,user_id:uid,class_id:lesson.id});
          const {data,error} = await request.select('class_id,goal,work,next_step,finished,revision').maybeSingle();
          if (!active(root,uid)) return;
          if (error || !data || data.class_id !== lesson.id || data.revision !== changes.revision ||
            data.goal !== goal || data.work !== work || data.next_step !== next_step || data.finished !== finished) {
            status.textContent = 'Save could not be confirmed. Copy your answers, then reload the latest version.'; return;
          }
          existing = data as Project; setTitle(); nextSteps.hidden = !existing.finished;
          if(existing.finished)void refreshReview();
          status.textContent = finished ? 'Project completed and saved to your Rich ID.' : 'Draft saved to your Rich ID.';
        } catch { if (active(root,uid)) status.textContent = 'Connection interrupted. Check your saved version before retrying.'; }
        finally { if (active(root,uid)) {
          draft.disabled = finish.disabled = false;
          fields.forEach(input => { input.disabled = false; });
        } }
      };
    }
  } catch {
    if (!active(root,uid)) return;
    message.textContent = 'Classes could not be loaded.';
    const retry = element('button','Try again'); retry.onclick = () => void mountAcademy(root,uid);
    root.replaceChildren(message,retry);
  }
}
