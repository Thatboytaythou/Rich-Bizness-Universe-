import {webhook,reply,sandbox} from '../../apps/api/_shared/dimension-sandbox.js';

export const config={api:{bodyParser:false}};
export default async function handle(req,res){
  try{await webhook(req,res,sandbox());}
  catch{reply(res,500,{error:'receipt_unconfirmed'});}
}
