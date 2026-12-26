import assert from 'node:assert/strict';
import {Chess} from 'chess.js';
const db='https://rb-browser-fixture.invalid',slug='rich-chess';
const host='11111111-1111-4111-8111-111111111111',guest='22222222-2222-4222-8222-222222222222';
const id='cccccccc-cccc-4ccc-8ccc-cccccccccccc',code='CHESS7';
const square=(page,i)=>page.locator('#board [data-i="'+i+'"]');
const turn=(page,side)=>page.waitForFunction(s=>document.querySelector('#boardTurn')?.textContent===s+' to move',side,{timeout:10000});
export async function testChessRoom(browser,origin){
 const contexts=[],errors=[],calls=[],moves=[];
 let room=null,rejectNext=false,hostSnapshots=0;
 const fullCode='A1B2C3D4E5F6',fullBoard=new Chess(),fullMoves=[];let fullCreated=false,fullReady=false,fullRejectNext=false,fullHostSnapshots=0;
 async function connect(uid){
   const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
   contexts.push(ctx);const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
   const user={id:uid,aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}};
   const exp=Math.floor(Date.now()/1000)+3600;
   const token=[{alg:'HS256',typ:'JWT'},{sub:uid,role:'authenticated',exp}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.Zml4dHVyZQ';
   await page.addInitScript(({user,token,exp})=>localStorage.setItem('rich-bizness-auth',JSON.stringify({user,access_token:token,token_type:'bearer',refresh_token:'offline-fixture',expires_at:exp,expires_in:3600})),{user,token,exp});
   await ctx.routeWebSocket('**/*',socket=>socket.close());
   await ctx.route('**/*',async route=>{
     const req=route.request(),url=new URL(req.url()),method=req.method();
     if(url.origin===origin)return route.continue();
     if(url.origin!==db)return route.abort();
     const reply=(json,status=200)=>route.fulfill({json,status,headers:{'access-control-allow-origin':origin,'access-control-allow-headers':req.headers()['access-control-request-headers']||'*','access-control-allow-methods':'GET,POST,OPTIONS'}});
     if(method==='OPTIONS')return reply({});
     if(url.pathname==='/auth/v1/user')return reply(user);
     const fn=url.pathname.split('/').pop();
     if(fn==='profiles')return reply({id:uid,display_name:uid===host?'Fixture White':'Fixture Black'});
     if(fn==='rb_game_action')return reply({ok:true,session_key:'fixture-'+uid});
     if(fn==='rich-chess-match'){
       if(req.headers().authorization!=='Bearer '+token)return reply({},403);
       const body=req.postDataJSON(),seat=uid===host?'w':'b';
       if(body.action==='create'&&uid===host)fullCreated=true;
       else if(body.action==='join'&&fullCreated&&body.code===fullCode)fullReady=true;
       else if(!fullCreated||body.code!==fullCode)return reply({message:'Unavailable'},400);
       if(body.action==='snapshot'&&uid===host)fullHostSnapshots++;
       if(body.action==='move'){
         if(fullRejectNext){fullRejectNext=false;return reply({message:'move not recorded'},409);}
         if(!fullReady||fullBoard.turn()!==seat||body.expected!==fullMoves.length)return reply({message:'wait'},409);
         const m=fullBoard.move({from:body.from,to:body.to,...(body.promotion?{promotion:body.promotion}:{})});
         fullMoves.push({from:m.from,to:m.to,...(m.promotion?{promotion:m.promotion}:{})});
       }
       return reply({code:fullCode,seat,ready:fullReady,turn:fullBoard.turn(),ply:fullMoves.length,moves:fullMoves,result:null});
     }
     if(!['game_rooms','game_moves','rb_game_room_action','rb_record_game_move'].includes(fn))return reply([]);
     if(req.headers().authorization!=='Bearer '+token)return reply({},403);
     if(fn==='rb_game_room_action'){
       const args=req.postDataJSON(),payload=args.p_payload,action=args.p_action;calls.push([uid,action,payload.room_code??null]);
       if(args.p_game_slug!==slug)return reply({},400);
       if(action==='create'&&uid===host&&payload.max_players===2){
         room??={id,room_code:code,game_key:slug,host_user_id:host,status:'waiting',current_turn:'w',board_state:payload.board_state,max_players:2};
         return reply({ok:true,room});
       }
       if(action==='join'&&room&&payload.room_code===code){room.status='active';return reply({ok:true,room});}
       return reply({message:'Room unavailable'},400);
     }
     if(!room)return reply({},404);
     if(fn==='game_rooms'&&method==='GET'){
       assert.equal(url.searchParams.get('id'),'eq.'+id);
       if(uid===host)hostSnapshots++;
       return reply(room);
     }
     if(fn==='game_moves'&&method==='GET'){
       assert.equal(url.searchParams.get('room_id'),'eq.'+id);return reply(moves);
     }
     if(fn==='game_moves'&&method==='POST'){
       errors.push('Unexpected direct move insert');
       return reply({message:"Could not find the 'board_state' column of 'game_moves' in the schema cache"},400);
     }
     if(fn==='rb_record_game_move'){
       const p=req.postDataJSON(),side=uid===host?'w':'b';
       assert.equal(p.p_room_id,id);
       if(rejectNext){rejectNext=false;return reply({message:'scope fixture: move not recorded'},409);}
       if(room.status!=='active'||room.current_turn!==side)return reply({message:'Wait for your turn'},409);
       assert.equal(p.p_next_turn,side==='w'?'b':'w');
       assert.equal(p.p_board_state.length,64);
       const row={room_id:id,game_key:slug,user_id:uid,move_number:moves.length+1,move_data:p.p_move_data,turn:p.p_next_turn};
       moves.push(row);room.board_state=p.p_board_state;room.current_turn=p.p_next_turn;
       return reply(row);
     }
     return reply({},400);
   });
   await page.goto(origin+'/rich-chess.html');
   await page.waitForFunction(()=>document.querySelector('#netState')?.textContent==='ONLINE');
   return page;
 }
 try{
   const a=await connect(host),b=await connect(guest);
   await a.locator('#createRoom').tap();await a.waitForFunction(()=>document.querySelector('#roomState')?.textContent.includes('WAITING'));
   await square(a,52).tap();await square(a,36).tap();assert.equal(moves.length,0,'host must wait for opponent');
   await b.locator('#roomCode').fill('wrong');await b.locator('#joinRoom').tap();
   await b.waitForFunction(()=>document.querySelector('#roomState')?.textContent.includes('Room unavailable'));
   await b.locator('#roomCode').fill(code.toLowerCase());await b.locator('#joinRoom').tap();
   await Promise.all([turn(a,'White'),turn(b,'White')]);
   await square(b,12).tap();await square(b,28).tap();assert.equal(moves.length,0,'black cannot send first');
   rejectNext=true;await square(a,52).tap();await square(a,36).tap();
   await a.waitForFunction(()=>document.querySelector('#log')?.textContent.includes('Move not confirmed'));
   assert.match(await square(a,52).getAttribute('aria-label'),/White pawn/);assert.equal(moves.length,0);
   // Real fallback polling with sockets disabled must not erase a rejected-move notice.
   const afterReject=hostSnapshots,deadline=Date.now()+18000;
   while(hostSnapshots<afterReject+2&&Date.now()<deadline)await new Promise(r=>setTimeout(r,100));
   assert.ok(hostSnapshots>=afterReject+2,'two real host snapshots received after rejection');
   assert.match(await a.locator('#log').textContent(),/Move not confirmed/,'uncertainty remains visible across unchanged server snapshots');
   assert.match(await square(a,52).getAttribute('aria-label'),/White pawn/);assert.equal(moves.length,0);

   await square(a,52).tap();await square(a,36).tap();await Promise.all([turn(a,'Black'),turn(b,'Black')]);
   assert.match(await square(b,36).getAttribute('aria-label'),/White pawn/);assert.doesNotMatch(await a.locator('#log').textContent(),/Move not confirmed/,'accepted retry clears rejection notice');
   await square(b,12).tap();await square(b,28).tap();await Promise.all([turn(a,'White'),turn(b,'White')]);
   assert.match(await square(a,28).getAttribute('aria-label'),/Black pawn/);
   await b.reload({waitUntil:'domcontentloaded'});await b.waitForFunction(()=>document.querySelector('#roomState')?.textContent.includes('CHESS7 · BLACK'));
   assert.equal(await b.locator('#moves .rc-move').count(),2);assert.match(await square(b,36).getAttribute('aria-label'),/White pawn/);
   assert.deepEqual(moves.map(m=>[m.move_number,m.user_id,m.turn]),[[1,host,'b'],[2,guest,'w']]);
   assert.deepEqual(calls.map(c=>c[1]),['create','join','join','join']);assert.deepEqual(errors,[]);
   // The alternate Full Rules invite transport must keep the same warning.
   await a.locator('[data-mode=solo]').tap();await b.locator('[data-mode=solo]').tap();
   await a.locator('#createFullRoom').tap();await a.waitForFunction(()=>document.querySelector('#roomState')?.textContent.includes('WAITING'));
   await b.locator('#roomCode').fill(fullCode);await b.locator('#joinFullRoom').tap();await Promise.all([turn(a,'White'),turn(b,'White')]);
   fullRejectNext=true;await square(a,52).tap();await square(a,36).tap();
   await a.waitForFunction(()=>document.querySelector('#log')?.textContent.includes('Move not confirmed'));
   const fullAfter=fullHostSnapshots,fullDeadline=Date.now()+18000;
   while(fullHostSnapshots<fullAfter+2&&Date.now()<fullDeadline)await new Promise(r=>setTimeout(r,100));
   assert.ok(fullHostSnapshots>=fullAfter+2);
   assert.match(await a.locator('#log').textContent(),/Move not confirmed/);
   assert.equal(fullMoves.length,0);assert.match(await square(a,52).getAttribute('aria-label'),/White pawn/);
   await square(a,52).tap();await square(a,36).tap();await Promise.all([turn(a,'Black'),turn(b,'Black')]);
   assert.equal(fullMoves.length,1);assert.match(await square(b,36).getAttribute('aria-label'),/White pawn/);assert.doesNotMatch(await a.locator('#log').textContent(),/Move not confirmed/);
   assert.deepEqual(errors,[]);
   console.log('CHESS_FULL_RULES_REJECTED_MOVE_PASS two real invite browsers, polling retains rejection notice, one accepted retry');
   console.log('CHESS_REJECTED_MOVE_RECOVERY_PASS persistent feedback through fallback polls, unchanged board, exactly one successful retry');
   console.log('CHESS_ROOM_PASS: two authenticated fixture browsers, waiting, wrong code, turn order, rejected save, both boards, reload and socket-loss fallback.');
 }finally{await Promise.all(contexts.map(c=>c.close()));}
}
