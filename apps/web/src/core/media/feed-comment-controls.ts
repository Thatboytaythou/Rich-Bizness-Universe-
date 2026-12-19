import type {supabase} from '../supabase/client';
import './edit-post.css';

type Comment = {id?:unknown;body?:unknown};
export type CommentChange = {post:string;id:string;body:string|null;count:number|null};
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);

export function mountFeedCommentControls(host:HTMLElement,list:HTMLElement,client:typeof supabase,
 user:string|null,current:()=>boolean,onChange:(change:CommentChange)=>void){
 const notice=document.createElement('p');
 notice.className='rb-comment-notice';notice.setAttribute('role','status');list.after(notice);
 const dialog=document.createElement('dialog');dialog.className='rb-post-editor';
 dialog.setAttribute('aria-label','Edit comment');
 dialog.innerHTML='<form><h2>Edit comment</h2><label>Comment text<textarea maxlength="2000" rows="4"></textarea></label><p role="status"></p><div><button type="button">Cancel</button><button type="submit">Save comment</button></div></form>';
 host.append(dialog);
 const form=dialog.querySelector('form')!,field=form.querySelector('textarea')!,feedback=form.querySelector<HTMLElement>('[role=status]')!;
 const cancel=form.querySelector<HTMLButtonElement>('[type=button]')!,save=form.querySelector<HTMLButtonElement>('[type=submit]')!;
 let post:string|null=null, rows=new Map<string,string>(), owned=new Set<string>(), scope=0, request=0, key='', busy=false;
 let selected:{id:string;old:string;button:HTMLButtonElement}|null=null;
 const close=()=>{if(!busy&&dialog.open)dialog.close();};
 cancel.onclick=close;
 dialog.addEventListener('cancel',event=>{event.preventDefault();close();});
 dialog.addEventListener('close',()=>{if(dialog.open)return;if(current()&&selected?.button.isConnected)selected.button.focus({preventScroll:true});selected=null;});
 const decorate=()=>{
  for(const article of list.querySelectorAll<HTMLElement>(':scope > [data-comment-id]')){
   const id=article.dataset.commentId??'';
   let wrap=article.querySelector<HTMLElement>('.rb-comment-actions');
   if(!owned.has(id)||!rows.has(id)){wrap?.remove();continue;}
   if(!wrap){
    wrap=document.createElement('div');wrap.className='rb-comment-actions';
    wrap.innerHTML='<button type="button" data-comment-mutation="edit">Edit comment</button><button type="button" data-comment-mutation="delete">Delete comment</button>';
    article.append(wrap);
   }
   wrap.querySelectorAll<HTMLButtonElement>('button').forEach(button=>{button.disabled=busy;});
  }
 };
 const sync=(postId:unknown,value:unknown,refresh=false)=>{
  const next=user&&uuid(postId)?postId:null;
  if(next!==post){scope++;post=next;key='';owned.clear();notice.textContent='';if(dialog.open)dialog.close();}
  rows=new Map((Array.isArray(value)?value as Comment[]:[]).flatMap(c=>c&&uuid(c.id)&&typeof c.body==='string'?[[c.id,c.body] as const]:[]));
  const ids=[...rows.keys()], nextKey=JSON.stringify([post,ids]);
  if(nextKey===key&&!refresh){decorate();return;}
  key=nextKey;
  const run=++request;
  if(!post||!ids.length){owned.clear();decorate();return;}
  const target=post;
  decorate();
  const chunks=Array.from({length:Math.ceil(ids.length/200)},(_,i)=>ids.slice(i*200,i*200+200));
  void Promise.all(chunks.map(batch=>Promise.resolve().then(()=>client.rpc('rb_feed_owned_comment_ids_v1',{p_post_id:target,p_ids:batch}))))
   .then(results=>{
    if(!current()||post!==target||run!==request)return;
    owned=new Set(results.flatMap(r=>!r.error&&Array.isArray(r.data)?r.data.filter(id=>rows.has(id)):[]));
    decorate();
   }).catch(()=>{if(current()&&post===target&&run===request){owned.clear();decorate();}});
 };
 const mutate=async(mode:'edit'|'delete',id:string,old:string,body:string|null)=>{
  const message=mode==='edit'?feedback:notice,target=post,callScope=scope;
  if(!target||!current()||busy||!owned.has(id)||!rows.has(id))return;
  busy=true;decorate();cancel.disabled=save.disabled=field.disabled=true;
  message.textContent=mode==='edit'?'Saving…':'Deleting…';
  let change:CommentChange|undefined;
  try{
   const {data,error}=await client.rpc('rb_feed_manage_comment_v1',{
    p_action:mode,p_post_id:target,p_comment_id:id,p_expected_body:old,p_body:body
   });
   if(!current()||post!==target||scope!==callScope)return;
   if(error?.code==='40001'){
    message.textContent=mode==='edit'?'Comment changed or is unavailable. Copy your draft before closing.':'Comment changed or is unavailable. Refresh before retrying.';return;
   }
   const r=data as {id?:unknown;action?:unknown;body?:unknown;comment_count?:unknown}|null;
   if(error||r?.id!==id||r.action!==mode||r.body!==body||
    (mode==='delete'&&(typeof r.comment_count!=='number'||!Number.isSafeInteger(r.comment_count)||r.comment_count<0)))throw Error('Unconfirmed change');
   change={post:target,id,body,count:mode==='delete'?r.comment_count as number:null};
  }catch{
   if(current()&&post===target&&scope===callScope)message.textContent=mode==='edit'?'Save not confirmed. Your draft is still here.':'Delete not confirmed. Refresh before retrying.';
  }finally{
   busy=false;cancel.disabled=save.disabled=field.disabled=false;
   if(current())decorate();
  }
  if(change&&current()&&post===target&&scope===callScope){
   if(mode==='delete')owned.delete(id);
   close();onChange(change);
   notice.textContent=mode==='edit'?'Comment updated.':'Comment deleted.';
  }
 };
 form.onsubmit=event=>{
  event.preventDefault();if(!selected||!dialog.open||busy)return;
  const body=field.value.trim();
  if(!body||body.length>2000){feedback.textContent='Enter a comment between 1 and 2,000 characters.';return;}
  if(body===selected.old){close();return;}
  void mutate('edit',selected.id,selected.old,body);
 };
 const click=(event:MouseEvent)=>{
  if(!current()||busy)return;
  const button=(event.target as Element|null)?.closest<HTMLButtonElement>('[data-comment-mutation]');
  const id=button?.closest<HTMLElement>('[data-comment-id]')?.dataset.commentId;
  if(!button||!id||!owned.has(id))return;
  const old=rows.get(id);if(old===undefined)return;
  if(button.dataset.commentMutation==='edit'){
   if(dialog.open)return;
   selected={id,old,button};feedback.textContent='';field.value=old;dialog.showModal();field.focus();
  }else if(window.confirm('Delete your comment? This can’t be undone.')){
   void mutate('delete',id,old,null);
  }
 };
 list.addEventListener('click',click);
 return {sync,isOpen:()=>dialog.open,destroy(){request++;scope++;post=null;list.removeEventListener('click',click);if(dialog.open)dialog.close();dialog.remove();notice.remove();}};
}
