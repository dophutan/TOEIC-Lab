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
const routes=[['dashboard','Học TOEIC mỗi ngày'],['grammar','Ngữ pháp'],['word','Từ loại'],['lesson/present','Hiện tại đơn & hiện tại tiếp diễn'],['lesson/positions','Các vị trí từ loại'],['vocab','Từ vựng'],['analytics','Thống kê học tập'],['settings','Cài đặt']];
const engines=[['chromium',chromium,[[320,568],[390,844],[430,932],[640,960],[744,1133],[820,1180],[1180,820],[1440,900]]],['webkit',webkit,[[390,844],[820,1180],[1180,820]]]];
const legacy={goal:800,daily:10,completed:['past'],attempts:[{date:'2026-12-20',total:3,correct:2}],mistakes:{q1:{answer:0,times:1}},bookmarks:['q1'],known:['invoice'],days:{},theme:'light',lastLesson:'present'};
   async function checkLayout(page,engine,width,height,mobile,route,focus=false){
    const info=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,nav:getComputedStyle(document.querySelector('#bottom-nav')).display,links:[...document.querySelectorAll('#bottom-nav a')].map(x=>({h:x.getBoundingClientRect().height,w:x.getBoundingClientRect().width})),buttons:[...document.querySelectorAll('.btn,.filter,.icon-btn,.plain,summary')].filter(x=>x.getBoundingClientRect().width&&x.getBoundingClientRect().height).filter(x=>x.getBoundingClientRect().height<43.8||x.getBoundingClientRect().width<43.8).map(x=>[x.textContent,x.getBoundingClientRect().width,x.getBoundingClientRect().height]),bad:[...document.querySelectorAll('#view [data-action],#view a,#nav a,#personal-nav a,#bottom-nav a')].map(x=>x.getAttribute('href')||x.dataset.action).filter(x=>x&&/^(#|go:)(practice|mistakes|saved|quiz|result)$|^start:/.test(x))}));
    assert(info.scroll<=width+1,JSON.stringify({engine,width,height,route,info}));
    assert.equal(info.nav,mobile&&!focus?'flex':'none');assert.equal(info.bad.length,0);
    const icons=await page.locator(mobile?'#bottom-nav a .isax':'#nav a .isax, #personal-nav a .isax').count();
    assert.equal(icons,mobile?4:6);
    assert.equal(await page.locator('.isax:not([aria-hidden="true"])').count(),0);
    assert.equal(await page.locator('.isax:not(:has(path))').count(),0);
    assert.equal(await page.locator('.isax').evaluateAll(icons=>icons.filter(icon=>{const b=icon.getBoundingClientRect();return b.width>0&&(b.width<12||b.height<12)}).length),0);
    assert.equal(info.buttons.length,0,JSON.stringify({engine,width,route,buttons:info.buttons}));
    if(mobile&&!focus)assert(info.links.every(x=>x.w>=44&&x.h>=44));
   }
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
    const toggle=page.locator('[data-action^="toggleLesson:"]');
    await toggle.click();await page.waitForSelector('[data-action^="toggleLesson:"][aria-pressed="true"]');
    const first=(await state()).days;assert.equal(await page.locator('.study-section').first().getAttribute('open'),null);
    await toggle.click();await toggle.click();assert.deepEqual((await state()).days,first);
    const saved=await state();assert(saved.completed.length>=2);assert.deepEqual(saved.attempts,legacy.attempts);assert.deepEqual(saved.mistakes,legacy.mistakes);assert.deepEqual(saved.bookmarks,legacy.bookmarks);
    await page.locator('[data-action="go:grammar"]').click();await page.waitForURL('**/#grammar');
    assert.equal(await page.locator('[data-action="filterLevel:Nâng cao"]').getAttribute('aria-pressed'),'true');assert.equal(await page.locator('[data-action="filterProgress:todo"]').getAttribute('aria-pressed'),'true');
    await go('lesson/future','Thì tương lai');const old=(await state()).completed;
    await page.getByRole('button',{name:'Bài tiếp theo',exact:true}).click();await page.waitForURL('**/#lesson/question');assert.deepEqual((await state()).completed,old);
    await go('word','Từ loại');await page.locator('.map-card summary').first().click();assert.equal(await page.locator('.map-card').first().getAttribute('open'),'');
}
async function checkVocabulary(page,go,state,engine,mobile,context,height){
    await go('vocab','Từ vựng');
    const firstWord=await page.locator('.flash-word').textContent();
    if(mobile){await page.locator('.flashcard').tap()}else await page.locator('.flashcard').click();
    await page.waitForSelector('.flash-meaning');
    await page.locator('[data-action="flashNext"]').click();assert.notEqual(await page.locator('.flash-word').textContent(),firstWord);
    const nextWord=await page.locator('.flash-word').textContent();await page.reload();assert.equal(await page.locator('.flash-word').textContent(),nextWord);
    await page.locator('[data-action="flashPrev"]').click();assert.equal(await page.locator('.flash-word').textContent(),firstWord);
    if(engine==='chromium'&&mobile){
     await page.locator('.flashcard').scrollIntoViewIfNeeded();const b=await page.locator('.flashcard').boundingBox(),cdp=await context.newCDPSession(page),y=Math.max(120,Math.min(height-100,b.y+b.height/2));
     await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:b.x+b.width*.8,y}]});for(let i=1;i<=5;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:b.x+b.width*(.8-.6*i/5),y}]});}await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();await page.waitForFunction(w=>document.querySelector('.flash-word')?.textContent!==w,firstWord);
    }else{await page.locator('.flashcard').focus();await page.keyboard.press('ArrowRight');assert.notEqual(await page.locator('.flash-word').textContent(),firstWord)}
    const knownBtn=page.locator('[data-action^="flashKnown:"]');await knownBtn.click();const credited=(await state()).days;await knownBtn.click();await knownBtn.click();assert.deepEqual((await state()).days,credited);
    if(await page.locator('.vocab-filter-panel').getAttribute('open')===null)await page.locator('.vocab-filter-panel summary').click();
    await page.locator('#vocab-type').selectOption('adj.');assert.equal(await page.locator('.flash-top .word-tag').textContent(),'adj.');
    await page.locator('#vocab-type').selectOption('all');await page.locator('#vocab-group').selectOption('ets');
    assert((await page.locator('.flash-top').innerText()).includes('/ 488'));
    await page.locator('#vocab-search').fill('accommodate');assert.equal(await page.locator('.flash-word').textContent(),'accommodate');assert(await page.locator('.flash-ipa').isVisible());
    await page.locator('#vocab-search').fill('zzzzzz-no-match');await page.waitForSelector('text=Không tìm thấy thẻ');
    await page.locator('#flash-stage [data-action="flashReset"]').click();assert.equal(await page.locator('#vocab-group').inputValue(),'all');
    await page.locator('#vocab-group').selectOption('p1');await page.locator('[data-action="reviewAll"]').click();assert.equal(await page.locator('#vocab-group').inputValue(),'all');
}
async function checkSession(page,state,layout,engine,width){
    await page.locator('[data-action="sessionStart"]').click();await page.waitForURL('**/#session');await page.waitForSelector('.focus-card .flashcard');
    await layout('session',true);assert.equal(await page.locator('.topbar').isVisible(),false);
    const current=await page.locator('.flash-word').textContent();await page.reload();assert.equal(await page.locator('.flash-word').textContent(),current);
    await page.locator('.flashcard').click();await layout('session-revealed',true);
    if(out&&[390,820].includes(width))await page.screenshot({path:path.join(out,engine+'-'+width+'-session.png')});
    const plan=(await state()).session,remaining=plan.items.length-plan.done.length;await page.locator('[data-action="grade:again"]').click();assert.equal((await state()).session.done.length,plan.done.length);
    for(let i=0;i<remaining;i++){await page.locator('.flashcard').click();await page.locator('[data-action="grade:good"]').click()}
    await page.waitForSelector('text=Hoàn thành phiên học!');assert.equal((await state()).session.done.length,plan.items.length);
}
async function checkSettings(page,go,state,layout){
    await go('settings','Cài đặt');
    await page.locator('#learn-daily').fill('2');await page.locator('header [data-action="theme"]').click();assert.equal(await page.locator('#learn-daily').inputValue(),'2');assert(await page.locator('body').evaluate(x=>x.classList.contains('dark')));
    await page.locator('#vocab-daily').fill('6');await page.locator('[data-action="saveSettings"]').click();assert.equal((await state()).learnDaily,2);assert.equal((await state()).vocabDaily,6);await page.reload();assert(await page.locator('body').evaluate(x=>x.classList.contains('dark')));assert(await page.locator('header [data-action="theme"] [data-isax="sun"]').count()===1);await layout('settings-dark');
    const before=await state();const file=(obj,name)=>({name,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(obj))});
    await page.locator('#import-file').setInputFiles(file({...legacy,goal:9999},'invalid.json'));await page.waitForSelector('#toast.visible');assert.deepEqual(await state(),before);assert.equal(await page.locator('[data-action="importMerge"]').count(),0);
    await page.locator('#import-file').setInputFiles(file({...legacy,known:['invoice','invoice','repair/fix','unknown']},'valid.json'));await page.waitForSelector('[data-action="importMerge"]');await page.locator('[data-action="importMerge"]').click();assert((await state()).known.includes('repair'));assert(!(await state()).known.includes('unknown'));assert(await page.evaluate(()=>!!localStorage.getItem('toeic-lab-v1-backup')));
    // Test failed storage write in an isolated browser context, never production.
    await go('lesson/future','Thì tương lai');const oldState=await state();
    await page.evaluate(()=>{window.origSet=Storage.prototype.setItem;Storage.prototype.setItem=function(){throw new Error('synthetic quota')}});
    await page.locator('[data-action^="toggleLesson:"]').click();assert.deepEqual(await state(),oldState);await page.waitForFunction(()=>document.querySelector('#toast').textContent.includes('Không thể lưu'));
    await page.evaluate(()=>Storage.prototype.setItem=window.origSet);
}
async function checkNavigation(page,go,base,mobile){
    for(const hidden of ['practice','quiz','result','mistakes','saved','bad-route']){await page.goto(base+'#'+hidden);await page.waitForURL('**/#dashboard')}
    // Keyboard navigation: input -> results, and focus retained after changing flashcard.
    if(!mobile){await go('vocab','Từ vựng');await page.locator('#global-search').fill('invoice');await page.keyboard.press('ArrowDown');assert(await page.evaluate(()=>document.activeElement.classList.contains('search-option')));await page.keyboard.press('Escape');const n=page.locator('[data-action="flashNext"]');await n.focus();await page.keyboard.press('Enter');assert.equal(await page.evaluate(()=>document.activeElement.dataset.action),'flashNext')}
}
async function checkViewport(browser,engine,width,height,base){
   const mobile=width<1024,context=await browser.newContext({viewport:{width,height},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1});
   const page=await context.newPage(),errors=[],failed=[];page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)failed.push(r.url()+': '+r.status())});
   await page.addInitScript(legacy=>{if(!localStorage.getItem('toeic-lab-v1')){const d=new Date(),k=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');legacy.days[k]={questions:3,correct:2};localStorage.setItem('toeic-lab-v1',JSON.stringify(legacy))}},legacy);
   const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('toeic-lab-v1')));
   const go=async(r,h)=>{await page.goto(base+'#'+r);if(h)await page.waitForFunction(expected=>document.querySelector('#view h1')?.textContent===expected,h);else await page.waitForFunction(()=>document.querySelector('#view h1'))};
 const layout=(route,focus=false)=>checkLayout(page,engine,width,height,mobile,route,focus);
 try{
  await checkRoutes(page,go,layout,engine,width);
  await checkLessons(page,go,state);
  await checkVocabulary(page,go,state,engine,mobile,context,height);
  await checkSession(page,state,layout,engine,width);
  await checkSettings(page,go,state,layout);
  await checkNavigation(page,go,base,mobile);
    assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
    console.log('PASS',engine,width+'×'+height,'8 templates,',width===320||width===820?'25 lesson routes,':'representative lessons,','target sizes, session/resume, filters, touch/keyboard, migration, invalid import, quota failure, Part 5 hidden');
   }finally{await context.close()}
}
async function checkEngine(engine,launcher,sizes,base){
 if(process.env.TOEIC_ENGINE&&engine!==process.env.TOEIC_ENGINE)return;
 const browser=await launcher.launch({headless:true,...(engine==='chromium'?{args:['--no-sandbox']}:{})});
 try{
  for(const [width,height] of sizes){await checkViewport(browser,engine,width,height,base)}
 }finally{await browser.close()}
}
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port+'/';
 if(out)fs.mkdirSync(out,{recursive:true});
 try{
  for(const [engine,launcher,sizes] of engines){await checkEngine(engine,launcher,sizes,base)}
 }finally{server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
