// Retired room-name-only signer. Keep the compatibility handler non-minting.
// All actual authorization is owned by /api/live/token and resource IDs.
type ApiResponse={status(code:number):ApiResponse;setHeader(name:string,value:string):void;json(payload:unknown):unknown};
export default async function handler(_req:unknown,res:ApiResponse){
 res.setHeader('Cache-Control','no-store');
 return res.status(410).json({ok:false,error:'legacy_room_authorization_retired',route:'/api/live/token'});
}
