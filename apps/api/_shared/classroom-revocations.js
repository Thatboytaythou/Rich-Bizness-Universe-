// Server-only cleanup worker; consumes persisted retired classroom records.
export async function processClassroomRevocations(admin,rooms,scope){
 const {data,error}=scope?await admin.rpc('rb_classroom_participant_revocations',{p_request:scope.requestId,p_user:scope.userId}):await admin.rpc('rb_classroom_pending_revocations');
 if(error||!Array.isArray(data))throw Error('classroom_cleanup_unavailable');
 let processed=0,failed=0;
 for(const row of data.slice(0,20)){
  if(!row||typeof row.call_id!=='string'||!/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(row.call_id)||typeof row.room_name!=='string'||!/^rich-call-[A-Za-z0-9_-]{3,100}$/.test(row.room_name)){failed++;continue;}
  try{
   try{await rooms.deleteRoom(row.room_name);}catch(error){if(error?.code!=='not_found'&&error?.status!==404)throw error;}
   const {data:ack,error:ackError}=await admin.rpc('rb_classroom_ack_revocation',{p_call:row.call_id,p_room:row.room_name});
   if(ackError||ack!==true)throw Error('cleanup_ack_unconfirmed');
   processed++;
  }catch{failed++;}
 }
 return {processed,failed};
}
