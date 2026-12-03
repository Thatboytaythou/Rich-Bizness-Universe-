import { getAuthSnapshot } from '../../core/auth/auth-store';
import { supabase } from '../../core/supabase/client';
import { secureId } from '../../core/lifecycle/browser-capabilities';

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

export async function mountAcademy(root: HTMLElement, uid: string) {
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
