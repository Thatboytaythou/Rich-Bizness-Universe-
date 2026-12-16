const prefix='rb.creator-upload.recovery.v1:';
const lifetime=24*60*60*1000;
export type UploadRecovery = {
  owner:string; route:string; bucket:string; path:string; url:string; created:number;
  name:string; title:string; description:string; mime:string; size:number; digest:string;
  phase:'transferring'|'received';
};

function key(owner:string) {return prefix+encodeURIComponent(owner);}

export function readUploadRecovery(owner:string): UploadRecovery | undefined {
  try {
    const raw=localStorage.getItem(key(owner));
    if (!raw || raw.length>8192) return;
    const row=JSON.parse(raw) as Partial<UploadRecovery>|null;
    if (!row || row.owner!==owner || typeof row.route!=='string' || !/^[a-z0-9-]{1,36}$/.test(row.route)
      || typeof row.bucket!=='string' || !/^[a-z0-9-]{1,36}$/.test(row.bucket)
      || typeof row.path!=='string' || row.path.length>180 || !row.path.startsWith(owner+'/'+row.route+'/')
      || !/^[0-9a-f-]+\.[a-z0-9]{1,12}$/i.test(row.path.split('/').slice(2).join('/'))
      || typeof row.url!=='string' || row.url.length>1800
      || typeof row.created!=='number' || !Number.isSafeInteger(row.created)
      || Date.now()-row.created>=lifetime || row.created>Date.now()+60_000
      || typeof row.name!=='string' || row.name.length>260 || typeof row.title!=='string' || row.title.length>120
      || typeof row.description!=='string' || row.description.length>1000
      || typeof row.mime!=='string' || !/^(audio|video)\/[a-z0-9.+-]+$/i.test(row.mime)
      || typeof row.size!=='number' || !Number.isSafeInteger(row.size) || row.size<=6*1024*1024 || row.size>1024**3
      || typeof row.digest!=='string' || !/^[0-9a-f]{64}$/.test(row.digest)
      || (row.phase!=='transferring'&&row.phase!=='received')) return;
    return row as UploadRecovery;
  } catch { return; }
}

export function saveUploadRecovery(row:UploadRecovery): boolean {
  try {
    const current=readUploadRecovery(row.owner);
    if (current && (current.path!==row.path || current.url!==row.url)) return false;
    if (current?.phase==='received' && row.phase==='transferring') return true;
    localStorage.setItem(key(row.owner),JSON.stringify(row));
    return readUploadRecovery(row.owner)?.path===row.path;
  } catch {return false;}
}

export function forgetUploadRecovery(owner:string,path:string) {
  try {
    if (readUploadRecovery(owner)?.path===path) localStorage.removeItem(key(owner));
  } catch { /* leave storage alone if unavailable */ }
}

// Hash every byte, not just the name or timestamps. Per-block digests keep
// peak memory bounded on iPhone; the outer digest binds the ordered blocks.
export async function fingerprintUpload(file:File,current:()=>boolean) {
  const sliceSize=4*1024*1024;
  const parts=new Uint8Array(Math.ceil(file.size/sliceSize)*32);
  for(let offset=0,index=0;offset<file.size;offset+=sliceSize,index++){
    if (!current()) throw new DOMException('Upload cancelled','AbortError');
    const input=await file.slice(offset,offset+sliceSize).arrayBuffer();
    const digest=await crypto.subtle.digest('SHA-256',input);
    parts.set(new Uint8Array(digest),index*32);
  }
  if (!current()) throw new DOMException('Upload cancelled','AbortError');
  const end=new Uint8Array(await crypto.subtle.digest('SHA-256',parts));
  return Array.from(end,b=>b.toString(16).padStart(2,'0')).join('');
}
