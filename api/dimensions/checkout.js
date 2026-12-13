import {action,reply,sandbox} from '../../apps/api/_shared/dimension-sandbox.js';

export default async function handle(req,res){
  try{await action(req,res,sandbox());}
  catch{reply(res,409,{error:'Refresh access before trying again.'});}
}
