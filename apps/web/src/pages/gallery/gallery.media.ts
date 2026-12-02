export function clearGalleryVisual(root:HTMLElement){
 for(const video of root.querySelectorAll('video')){try{video.pause();video.removeAttribute('src');video.load();}catch{}}
 root.replaceChildren();delete root.dataset.visualKey;
}
export function setGalleryVisual(root:HTMLElement,key:string,html:string){
 if(root.dataset.visualKey===key&&root.childElementCount)return false;
 clearGalleryVisual(root);root.dataset.visualKey=key;root.innerHTML=html;
 const node=root.querySelector('img,video');
 if(node){const failed=()=>{if(!node.isConnected||root.dataset.visualKey!==key)return;const message=document.createElement('div');message.className='gallery-viewer-unavailable';message.textContent='VISUAL SOURCE UNAVAILABLE';clearGalleryVisual(root);root.dataset.visualKey=key;root.append(message);};node.addEventListener('error',failed,{once:true});if(node instanceof HTMLImageElement&&node.complete&&!node.naturalWidth)failed();}
 return true;
}
// Reconcile actual card nodes by ID. The media block stays attached when just
// engagement or copy changes. Never move nodes unless the server order changes.
export function reconcileGalleryGrid(grid:HTMLElement,html:string){
 const template=document.createElement('template');template.innerHTML=html;
 const existing=new Map(Array.from(grid.children).filter((n):n is HTMLElement=>n instanceof HTMLElement&&!!n.dataset.visualId).map(n=>[n.dataset.visualId!,n]));
 const keep=new Set<HTMLElement>();let cursor=grid.firstElementChild;
 for(const incoming of Array.from(template.content.children) as HTMLElement[]){
  const id=incoming.dataset.visualId;if(!id)continue;
  let node=existing.get(id);if(node&&keep.has(node))continue;
  if(!node){node=incoming;grid.insertBefore(node,cursor);}
  else{
   node.className=incoming.className;
   const oldMedia=node.querySelector<HTMLElement>('.deep-card-media'),newMedia=incoming.querySelector<HTMLElement>('.deep-card-media');
   if(oldMedia&&newMedia&&oldMedia.dataset.visualKey!==newMedia.dataset.visualKey){oldMedia.replaceWith(newMedia);}
   const oldBody=node.querySelector('.deep-card-body'),newBody=incoming.querySelector('.deep-card-body');if(oldBody&&newBody&&oldBody.outerHTML!==newBody.outerHTML)oldBody.replaceWith(newBody);
   if(node!==cursor)grid.insertBefore(node,cursor);
  }
  const thumbnail=node.querySelector<HTMLImageElement>('.deep-card-media > img');if(thumbnail&&!thumbnail.dataset.rbErrorBound){thumbnail.dataset.rbErrorBound='1';const fail=()=>{if(!thumbnail.isConnected)return;const fallback=document.createElement('div');fallback.className='gallery-media-empty';fallback.textContent='VISUAL UNAVAILABLE';thumbnail.replaceWith(fallback);};thumbnail.addEventListener('error',fail,{once:true});if(thumbnail.complete&&!thumbnail.naturalWidth)fail();}
  keep.add(node);cursor=node.nextElementSibling;
 }
 for(const child of Array.from(grid.children))if(!keep.has(child as HTMLElement))child.remove();
}

// Keep comment DOM identity and scroll position during engagement and clock updates.
export function reconcileGalleryComments(root:HTMLElement,rows:readonly {id:string;author:string;age:string;body:string}[]){
 const bottom=root.scrollHeight-root.scrollTop-root.clientHeight<24;
 const existing=new Map(Array.from(root.querySelectorAll<HTMLElement>(':scope > [data-comment-id]')).map(node=>[node.dataset.commentId!,node]));
 const keep=new Set<string>();let cursor=root.firstElementChild;
 for(const row of rows){
  if(!row.id||keep.has(row.id))continue;keep.add(row.id);
  let node=existing.get(row.id);
  if(!node){node=document.createElement('article');node.className='gallery-comment';node.dataset.commentId=row.id;const head=document.createElement('div');head.append(document.createElement('strong'),document.createElement('span'));node.append(head,document.createElement('p'));}
  for(const [selector,value] of [['strong',row.author],['span',row.age],['p',row.body]] as const){const field=node.querySelector(selector);if(field&&field.textContent!==value)field.textContent=value;}
  if(node!==cursor)root.insertBefore(node,cursor);cursor=node.nextElementSibling;
 }
 for(const child of Array.from(root.children))if(!(child instanceof HTMLElement)||!keep.has(child.dataset.commentId??''))child.remove();
 if(!keep.size){const empty=document.createElement('div');empty.className='deep-empty';empty.textContent='Start the visual conversation.';root.append(empty);}
 if(bottom)root.scrollTop=root.scrollHeight;
}
