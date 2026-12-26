import {supabase} from '../../core/supabase/client';
import type {Json} from '../../core/supabase/database.types';
import {captureGameIdentity,assertGameIdentity} from './game-runtime-client';
import type {EvolutionCheckpoint,EvolutionCloudReply} from './hero-evolution-cloud';

/** All requests are owner-scoped and abort on a Rich ID account transition. */
export async function syncEvolutionAccount(owner:string,revision:number|null,state:EvolutionCheckpoint|null):Promise<EvolutionCloudReply>{
 const scope=captureGameIdentity(owner),{data:auth,error:authError}=await supabase.auth.getSession();
 assertGameIdentity(scope);
 if(authError||auth.session?.user.id!==owner||auth.session.user.is_anonymous)throw Error('Rich ID changed or unavailable');
 const {data,error}=await supabase.rpc('rb_evolution_cloud_sync',{p_owner:owner,p_expected_revision:revision,p_state:state?JSON.parse(JSON.stringify(state)) as Json:null}).abortSignal(scope.controller.signal);
 assertGameIdentity(scope);if(error||!data)throw error??Error('Evolution cloud sync unconfirmed');
 return data as unknown as EvolutionCloudReply;
}
