import type { supabase } from '../../core/supabase/client';

export type UploadAttempt = {
  owner:string; route:string; bucket:string; path:string; section:string;
  title:string; description:string; mime:string; size:number; visibility:string;
  table?:string|undefined; kind:'creator'|'post'|'file';
};
type Receipt = {table:string; id:string; status:'published'};
export type UploadStatus =
  | {state:'missing'|'unknown'}
  | {state:'confirmed'; receipt?:Receipt; hidden?:boolean};

const uuid = (value:unknown):value is string =>
  typeof value==='string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);

export function interpretUploadReceipt(attempt:UploadAttempt,row:unknown):UploadStatus {
  if (row===null) return {state:'missing'};
  if (!row || typeof row!=='object') return {state:'unknown'};
  const entry=row as Record<string,unknown>;
  if (entry.user_id!==attempt.owner || entry.route_key!==attempt.route ||
      entry.bucket!==attempt.bucket || entry.file_path!==attempt.path) return {state:'unknown'};
  if (attempt.kind==='file') {
    const metadata=entry.metadata as {file_only?:unknown}|null;
    return uuid(entry.id) && metadata?.file_only===true ? {state:'confirmed'} : {state:'unknown'};
  }
  const record=entry.published_record as Partial<Receipt>|null;
  if (!record || !attempt.table || record.table!==attempt.table || !uuid(record.id) ||
      record.status!=='published') return {state:'unknown'};
  const metadata=entry.metadata as {rb_unpublished_v1?:unknown}|null;
  return {state:'confirmed',receipt:{table:attempt.table,id:record.id,status:'published'},
    hidden:metadata?.rb_unpublished_v1===true || (typeof entry.visibility==='string' && entry.visibility!=='public')};
}

export async function lookupUploadReceipt(client:typeof supabase,attempt:UploadAttempt,signal:AbortSignal):Promise<UploadStatus> {
  const timeout=new AbortController();
  const cancel=()=>timeout.abort();
  if (signal.aborted) return {state:'unknown'};
  signal.addEventListener('abort',cancel,{once:true});
  const timer=setTimeout(cancel,10_000);
  try {
    const {data,error}=await client.from('uploads').select('id,user_id,route_key,bucket,file_path,published_record,visibility,metadata')
      .eq('user_id',attempt.owner).eq('route_key',attempt.route).eq('bucket',attempt.bucket)
      .eq('file_path',attempt.path).abortSignal(timeout.signal).maybeSingle();
    return error || timeout.signal.aborted ? {state:'unknown'} : interpretUploadReceipt(attempt,data);
  } catch {return {state:'unknown'};}
  finally {clearTimeout(timer);signal.removeEventListener('abort',cancel);}
}
