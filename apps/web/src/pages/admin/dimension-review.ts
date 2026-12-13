import {dimensionAction} from '../creator/dimension-client';
import {dimensions,dimensionKeys} from '../creator/dimension-routes';

export async function reviewDimensions(content:HTMLElement,userId:string,active:()=>boolean,signal:AbortSignal){
  const panel=document.createElement('section');
  panel.className='deep-section dimension-reviews';
  panel.innerHTML=`<header><div><small>TEST MODE</small><h2>Creator requests</h2></div></header>
    <p>Approval lets the creator open test checkout. Access starts after payment is verified.</p>
    <p role="status">Checking requests…</p><div class="deep-list"></div>`;
  content.replaceChildren(panel);
  const current=()=>active()&&panel.isConnected;
  const status=panel.querySelector<HTMLElement>('[role=status]')!;
  const list=panel.querySelector<HTMLElement>('.deep-list')!;
  const empty='No requests awaiting your review.';
  let busy=false;
  try{
    const {items}=await dimensionAction(userId,current,signal,{action:'queue'});
    if(!Array.isArray(items))throw Error('Queue unavailable');
    for(const item of items){
      const row=item as Record<string,unknown>;
      const id=row.id,version=row.updated_at,key=dimensionKeys.find(k=>k===row.dimension_key);
      if(!key||typeof id!=='string'||typeof version!=='string'||typeof row.fee_cents!=='number')throw Error('Invalid request');
      const card=document.createElement('article');
      const title=document.createElement('h3'),details=document.createElement('p');
      const name=typeof row.username==='string'&&row.username?'@'+row.username:'Request '+id.slice(0,8);
      const fee=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(row.fee_cents/100);
      title.textContent=dimensions[key].label+' · '+fee;
      details.textContent=name+' · '+new Date(version).toLocaleString();
      card.append(title,details);
      for(const action of ['approve','deny'] as const){
        const button=document.createElement('button');
        button.type='button';button.textContent=action==='approve'?'Approve for test checkout':'Deny';
        button.dataset.dimensionReview=action;
        button.onclick=async()=>{
          if(busy||!current()||!card.isConnected)return;
          if(!confirm((action==='approve'?'Approve':'Deny')+' '+name+' for '+dimensions[key].label+' ('+fee+', test mode)?'))return;
          busy=true;
          list.querySelectorAll('button').forEach(node=>node.disabled=true);
          status.textContent='Saving decision…';
          try{
            const result=await dimensionAction(userId,current,signal,{action,id,version});
            if(!result.ok)throw Error('Unconfirmed');
            if(!current())return;
            card.remove();
            status.textContent=(action==='approve'?'Approved for test checkout.':'Request denied.')+(list.childElementCount?'':' '+empty);
          }catch{
            if(current()){
              card.remove();
              status.textContent='Decision unconfirmed. Refresh the queue before retrying.';
            }
          }finally{
            busy=false;
            list.querySelectorAll('button').forEach(node=>node.disabled=false);
          }
        };
        card.append(button);
      }
      list.append(card);
    }
    status.textContent=items.length?'Choose a request to review.':empty;
  }catch{
    if(current()){list.replaceChildren();status.textContent='Review unavailable. Refresh Admin to check your access.';}
  }
}
