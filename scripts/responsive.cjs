// Capture browser process diagnostics without altering browser behavior or test outcomes.
if(process.env.TOEIC_ENGINE==='webkit')process.env.DEBUG=[process.env.DEBUG,'pw:browser'].filter(Boolean).join(',');
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const dist=path.resolve(__dirname,'../dist'),out=process.env.TOEIC_SCREENSHOTS;
const types={html:'text/html; charset=utf-8',js:'application/javascript; charset=utf-8',css:'text/css; charset=utf-8',png:'image/png'};
// Preload a closed set of assets; request input never reaches the filesystem.
const assets=new Map(fs.readdirSync(dist).filter(name=>!name.startsWith('.')).map(name=>[name,{content:fs.readFileSync(path.join(dist,name)),type:types[name.split('.').pop()]||'text/plain'}]));
const server=http.createServer((req,res)=>{
 const name=req.url.split('?')[0].split('/').pop()||'index.html',asset=assets.get(name);
 if(!asset){res.writeHead(404);return res.end()}
 res.setHeader('Content-Type',asset.type);res.end(asset.content);
});
global.window={};require('../dist/data.js');const {LESSONS,VOCAB}=window;
const routes=[['dashboard','Học TOEIC mỗi ngày'],['grammar','Ngữ pháp'],['word','Từ loại'],['lesson/present','Hiện tại đơn & hiện tại tiếp diễn'],['lesson/positions','Các vị trí từ loại'],['vocab','Từ vựng'],['analytics','Thống kê học tập'],['settings','Cài đặt'],['exercises','Bài tập'],['mistake-book','Sổ tay lỗi sai']];
const engines=[['chromium',chromium,[[320,568],[390,844],[430,932],[640,960],[744,1133],[820,1180],[1024,1366],[1180,820],[1366,1024],[1440,900]]],['webkit',webkit,[[390,844],[820,1180],[1180,820]]]];
const legacy={goal:800,daily:10,completed:['past'],attempts:[{date:'2026-12-20',total:3,correct:2}],mistakes:{q1:{answer:0,times:1}},bookmarks:['q1'],known:['invoice'],days:{},theme:'light',lastLesson:'present'};
   async function checkLayout(page,engine,width,height,mobile,route,focus=false){
    const info=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,nav:getComputedStyle(document.querySelector('#bottom-nav')).display,links:[...document.querySelectorAll('#bottom-nav a')].map(x=>({h:x.getBoundingClientRect().height,w:x.getBoundingClientRect().width})),buttons:[...document.querySelectorAll('.btn,.filter,.icon-btn,.plain,summary')].filter(x=>x.getBoundingClientRect().width&&x.getBoundingClientRect().height).filter(x=>x.getBoundingClientRect().height<43.8||x.getBoundingClientRect().width<43.8).map(x=>[x.textContent,x.getBoundingClientRect().width,x.getBoundingClientRect().height]),bad:[...document.querySelectorAll('#view [data-action],#view a,#nav a,#personal-nav a,#bottom-nav a')].map(x=>x.getAttribute('href')||x.dataset.action).filter(x=>x&&/^(#|go:)(practice|mistakes|saved|quiz|result)$|^start:/.test(x))}));
    assert(info.scroll<=width+1,JSON.stringify({engine,width,height,route,info}));
    assert.equal(info.nav,mobile&&!focus?'flex':'none');assert.equal(info.bad.length,0);
    const icons=await page.locator(mobile?'#bottom-nav a .isax':'#nav a .isax, #personal-nav a .isax').count();
    assert.equal(icons,mobile?6:8);
    assert.equal(await page.locator('.isax:not([aria-hidden="true"])').count(),0);
    assert.equal(await page.locator('.isax:not(:has(path))').count(),0);
    assert.equal(await page.locator('.isax').evaluateAll(icons=>icons.filter(icon=>{const b=icon.getBoundingClientRect();return b.width>0&&(b.width<12||b.height<12)}).length),0);
    assert.equal(info.buttons.length,0,JSON.stringify({engine,width,route,buttons:info.buttons}));
    if(mobile&&!focus)assert(info.links.every(x=>x.w>=44&&x.h>=44));
   }
async function reloadObserved(page,label){console.log('CHECK reload begin',label,'url='+page.url());try{await page.reload();console.log('CHECK reload ok',label)}catch(e){console.error('CHECK reload failed',label,'url='+page.url(),e.message);throw e}}
async function checkRoutes(page,go,layout,engine,width){
    for(const [r,h] of routes){await go(r,h);await layout(r);if(out&&[390,820].includes(width)&&['dashboard','vocab','word','lesson/present'].includes(r))await page.screenshot({path:path.join(out,engine+'-'+width+'-'+r.replace('/','-')+'.png')})}
    if(width===320||width===820){for(const l of LESSONS){await go('lesson/'+l.id,l.title);await layout('lesson/'+l.id)}}
}
async function checkLessons(page,go,state){
    await go('grammar','Ngữ pháp');
    await page.locator('#catalog-search').fill('bi dong');
    assert(await page.locator('.lesson-card').filter({hasText:'Câu bị động'}).count()===1);
    await page.locator('#catalog-search').fill('');
    await page.locator('[data-action="filterLevel:Nâng cao"]').click();await page.locator('[data-action="filterProgress:todo"]').click();
    assert((await page.locator('.lesson-card').count())>0);
    await page.locator('.lesson-card').first().click();await page.waitForURL('**/#lesson/**');
    await page.locator('.study-section summary').first().click();assert.equal(await page.locator('.study-section').first().getAttribute('open'),null);
    // Legacy manual completion removed: opening/reading must not grant mastery.
    assert.equal(await page.locator('[data-action^="toggleLesson:"]').count(),0);
    assert.deepEqual((await state()).completed,legacy.completed);
    const saved=await state();assert.deepEqual(saved.attempts,legacy.attempts);assert.deepEqual(saved.mistakes,legacy.mistakes);assert.deepEqual(saved.bookmarks,legacy.bookmarks);
    await page.locator('[data-action="go:grammar"]').click();await page.waitForURL('**/#grammar');
    assert.equal(await page.locator('[data-action="filterLevel:Nâng cao"]').getAttribute('aria-pressed'),'true');assert.equal(await page.locator('[data-action="filterProgress:todo"]').getAttribute('aria-pressed'),'true');
    await go('lesson/future','Thì tương lai');const old=(await state()).completed;
    assert.equal(await page.locator('.grammar-guide-section').count(),5);assert.equal(await page.locator('.grammar-guide-section[open]').count(),0);await page.locator('.grammar-guide-section summary').first().click();assert.equal(await page.locator('.grammar-guide-section[open]').count(),1);assert(await page.getByText('I think sales will increase next quarter.').isVisible());assert.deepEqual((await state()).completed,old);
    await page.getByRole('button',{name:'Bài tiếp theo',exact:true}).click();await page.waitForURL('**/#lesson/question');assert.deepEqual((await state()).completed,old);
    await go('lesson/passive','Câu bị động');assert.equal(await page.locator('.grammar-guide-section').count(),5);await page.locator('.grammar-guide-section summary').first().click();assert(await page.getByText('The report was prepared by the team.').isVisible());assert.deepEqual((await state()).completed,old);
    for(const [id,heading] of [['whenwhile','When & While'],['relative','Mệnh đề quan hệ & rút gọn'],['present','Hiện tại đơn & hiện tại tiếp diễn'],['past','Quá khứ đơn & hiện tại hoàn thành'],['condition','Câu điều kiện'],['causative','Thể nhờ vả'],['perception','Make, Let & động từ tri giác'],['reporting','Bị động tường thuật'],['question','Đặt câu hỏi & trả lời theo thì'],['agreement','Hòa hợp chủ ngữ & động từ'],['mixed','Câu điều kiện hỗn hợp'],['inversion','Đảo ngữ câu điều kiện'],['ifalternatives','Cụm từ thay thế IF'],['conditioncompare','So sánh các loại câu điều kiện'],['determiners','Lượng từ, động từ nối & Used to'],['sequence','Phối hợp thì']]){await go('lesson/'+id,heading);assert.equal(await page.locator('.grammar-guide-section').count(),5);await page.locator('.grammar-guide-section summary').first().click();assert.equal(await page.locator('.grammar-guide-section[open]').count(),1);assert.deepEqual((await state()).completed,old)}
    await go('word','Từ loại');await page.locator('.map-card summary').first().click();assert.equal(await page.locator('.map-card').first().getAttribute('open'),'');
}
async function checkVocabulary(page,go,state,engine,mobile,context,height){
    await go('vocab','Từ vựng');
    const firstWord=await page.locator('.flash-word').textContent();
    if(mobile){await page.locator('.flashcard').tap()}else await page.locator('.flashcard').click();
    await page.waitForSelector('.flash-meaning');
    await page.locator('[data-action="flashNext"]').click();await page.waitForFunction(w=>document.querySelector('.flash-word')?.textContent!==w,firstWord);
    const nextWord=await page.locator('.flash-word').textContent();await reloadObserved(page,'vocabulary card');assert.equal(await page.locator('.flash-word').textContent(),nextWord);
    await page.locator('[data-action="flashPrev"]').click();await page.waitForFunction(w=>document.querySelector('.flash-word')?.textContent===w,firstWord);
    if(engine==='chromium'&&mobile){
     await page.locator('.flashcard').scrollIntoViewIfNeeded();const b=await page.locator('.flashcard').boundingBox(),cdp=await context.newCDPSession(page),y=Math.max(120,Math.min(height-100,b.y+b.height/2));
     await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:b.x+b.width*.8,y}]});for(let i=1;i<=5;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:b.x+b.width*(.8-.6*i/5),y}]});}await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();await page.waitForFunction(w=>document.querySelector('.flash-word')?.textContent!==w,firstWord);
    }else{await page.locator('.flashcard').focus();await page.keyboard.press('ArrowRight');await page.waitForFunction(w=>document.querySelector('.flash-word')?.textContent!==w,firstWord)}
    const knownBtn=page.locator('[data-action^="flashKnown:"]');let rev=(await state()).revision;await knownBtn.click();await page.waitForFunction(r=>JSON.parse(localStorage.getItem('toeic-lab-v1')).revision>r,rev);const credited=(await state()).days;rev=(await state()).revision;await knownBtn.click();await page.waitForFunction(r=>JSON.parse(localStorage.getItem('toeic-lab-v1')).revision>r,rev);rev=(await state()).revision;await knownBtn.click();await page.waitForFunction(r=>JSON.parse(localStorage.getItem('toeic-lab-v1')).revision>r,rev);assert.deepEqual((await state()).days,credited);
    if(await page.locator('.vocab-filter-panel').getAttribute('open')===null)await page.locator('.vocab-filter-panel summary').click();
    await page.locator('#vocab-type').selectOption('adj.');await page.waitForFunction(()=>document.querySelector('.flash-top .word-tag')?.textContent==='adj.');
    await page.locator('#vocab-type').selectOption('all');await page.waitForFunction(()=>JSON.parse(localStorage.getItem('toeic-lab-v1')).vocabResume.type==='all');await page.locator('#vocab-group').selectOption('ets');await page.waitForFunction(()=>document.querySelector('.flash-top')?.textContent.includes('/ 488'));
    assert((await page.locator('.flash-top').innerText()).includes('/ 488'));
    await page.locator('#vocab-search').fill('accommodate');assert.equal(await page.locator('.flash-word').textContent(),'accommodate');assert(await page.locator('.flash-ipa').isVisible());
    await page.locator('#vocab-search').fill('zzzzzz-no-match');await page.waitForSelector('text=Không tìm thấy thẻ');
    await page.locator('#flash-stage [data-action="flashReset"]').click();await page.waitForFunction(()=>JSON.parse(localStorage.getItem('toeic-lab-v1')).vocabResume.group==='all');assert.equal(await page.locator('#vocab-group').inputValue(),'all');
    await page.locator('#vocab-group').selectOption('p1');await page.waitForFunction(()=>JSON.parse(localStorage.getItem('toeic-lab-v1')).vocabResume.group==='p1');await page.locator('[data-action="reviewAll"]').click();await page.waitForFunction(()=>JSON.parse(localStorage.getItem('toeic-lab-v1')).vocabResume.group==='all');assert.equal(await page.locator('#vocab-group').inputValue(),'all');
}
async function checkSession(page,state,layout,engine,width){
    await page.locator('[data-action="sessionStart"]').click();await page.waitForURL('**/#session');await page.waitForSelector('.focus-card .flashcard');
    await layout('session',true);assert.equal(await page.locator('.topbar').isVisible(),false);
    const current=await page.locator('.flash-word').textContent();await reloadObserved(page,'learning session');assert.equal(await page.locator('.flash-word').textContent(),current);
    await page.locator('.flashcard').click();await layout('session-revealed',true);
    assert.equal(await page.locator('.grade-grid button').count(),2);assert.equal(await page.locator('[data-action="grade:easy"]').count(),0);assert.equal(await page.locator('[data-action="grade:again"]').count(),1);assert.equal(await page.locator('[data-action="grade:good"]').count(),1);
    if(out&&[390,820].includes(width))await page.screenshot({path:path.join(out,engine+'-'+width+'-session.png')});
    const plan=(await state()).session,remaining=plan.items.length-plan.done.length;await page.locator('[data-action="grade:again"]').click();await page.locator('.flashcard[aria-expanded="false"]').waitFor();assert.equal((await state()).session.done.length,plan.done.length);
    for(let i=0;i<remaining;i++){await page.locator('.flashcard').click();await page.locator('[data-action="grade:good"]').click();await page.waitForFunction(()=>!document.querySelector('[data-action="grade:good"]'))}
    await page.waitForSelector('text=Hoàn thành phiên học!');assert.equal((await state()).session.done.length,plan.items.length);
}
async function checkRecall(page,go,state,layout,stopAfter){
  await go('recall','Vocabulary Recall');await page.locator('[data-action="recallStart"]').click();
  await page.waitForSelector('#recall-answer');await layout('recall',true);if(stopAfter==='start')return;
  const initial=await state(),id=initial.recall.items[0];
  await page.locator('#recall-answer').fill('  '+id.toUpperCase()+'  ');if(stopAfter==='filled')return;await page.locator('#recall-form button[type="submit"]').click();
  await page.waitForSelector('.recall-feedback.correct');assert((await state()).recall.results[0].result==='correct');if(stopAfter==='graded')return;
  await reloadObserved(page,'recall graded');await page.waitForSelector('.recall-feedback.correct');if(stopAfter==='graded-reload')return;await page.locator('#recall-form button[type="submit"]').click();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('toeic-lab-v1')).recall.index===1);
  await page.locator('#recall-answer').fill('zzzz-wrong');await page.locator('#recall-form button[type="submit"]').click();
  await page.waitForSelector('.recall-feedback.wrong');await layout('recall-wrong',true);
  assert.equal((await state()).recall.results[1].result,'wrong');
  await page.locator('#recall-form button[type="submit"]').click();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('toeic-lab-v1')).recall.index===2);
  await page.locator('[data-action="recallHint"]').click();await page.waitForSelector('.recall-hint');
  const hinted=(await state()).recall.items[2];await page.locator('#recall-answer').fill(hinted);await page.locator('#recall-form button[type="submit"]').click();
  await page.waitForSelector('.recall-feedback.correct');assert.equal((await state()).recall.results[2].result,'hinted');
  await page.locator('#recall-form button[type="submit"]').click();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('toeic-lab-v1')).recall.index===3);
  while((await state()).recall.index<(await state()).recall.items.length){let r=(await state()).recall;await page.locator('#recall-answer').fill(r.items[r.index]);await page.locator('#recall-form button[type="submit"]').click();await page.waitForSelector('.recall-feedback.correct');await page.locator('#recall-form button[type="submit"]').click();await page.waitForFunction(i=>JSON.parse(localStorage.getItem('toeic-lab-v1')).recall.index===i,r.index+1)}
  await page.waitForSelector('text=Hoàn thành ôn tập!');assert.equal((await state()).days[initial.session.date].words,initial.days[initial.session.date].words);if(stopAfter==='complete')return;
  await page.locator('[data-action="recallRetry"]').click();await page.waitForSelector('#recall-answer');assert.equal((await state()).recall.items.length,1);
}
async function checkSettings(page,go,state,layout){
    await go('settings','Cài đặt');
    await page.locator('#learn-daily').fill('2');await page.locator('header [data-action="theme"]').click();await page.waitForFunction(()=>document.body.classList.contains('dark'));assert.equal(await page.locator('#learn-daily').inputValue(),'2');assert(await page.locator('body').evaluate(x=>x.classList.contains('dark')));
    await page.locator('#vocab-daily').fill('6');await page.locator('[data-action="saveSettings"]').click();await page.waitForFunction(()=>JSON.parse(localStorage.getItem('toeic-lab-v1')).learnDaily===2);assert.equal((await state()).learnDaily,2);assert.equal((await state()).vocabDaily,6);
    // Diagnostic: a second page shares exactly the same browser context/storage,
    // but has no navigation history. The original long-flow test remains intact.
    if(page.context().browser()?.browserType().name()==='webkit'){
      let second;try{second=await page.context().newPage();await second.goto(page.url());await second.waitForSelector('#learn-daily');assert(await second.locator('body').evaluate(x=>x.classList.contains('dark')));console.log('DIAG same-context-new-page reload begin');await second.reload();await second.waitForSelector('#learn-daily');assert(await second.locator('body').evaluate(x=>x.classList.contains('dark')));console.log('DIAG same-context-new-page PASS')}catch(e){console.error('DIAG same-context-new-page FAIL',e.message)}finally{await second?.close().catch(()=>{})}
      // Compare a fresh page with a comparable number of full document loads.
      // This is an additional diagnostic, not a retry or substitute for the gate.
      let historyPage;try{historyPage=await page.context().newPage();for(let i=0;i<20;i++){const u=new URL(page.url());u.searchParams.set('history-diagnostic',String(i));await historyPage.goto(u.href);await historyPage.waitForSelector('#learn-daily')}console.log('DIAG repeated-navigation history-length',await historyPage.evaluate(()=>history.length));await historyPage.reload();await historyPage.waitForSelector('#learn-daily');assert(await historyPage.locator('body').evaluate(x=>x.classList.contains('dark')));console.log('DIAG repeated-navigation PASS')}catch(e){console.error('DIAG repeated-navigation FAIL',e.message)}finally{await historyPage?.close().catch(()=>{})}
    }
    await reloadObserved(page,'settings dark mode');assert(await page.locator('body').evaluate(x=>x.classList.contains('dark')));assert(await page.locator('header [data-action="theme"] [data-isax="sun"]').count()===1);await layout('settings-dark');
    const before=await state();const file=(obj,name)=>({name,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(obj))});
    await page.locator('#import-file').setInputFiles(file({...legacy,goal:9999},'invalid.json'));await page.waitForSelector('#toast.visible');assert.deepEqual(await state(),before);assert.equal(await page.locator('[data-action="importMerge"]').count(),0);
    await page.locator('#import-file').setInputFiles(file({...legacy,known:['invoice','invoice','repair/fix','unknown']},'valid.json'));await page.waitForSelector('[data-action="importMerge"]');await page.locator('[data-action="importMerge"]').click();await page.waitForFunction(()=>JSON.parse(localStorage.getItem('toeic-lab-v1')).known.includes('repair'));assert((await state()).known.includes('repair'));assert(!(await state()).known.includes('unknown'));assert(await page.evaluate(()=>!!localStorage.getItem('toeic-lab-v1-backup')));
    // Test failed storage write in an isolated browser context, never production.
    await go('lesson/present','Hiện tại đơn & hiện tại tiếp diễn');const oldState=await state();
    await page.evaluate(()=>{window.origSet=Storage.prototype.setItem;Storage.prototype.setItem=function(){throw new Error('synthetic quota')}});
    await page.locator('[data-action="exStart:test:present"]').click();assert.deepEqual(await state(),oldState);await page.waitForFunction(()=>document.querySelector('#toast').textContent.includes('Không thể lưu'));
    await page.evaluate(()=>Storage.prototype.setItem=window.origSet);
}
async function checkNavigation(page,go,base,mobile){
    for(const hidden of ['practice','quiz','result','mistakes','saved','bad-route']){await page.goto(base+'#'+hidden);await page.waitForURL('**/#dashboard')}
    // Keyboard navigation: input -> results, and focus retained after changing flashcard.
    if(!mobile){await go('vocab','Từ vựng');await page.locator('#global-search').fill('invoice');await page.keyboard.press('ArrowDown');assert(await page.evaluate(()=>document.activeElement.classList.contains('search-option')));await page.keyboard.press('Escape');const n=page.locator('[data-action="flashNext"]');await n.focus();await page.keyboard.press('Enter');assert.equal(await page.evaluate(()=>document.activeElement.dataset.action),'flashNext')}
}
async function checkViewport(browser,engine,width,height,base,diagnostic={}){
   const mobile=width<1024,touch=width!==1440,context=await browser.newContext({viewport:{width,height},isMobile:touch,hasTouch:touch,deviceScaleFactor:1});
   const page=await context.newPage(),errors=[],failed=[];page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)failed.push(r.url()+': '+r.status())});
   if(diagnostic.noRecallPatch)await page.addInitScript(()=>document.addEventListener('DOMContentLoaded',()=>{window.patchRecallView=()=>false},{once:true}));
   if(diagnostic.noVisualViewport)await page.addInitScript(()=>Object.defineProperty(window,'visualViewport',{value:undefined,configurable:true}));
   await page.addInitScript(legacy=>{if(!localStorage.getItem('toeic-lab-v1')){const d=new Date(),k=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');legacy.days[k]={questions:3,correct:2};localStorage.setItem('toeic-lab-v1',JSON.stringify(legacy))}},legacy);
   const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('toeic-lab-v1')));
   const go=async(r,h)=>{await page.goto(base+'#'+r);if(h)await page.waitForFunction(expected=>document.querySelector('#view h1')?.textContent===expected,h);else await page.waitForFunction(()=>document.querySelector('#view h1'))};
 const layout=(route,focus=false)=>checkLayout(page,engine,width,height,mobile,route,focus);
 try{
  console.log('CHECK profile',engine,width,height,'routes');await checkRoutes(page,go,layout,engine,width);
  console.log('CHECK phase',engine,width,height,'Lessons');await checkLessons(page,go,state);
  if(!diagnostic.skipStudy){console.log('CHECK phase',engine,width,height,'Vocabulary');await checkVocabulary(page,go,state,engine,mobile,context,height)}
  if(!diagnostic.skipStudy&&!diagnostic.skipSession){console.log('CHECK phase',engine,width,height,'Session');await checkSession(page,state,layout,engine,width)}
  if(!diagnostic.skipStudy&&!diagnostic.skipSession&&!diagnostic.skipRecall){console.log('CHECK phase',engine,width,height,'Recall');await checkRecall(page,go,state,layout,diagnostic.recallStop)}
  if(engine==='webkit'){
   // Compare the accumulated saved state in a fresh context before the original
   // page continues. A diagnostic failure is logged; the original test still runs.
   let clone;try{
    const storageState=await context.storageState();
    clone=await browser.newContext({storageState,viewport:{width,height},isMobile:touch,hasTouch:touch,deviceScaleFactor:1});
    const p=await clone.newPage();p.on('crash',()=>console.error('DIAG accumulated-state page-crash',width,height));
    await p.goto(base+'#settings');await p.waitForSelector('#learn-daily');
    await p.locator('#learn-daily').fill('2');await p.locator('header [data-action="theme"]').click();
    await p.waitForFunction(()=>document.body.classList.contains('dark'));
    await p.locator('#vocab-daily').fill('6');await p.locator('[data-action="saveSettings"]').click();
    await p.waitForFunction(()=>{const s=JSON.parse(localStorage.getItem('toeic-lab-v1'));return s?.learnDaily===2&&s?.vocabDaily===6});
    console.log('DIAG accumulated-state reload begin',width,height);await p.reload();
    await p.waitForSelector('#learn-daily');assert(await p.locator('body').evaluate(x=>x.classList.contains('dark')));
    console.log('DIAG accumulated-state PASS',width,height);
   }catch(e){console.error('DIAG accumulated-state FAIL',width,height,e.message)}finally{await clone?.close().catch(()=>{})}
  }
  console.log('CHECK phase',engine,width,height,'Settings');await checkSettings(page,go,state,layout);
  console.log('CHECK phase',engine,width,height,'Navigation');await checkNavigation(page,go,base,mobile);
    assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
    if(!diagnostic.probe)console.log('PASS',engine,width+'×'+height,'10 templates,',width===320||width===820?'25 lesson routes,':'representative lessons,','target sizes, session/resume, filters, touch/keyboard, migration, invalid import, quota failure, Part 5 hidden');
   }catch(e){if(out){try{await page.screenshot({path:path.join(out,engine+'-'+width+'x'+height+'-FAIL.png'),fullPage:true});fs.writeFileSync(path.join(out,engine+'-'+width+'x'+height+'-FAIL.json'),JSON.stringify({url:page.url(),viewport:page.viewportSize(),error:e.message,pageErrors:errors,httpErrors:failed},null,2))}catch(artifactError){console.warn('Artifact capture failed:',artifactError.message)}}throw e}finally{await context.close()}
}
// Focused diagnostic cases, separate browser/context for each case. A failure
// remains a failure of the release gate; the full matrix still runs afterwards.
async function diagnoseSettings(launcher,base){
 const cases=[
  {name:'light-control'},
  {name:'dark-only',dark:true},
  {name:'save-light',save:true},
  {name:'dark-save',dark:true,save:true},
  {name:'dark-save-blur',dark:true,save:true,blur:true}
 ];
 const failures=[];
 for(const c of cases){
  let browser,context;
  try{
   browser=await launcher.launch({headless:true});
   context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});
   const page=await context.newPage();
   page.on('crash',()=>console.error('DIAG page-crash',c.name));
   page.on('pageerror',e=>console.error('DIAG pageerror',c.name,e.message));
   await page.goto(base+'#settings');
   await page.waitForSelector('#learn-daily');
   if(c.dark){await page.locator('header [data-action="theme"]').click();await page.waitForFunction(()=>document.body.classList.contains('dark'))}
   if(c.save){await page.locator('#learn-daily').fill('2');await page.locator('#vocab-daily').fill('6');await page.locator('[data-action="saveSettings"]').click();await page.waitForFunction(()=>{let s=JSON.parse(localStorage.getItem('toeic-lab-v1'));return s?.learnDaily===2&&s?.vocabDaily===6})}
   if(c.blur)await page.evaluate(()=>document.activeElement?.blur());
   console.log('DIAG reload begin',c.name);
   await page.reload();
   await page.waitForSelector('#learn-daily');
   assert.equal(await page.locator('body').evaluate(x=>x.classList.contains('dark')),!!c.dark);
   if(c.save){assert.equal(await page.locator('#learn-daily').inputValue(),'2');assert.equal(await page.locator('#vocab-daily').inputValue(),'6')}
   console.log('DIAG PASS',c.name);
  }catch(e){failures.push(c.name+': '+e.message);console.error('DIAG FAIL',c.name,e.message)}
  finally{await context?.close().catch(()=>{});await browser?.close().catch(()=>{})}
 }
 return failures;
}
async function checkEngine(engine,launcher,sizes,base){
 if(process.env.TOEIC_ENGINE&&engine!==process.env.TOEIC_ENGINE)return;
 const failures=[];
 // Isolate WebKit profiles: a browser process crash in one profile must not
 // contaminate the next; every failure still fails the whole matrix.
 let shared;
 const launch=()=>launcher.launch({headless:true,...(engine==='chromium'?{args:['--no-sandbox'],...(process.env.TOEIC_CHROMIUM_PATH?{executablePath:process.env.TOEIC_CHROMIUM_PATH}:{})}:{})});
 try{
  if(engine!=='webkit')shared=await launch();
  for(const [width,height] of sizes){
   let browser=shared;
   try{if(!browser)browser=await launch();await checkViewport(browser,engine,width,height,base)}
   catch(e){failures.push(width+'x'+height+': '+e.message);console.error('FAIL',engine,width,height,e.message);
    // Paired diagnostic in fresh processes after the original failure. This
    // cannot clear the failure or count as a profile pass for the release gate.
    if(engine==='webkit'&&width===390){await browser?.close().catch(()=>{});browser=null;for(const [name,diagnostic] of [['control-graded-reload',{probe:true,recallStop:'graded-reload'}],['filled',{probe:true,recallStop:'filled'}],['graded',{probe:true,recallStop:'graded'}],['no-patch-graded-reload',{probe:true,recallStop:'graded-reload',noRecallPatch:true}]]){let probe;try{probe=await launch();await checkViewport(probe,engine,width,height,base,diagnostic);console.log('DIAG phase-isolation',name,'PASS')}catch(err){console.error('DIAG phase-isolation',name,'FAIL',err.message)}finally{await probe?.close().catch(()=>{})}}}
   }
   finally{if(engine==='webkit')await browser?.close().catch(()=>{})}
  }
  if(failures.length)throw Error(failures.join('\n'));
 }finally{await shared?.close()}
}

(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port+'/';
 if(out)fs.mkdirSync(out,{recursive:true});
 try{
  const failures=[];if(process.env.TOEIC_ENGINE==='webkit'){const diagnostics=await diagnoseSettings(webkit,base);if(diagnostics.length)failures.push('settings diagnostics: '+diagnostics.join('; '))}for(const [engine,launcher,sizes] of engines){if(process.env.TOEIC_ENGINE&&process.env.TOEIC_ENGINE!==engine)continue;try{await checkEngine(engine,launcher,sizes,base)}catch(e){failures.push(engine+': '+e.message);console.error('FAIL',engine,e.message)}}if(failures.length)throw Error(failures.join('\n'));if(process.env.TOEIC_ENGINE&&!engines.some(x=>x[0]===process.env.TOEIC_ENGINE))throw Error('Invalid TOEIC_ENGINE')
 }finally{server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
