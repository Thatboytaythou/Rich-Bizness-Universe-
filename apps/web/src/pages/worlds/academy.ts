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
      const fields = (['goal','work','next_step'] as const).map((key, index) => {
        const label = element('label',lesson.prompts[index]), input = element('textarea');
        input.name = key; input.maxLength = 2000; input.rows = 3; input.value = existing?.[key] ?? '';
        label.append(input); form.append(label); return input;
      });
      const draft = element('button','Save draft'), finish = element('button','Finish project'), status = element('p');
      draft.type = finish.type = 'submit'; status.setAttribute('role','status');
      form.append(draft, finish, status); group.append(card);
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
        try {
          const request = existing
            ? table.update(changes).eq('user_id',uid).eq('class_id',lesson.id).eq('revision',existing.revision)
            : table.insert({...changes,user_id:uid,class_id:lesson.id});
          const {data,error} = await request.select('class_id,goal,work,next_step,finished,revision').maybeSingle();
          if (!active(root,uid)) return;
          if (error || !data) {
            status.textContent = 'Save could not be confirmed. Copy your answers, then reload the latest version.'; return;
          }
          existing = data as Project; setTitle();
          status.textContent = finished ? 'Project completed and saved to your Rich ID.' : 'Draft saved to your Rich ID.';
        } catch { if (active(root,uid)) status.textContent = 'Connection interrupted. Check your saved version before retrying.'; }
        finally { if (active(root,uid)) draft.disabled = finish.disabled = false; }
      };
    }
  } catch {
    if (!active(root,uid)) return;
    message.textContent = 'Classes could not be loaded.';
    const retry = element('button','Try again'); retry.onclick = () => void mountAcademy(root,uid);
    root.replaceChildren(message,retry);
  }
}
