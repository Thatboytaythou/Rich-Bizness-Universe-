import assert from 'node:assert/strict';

// Only the compiled local fixture uses this transport. PostgreSQL tests exercise the actual policies.
export async function testAcademy(browser, origin) {
  assert.equal(origin, 'http://127.0.0.1:4173');
  const context = await browser.newContext({viewport:{width:390,height:844}, isMobile:true, reducedMotion:'reduce', serviceWorkers:'block'});
  const user = {id:'11111111-1111-4111-8111-111111111111',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}};
  const exp = Math.floor(Date.now()/1000)+3600;
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const token = [encode({alg:'HS256',typ:'JWT'}),encode({sub:user.id,exp}),encode('local-fixture')].join('.');
  const lesson = {id:'first-offer',category:'Business and money skills',title:'Price your first offer',lesson:'Fixture lesson',worked_example:'Fixture example',project:'Pricing plan',prompts:['Customer','Calculation','Next test']};
  const cashLesson = {...lesson,id:'cash-calendar',title:'Map a week of cash'};
  let gender = 'undisclosed', project, holdSave, mismatchedReceipt=false, review, certificate, instructorAssigned=false, approved=false, learnerConsent=false, instructorConsent=false, classroomReady=false, tokenRequests=0;
  const reviewKey='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', otherReview='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', certificateKey='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  try {
    await context.routeWebSocket('**/*', socket => socket.close());
    await context.addInitScript(({user,token,exp}) => {
      localStorage.setItem('rich-bizness-auth',JSON.stringify({user,access_token:token,refresh_token:'offline-fixture',expires_at:exp,expires_in:3600,token_type:'bearer'}));
    }, {user,token,exp});
    await context.route('**/*', async route => {
      const request = route.request(), url = new URL(request.url());
      if (url.origin === origin && request.method() === 'GET') return route.continue();
      if(url.origin===origin&&url.pathname==='/api/live/classroom-revocation-delivery'){
        assert.equal(request.headers().authorization,'Bearer '+token);assert.ok([reviewKey,otherReview].includes(request.postDataJSON().requestId));assert.equal(learnerConsent&&instructorConsent,false);
        return route.fulfill({status:200,json:{ok:true}});
      }
      if(url.origin===origin&&url.pathname==='/api/live/token'){
        tokenRequests++;assert.equal(request.postDataJSON().kind,'dm_call');assert.equal(request.postDataJSON().callId,'dddddddd-dddd-4ddd-8ddd-dddddddddddd');
        return route.fulfill({status:403,json:{ok:false,error:'fixture_token_denied'}});
      }
      if (url.origin !== 'https://rb-browser-fixture.invalid') return route.abort();
      const reply = (json,status=200) => route.fulfill({json,status,headers:{'access-control-allow-origin':origin,'access-control-allow-methods':'GET,POST,PATCH,OPTIONS','access-control-allow-headers':'*'}});
      if (request.method() === 'OPTIONS') return reply({});
      if (request.headers().authorization !== 'Bearer '+token) return reply({},401);
      const table = url.pathname.split('/').pop();
      if (url.pathname === '/auth/v1/user') return reply(user);
      if (table === 'profiles') return reply({username:'learner',display_name:'Learner'});
      if (table === 'rb_learning_preferences') {
        if (request.method() === 'POST') { assert.equal(request.postDataJSON().user_id,user.id); gender = request.postDataJSON().gender; }
        return reply([{gender}]);
      }
      if (table === 'rb_learning_classes') return reply(gender === 'female' ? [lesson,cashLesson] : []);
      if(table==='rb_learning_certificates') return reply(certificate&&url.searchParams.get('class_id')==='eq.first-offer'?[certificate]:[]);
      if(table==='rb_learning_review_assignments') return reply(instructorAssigned?[{request_id:otherReview}]:[]);
      if(table==='rb_learning_review_requests'){
        if(request.method()==='POST'){
          const body=request.postDataJSON();
          assert.equal(gender,'female');assert.equal(body.user_id,user.id);assert.equal(body.revision,project.revision);assert.equal(body.work,project.work);assert.equal(review,undefined);
          review={id:reviewKey,...body};return reply([review]);
        }
        if(url.searchParams.has('id'))return reply(instructorAssigned?[{id:otherReview,user_id:'22222222-2222-4222-8222-222222222222',class_id:'cash-calendar',goal:'Fixture goal',work:'Fixture submitted calculation',next_step:'Fixture next step'}]:[]);
        return reply(review&&url.searchParams.get('revision')==='eq.'+review.revision?[review]:[]);
      }
      if(table==='rb_learning_mentor_consent'){
        const body=request.postDataJSON(),isInstructor=body.p_request===otherReview;
        assert.ok(body.p_request===reviewKey||isInstructor);
        if(isInstructor&&!instructorAssigned)return reply({available:false});
        if(typeof body.p_accept==='boolean'){
          if(isInstructor){if(learnerConsent)instructorConsent=body.p_accept;}
          else{learnerConsent=body.p_accept;if(!learnerConsent)instructorConsent=false;}
        }
        return reply({available:true,learner_accepted:learnerConsent,instructor_accepted:instructorConsent,peer:learnerConsent&&instructorConsent?'22222222-2222-4222-8222-222222222222':null});
      }
      if(table==='rb_learning_classroom_access')return reply(classroomReady&&learnerConsent&&instructorConsent?{call_id:'dddddddd-dddd-4ddd-8ddd-dddddddddddd',thread_id:'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'}:null);
      if(table==='rb_learning_approve_review'){
        assert.equal(instructorAssigned,true);assert.equal(request.postDataJSON().p_request,otherReview);approved=true;return reply(certificateKey);
      }
      if (table === 'rb_learning_projects') {
        if (gender !== 'female') return reply({},403);
        if (request.method() === 'GET') return reply(project ? [project] : []);
        if (request.method() === 'POST') {
          assert.equal(request.postDataJSON().user_id,user.id);
          assert.equal(project,undefined);
        } else if (request.method() === 'PATCH') {
          assert.equal(url.searchParams.get('user_id'),'eq.'+user.id);
          if (url.searchParams.get('revision') !== 'eq.'+project.revision) return reply([]);
        } else return reply({},405);
        if (holdSave) await holdSave.promise;
        if (mismatchedReceipt) { mismatchedReceipt=false; return reply([{...project,...request.postDataJSON(),revision:'33333333-3333-4333-8333-333333333333'}]); }
        project = {...project,...request.postDataJSON()}; return reply([project]);
      }
      return reply([]);
    });
    const page = await context.newPage();
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    const room = origin+'/rb-secret-door.html?room=womens-academy';
    await page.goto(room);
    await page.getByRole('link',{name:'Edit private learning preferences'}).click();
    const prefs = page.locator('#learningPreferences');
    await prefs.getByRole('combobox').selectOption('female');
    await prefs.getByRole('button',{name:'Save private preference'}).click();
    await prefs.getByRole('link',{name:'Enter Women’s Academy'}).click();
    const cash=page.locator('.academy details').filter({hasText:'Map a week of cash'});
    await cash.locator('summary').click();
    await cash.getByText('Tuesday balance: $20.00. Friday closing balance: $70.00. No cash shortfall in this example.',{exact:true}).waitFor();
    await cash.getByLabel('Tuesday supply bill').fill('80');
    await cash.getByText('Tuesday balance: -$20.00. Friday closing balance: $30.00. Cash shortfall before Friday: $20.00.',{exact:true}).waitFor();
    await cash.getByLabel('Friday customer receipt').fill('');
    await cash.getByText('Enter three valid non-negative amounts.',{exact:true}).waitFor();
    await cash.locator('summary').click();
    const card = page.locator('.academy details').first();
    await card.locator('summary').click();
    await card.getByText('Contribution per sale: $12.00. Break-even sales: 4.',{exact:true}).waitFor();
    await card.getByLabel('Selling price').fill('6');
    await card.getByText('Contribution per sale: $0.00. No positive contribution; revise the offer before estimating break-even.',{exact:true}).waitFor();
    await card.getByLabel('Selling price').fill('19');
    await card.getByText('Contribution per sale: $13.00. Break-even sales: 4.',{exact:true}).waitFor();
    await card.getByLabel('Fixed costs').fill('');
    await card.getByText('Enter three valid non-negative amounts.',{exact:true}).waitFor();
    await card.getByLabel('Fixed costs').fill('48');
    assert.equal(await card.getByRole('link',{name:'Explore the Store'}).count(),0);
    await card.getByRole('button',{name:'Finish project'}).click();
    await card.getByText('Answer all three project prompts to finish.').waitFor();
    await card.getByLabel('Customer').fill('Local print buyers');
    let releaseSave;
    holdSave = {promise:new Promise(resolve=>{releaseSave=resolve;})};
    try {
      await card.getByRole('button',{name:'Save draft'}).click();
      assert.equal(await card.getByLabel('Customer').isDisabled(),true,'Pending save must freeze editable fields');
      assert.equal(await card.getByRole('button',{name:'Finish project'}).isDisabled(),true,'Pending save must block a duplicate submit');
    } finally { releaseSave(); holdSave=undefined; }
    await card.getByText('Draft saved to your Rich ID.').waitFor();
    assert.equal(await card.getByLabel('Customer').isEnabled(),true);
    await page.reload();
    await card.locator('summary').click();
    assert.equal(await card.getByLabel('Customer').inputValue(),'Local print buyers');
    project={...project,revision:'22222222-2222-4222-8222-222222222222',goal:'Saved in another tab'};
    await card.getByLabel('Customer').fill('Unsaved local answer');
    await card.getByRole('button',{name:'Save draft'}).click();
    await card.getByText('Save could not be confirmed. Copy your answers, then reload the latest version.').waitFor();
    assert.equal(project.goal,'Saved in another tab');
    assert.equal(await card.getByLabel('Customer').inputValue(),'Unsaved local answer');
    await page.reload(); await card.locator('summary').click();
    assert.equal(await card.getByLabel('Customer').inputValue(),'Saved in another tab');
    mismatchedReceipt=true;
    await card.getByLabel('Customer').fill('Unconfirmed receipt');
    await card.getByRole('button',{name:'Save draft'}).click();
    await card.getByText('Save could not be confirmed. Copy your answers, then reload the latest version.').waitFor();
    assert.equal(project.goal,'Saved in another tab');
    await card.getByLabel('Customer').fill('Local print buyers');
    await card.getByLabel('Calculation').fill('18 - 6 = 12');
    await card.getByLabel('Next test').fill('Ask three buyers');
    await card.getByRole('button',{name:'Finish project'}).click();
    await card.getByText('Project completed and saved to your Rich ID.').waitFor();
    assert.equal(project.finished,true);
    for (const [name,href] of [['Explore business organizations','/rb-secret-door.html?room=businesses'],['Explore the Store','/store.html'],['Explore Creator tools','/creator.html'],['Explore On The Go Dash','/on-the-go-dash.html']]) {
      assert.equal(await card.getByRole('link',{name}).getAttribute('href'),href);
    }
    await page.reload(); await card.locator('summary').click();
    await card.getByRole('link',{name:'Explore the Store'}).waitFor();
    assert.equal(review,undefined,'Workbook must not be submitted automatically');
    await card.getByRole('button',{name:'Submit saved project for instructor review'}).click();
    await card.getByText('Saved version submitted for instructor review.').waitFor();
    assert.equal(review.revision,project.revision);
    await card.getByRole('button',{name:'Request mentorship'}).click();
    await card.getByText('Waiting for instructor consent.').waitFor();
    assert.equal(await card.getByRole('link',{name:'Open Rich Messages'}).count(),0);
    await page.reload();await card.locator('summary').click();
    await card.getByText('Saved version submitted for instructor review.').waitFor();
    certificate={id:certificateKey,request_id:reviewKey,class_id:'first-offer',issued_at:'2026-12-02T00:00:00Z'};
    await card.getByRole('button',{name:'Refresh review status'}).click();
    await card.getByText('Verified Rich Bizness certificate: '+certificateKey).waitFor();
    await card.getByText('Waiting for instructor consent.').waitFor();
    await card.getByRole('button',{name:'Withdraw mentorship consent'}).click();
    await card.getByText('No mentorship requested.').waitFor();
    await card.getByRole('button',{name:'Request mentorship'}).click();
    await card.getByText('Waiting for instructor consent.').waitFor();
    await page.goto(room+'&mode=review');
    await page.getByText('No active instructor assignments.').waitFor();
    instructorAssigned=true;
    await page.getByRole('button',{name:'Refresh assigned reviews'}).click();
    await page.getByText('Fixture submitted calculation').waitFor();
    await page.getByRole('button',{name:'Accept mentorship request'}).click();
    await page.getByText('Both participants agreed. Existing messaging and call protections still apply.').waitFor();
    await page.getByRole('button',{name:'Join private classroom'}).click();
    await page.getByText('No verified private classroom is available.').waitFor();
    assert.equal(tokenRequests,0);
    classroomReady=true;
    await page.getByRole('button',{name:'Join private classroom'}).click();
    await page.getByText('Private classroom connection could not be verified.').waitFor();
    assert.equal(tokenRequests,1);
    assert.equal(await page.getByRole('link',{name:'Open Rich Messages'}).getAttribute('href'),'/messages.html?to=22222222-2222-4222-8222-222222222222');
    await page.getByRole('button',{name:'Withdraw mentorship consent'}).click();
    await page.getByText('Waiting for instructor consent.').waitFor();
    assert.equal(await page.getByRole('button',{name:'Join private classroom'}).isDisabled(),true);
    assert.equal(await page.getByRole('link',{name:'Open Rich Messages'}).count(),0);
    await page.getByRole('button',{name:'Approve reviewed project'}).click();
    await page.getByText('Certificate issuance confirmed.').waitFor();
    assert.equal(approved,true);
    instructorAssigned=false;
    await page.getByRole('button',{name:'Refresh assigned reviews'}).click();
    await page.getByText('No active instructor assignments.').waitFor();
    assert.equal(await page.getByText('Fixture submitted calculation').count(),0);
    await page.goto(origin+'/rb-secret-door.html');
    await page.getByRole('link',{name:'Enter classes'}).waitFor();
    const preferencesPage = await context.newPage();
    await preferencesPage.goto(origin+'/edit-profile.html#learningPreferences');
    const privatePreferences = preferencesPage.locator('#learningPreferences');
    for (const value of ['undisclosed','female','undisclosed']) {
      await privatePreferences.getByRole('combobox').selectOption(value);
      await privatePreferences.getByRole('button',{name:'Save private preference'}).click();
      await page.getByRole('link',{name:'Enter classes'}).waitFor({state:value === 'female' ? 'visible' : 'detached'});
      assert.equal(await page.getByRole('link',{name:'Explore world'}).count(),4);
    }
    await preferencesPage.close();
    await page.goto(room); await page.getByRole('link',{name:'Edit private learning preferences'}).waitFor();
    assert.equal(await page.locator('.academy textarea').count(),0);
    assert.deepEqual(errors,[]);
    console.log('Women’s Academy compiled member journey PASS: self-declaration, gated entry, draft restoration, completion and withdrawal.');
  } finally { await context.close(); }
}
