type SignOutOptions = {
  button: HTMLButtonElement;
  status: HTMLElement;
  isCurrent: () => boolean;
  signOut: () => PromiseLike<{error: unknown}>;
  canStart: () => boolean;
  onSuccess: () => void;
};

export function bindSettingsSignOut({button,status,isCurrent,signOut,canStart,onSuccess}: SignOutOptions): () => void {
  let running=false;
  const handle=async()=>{
    if(running||!isCurrent()||!canStart())return;
    running=true;
    button.disabled=true;
    status.textContent='Signing out…';
    let succeeded=false;
    try {
      const {error}=await signOut();
      if(!error&&isCurrent()){
        succeeded=true;
        status.textContent='Signed out. Returning to Home…';
        onSuccess();
        return;
      }
    }catch {
      // A transport rejection is not a confirmed sign-out.
    }finally{
      running=false;
      if(isCurrent()&&!succeeded){
        status.textContent='Sign-out couldn’t be confirmed. Check your connection and try again.';
        button.disabled=false;
      }
    }
  };
  const listener=()=>void handle();
  button.addEventListener('click',listener);
  return ()=>button.removeEventListener('click',listener);
}
