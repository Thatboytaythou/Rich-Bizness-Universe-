// Stable Feed DOM ownership. Preserve unchanged media across realtime snapshots.
export function releaseFeedMedia(root:Element){
 const media=Array.from(root.querySelectorAll<HTMLMediaElement>('video,audio'));
 if(root instanceof HTMLMediaElement)media.unshift(root);
 media.forEach(m=>{try{m.pause();m.srcObject=null;m.removeAttribute('src');m.querySelectorAll('source').forEach(s=>s.remove());m.load();}catch{/* detached or unsupported player */}});
}
export function reconcileFeedCards(root:HTMLElement,rows:readonly {id:string;html:string}[]){
 const existing=new Map(Array.from(root.children).filter((n):n is HTMLElement=>n instanceof HTMLElement&&!!n.dataset.post).map(n=>[n.dataset.post!,n]));
 const keep=new Set<string>(),template=document.createElement('template');let cursor=root.firstElementChild;
 for(const row of rows){
  if(!row.id||keep.has(row.id))continue;keep.add(row.id);
  let node=existing.get(row.id);
  template.innerHTML=row.html.trim();const next=template.content.firstElementChild as HTMLElement|null;if(!next)continue;
  if(!node){node=next;root.insertBefore(node,cursor);}
  else{
   node.className=next.className;
   const incoming=Array.from(next.children);
   for(const old of Array.from(node.children)){
    const slot=old.classList[0],replacement=incoming.find(n=>n.classList[0]===slot);
    if(!replacement){releaseFeedMedia(old);old.remove();continue;}
    if(old.outerHTML!==replacement.outerHTML){
     if(slot==='feed-media-wrap'){
      const a=old.querySelector('video,audio,img'),b=replacement.querySelector('video,audio,img');
      if(a&&b&&a.tagName===b.tagName&&a.getAttribute('src')===b.getAttribute('src')&&old.getAttribute('data-media-kind')===replacement.getAttribute('data-media-kind'))continue;
     }
     releaseFeedMedia(old);old.replaceWith(replacement);
    }
   }
   for(const child of incoming){if(!Array.from(node.children).some(n=>n.classList[0]===child.classList[0])){const following=incoming.slice(incoming.indexOf(child)+1).map(n=>Array.from(node!.children).find(m=>m.classList[0]===n.classList[0])).find(Boolean);node.insertBefore(child,following??null);}}
   if(node!==cursor)root.insertBefore(node,cursor);
  }
  cursor=node.nextElementSibling;
 }
 for(const node of Array.from(root.children)){if(!(node instanceof HTMLElement)||!node.dataset.post||!keep.has(node.dataset.post)){releaseFeedMedia(node);node.remove();}}
}
export function makeFeedViewGate(max=1000){
 const seen=new Set<string>();return (id:string)=>{if(!id||seen.has(id)||seen.size>=max)return false;seen.add(id);return true;};
}
