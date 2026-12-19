// Exercise the compiled Upload entry point using only isolated network fixtures.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const {chromium}=createRequire(resolve(process.env.RB_BROWSER_PREFIX??'.','package.json'))('playwright');
const browser=await chromium.launch({headless:true,...(process.env.RB_CHROMIUM?{executablePath:process.env.RB_CHROMIUM}:{})});
const origin=process.env.RB_BROWSER_URL??'http://127.0.0.1:4173';
const fixture='https://rb-browser-fixture.invalid';
const owner='10000000-0000-4000-8000-000000000001',id='10000000-0000-4000-8000-000000000002',
  path=owner+'/music-audio/10000000-0000-4000-8000-000000000003.wav';
const bucket='music-audio';
const user={id:owner,aud:'authenticated',role:'authenticated',app_metadata:{provider:'email'},user_metadata:{}};
const receipt=object=>({id,user_id:owner,route_key:bucket,bucket,file_path:object,title:'Recovery fixture',
  created_at:'2026-01-01T00:00:00Z',visibility:'public',metadata:{},published_record:{table:'music_tracks',id,status:'published'}});
const uploadRoute={route_key:bucket,bucket,section:'music',media_type:'audio',is_public:true,
  max_file_size_mb:40,allowed_mime_types:['audio/wav'],accepted_extensions:['wav']};
const wave=Buffer.alloc(1644);
wave.write('RIFF'); wave.writeUInt32LE(wave.length-8,4); wave.write('WAVEfmt ',8); wave.writeUInt32LE(16,16);
wave.writeUInt16LE(1,20); wave.writeUInt16LE(1,22); wave.writeUInt32LE(8000,24); wave.writeUInt32LE(16000,28);
wave.writeUInt16LE(2,32); wave.writeUInt16LE(16,34); wave.write('data',36); wave.writeUInt32LE(wave.length-44,40);
try {
  for(const scenario of ['lost-receipt','same-path-finish','saved-checkpoint']) {
    const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
    const epoch=Math.floor(Date.now()/1000);
    await ctx.addInitScript(({session,saved})=>{
      localStorage.setItem('rich-bizness-auth',JSON.stringify(session));
      if(saved) localStorage.setItem('rb.creator-upload.recovery.v1:'+encodeURIComponent(saved.owner),JSON.stringify(saved));
    },{session:{user,access_token:'fixture-token',refresh_token:'fixture',expires_at:epoch+3600,expires_in:3600,token_type:'bearer'},
       saved:scenario==='saved-checkpoint'?{owner,route:bucket,bucket,path,url:fixture+'/storage/v1/upload/resumable/fixture',
         created:Date.now(),name:'original.wav',title:'Recovery fixture',description:'',mime:'audio/wav',size:7*1024**2,digest:'0'.repeat(64),phase:'received'}:null});
    await ctx.routeWebSocket(/.*/,socket=>socket.close());
    let transfers=0,publishCalls=0,lookups=0,objectPath=scenario==='saved-checkpoint'?path:null;
    let stored=objectPath?receipt(objectPath):null;
    const errors=[];
    await ctx.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url());
      if (url.origin===origin) return req.method()==='GET'?route.continue():route.abort();
      if (url.origin!==fixture) return route.abort();
      const method=req.method(),name=url.pathname.split('/').at(-1);
      const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};
      const respond=(json,status=200)=>route.fulfill({status,json,headers});
      if(method==='OPTIONS') return route.fulfill({status:204,headers});
      if(url.pathname.startsWith('/storage/v1/object/') && method==='POST') {
        assert.equal(++transfers,1);
        objectPath=decodeURIComponent(url.pathname.split('/').slice(5).join('/'));
        assert(objectPath.startsWith(owner+'/'+bucket+'/'));
        return respond({Key:bucket+'/'+objectPath});
      }
      if(name==='rb_publish_creator_media_v1') {
        publishCalls++; assert.equal(req.postDataJSON().p_file_path,objectPath);
        if(publishCalls===1) {
          if(scenario==='lost-receipt') stored=receipt(objectPath);
          return respond({message:'Interrupted response'},503);
        }
        assert.equal(scenario,'same-path-finish'); stored=receipt(objectPath); return respond(stored);
      }
      if(name==='uploads') {
        assert.equal(method,'GET');
        if (url.searchParams.has('file_path')) {
          assert.equal(url.searchParams.get('user_id'),'eq.'+owner);
          assert.equal(url.searchParams.get('bucket'),'eq.'+bucket);
          assert.equal(url.searchParams.get('route_key'),'eq.'+bucket);
          assert.equal(url.searchParams.get('file_path'),'eq.'+objectPath);
          lookups++;
          if (scenario==='same-path-finish' && lookups===1) return respond({message:'Receipt unavailable'},400);
        }
        return respond(stored?[stored]:[]);
      }
      if(name==='user') return respond(user);
      if(name==='rb_upload_snapshot') return respond({profile:{},routes:[uploadRoute],recent_uploads:[]});
      if(name==='rb_creator_media_capability_v1') return respond(true);
      if(name==='music_tracks' && stored) return respond([{id,user_id:owner,title:'Recovery fixture',is_published:true,visibility:'public'}]);
      return respond(name?.includes('capability')?false:[]);
    });
    const page=await ctx.newPage();
    page.setDefaultTimeout(10000);
    page.on('pageerror',err=>errors.push(err.message));
    page.on('dialog',dialog=>dialog.accept());
    await page.goto(origin+'/upload.html');
    await page.waitForFunction(()=>document.querySelector('#uploadButton span')?.textContent==='PUBLISH MUSIC AUDIO');
    if(scenario==='saved-checkpoint') await page.locator('#checkSavedUpload').tap();
    else {
      await page.locator('#fileInput').setInputFiles({name:'fixture.wav',mimeType:'audio/wav',buffer:wave});
      await page.locator('#uploadButton').tap();
      await page.locator('#uploadOutcome').waitFor();
      assert(await page.locator('#uploadButton').isDisabled());
      assert(await page.locator('#routeKey').isDisabled());
      await page.locator('#checkUpload').tap();
      if(scenario==='same-path-finish') {
        await page.getByText(/Couldn.t confirm the result/).waitFor();
        assert(await page.locator('#finishUpload').isHidden());
        assert.equal(publishCalls,1);
        await page.locator('#checkUpload').tap();
        await page.locator('#finishUpload').tap();
        assert.equal(lookups,3);
      }
    }
    await page.locator('#myReleases').waitFor();
    assert.equal(new URL(page.url()).searchParams.get('view'),'releases');
    assert.deepEqual([transfers,publishCalls],scenario==='saved-checkpoint'?[0,0]:scenario==='lost-receipt'?[1,1]:[1,2]);
    await page.locator('#showUpload').tap();
    assert(await page.locator('#uploadOutcome').isHidden());
    assert.equal(await page.locator('#fileInput').isDisabled(),false);
    assert.equal(await page.locator('#fileInput').evaluate(el=>el.files.length),0);
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),'rb.creator-upload.recovery.v1:'+encodeURIComponent(owner)),null);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    assert.deepEqual(errors,[]);
    await ctx.close();
    console.log('UPLOAD_RECEIPT_MOBILE_PASS',scenario);
  }
} finally {await browser.close();}
