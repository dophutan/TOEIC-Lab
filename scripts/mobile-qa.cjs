// Release gate: requires real Playwright browsers. No physical iOS device is emulated.
// Chromium uses browser-level touch input; WebKit pointer gestures are synthetic.
const {chromium,webkit}=require('playwright'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const dist=path.resolve(__dirname,'../dist'),screens=process.env.TOEIC_SCREENSHOTS;
const assets=new Map(fs.readdirSync(dist).filter(x=>!x.startsWith('.')).map(x=>[x,fs.readFileSync(path.join(dist,x))]));
const mime={html:'text/html',css:'text/css',js:'application/javascript',png:'image/png'};
const server=http.createServer((req,res)=>{const name=req.url.split('?')[0].slice(1)||'index.html';if(!assets.has(name)){res.writeHead(404);return res.end()}res.setHeader('Content-Type',(mime[name.split('.').pop()]||'application/octet-stream')+'; charset=utf-8');res.end(assets.get(name))});
const profiles=[
 ['small-phone',320,568],['iphone-se',375,667],['iphone-390',390,844],['iphone-393',393,852],['iphone-max',430,932],
 ['iphone-landscape',844,390],['ipad-mini',744,1133],['ipad-mini-landscape',1133,744],['ipad',820,1180],['ipad-landscape',1180,820],
 ['ipad-pro',1024,1366],['ipad-pro-landscape',1366,1024],['ipad-split-view',500,1024],['keyboard-short',390,440]
];
const key='toeic-lab-v1',known=['applicant','invoice','deadline','efficient','effective','merchandise','candidate','asset'];
const store=page=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
const waitStore=(page,fn,arg)=>page.waitForFunction(fn,arg);
const checkLayout=async(page,label,{focus=false}={})=>{
 const issues=await page.evaluate(({focus})=>{
  const nodes=[...document.querySelectorAll('#view .btn,#view .plain,#view .filter,#view .flashcard,#view select,#view input:not([type=checkbox]),#bottom-nav a')];
  const bad=nodes.flatMap(e=>{const r=e.getBoundingClientRect();if(!r.width||!r.height)return [];return r.left<-.5||r.right>innerWidth+.5||r.height<43.5||r.width<43.5?[{text:e.textContent.trim().slice(0,50)||e.id,x:r.left,right:r.right,w:r.width,h:r.height}]:[]});
  const nav=getComputedStyle(document.querySelector('#bottom-nav')).display;
  return {overflow:document.documentElement.scrollWidth>innerWidth+1,bad,navWrong:nav!==(focus||innerWidth>=1024?'none':'flex')};
 },{focus});
 assert(!issues.overflow&&!issues.navWrong&&!issues.bad.length,label+' '+JSON.stringify(issues));
};
const shot=async(page,engine,name,suffix)=>{if(screens){fs.mkdirSync(screens,{recursive:true});await page.screenshot({path:path.join(screens,engine+'-'+name+'-'+suffix+'.png'),fullPage:true})}};
async function open(page,base,route,selector){
 await page.goto(base+'#'+route);await page.locator(selector).waitFor({state:'visible'});
}
async function gesture(page,context,engine,dir){
 const card=page.locator('.focus-card .flashcard');await card.scrollIntoViewIfNeeded();
 const b=await card.boundingBox(),view=page.viewportSize(),y=Math.max(20,Math.min(view.height-20,b.y+b.height/2));
 const x=b.x+b.width*(dir==='right'?.2:.8),end=b.x+b.width*(dir==='right'?.8:.2),dy=75;
 if(engine==='chromium'){
  const cdp=await context.newCDPSession(page);
  const move=(xx,yy)=>({x:Math.round(xx),y:Math.round(Math.max(2,Math.min(view.height-2,yy)))});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[move(x,y)]});
  for(let i=1;i<=6;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[move(dir==='vertical'||dir==='cancel'?x:x+(end-x)*i/6,dir==='vertical'?y+dy*i/6:y)]});
  await cdp.send('Input.dispatchTouchEvent',{type:dir==='cancel'?'touchCancel':'touchEnd',touchPoints:[]});await cdp.detach();
  // Separate CDP drag gestures from the next independent tap. Rapid synthetic
  // taps immediately after a drag can suppress native click delivery in Chromium.
  // Physical rapid-tap behavior remains a device acceptance check.
  await page.waitForTimeout(450);
 }else{
  // WebKit Playwright exposes tap but not native drag touch events. This verifies
  // pointer handlers in WebKit, NOT real iOS pan recognition or edge gestures.
  await card.evaluate((el,{x,y,end,dir})=>{
   const send=(type,clientX,clientY)=>el.dispatchEvent(new PointerEvent(type,{pointerId:31,pointerType:'touch',isPrimary:true,button:0,bubbles:true,clientX,clientY}));
   send('pointerdown',x,y);send('pointermove',dir==='vertical'||dir==='cancel'?x:end,dir==='vertical'?y+75:y);send(dir==='cancel'?'pointercancel':'pointerup',end,dir==='vertical'?y+75:y);
  },{x,y,end,dir});
 }
}
async function runProfile(browser,engine,[name,width,height],base){
 const context=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 let page,trace=false,failed=false,errors=[];
 try{
  if(screens){fs.mkdirSync(screens,{recursive:true});await context.tracing.start({screenshots:true,snapshots:true,sources:false});trace=true}
  page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(({key,known})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({goal:750,daily:5,completed:[],known,days:{},attempts:[],mistakes:{},bookmarks:[],theme:'light'}))},{key,known});
  await open(page,base,'vocab','[data-action="sessionStart"]');await checkLayout(page,name+' library');await shot(page,engine,name,'library');
  await page.locator('[data-action="sessionStart"]').tap();await page.locator('.focus-card .flashcard').waitFor();
  await checkLayout(page,name+' study',{focus:true});
  const original=(await store(page)).session;
  await gesture(page,context,engine,'right');assert.equal((await store(page)).session.done.length,0,'hidden answer cannot be graded');
  const card=page.locator('.focus-card .flashcard');if(await card.getAttribute('aria-expanded')!=='true')await card.tap();
  await page.locator('[data-action="grade:good"]').waitFor();await checkLayout(page,name+' revealed',{focus:true});await shot(page,engine,name,'swipe');
  await gesture(page,context,engine,'vertical');await page.waitForTimeout(100);assert.equal((await store(page)).session.done.length,0);
  await gesture(page,context,engine,'cancel');assert.equal((await store(page)).session.done.length,0);
  if(await card.getAttribute('aria-expanded')!=='true')await card.tap();
  await gesture(page,context,engine,'left');
  await waitStore(page,k=>JSON.parse(localStorage.getItem(k)).session.word!==null&&document.querySelector('.flashcard')?.getAttribute('aria-expanded')==='false',key);
  assert.equal((await store(page)).session.done.length,0);
  await page.waitForTimeout(450);await card.tap();const rightId=(await store(page)).session.word;await gesture(page,context,engine,'right');
  await waitStore(page,({key,rightId})=>JSON.parse(localStorage.getItem(key)).session.done.includes(rightId),{key,rightId});
  await page.locator('[data-action="undoGrade"]').tap();await waitStore(page,({key,rightId})=>!JSON.parse(localStorage.getItem(key)).session.done.includes(rightId),{key,rightId});
  await page.reload();await card.waitFor();assert.equal((await store(page)).session.items.length,original.items.length);
  await open(page,base,'recall','#recall-group');await page.locator('#recall-length').selectOption('5');await page.locator('[data-action="recallStart"]').tap();
  const answer=page.locator('#recall-answer');await answer.waitFor();await checkLayout(page,name+' recall',{focus:true});
  await answer.tap();await answer.evaluate(el=>{window.__qaInput=el});const r=(await store(page)).recall;
  await answer.fill('  '+r.items[0].toUpperCase()+'  ');await answer.press('Enter');await page.locator('.recall-feedback.correct').waitFor();
  assert.equal((await store(page)).recall.results[0].result,'correct');
  assert(await answer.evaluate(el=>el===window.__qaInput&&document.activeElement===el),'input identity/focus after submit');
  assert.equal(await answer.getAttribute('aria-readonly'),'true');await answer.press('x');assert.equal(await answer.inputValue(),'  '+r.items[0].toUpperCase()+'  ');
  await shot(page,engine,name,'recall-correct');
  await answer.press('Enter');await waitStore(page,k=>JSON.parse(localStorage.getItem(k)).recall.index===1,key);
  assert(await answer.evaluate(el=>el===window.__qaInput&&document.activeElement===el),'input identity/focus next');assert.equal(await answer.inputValue(),'');
  await answer.fill('wrongzzz');
  await page.setViewportSize({width:height,height:width});assert.equal(await answer.inputValue(),'wrongzzz');await checkLayout(page,name+' rotated',{focus:true});
  await page.setViewportSize({width,height});await page.locator('#recall-submit').tap();await page.locator('.recall-feedback.wrong').waitFor();
  assert.equal((await store(page)).recall.results[1].result,'wrong');await checkLayout(page,name+' wrong',{focus:true});await shot(page,engine,name,'recall-wrong');
  await page.reload();await page.locator('.recall-feedback.wrong').waitFor();await page.locator('#recall-submit').tap();
  await waitStore(page,k=>JSON.parse(localStorage.getItem(k)).recall.index===2,key);
  await answer.tap();await answer.fill('dra');await page.locator('[data-action="recallHint"]').tap();await page.locator('.recall-hint').waitFor();assert.equal(await answer.inputValue(),'dra');
  const hinted=(await store(page)).recall.items[2];await answer.fill(hinted);await answer.press('Enter');await page.locator('.recall-feedback.correct').waitFor();assert.equal((await store(page)).recall.results[2].result,'hinted');
  await answer.press('Enter');await waitStore(page,k=>JSON.parse(localStorage.getItem(k)).recall.index===3,key);
  await page.locator('[data-action="recallSkip"]').tap();await page.locator('.recall-feedback.wrong').waitFor();assert.equal((await store(page)).recall.results[3].result,'skipped');
  await page.locator('#recall-submit').tap();await waitStore(page,k=>JSON.parse(localStorage.getItem(k)).recall.index===4,key);
  await answer.fill((await store(page)).recall.items[4]);await page.locator('#recall-submit').tap();await page.locator('.recall-feedback.correct').waitFor();await page.locator('#recall-submit').tap();
  await page.locator('.recall-results').waitFor();await checkLayout(page,name+' results',{focus:true});
  await page.locator('[data-action="recallRetry"]').tap();await answer.waitFor();assert.equal((await store(page)).recall.items.length,2);
  await open(page,base,'dashboard','header [data-action="theme"]');await page.locator('header [data-action="theme"]').tap();await page.waitForFunction(()=>document.body.classList.contains('dark'));
  await open(page,base,'recall','#recall-answer');await checkLayout(page,name+' dark',{focus:true});await shot(page,engine,name,'dark');
  assert.deepEqual(errors,[]);console.log('PASS',engine,name,width+'x'+height);
 }catch(e){failed=true;if(page&&screens){try{await shot(page,engine,name,'FAIL');fs.writeFileSync(path.join(screens,engine+'-'+name+'-FAIL.json'),JSON.stringify({url:page.url(),viewport:page.viewportSize(),error:e.message,pageErrors:errors},null,2))}catch(artifactError){console.warn('Artifact capture failed:',artifactError.message)}}throw e}
 finally{if(trace){try{await context.tracing.stop(failed?{path:path.join(screens,engine+'-'+name+'-FAIL-trace.zip')}:undefined)}catch(e){console.warn('Trace capture failed:',e.message)}}await context.close()}
}
async function twoTabs(browser,base){
 const c=await browser.newContext();try{const a=await c.newPage(),b=await c.newPage();await open(a,base,'lesson/present','[data-action="exStart:test:present"]');await open(b,base,'vocab','.flashcard');
  const id=await b.locator('[data-action^="flashKnown:"]').getAttribute('data-action').then(x=>x.slice(11));
  await Promise.all([a.locator('[data-action="exStart:test:present"]').click(),b.locator('[data-action^="flashKnown:"]').click()]);
  await a.waitForFunction(id=>{const s=JSON.parse(localStorage.getItem('toeic-lab-v1'));return s?.study.active.test?.lesson==='present'&&s.known.includes(id)},id);
  assert((await store(b)).study.active.test?.lesson==='present');console.log('PASS real same-origin two-tab independent writes');
 }finally{await c.close()}
}
(async()=>{
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
 const base='http://127.0.0.1:'+server.address().port+'/',failures=[];let count=0;
 try{for(const [name,launcher] of [['chromium',chromium],['webkit',webkit]]){
  if(process.env.TOEIC_ENGINE&&process.env.TOEIC_ENGINE!==name)continue;let browser;
  try{browser=await launcher.launch({headless:true});for(const profile of profiles){
   if(process.env.TOEIC_PROFILE&&process.env.TOEIC_PROFILE!==profile[0])continue;
   try{await runProfile(browser,name,profile,base);count++}catch(e){failures.push(name+'/'+profile[0]+': '+e.message);console.error('FAIL',name,profile[0],e.message)}
  }if(!process.env.TOEIC_PROFILE)await twoTabs(browser,base)}
  catch(e){failures.push(name+': '+e.message);console.error('FAIL',name,e.message)}
  finally{await browser?.close()}
 }}finally{server.close()}
 console.log('Completed profile passes:',count,'Failures:',failures.length);
 if(!count||failures.length)process.exitCode=1;
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
