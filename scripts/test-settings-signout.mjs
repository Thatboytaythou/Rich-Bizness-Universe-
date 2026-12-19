import assert from 'node:assert/strict';
import {bindSettingsSignOut} from '../apps/web/src/features/communications/settings-signout.ts';

const turn=()=>new Promise(resolve=>setTimeout(resolve,0));
const setup=fn=>{
 const button=new EventTarget(),status={textContent:''};
 button.disabled=false;
 let active=true,permitted=true,success=0,calls=0;
 const dispose=bindSettingsSignOut({button,status,isCurrent:()=>active,canStart:()=>permitted,signOut:()=>{calls++;return fn();},onSuccess:()=>{success++;}});
 return {button,status,dispose,click:()=>button.dispatchEvent(new Event('click')),inactive:()=>{active=false;},block:()=>{permitted=false;},calls:()=>calls,success:()=>success};
};
for(const fn of [async()=>({error:new Error('timeout')}),async()=>{throw Error('offline');}]){
 const x=setup(fn);x.click();assert.equal(x.button.disabled,true);await turn();
 assert.equal(x.button.disabled,false);assert.match(x.status.textContent,/try again/);assert.equal(x.success(),0);
}
let resolve; const x=setup(()=>new Promise(r=>{resolve=r;}));x.click();x.click();assert.equal(x.calls(),1);
 resolve({error:null});await turn();assert.equal(x.success(),1);assert.match(x.status.textContent,/Signed out/);
const y=setup(async()=>({error:null}));y.block();y.click();await turn();assert.equal(y.calls(),0);
const z=setup(async()=>({error:null}));z.click();z.inactive();await turn();assert.equal(z.success(),0);
const d=setup(async()=>({error:null}));d.dispose();d.click();await turn();assert.equal(d.calls(),0);
console.log('SETTINGS_SIGN_OUT_PASS: success, rejected connection, returned error, cancel, duplicate click, cleanup, stale page.');
