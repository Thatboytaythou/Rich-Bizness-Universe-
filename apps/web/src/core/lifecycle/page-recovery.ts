// Failure-only UI. Never changes a successful section or a hidden account-switch surface.
export function showPageRecovery(root:HTMLElement|null,page:string):boolean{
 if(!root||root.hidden||root.dataset.pageMounted==='true'||root.dataset.rbRecovery==='visible')return false;
 root.dataset.rbRecovery='visible';
 const panel=document.createElement('main');panel.setAttribute('role','alert');
 panel.style.cssText='min-height:100svh;display:grid;align-content:center;justify-items:stretch;gap:14px;max-width:640px;margin:auto;padding:clamp(20px,5vw,40px);color:#eff9ef;background:#07140d;font:16px/1.5 system-ui;box-sizing:border-box';
 const brand=document.createElement('small');brand.textContent='RICH BIZNESS • UNIVERSE';brand.style.cssText='color:#dfc27b;font-weight:800;letter-spacing:.1em';
 const heading=document.createElement('h1');heading.textContent='This section could not finish loading';heading.style.cssText='font:700 clamp(24px,5vw,36px)/1.2 Georgia,serif;margin:0';
 const message=document.createElement('p');message.textContent='Retry the connection or return to a working section. Check any pending upload, purchase or saved progress before retrying an action.';
 const retry=document.createElement('button');retry.type='button';retry.textContent='Retry section';retry.style.cssText='min-height:48px;border:1px solid #dfc27b;border-radius:12px;background:#dfc27b;color:#07140d;font-weight:800';retry.onclick=()=>location.reload();
 const links=document.createElement('nav');links.setAttribute('aria-label','Recovery navigation');links.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px';
 for(const [label,href] of [['Home','/'],['Tap In','/tap-in.html'],['Portal','/portal.html']] as const){
   if(page==='home'&&href==='/'||page==='tap-in'&&href==='/tap-in.html'||page==='portal'&&href==='/portal.html')continue;
   const a=document.createElement('a');a.href=href;a.textContent=label;a.style.cssText='display:grid;place-items:center;min-height:48px;border:1px solid #557b62;border-radius:12px;color:#eff9ef;text-decoration:none';links.append(a);
 }
 panel.append(brand,heading,message,retry,links);root.replaceChildren(panel);return true;
}
export async function settleSectionServices(tasks:readonly Promise<unknown>[]):Promise<number>{
 const results=await Promise.allSettled(tasks);
 let failures=0;for(const result of results)if(result.status==='rejected'){failures++;console.warn('[Rich Bizness shared service]',result.reason);}
 return failures;
}
