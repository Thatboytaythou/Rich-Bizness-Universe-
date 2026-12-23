import {supabase} from '../../core/supabase/client';
import {captureGameIdentity,assertGameIdentity} from './game-runtime-client';
import {validSchoolLoadout,type LoadoutMode,type SchoolLoadout} from './samurai-loadouts';
import type {Discipline} from './samurai-disciplines';

const table='rb_samurai_account_loadouts';
type Row=Record<string,unknown>;
const columns='user_id,mode,school,skills,slot';
function parseRow(row:Row,owner:string,mode:LoadoutMode,school:Discipline):SchoolLoadout{
 if(row.user_id!==owner||row.mode!==mode||row.school!==school||!validSchoolLoadout(mode,row))throw Error('Invalid account loadout');
 return {skills:row.skills,slot:row.slot};
}
async function verifiedScope(){
 const scope=captureGameIdentity(),{data,error}=await supabase.auth.getSession();
 assertGameIdentity(scope);
 if(error||data.session?.user.id!==scope.owner)throw Error('Rich ID changed or session unavailable');
 return scope;
}
export async function loadAccountSchool(mode:LoadoutMode,school:Discipline):Promise<SchoolLoadout|null>{
 const scope=await verifiedScope();
 const {data,error}=await supabase.from(table).select(columns).eq('user_id',scope.owner).eq('mode',mode).eq('school',school).abortSignal(scope.controller.signal).maybeSingle();
 assertGameIdentity(scope);if(error)throw error;
 return data?parseRow(data,scope.owner,mode,school):null;
}
export async function saveAccountSchool(mode:LoadoutMode,school:Discipline,value:SchoolLoadout):Promise<SchoolLoadout>{
 if(!validSchoolLoadout(mode,value))throw Error('Invalid school loadout');
 const scope=await verifiedScope();
 const {data,error}=await supabase.from(table).upsert({user_id:scope.owner,mode,school,skills:value.skills,slot:value.slot},{onConflict:'user_id,mode,school'}).select(columns).abortSignal(scope.controller.signal).single();
 assertGameIdentity(scope);if(error||!data)throw error??Error('Account save not confirmed');
 const saved=parseRow(data,scope.owner,mode,school);
 if(saved.skills!==value.skills||saved.slot!==value.slot)throw Error('Account save did not match requested build');
 return saved;
}
