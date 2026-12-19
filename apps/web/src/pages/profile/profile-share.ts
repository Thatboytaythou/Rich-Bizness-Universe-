type ShareDeps = {native?: () => Promise<void>; copy?: () => Promise<void>};
export async function shareProfileLink({native,copy}:ShareDeps):Promise<'shared'|'copied'|'cancelled'|'manual'>{
  if(native){
    try{await native();return 'shared';}
    catch(error){if((error as {name?:string}|null)?.name==='AbortError')return 'cancelled';}
  }
  if(copy){
    try{await copy();return 'copied';}
    catch{/* Fall through to the visible, selectable link. */}
  }
  return 'manual';
}
