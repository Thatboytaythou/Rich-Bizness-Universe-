import {treeComplete,treeNeeds} from './samurai-skill-trees';
const ns='http://www.w3.org/2000/svg';
// One connector per actual prerequisite in the existing career rules. The
// SVG is decorative and uses the real button bounds, never a second tree.
export function attachLegacyGraph(grid:HTMLElement){
 const svg=document.createElementNS(ns,'svg');svg.classList.add('rs-legacy-links');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
 grid.prepend(svg);
 const nodes=Array.from(grid.querySelectorAll<HTMLElement>('[data-career-node]'));
 const edges=treeNeeds.flatMap((deps,to)=>deps.map(from=>{const path=document.createElementNS(ns,'path');path.dataset.from=String(from);path.dataset.to=String(to);svg.append(path);return {from,to,path};}));
 let mask=0,last='';
 function layout(){
  const bounds=grid.getBoundingClientRect();if(!bounds.width||!bounds.height)return;
  const boxes=nodes.map(n=>n.getBoundingClientRect());
  const stamp=[bounds.width,bounds.height,...boxes.flatMap(b=>[b.x-bounds.x,b.y-bounds.y,b.width,b.height])].join(':');
  if(stamp===last)return;last=stamp;
  svg.setAttribute('viewBox',`0 0 ${bounds.width} ${bounds.height}`);
  for(const {from,to,path} of edges){const a=boxes[from]!,b=boxes[to]!;
   const x=a.x-bounds.x+a.width/2,y=a.bottom-bounds.y,X=b.x-bounds.x+b.width/2,Y=b.top-bounds.y;
   const bend=Math.max(5,(Y-y)*.35);path.setAttribute('d',`M ${x} ${y} C ${x} ${y+bend},${X} ${Y-bend},${X} ${Y}`);
  }
 }
 const observer=new ResizeObserver(layout);observer.observe(grid);nodes.forEach(n=>observer.observe(n));
 return {paint(next:number){mask=next;for(const {from,to,path} of edges){path.dataset.state=treeComplete(mask,to)?'learned':treeComplete(mask,from)?'ready':'locked';}layout();},dispose(){observer.disconnect();svg.remove();}};
}
export function paintLegacyMilestone(root:HTMLElement,battles:number,points:number){
 const done=battles>=100,cycle=done?10:battles%10;
 root.setAttribute('aria-valuenow',String(cycle));root.setAttribute('aria-valuetext',done?'100 battles complete':`${cycle} of 10 battles toward next point`);
 root.querySelectorAll('i').forEach((n,i)=>n.toggleAttribute('data-lit',i<cycle));
 const note=root.parentElement?.querySelector<HTMLElement>('[data-legacy-milestone-label]');
 if(note)note.textContent=done?`${points} skill points · school milestone complete`:`${cycle}/10 battles · ${points} SP available`;
}
