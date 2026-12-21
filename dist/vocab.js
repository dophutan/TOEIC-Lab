// Vocabulary library, reusable search index and guided learning session.
const VOCAB_GROUPS=[
 ['all','Tất cả từ vựng'],['core','Từ vựng ban đầu'],['ets','Tổng hợp 2026'],
 ['p1','Listening · Part 1'],['p2','Listening · Part 2'],['p3','Listening · Part 3'],['p4','Listening · Part 4'],
 ['p5','Reading · Từ vựng Part 5'],['p6','Reading · Part 6'],['p7','Reading · Part 7'],
 ['phrases','Cụm từ & collocations'],['prepositions','Giới từ & cụm giới từ'],['families','Họ từ (Word families)'],
 ['basic','Collocations · Cơ bản'],['intermediate','Collocations · Trung cấp'],['advanced','Collocations · Nâng cao']
];
const VOCAB_TYPES=[['all','Tất cả loại từ'],['n.','Danh từ'],['v.','Động từ'],['adj.','Tính từ'],['adv.','Trạng từ'],['phrase','Cụm từ'],['prep.','Giới từ'],['conj.','Liên từ'],['trans.','Từ nối']];
const groupName=id=>VOCAB_GROUPS.find(x=>x[0]===id)?.[1]||id;
const wordIndex=new Map(VOCAB.map(v=>[v[0],v]));
const groupCounts=Object.fromEntries(VOCAB_GROUPS.map(([id])=>[id,id==='all'?VOCAB.length:VOCAB.filter(v=>v[4]?.groups.includes(id)).length]));
const cleanText=v=>String(v??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
const indexed=VOCAB.map(v=>({v,key:cleanText(v[0]),search:cleanText([v[0],v[2],...(v[4].family||[]),...(v[4].synonyms||[]),...(v[4].aliases||[])].join(' '))}));
let flashFlip=false,filterOpen=null,resumeDraft=null,resumeTimer=null,libraryMode='card',showMeanings=false,libraryPage=0,selectedWords=new Set(),recallDraft='',recallLength=10,recallGroup='all',recallTimer=null;
function searchWords(q){q=cleanText(q.trim().slice(0,200));if(!q)return [];return indexed.filter(x=>x.search.includes(q)).sort((a,b)=>Number(b.key===q)-Number(a.key===q)||Number(b.key.startsWith(q))-Number(a.key.startsWith(q))).map(x=>x.v)}
function flashList(r=resumeDraft||state.vocabResume){
 const known=new Set(state.known), items=r.query.trim()?searchWords(r.query):V;
 return items.filter(v=>(r.subset==='all'||known.has(v[0])===(r.subset==='known'))&&(r.group==='all'||v[4].groups.includes(r.group))&&(r.type==='all'||v[1].split('/').includes(r.type)));
}
function currentWord(list=flashList()){return list.find(x=>x[0]===(resumeDraft||state.vocabResume).word)||list[0]}
function vocabularyType(v){return v.includes('adj.')?'adj':v.includes('adv.')?'adv':v.startsWith('n.')?'noun':v.includes('v.')?'verb':'neutral'}
function wordTag(x){const label=VOCAB_TYPES.find(v=>v[0]===x[1])?.[1];return '<span class="word-tag '+vocabularyType(x[1])+'">'+esc(x[1]==='phrase'||x[1]==='trans.'||x[1]==='conj.'?label:x[1])+'</span>'}
function wordCard(x,session=false,position=''){
 const meta=x[4],tag=wordTag(x),reveal=flashFlip,listening=session&&state.session?.mode==='listening',reverse=session&&state.session?.mode==='reverse';
 const prompt=listening&&!reveal?'Nghe và nhớ từ':reverse&&!reveal?x[2]:x[0];
 const lang=(reverse||listening)&&!reveal?'vi':'en';
 const detail=reveal?'<div id="flash-answer" class="flash-answer" aria-live="polite"><span class="flash-meaning">'+esc(x[2])+'</span>'+(meta.usage?'<span class="small muted">'+esc(meta.usage)+'</span>':'')+(x[3]?'<span class="flash-example" lang="en">'+esc(x[3])+'</span>':'<span class="small muted">Chưa có ví dụ trong bộ dữ liệu.</span>')+(meta.translation?'<span class="small muted">'+esc(meta.translation)+'</span>':'')+'</div>':'<div id="flash-answer" hidden></div>';
 return '<div class="between flash-top"><span class="muted small" id="card-position" aria-live="polite">'+(session?(state.session.fresh.includes(x[0])?'Từ mới':'Từ cần ôn'):position)+'</span>'+tag+'</div>'+
 '<div class="flash-wrap"><button type="button" class="flashcard '+(reveal?'revealed':'')+'" data-action="flip" aria-expanded="'+reveal+'" aria-controls="flash-answer" '+(reveal?'aria-describedby="flash-answer" ':'')+'aria-label="'+esc(reveal?'Ẩn đáp án':'Lật thẻ: '+prompt)+'"><span class="flash-label">'+(reveal?'NGHĨA & CÁCH DÙNG':listening?'LUYỆN NGHE':reverse?'NGHĨA TIẾNG VIỆT':'TỪ VỰNG')+'</span><span class="flash-word" lang="'+lang+'">'+esc(prompt)+'</span>'+((!listening&&!reverse||reveal)&&meta.ipa?'<span class="flash-ipa" lang="en">'+esc(meta.ipa)+'</span>':'')+(!reveal?'<span class="muted small">Chạm để lật thẻ</span>':'')+'</button>'+detail+'</div>'+
 '<div class="flash-utilities">'+act('speak:'+x[0],'♪ Phát âm','btn secondary','aria-label="Phát âm từ vựng"')+'</div>';
}
function related(x){
 if(!flashFlip)return '';
 const family=(x[4].family||[]).filter(f=>wordIndex.has(f)),synonyms=(x[4].synonyms||[]).filter(f=>wordIndex.has(f));
 return (family.length?'<div class="flash-family"><strong>Họ từ liên quan</strong><div class="filterbar">'+family.map(f=>act('vocabJump:'+f,esc(f),'filter')).join('')+'</div></div>':'')+(synonyms.length?'<div class="flash-family"><strong>Từ gần nghĩa / liên quan</strong><div class="filterbar">'+synonyms.map(f=>act('vocabJump:'+f,esc(f),'filter')).join('')+'</div></div>':'');
}
function flashStage(){
 const list=flashList(),x=currentWord(list);
 if(!x)return empty('vocab','Không tìm thấy thẻ','Thử từ khóa hoặc đổi bộ lọc.',act('flashReset','Xóa bộ lọc','btn secondary full'));
 const known=state.known.includes(x[0]);
 return bar(pct(list.indexOf(x)+1,list.length))+wordCard(x,false,'Thẻ '+(list.indexOf(x)+1)+' / '+list.length)+
 '<div class="flash-controls">'+act('flashPrev','‹ Trước','btn secondary')+act('flashKnown:'+x[0],known?'✓ Đã nhớ':'Đánh dấu đã nhớ',known?'btn secondary':'btn','aria-pressed="'+known+'"')+act('flashNext','Tiếp ›','btn secondary')+'</div><p class="swipe-hint small muted">Vuốt trái/phải hoặc dùng phím mũi tên để chuyển thẻ.</p>'+related(x);
}
function vocabProgress(){return '<h2>Tiến độ từ vựng</h2><div class="stat-value">'+state.known.length+' / '+V.length+'</div>'+bar(pct(state.known.length,V.length))+'<div class="vocab-summary"><span>Đã nhớ <b>'+state.known.length+'</b></span><span>Chưa nhớ <b>'+(V.length-state.known.length)+'</b></span><span>Cần ôn hôm nay <b>'+progressModel.due(state).length+'</b></span></div>'+act('reviewAll','Ôn toàn bộ từ chưa nhớ','btn secondary full')+'<p class="small muted" style="margin:10px 0 0">Nút này xóa bộ lọc và mở toàn bộ từ chưa nhớ.</p>'}
function filterDescription(){const r=resumeDraft||state.vocabResume;return [r.group!=='all'?groupName(r.group):'',r.type!=='all'?(VOCAB_TYPES.find(x=>x[0]===r.type)?.[1]||r.type):'',r.subset!=='all'?(r.subset==='known'?'Đã nhớ':'Chưa nhớ'):'',r.query?'“'+r.query+'”':''].filter(Boolean).join(' · ')||'Toàn bộ từ vựng'}
function studyBanner(summary,dashboard=false){
 const {active,plan,newWords,review,due}=summary;
 return '<section class="panel session-banner '+(dashboard?'dashboard-session':'')+'"><div><h2>'+(active?'Tiếp tục phiên học':'Phiên từ vựng hôm nay')+'</h2><p class="small muted">'+(active?active.done.length+'/'+active.items.length+' thẻ · ':'')+(plan?newWords+' từ chưa thành thạo · '+review+' ôn trong phiên':'Đã đạt mục tiêu hoặc chưa có từ cần ôn')+(due?' · '+due+' đến hạn':'')+'</p></div>'+act(plan?'sessionStart':'go:vocab',active?'Tiếp tục ›':plan?'Bắt đầu học ›':'Thư viện','btn')+'</section>';
}
function studyModes(){return '<section class="study-modes"><div class="panel recall-entry"><div><h2>Vocabulary Recall</h2><p class="small muted">Nhìn nghĩa Việt · nhập tiếng Anh</p><span class="small">'+state.known.length+' từ đã nhớ</span></div>'+act('go:recall','Ôn từ đã nhớ','btn')+'</div><div class="panel quick-entry"><h2>Học nhanh</h2><div class="quick-grid">'+[5,10,20].map(n=>act('quick:'+n,n+' từ','btn secondary')).join('')+'</div><div class="quick-grid">'+act('difficult','Từ khó','btn secondary')+act('reverse','Học ngược','btn secondary')+act('listening','Luyện nghe','btn secondary')+'</div></div></section>'}
function libraryToolbar(){return '<div class="library-toolbar"><div class="filterbar" role="group" aria-label="Chế độ thư viện">'+act('library:card','Flashcard','filter '+(libraryMode==='card'?'active':''),'aria-pressed="'+(libraryMode==='card')+'"')+act('library:list','Danh sách','filter '+(libraryMode==='list'?'active':''),'aria-pressed="'+(libraryMode==='list')+'"')+'</div>'+ (libraryMode==='list'?act('meanings',showMeanings?'Ẩn nghĩa':'Hiện nghĩa','plain'):'')+'</div>'}
function libraryStage(){
 if(libraryMode==='card')return flashStage();
 const list=flashList(),size=20,total=Math.max(1,Math.ceil(list.length/size));libraryPage=Math.min(libraryPage,total-1);
 if(!list.length)return empty('vocab','Không tìm thấy thẻ','Thử từ khóa hoặc đổi bộ lọc.',act('flashReset','Xóa bộ lọc','btn secondary full'));
 return '<div class="selection-bar"><span>'+selectedWords.size+' từ đã chọn</span>'+act('selectClear','Bỏ chọn','plain')+act('custom','Học đã chọn','btn secondary')+act('recallSelected','Recall đã chọn','btn secondary')+'</div><div class="word-list">'+list.slice(libraryPage*size,(libraryPage+1)*size).map(v=>'<div class="word-row"><label class="word-select"><input type="checkbox" data-word="'+esc(v[0])+'" '+(selectedWords.has(v[0])?'checked':'')+' aria-label="Chọn '+esc(v[0])+'"><span><b lang="en">'+esc(v[0])+'</b> '+wordTag(v)+(showMeanings?'<span class="word-row-meaning">'+esc(v[2])+'</span>':'')+'</span></label>'+act('speak:'+v[0],isax('sound'),'icon-btn','aria-label="Phát âm '+esc(v[0])+'"')+act('listOpen:'+v[0],'Xem','plain')+'<span class="small muted">'+(state.known.includes(v[0])?'Đã nhớ':'Chưa nhớ')+'</span></div>').join('')+'</div><div class="between">'+act('listPage:-1','‹ Trước','btn secondary',libraryPage===0?'disabled':'')+'<span class="small">Trang '+(libraryPage+1)+' / '+total+'</span>'+act('listPage:1','Tiếp ›','btn secondary',libraryPage===total-1?'disabled':'')+'</div>';
}
function vocab(){
 const r=resumeDraft||state.vocabResume,groupOptions=VOCAB_GROUPS.map(([id,t])=>'<option value="'+id+'" '+(r.group===id?'selected':'')+'>'+esc(t)+' ('+groupCounts[id]+')</option>').join('');
 const filtered=flashList();
 return title('Từ vựng','Học, ghi nhớ và kiểm tra từ đã nhớ.',pill(state.known.length+'/'+V.length+' đã nhớ'))+
 studyBanner(progressModel.sessionSummary(state))+studyModes()+
 '<div class="vocab-layout"><section class="panel vocab-session"><details class="vocab-filter-panel" '+((filterOpen??!matchMedia('(max-width:639px)').matches)?'open':'')+'><summary><span>Tra cứu & bộ lọc <small id="filter-count">'+filtered.length+' thẻ</small></span>'+isax('down')+'</summary><label class="vocab-search-label"><span>Tìm từ vựng</span><input id="vocab-search" type="search" maxlength="200" placeholder="Từ tiếng Anh hoặc nghĩa..." aria-label="Tìm từ vựng" autocomplete="off" value="'+esc(r.query)+'"></label><div class="vocab-filter-grid"><label class="vocab-type-label">Nhóm từ<select id="vocab-group" aria-label="Lọc nhóm từ vựng">'+groupOptions+'</select></label><label class="vocab-type-label">Loại từ<select id="vocab-type" aria-label="Lọc loại từ">'+VOCAB_TYPES.map(([v,t])=>'<option value="'+v+'" '+(r.type===v?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label></div><div class="filterbar" role="group" aria-label="Lọc tiến độ">'+[['all','Tất cả'],['todo','Chưa nhớ'],['known','Đã nhớ']].map(([v,t])=>act('flashFilter:'+v,t,'filter '+(r.subset===v?'active':''),'aria-pressed="'+(r.subset===v)+'"')).join('')+'</div>'+act('flashReset','Xóa bộ lọc','plain')+'</details><p id="filter-description" class="small muted active-filters">'+esc(filterDescription())+'</p>'+libraryToolbar()+'<div id="flash-stage">'+libraryStage()+'</div></section><aside class="panel vocab-progress" id="vocab-progress">'+vocabProgress()+'</aside></div>';
}
function sessionView(){
 const s=state.session;
 if(!s||s.date!==today())return '<div class="focus-head">'+act('go:vocab','‹ Thư viện','btn secondary')+'<h1>Phiên học</h1></div>'+empty('vocab','Bạn đã sẵn sàng?','Tạo phiên học theo mục tiêu và các từ đến hạn ôn.',act('sessionStart','Bắt đầu học','btn full'));
 const remaining=s.items.filter(x=>!s.done.includes(x)),x=wordIndex.get(remaining.includes(s.word)?s.word:remaining[0]);
 const header='<div class="focus-head">'+act('go:vocab','‹ Thư viện','btn secondary')+'<h1>Phiên học</h1><span class="pill">'+s.done.length+'/'+s.items.length+'</span></div>';
 if(!x)return header+'<section class="panel session-finished"><div class="empty-symbol">'+isax('check')+'</div><h2>Hoàn thành phiên học!</h2><p>'+s.done.length+' thẻ đã được ôn/học. Lịch ôn tiếp theo đã được lưu.</p>'+act('go:recall','Kiểm tra Vocabulary Recall','btn full')+act('go:dashboard','Về trang chủ','btn secondary full')+act('go:vocab','Về thư viện','btn secondary full')+(undoRecord?act('undoGrade','Hoàn tác','plain'):'')+'</section>';
 const queue='<aside class="panel session-queue"><h2>Danh sách phiên học</h2><ul>'+s.items.map(id=>'<li class="'+(id===x[0]?'current':'')+'">'+(s.done.includes(id)?isax('check'):id===x[0]?isax('right'):'·')+' <span lang="en">'+(['listening','reverse'].includes(s.mode)&&!s.done.includes(id)?'Từ '+(s.items.indexOf(id)+1):esc(id))+'</span>'+(s.done.includes(id)?'<button data-action="peek:'+esc(id)+'" class="plain">Xem</button>':'')+'</li>').join('')+'</ul><div id="queue-peek"></div></aside>';
 return '<div class="focus-study">'+header+bar(pct(s.done.length,s.items.length))+'<div class="focus-layout">'+queue+'<section class="panel focus-card">'+wordCard(x,true)+'<div class="study-actions">'+(flashFlip?'<div class="grade-grid">'+act('grade:again','‹ Chưa nhớ','btn grade-again')+act('grade:easy','Rất dễ','btn secondary')+act('grade:good','Đã nhớ ›','btn grade-good')+'</div><p class="small muted">'+(state.preferences.swipe?'Vuốt trái: Chưa nhớ · Vuốt phải: Đã nhớ':'Chọn mức độ ghi nhớ')+'</p>':'<p class="small muted">Hãy thử tự nhớ trước khi lật thẻ.</p>')+(undoRecord?act('undoGrade','Hoàn tác','plain'):'')+'</div></section></div></div>';
}
async function saveResume(patch,{repaint=true}={}){
 clearTimeout(resumeTimer);const previous=resumeDraft||state.vocabResume;resumeDraft=null;
 const ok=await update(s=>{s.vocabResume={...s.vocabResume,...previous,...patch}},'',false);
 if(ok){flashFlip=false;if(repaint)render({preserve:true})}return ok;
}
function searchResume(query){
 resumeDraft={...(resumeDraft||state.vocabResume),query,word:null};flashFlip=false;libraryPage=0;clearTimeout(resumeTimer);
 $('#flash-stage').innerHTML=libraryStage();$('#filter-count').textContent=flashList().length+' thẻ';$('#filter-description').textContent=filterDescription();
 resumeTimer=setTimeout(async()=>{if(resumeDraft){const patch=resumeDraft;await saveResume(patch,{repaint:false})}},350);
}
async function moveCard(step){
 const list=flashList();if(!list.length)return;
 const i=list.indexOf(currentWord(list)),x=list[(i+step+list.length)%list.length];await saveResume({word:x[0]});
}
async function startSession(mode='daily',arg=10){
 const current=state.session?.date===today()&&state.session.done.length<state.session.items.length;
 if(current&&mode==='daily'){flashFlip=false;go('session');return}
 if(current&&!confirm('Bắt đầu phiên khác? Các đánh giá đã lưu được giữ, danh sách phiên hiện tại sẽ được thay thế.'))return;
 const ids=mode==='custom'?[...selectedWords]:mode==='difficult'?[...new Set([...state.recallHistory.filter(r=>['wrong','skipped'].includes(r.result)).map(r=>r.word),...progressModel.due(state)])]:mode==='reverse'||mode==='listening'?state.known:flashList().map(v=>v[0]);
 if(await update(s=>{const p=mode==='daily'?progressModel.sessionPlan(s):progressModel.buildSession(s,ids.slice(0,mode==='custom'?150:Number(arg)||10),today(),mode);if(!p){toast('Không có từ phù hợp.');return false}s.session=p},'',false)){flashFlip=false;go('session');if(state.preferences.autoSpeak||mode==='listening')speakWord(state.session.word)}
}
function speakWord(word){
 if(!('speechSynthesis' in window)||!('SpeechSynthesisUtterance' in window)){toast('Thiết bị chưa hỗ trợ phát âm.');return}
 speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(word);u.lang=state.voice;u.rate=state.rate;const voice=speechSynthesis.getVoices().find(x=>x.lang===state.voice);if(voice)u.voice=voice;
 u.onstart=()=>toast('Đang phát âm…');u.onerror=e=>{if(!['interrupted','canceled'].includes(e.error))toast('Không thể phát âm trên thiết bị này.')};speechSynthesis.speak(u);
}
async function vocabAction(cmd,arg){
 switch(cmd){
 case 'sessionStart':await startSession();break;
 case 'quick':await startSession('quick',Number(arg));break;
 case 'custom':await startSession('custom');break;
 case 'difficult':case 'reverse':case 'listening':await startSession(cmd);break;
 case 'peek':{const v=wordIndex.get(arg);if(v&&state.session?.done.includes(arg)&&$('#queue-peek'))$('#queue-peek').textContent=v[0]+' — '+v[2];break}
 case 'grade':{if(activePage!=='session'||!flashFlip||!state.session)return true;const id=state.session.word;const success=await update(d=>progressModel.markSession(d,id,arg),'',false,false,{undo:true,expectedRevision:state.revision});if(!success){toast('Phiên đã thay đổi hoặc đã đạt mục tiêu từ mới. Hãy mở lại phiên học.');render({preserve:true})}if(success){flashFlip=false;render({preserve:true,focusCard:true});if(state.session&&state.session.done.length<state.session.items.length&&(state.preferences.autoSpeak||state.session.mode==='listening'))speakWord(state.session.word)}break}
 case 'flashReset':libraryPage=0;await saveResume({group:'all',type:'all',subset:'all',query:'',word:null});break;
 case 'reviewAll':libraryPage=0;await saveResume({group:'all',type:'all',subset:'todo',query:'',word:null});break;
 case 'flashFilter':libraryPage=0;await saveResume({subset:arg,word:null});break;
 case 'vocabJump':{if(!wordIndex.has(arg))return true;libraryMode='card';if(await saveResume({group:'all',type:'all',subset:'all',query:'',word:arg},{repaint:false})){flashFlip=false;go('vocab')}break}
 case 'flip':flashFlip=!flashFlip;render({preserve:true,focusCard:true});break;
 case 'flashPrev':await moveCard(-1);break;
 case 'flashNext':await moveCard(1);break;
 case 'flashKnown':{const list=flashList(),i=list.indexOf(currentWord(list)),was=state.known.includes(arg);if(await update(s=>{if(s.known.includes(arg)!==was)return false;progressModel.markWord(s,arg);if(s.vocabResume.subset!=='all')s.vocabResume.word=(list[i+1]||list[0])?.[0]||null},was?'Đã đưa về nhóm chưa nhớ.':'Đã ghi nhớ từ!')){flashFlip=false;render({preserve:true})}break}
 case 'library':libraryMode=arg;flashFlip=false;render({preserve:true});break;
 case 'meanings':showMeanings=!showMeanings;render({preserve:true});break;
 case 'listPage':libraryPage=Math.max(0,libraryPage+Number(arg));render({preserve:true});break;
 case 'selectClear':selectedWords.clear();render({preserve:true});break;
 case 'listOpen':libraryMode='card';await saveResume({word:arg});break;
 case 'recallSelected':await beginRecall([...selectedWords],selectedWords.size);break;
 case 'recallStart':await beginRecall(recallGroup==='all'?null:V.filter(v=>v[4].groups.includes(recallGroup)).map(v=>v[0]),recallLength);break;
 case 'recallNew':if(!state.recall||state.recall.index>=state.recall.items.length||confirm('Tạo phiên Recall mới? Các lượt đã kiểm tra vẫn được giữ.')){const id=state.recall?.id;if(await update(s=>{if(s.recall?.id!==id)return false;s.recall=null})){recallDraft='';render({preserve:true})}}break;
 case 'recallHint':{const r=state.recall;if(r&&await update(s=>{if(!s.preferences.recallHints||s.recall?.id!==r.id||s.recall.index!==r.index||s.recall.results.length!==s.recall.index)return false;s.recall.hint=true})){render({preserve:true});$('#recall-answer')?.focus()}break}
 case 'recallSkip':await submitRecall(true);break;
 case 'recallNext':await advanceRecall();break;
 case 'recallRetry':await beginRecall(state.recall?.results.filter(r=>['wrong','skipped'].includes(r.result)).map(r=>r.word)||[],1804);break;
 case 'speak':speakWord(arg);break;
 default:return false;
 }return true;
}
