import type { supabase } from '../supabase/client';
import './edit-post.css';

type Post = {id?:unknown; user_id?:unknown; body?:unknown; title?:unknown; moderation_state?:unknown; media_url?:unknown; file_url?:unknown};
const isId=(id:unknown): id is string => typeof id==='string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);
export const canEditPost=(post:Post,user:string|null):boolean=>!!user&&post.user_id===user&&isId(post.id)
  && (post.moderation_state===undefined||post.moderation_state==='clear');

export function createPostEditor(host:HTMLElement,client:typeof supabase,user:string|null,current:()=>boolean){
 const dialog=document.createElement('dialog');
 dialog.className='rb-post-editor';
 dialog.setAttribute('aria-label','Edit post');
 dialog.innerHTML='<form><h2>Edit post</h2><label>Post text or caption<textarea maxlength="4000" rows="5"></textarea></label><p class="rb-post-editor-help">Your media, comments and likes stay with this post.</p><p role="status" class="rb-post-editor-status"></p><div><button type="button">Cancel</button><button type="submit">Save changes</button></div></form>';
 host.append(dialog);
 const form=dialog.querySelector('form')!, field=form.querySelector('textarea')!,
  status=form.querySelector<HTMLElement>('[role="status"]')!, cancel=form.querySelector<HTMLButtonElement>('[type=button]')!,
  save=form.querySelector<HTMLButtonElement>('[type=submit]')!;
 let busy=false, trigger:HTMLButtonElement|undefined;
 const close=()=>{if(!busy&&dialog.open)dialog.close();};
 cancel.onclick=close;
 dialog.addEventListener('cancel',event=>{event.preventDefault();close();});
 dialog.addEventListener('close',()=>{if(current()&&trigger?.isConnected)trigger.focus({preventScroll:true});});
 return {
  open(post:Post,button:HTMLButtonElement,onSaved:(id:string,body:string|null)=>void){
   if(!current()||!canEditPost(post,user)||!user||!isId(post.id)||dialog.open||busy)return;
   const id=post.id, original=typeof post.body==='string'?post.body:null;
   trigger=button; field.value=original??''; status.textContent=''; dialog.showModal(); field.focus();
   form.onsubmit=async event=>{
    event.preventDefault();
    if(!current()||!dialog.open||busy)return;
    const body=field.value.trim()||null;
    if(!body&&!post.title&&!post.media_url&&!post.file_url){status.textContent='Write something before saving.';return;}
    if((body?.length??0)>4000){status.textContent='Keep it under 4,000 characters.';return;}
    if(body===original){close();return;}
    busy=true; field.disabled=cancel.disabled=save.disabled=true;status.textContent='Saving…';
    let confirmed=false;
    try{
     // Existing RLS enforces ownership. Match the original caption atomically,
     // and never edit a post already approved, blocked, or under review.
     let update=client.from('feed_posts').update({body}).eq('id',id).eq('user_id',user).eq('moderation_state','clear');
     update=original===null?update.is('body',null):update.eq('body',original);
     const {data,error}=await update.select('id,body').maybeSingle();
     if(!current()||!dialog.open)return;
     if(error)throw error;
     if(data?.id!==id||data.body!==body){status.textContent='This post changed or is no longer editable. Copy your draft before closing.';return;}
     confirmed=true;
    }catch{if(current()&&dialog.open)status.textContent='Save not confirmed. Your draft is still here.';}
    finally{busy=false;field.disabled=cancel.disabled=save.disabled=false;}
    if(confirmed&&current()&&dialog.open){close();onSaved(id,body);}
   };
  },
  isOpen:()=>dialog.open,
  destroy:()=>{if(dialog.open)dialog.close();dialog.remove();}
 };
}
