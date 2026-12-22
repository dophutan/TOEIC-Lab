// Node VM integration: executes application scripts with shared synthetic storage,
// origin lock emulation and HTML string inspection. NOT a layout/browser test.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),{randomUUID}=require('node:crypto');
const dir=path.resolve(__dirname,'../dist'),C=require('../dist/core.js');
let lockTail=Promise.resolve();const locks={request(name,opts,callback){const p=lockTail.then(callback);lockTail=p.catch(()=>{});return p}};
const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
function boot(hash='#dashboard'){
 const nodes=new Map(),listeners={},winListeners={};
 function element(id=''){return {id,value:'',innerHTML:'',textContent:'',hidden:false,open:true,dataset:{},classList:{toggle(){},add(){},remove(){}},querySelector(sel){if(sel==='h1')return {textContent:this.innerHTML.match(/<h1[^>]*>(.*?)<\/h1>/)?.[1]||'',focus(){}};return null},querySelectorAll(){return []},contains(){return false},focus(){},setAttribute(){},scrollIntoView(){},addEventListener(){},getAttribute(){return null}}}
 const document={body:element('body'),title:'',activeElement:null,querySelector(s){if(!nodes.has(s))nodes.set(s,element(s));return nodes.get(s)},getElementById(id){return document.querySelector('#'+id)},addEventListener(k,fn){(listeners[k]||=[]).push(fn)},createElement:()=>({...element(),click(){}})};
 const location={hash},ctx=vm.createContext({console,document,location,localStorage:storage,navigator:{locks},crypto:{randomUUID},matchMedia:()=>({matches:false}),history:{replaceState(a,b,h){location.hash=h}},setTimeout:()=>0,clearTimeout(){},setInterval:()=>0,clearInterval(){},confirm:()=>true,addEventListener(k,fn){(winListeners[k]||=[]).push(fn)},scrollTo(){},Blob,URL});
 ctx.window=ctx;
 for(const f of ['iconsax.js','data.js','study-core.js','exercise-bank.js','core.js','lessons.js','part5.js','vocab.js','recall.js','exercises.js','app.js'])vm.runInContext(fs.readFileSync(path.join(dir,f),'utf8'),ctx,{filename:f});
 return {ctx,nodes,listeners,eval:s=>vm.runInContext(s,ctx),html:()=>nodes.get('#view')?.innerHTML||'',async route(hash){location.hash=hash;this.eval('render()')},async action(s){await this.eval('onAction('+JSON.stringify(s)+')')}};
}
const tick=()=>new Promise(r=>setImmediate(r)),state=()=>JSON.parse(map.get(C.KEY)),tests=[];
const test=(name,fn)=>tests.push([name,fn]);
test('stage 1: startup + simultaneous independent tab writes + stale reset guards',async()=>{
 const a=boot('#lesson/present'),b=boot('#vocab');await tick();await tick();
 assert(a.html().includes('Hiện tại đơn'));assert(b.html().includes('Từ vựng'));
 await Promise.all([a.action('exStart:test:present'),b.action('flashKnown:invoice')]);
 assert(state().study.active.test.lesson==='present');assert(state().known.includes('invoice'));assert.equal(state().revision,2);
 await a.eval('syncState()');await b.eval('syncState()');assert(a.eval('state.known.includes("invoice")'));assert(b.eval('state.study.active.test.lesson==="present"'));
 await b.action('exAbandon:test:'+state().study.active.test.id);assert(!state().study.active.test);assert(!state().completed.includes('present'));
 // Reset/import has a new identity, a stale tab must not resurrect the old snapshot.
 await a.eval('syncState()');await a.action('reset');assert.equal(state().known.length,0);
 await b.action('flashKnown:deadline');assert.equal(state().known.length,0);
 assert(map.has(C.BACKUP));
});
test('stage 1: corrupt raw recovery is blocked and preserves backup',async()=>{
 map.set(C.KEY,'{bad');const a=boot('#vocab');await tick();assert(a.html().includes('Chế độ phục hồi'));await a.action('flashKnown:invoice');assert.equal(map.get(C.KEY),'{bad');assert.equal(map.get(C.KEY+'-quarantine'),'{bad');
 await a.action('reset');assert(state().schemaVersion===4);assert.equal(map.get(C.KEY+'-quarantine'),'{bad');
});
test('stage 2: daily session, reveal, grade, undo, reload; no duplicate credit',async()=>{
 const a=boot('#vocab');await tick();await a.action('sessionStart');await a.route('#session');assert(a.html().includes('Phiên học'));
 let id=state().session.word;await a.action('grade:good');assert.equal(state().session.done.length,0);
 await a.action('flip');assert(a.html().includes('grade:good'));assert(a.html().includes('grade:again'));assert(!a.html().includes('grade:easy'));await a.action('grade:good');assert(state().known.includes(id));assert(state().session.done.includes(id));await a.action('undoGrade');assert(!state().known.includes(id));assert(!state().session.done.includes(id));
 await a.action('flip');await a.action('grade:good');let s=state();assert.equal(s.days[C.date()].words,1);
 const b=boot('#session');await tick();assert(b.html().includes(s.session.word));
});
test('stage 3: list selection/filter intersection, recall correct/wrong/hint/duplicate/refresh',async()=>{
 const a=boot('#vocab');await tick();await a.action('flashKnown:invoice');await a.action('flashKnown:deadline');await a.action('flashKnown:applicant');
 await a.action('library:list');assert(a.html().includes('word-list'));await a.action('flashFilter:known');assert(a.html().includes('Đã nhớ'));await a.eval('searchResume("invoice")');assert(a.nodes.get('#filter-description').textContent.includes('Đã nhớ'));assert(a.nodes.get('#filter-description').textContent.includes('invoice'));
 await a.action('go:recall');await a.route('#recall');assert(a.html().includes('Ôn từ đã nhớ'));await a.action('recallStart');await a.route('#recall');
 let id=state().recall.items[0];assert(!a.html().includes('Đáp án:'));assert(!a.html().includes('recall-feedback correct'));
 a.ctx.document.querySelector('#recall-answer').value=' '+id.toUpperCase()+' ';await a.eval('submitRecall()');assert.equal(state().recall.results[0].result,'correct');assert(a.html().includes('Chính xác!'));
 // duplicate model submit blocked; next by enter-equivalent action
 await a.action('recallNext');id=state().recall.items[1];a.ctx.document.querySelector('#recall-answer').value='zz';await a.eval('submitRecall()');assert(a.html().includes('Chưa chính xác!'));assert.equal(state().recall.results[1].result,'wrong');
 let b=boot('#recall');await tick();assert(b.html().includes('Chưa chính xác!'));await b.action('recallNext');await b.action('recallHint');id=state().recall.items[2];b.ctx.document.querySelector('#recall-answer').value=id;await b.eval('submitRecall()');assert.equal(state().recall.results[2].result,'hinted');await b.action('recallNext');
 // Remaining known words may include prior session item; complete all.
 while(state().recall.index<state().recall.items.length){id=state().recall.items[state().recall.index];b.ctx.document.querySelector('#recall-answer').value=id;await b.eval('submitRecall()');await b.action('recallNext')}
 assert(b.html().includes('Hoàn thành ôn tập'));assert(b.html().includes('Ôn lại 1 từ sai'));
 const snapshot=state();await b.action('recallRetry');assert.equal(state().recall.items.length,1);assert.equal(state().days[C.date()].words,snapshot.days[C.date()].words);
});
test('stage 4: dashboard, analytics, settings and hidden Part 5',async()=>{
 const a=boot('#dashboard');await tick();assert(a.html().includes('Phiên từ vựng hôm nay')||a.html().includes('Tiếp tục phiên học'));await a.route('#analytics');assert(a.html().includes('Vocabulary Recall'));await a.route('#settings');assert(a.html().includes('Trải nghiệm học'));
 await a.route('#practice');assert(a.html().includes('Học TOEIC mỗi ngày'));
 await a.route('#grammar');a.eval('catalogFilters.grammar.query="zzzzz"');a.eval('render()');assert(a.html().includes('catalogReset'));await a.action('catalogReset');assert(a.html().includes('18 bài học'));
});
test('stage 4: asynchronous imports only update newest preview and route-safe cancellation',async()=>{
 const a=boot('#settings');await tick();const change=a.listeners.change[0];
 const make=(promise)=>({id:'import-file',dataset:{},files:[{size:100,text:()=>promise}],value:'file'});
 const old=state();let release;const slow=new Promise(r=>release=r);
 const pending=change({target:make(slow)});await change({target:make(Promise.resolve(JSON.stringify({...old,goal:900})))});
 release(JSON.stringify({...old,goal:800}));await pending;assert.equal(a.eval('pendingImport.goal'),900);
 let release2;const p=change({target:make(new Promise(r=>release2=r))});await a.route('#dashboard');release2(JSON.stringify(old));await p;assert.equal(a.eval('pendingImport'),null);assert.deepEqual(state(),old);
});
test('stage 4/5: all lesson templates render with new bilingual examples and unchanged feature flag',async()=>{const a=boot('#grammar');await tick();for(const id of a.eval('L.map(l=>l.id)')){await a.route('#lesson/'+id);assert(a.html().includes('Ví dụ song ngữ'));assert(a.html().includes('Mẹo ghi nhớ'));assert(a.html().includes(a.eval('esc(L.find(l=>l.id==='+JSON.stringify(id)+').extraExample.en)')));assert(!a.html().includes('Luyện chuyên đề'))}});
test('expanded grammar guides render sections without marking mastery',async()=>{const a=boot('#grammar');await tick();const before=[...state().completed];for(const id of ['present','past','future','passive','whenwhile','relative','condition','causative','perception','reporting','question','agreement','mixed','inversion','ifalternatives','conditioncompare','determiners','sequence']){await a.route('#lesson/'+id);const html=a.html();assert(html.includes('Học chi tiết theo từng phần'));assert.equal((html.match(/class="study-section grammar-guide-section"/g)||[]).length,5);assert(html.includes('data-action="exTopic:'+id+'"'));assert.deepEqual(state().completed,before)}});
test('RC2: actual application pointer handlers — hidden, vertical, cancel, swipe left/right, stale card',async()=>{
 const a=boot('#vocab');await tick();await a.action('sessionStart');await a.route('#session');
 const initial=state().session.done.length;
 const make=()=>({style:{},isConnected:true,classList:{toggle(){},remove(){}}});
 const pointer=(card,x,y,id=1)=>({target:{closest:sel=>sel==='.flash-wrap'?card:null},isPrimary:true,button:0,pointerId:id,clientX:x,clientY:y,preventDefault(){}});
 const fire=(kind,e)=>a.listeners[kind][0](e);
 let c=make();fire('pointerdown',pointer(c,0,0));fire('pointermove',pointer(c,120,0));fire('pointerup',pointer(c,120,0));await tick();assert.equal(state().session.done.length,initial);
 await a.action('flip');
 c=make();fire('pointerdown',pointer(c,0,0));fire('pointermove',pointer(c,2,50));fire('pointerup',pointer(c,120,51));await tick();assert.equal(state().session.done.length,initial);
 c=make();fire('pointerdown',pointer(c,0,0));fire('pointermove',pointer(c,120,0));fire('pointercancel',pointer(c,120,0));fire('pointerup',pointer(c,120,0));await tick();assert.equal(state().session.done.length,initial);
 c=make();fire('pointerdown',pointer(c,150,0));fire('pointermove',pointer(c,20,0));fire('pointerup',pointer(c,20,0));await tick();await tick();assert.equal(state().session.done.length,initial);assert(a.eval('!flashFlip'));
 await a.action('flip');c=make();fire('pointerdown',pointer(c,0,0));c.isConnected=false;fire('pointerup',pointer(c,120,0));await tick();assert.equal(state().session.done.length,initial);
 c=make();fire('pointerdown',pointer(c,0,0));fire('pointermove',pointer(c,120,0));fire('pointerup',pointer(c,120,0));await tick();await tick();assert.equal(state().session.done.length,initial+1);
 await a.action('undoGrade');assert.equal(state().session.done.length,initial);
});
test('RC2: Recall stable-input patch and grade protection (mock DOM, not browser)',async()=>{
 const a=boot('#recall');await tick();
 // Explicit fake DOM to exercise patchRecallView without replacing the input node.
 const input={value:'TyPeD',className:'',attrs:{},setAttribute(k,v){this.attrs[k]=v},removeAttribute(k){delete this.attrs[k]}};
 const attrs={'aria-readonly':'true','aria-describedby':'recall-feedback','enterkeyhint':'next'};
 const nextInput={value:'TyPeD',className:'correct',hasAttribute:k=>k in attrs,getAttribute:k=>attrs[k]};
 const card={dataset:{recallKey:'session:0',recallGraded:'false'},querySelector:()=>input};
 const next={dataset:{recallKey:'session:0',recallGraded:'true'},querySelector:()=>nextInput};
 const selectors=['.focus-head','.recall-prompt','#recall-message','.recall-tools','.recall-side','.progress','#recall-submit'];
 const nodes=Object.fromEntries(selectors.map(k=>[k,{innerHTML:'old',setAttribute(){},textContent:'old'}]));
 const fresh=Object.fromEntries(selectors.map(k=>[k,{innerHTML:'new',getAttribute:()=>20,textContent:'new'}]));
 const view={querySelector:k=>k==='.recall-card'?card:nodes[k]||null};
 const tpl={content:{querySelector:k=>k==='.recall-card'?next:fresh[k]}};
 a.ctx.document.createElement=()=>tpl;a.ctx.testView=view;a.ctx.testHtml='<section class="panel recall-card"></section>';a.eval('recovery=false');
 assert(a.eval('patchRecallView(testView,testHtml)'));
 assert.equal(card.querySelector(),input);assert.equal(input.value,'TyPeD');assert.equal(input.attrs['aria-readonly'],'true');assert.equal(nodes['#recall-message'].innerHTML,'new');
 next.dataset.recallKey='session:1';next.dataset.recallGraded='false';delete attrs['aria-readonly'];delete attrs['aria-describedby'];attrs.enterkeyhint='done';nextInput.value='';
 assert(a.eval('patchRecallView(testView,testHtml)'));assert.equal(card.querySelector(),input);assert.equal(input.value,'');assert.equal(input.attrs['aria-readonly'],undefined);
 await a.action('recallNew');a.eval("recallGroup=VOCAB_GROUPS.find(([id])=>id!=='all'&&!V.some(v=>state.known.includes(v[0])&&v[4].groups.includes(id)))?.[0]||'all';render()");
 if(a.eval("recallGroup!=='all'"))assert(a.html().includes('0 từ phù hợp')&&/data-action="recallStart" disabled/.test(a.html()));
});
test('RC3 two tabs: stale Recall submit blocked even when new session starts with the same word',async()=>{
 const a=boot('#recall');await tick();await a.action('recallNew');await a.eval("beginRecall(['invoice'],1)");
 if(!state().known.includes('invoice')){await a.action('flashKnown:invoice');await a.eval("beginRecall(['invoice'],1)")}
 const stale=state().recall.id;
 const b=boot('#recall');await tick();await b.eval("beginRecall(['invoice'],1)");
 assert.notEqual(state().recall.id,stale);
 a.ctx.document.querySelector('#recall-answer').value='invoice';await a.eval('submitRecall()');
 assert.equal(state().recall.results.length,0);assert(a.eval('state.recall.id')===state().recall.id);
 b.ctx.document.querySelector('#recall-answer').value='invoice';await b.eval('submitRecall()');assert.equal(state().recall.results[0].result,'correct');
});
(async()=>{for(const [name,fn] of tests){await fn();console.log('PASS',name)}console.log('PASS',tests.length,'VM integration scenarios (not real browser)')})().catch(e=>{console.error(e);process.exitCode=1});
