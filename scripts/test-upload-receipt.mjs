import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const source=readFileSync('apps/web/src/features/upload/upload-receipt.ts','utf8');
const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
const {interpretUploadReceipt,lookupUploadReceipt}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
const owner='10000000-0000-4000-8000-000000000001',id='10000000-0000-4000-8000-000000000002';
const attempt={owner,route:'game-clips',bucket:'game-clips',path:owner+'/game-clips/'+id+'.mp4',kind:'creator',table:'game_clips'};
const receipt={id,table:'game_clips',status:'published'};
const row={id,user_id:owner,route_key:attempt.route,bucket:attempt.bucket,file_path:attempt.path,visibility:'public',published_record:receipt};
assert.deepEqual(interpretUploadReceipt(attempt,row),{state:'confirmed',receipt,hidden:false});
assert.equal(interpretUploadReceipt(attempt,{...row,metadata:{rb_unpublished_v1:true}}).hidden,true);
assert.equal(interpretUploadReceipt(attempt,{...row,visibility:'private'}).hidden,true);
for(const malformed of [{user_id:'other'},{route_key:'music'},{bucket:'other'},{file_path:'other'},{published_record:{...receipt,id:'not-a-release'}},
  {published_record:{...receipt,table:'feed_posts'}},{published_record:{...receipt,status:'awaiting_relation'}}]) {
  assert.deepEqual(interpretUploadReceipt(attempt,{...row,...malformed}),{state:'unknown'});
}
assert.deepEqual(interpretUploadReceipt(attempt,null),{state:'missing'});
assert.deepEqual(interpretUploadReceipt(attempt,undefined),{state:'unknown'});
assert.deepEqual(interpretUploadReceipt({...attempt,kind:'file'},{...row,metadata:{file_only:true}}),{state:'confirmed'});
assert.deepEqual(interpretUploadReceipt({...attempt,kind:'file'},row),{state:'unknown'});
assert.equal(interpretUploadReceipt({...attempt,kind:'post',table:'feed_posts'},{...row,published_record:{...receipt,table:'feed_posts'}}).state,'confirmed');
const controller=new AbortController(),filters={};
const builder={
  select(columns){assert.match(columns,/published_record/);return this;},
  eq(key,value){filters[key]=value;return this;},
  abortSignal(signal){this.signal=signal;return this;},
  async maybeSingle(){return {data:row,error:null};}
};
const client={from(table){assert.equal(table,'uploads');return builder;}};
assert.equal((await lookupUploadReceipt(client,attempt,controller.signal)).state,'confirmed');
assert.deepEqual(filters,{user_id:owner,route_key:attempt.route,bucket:attempt.bucket,file_path:attempt.path});
builder.maybeSingle=async()=>({data:null,error:new Error('offline')});
assert.equal((await lookupUploadReceipt(client,attempt,controller.signal)).state,'unknown');
builder.maybeSingle=async()=>new Promise(resolve=>builder.signal.addEventListener('abort',()=>resolve({data:null,error:null}),{once:true}));
const pending=lookupUploadReceipt(client,attempt,controller.signal);controller.abort();
assert.equal((await pending).state,'unknown');
console.log('UPLOAD_RECEIPT_PASS: exact owner/path and status, hidden receipts, file-only records, failed lookup and cancellation.');
