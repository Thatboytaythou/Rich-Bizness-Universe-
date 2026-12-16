import { DefaultHttpStack, Upload } from 'tus-js-client';
import { ENV } from '../../config/env';

const path = '/storage/v1/upload/resumable';
const chunkSize = 6 * 1024 * 1024;
type StopReason = 'cancelled' | 'expired' | 'auth' | 'unavailable' | 'invalid';
export class ResumableStop extends Error {
  constructor(readonly reason: StopReason) { super(reason); }
}
type Transfer = {
  file: File; bucket: string; objectPath: string; signal: AbortSignal;
  current: () => boolean; token: () => Promise<string>;
  onPause: (bytes: number) => void; onProgress: (bytes: number) => void;
  resumeUrl?: string | undefined; onCheckpoint?: ((url:string)=>void) | undefined;
};
type RequestError = { originalRequest?: unknown; originalResponse?: {getStatus():number} | null; causingError?: unknown };
const retryable = (code: number) => [0,408,409,425,429,423].includes(code) || code>=500;
const retryOnly = Symbol('resumable retry');
function fault(error: unknown): ResumableStop | typeof retryOnly | undefined {
  if (error instanceof ResumableStop || error===retryOnly) return error;
  if (typeof error==='object' && error) {
    const err=error as RequestError;
    if (err.causingError instanceof ResumableStop || err.causingError===retryOnly) return err.causingError;
    if (err.originalRequest) {
      const code=err.originalResponse?.getStatus() ?? 0;
      if (code===401 || code===403) return new ResumableStop('auth');
      if (retryable(code)) return retryOnly;
    }
  }
  return undefined;
}

function storageOrigins() {
  const project=new URL(ENV.supabaseUrl);
  // Pin auth requests to this project, never to a returned third-party URL.
  if (project.protocol!=='https:' || project.username || project.password ||
      project.pathname!=='/' || project.search || project.hash) throw new ResumableStop('unavailable');
  const hosted=project.hostname.match(/^([a-z0-9]+)\.supabase\.co$/);
  const direct=hosted ? 'https://'+hosted[1]+'.storage.supabase.co' : project.origin;
  return {endpoint:direct+path,allowed:new Set([direct,project.origin])};
}

function safeStorageUrl(raw:string,endpoint:string,allowed:Set<string>,creation:boolean) {
  try {
    const url=new URL(raw,endpoint);
    if (allowed.has(url.origin) && !url.username && !url.password && !url.hash && !url.search
        && ((creation && url.pathname===path) || (url.pathname.startsWith(path+'/') && url.pathname.length>path.length+1)))
      return url.href;
  } catch { /* no request */ }
  return undefined;
}

export function validateRecoveryUrl(raw:string) {
  const {endpoint,allowed}=storageOrigins();
  return safeStorageUrl(raw,endpoint,allowed,false);
}

function boundedStack() {
  const stack=new DefaultHttpStack({});
  return {
    getName:()=>stack.getName(),
    createRequest(method:string,url:string) {
      const request=stack.createRequest(method,url);
      const send=request.send.bind(request),abort=request.abort.bind(request);
      let timer:ReturnType<typeof setTimeout>|undefined;
      const clear=()=>{if(timer!==undefined)clearTimeout(timer);timer=undefined;};
      request.abort=()=>{clear();return abort();};
      request.send=body=>new Promise((resolve,reject)=>{
        timer=setTimeout(()=>{clear();void abort();reject(Error('Upload request timed out'));},120_000);
        void send(body).then(resolve,reject).finally(clear);
      });
      return request;
    }
  };
}

/** One file, one owner and one TUS URL. Progress stays in this tab only. */
export function createResumableTransfer({
  file,bucket,objectPath,current,token,onPause,onProgress,signal,resumeUrl,onCheckpoint
}:Transfer) {
  const {endpoint,allowed}=storageOrigins();
  if (signal.aborted || !current()) throw new ResumableStop('cancelled');
  const savedUrl=resumeUrl ? validateRecoveryUrl(resumeUrl) : null;
  if (resumeUrl && (!savedUrl || savedUrl!==resumeUrl)) throw new ResumableStop('invalid');
  let stillGoing=true,paused=false,confirmed=0;
  let finish!:()=>void, fail!:(err:ResumableStop)=>void;
  const done=new Promise<void>((resolve,reject)=>{finish=resolve;fail=reject;});
  const live=()=>stillGoing && !signal.aborted && current();
  const abortFromPage=()=>stop('cancelled');
  const newUpload=(resumeUrl:string|null=null)=>new Upload(file,{
    endpoint,uploadUrl:resumeUrl,
    chunkSize,
    httpStack:boundedStack(),
    // The creation request carries no media; an unknown creation result cannot
    // leave a second completed file. Only confirmed chunks count in the meter.
    uploadDataDuringCreation:false,
    retryDelays:[0,1200,2400],
    storeFingerprintForResuming:false,
    removeFingerprintOnSuccess:false,
    metadata:{bucketName:bucket,objectName:objectPath,contentType:file.type,cacheControl:'3600'},
    onShouldRetry:error=>live() && navigator.onLine!==false && fault(error)===retryOnly,
    async onBeforeRequest(req){
      if (!live()) throw new ResumableStop('cancelled');
      if (!safeStorageUrl(req.getURL(),endpoint,allowed,req.getMethod()==='POST'))
        throw new ResumableStop('invalid');
      if (resumeUrl && req.getMethod()==='POST') throw new ResumableStop('invalid');
      const access=await token();
      if (!live()) throw new ResumableStop('cancelled');
      if (!access) throw new ResumableStop('auth');
      req.setHeader('authorization','Bearer '+access);
      req.setHeader('apikey',ENV.supabasePublishableKey);
    },
    onAfterResponse(req,res){
      if (!live()) throw new ResumableStop('cancelled');
      if (req.getMethod()!=='HEAD') return;
      const status=res.getStatus();
      if (status===423) return;
      // The client normally allocates a NEW object on a failed HEAD. Never
      // permit that: resume the exact URL or report the interruption.
      if (status===404 || status===410) throw new ResumableStop('expired');
      if (status===401 || status===403) throw new ResumableStop('auth');
      if (retryable(status)) throw retryOnly;
      const offset=Number(res.getHeader('Upload-Offset')), total=Number(res.getHeader('Upload-Length'));
      if (status<200 || status>=300 || !res.getHeader('Upload-Offset') || !Number.isSafeInteger(offset)
          || total!==file.size || offset<0 || offset>total) throw new ResumableStop('invalid');
      confirmed=offset;onProgress(confirmed);
    },
    onUploadUrlAvailable(){
      if (!live() || !upload.url) return;
      const verified=validateRecoveryUrl(upload.url);
      if (verified) onCheckpoint?.(verified);
    },
    onChunkComplete(_chunk,bytes){
      if (!live()) return;
      confirmed=bytes;onProgress(confirmed);
    },
    onSuccess(){
      if (!live()) return stop('cancelled');
      stillGoing=false;signal.removeEventListener('abort',abortFromPage);finish();
    },
    onError(error){
      if (!live()) return stop('cancelled');
      const reason=fault(error);
      if (reason===retryOnly) {paused=true;onPause(confirmed);return;}
      stop(reason instanceof ResumableStop ? reason.reason : 'unavailable');
    }
  });
  let upload=newUpload(savedUrl??null);
  function stop(reason:StopReason) {
    if (!stillGoing) return;
    stillGoing=false;paused=false;signal.removeEventListener('abort',abortFromPage);
    void upload.abort(false).catch(()=>{});
    fail(new ResumableStop(reason));
  }
  signal.addEventListener('abort',abortFromPage,{once:true});
  upload.start();
  return {
    done,
    resume(){
      if (!live() || !paused) return false;
      // A deliberate resume gets a fresh retry budget without allocating a
      // new upload. The previous error handler has already stopped its work.
      paused=false;upload=newUpload(upload.url);upload.start();return true;
    },
    cancel:()=>stop('cancelled')
  };
}
