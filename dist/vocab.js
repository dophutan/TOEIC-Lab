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
let flashFlip=false,filterOpen=null;
function searchWords(q){q=cleanText(q.trim().slice(0,200));if(!q)return [];return indexed.filter(x=>x.search.includes(q)).sort((a,b)=>Number(b.key===q)-Number(a.key===q)||Number(b.key.startsWith(q))-Number(a.key.startsWith(q))).map(x=>x.v)}
function flashList(r=state.vocabResume){
 const known=new Set(state.known), items=r.query.trim()?searchWords(r.query):V;
 return items.filter(v=>(r.subset==='all'||known.has(v[0])===(r.subset==='known'))&&(r.group==='all'||v[4].groups.includes(r.group))&&(r.type==='all'||v[1].split('/').includes(r.type)));
}
function currentWord(list=flashList()){return list.find(x=>x[0]===state.vocabResume.word)||list[0]}
function vocabularyType(v){return v.includes('adj.')?'adj':v.includes('adv.')?'adv':v.startsWith('n.')?'noun':v.includes('v.')?'verb':'neutral'}
function wordTag(x){const label=VOCAB_TYPES.find(v=>v[0]===x[1])?.[1];return '<span class="word-tag '+vocabularyType(x[1])+'">'+esc(x[1]==='phrase'||x[1]==='trans.'||x[1]==='conj.'?label:x[1])+'</span>'}
function wordCard(x,session=false,position=''){
 const meta=x[4], tag=wordTag(x), reveal=flashFlip;
 return '<div class="between flash-top"><span class="muted small" id="card-position" aria-live="polite">'+(session?'Phiên học hôm nay':position)+'</span>'+tag+'</div>'+
 '<button type="button" class="flashcard '+(reveal?'revealed':'')+'" data-action="flip" aria-pressed="'+reveal+'" aria-label="'+esc((reveal?'Ẩn nghĩa: ':'Lật thẻ: ')+x[0])+'"><span class="flash-label">'+(reveal?'NGHĨA & CÁCH DÙNG':'TỪ VỰNG')+'</span><span class="flash-word" lang="en">'+esc(x[0])+'</span>'+(meta.ipa?'<span class="flash-ipa" lang="en">'+esc(meta.ipa)+'</span>':'')+
 (reveal?'<span class="flash-meaning">'+esc(x[2])+'</span>'+(meta.usage?'<span class="small muted">'+esc(meta.usage)+'</span>':'')+(x[3]?'<span class="flash-example" lang="en">'+esc(x[3])+'</span>':'<span class="small muted">Chưa có ví dụ trong bộ dữ liệu.</span>'):'<span class="muted small">Chạm để lật thẻ</span>')+'</button>'+
 '<div class="flash-utilities">'+act('speak:'+x[0],'♪ Phát âm','btn secondary','aria-label="Phát âm từ vựng"')+act('flip',isax(reveal?'eye-off':'repeat')+(reveal?'Ẩn nghĩa':'Lật thẻ'),'btn secondary')+'</div>';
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
function vocab(){
 const r=state.vocabResume,groupOptions=VOCAB_GROUPS.map(([id,t])=>'<option value="'+id+'" '+(r.group===id?'selected':'')+'>'+esc(t)+' ('+groupCounts[id]+')</option>').join('');
 const filtered=flashList(),active=[r.group!=='all'?groupName(r.group):'',r.type!=='all'?(VOCAB_TYPES.find(x=>x[0]===r.type)?.[1]||r.type):'',r.subset!=='all'?(r.subset==='known'?'Đã nhớ':'Chưa nhớ'):'',r.query?'“'+r.query+'”':''].filter(Boolean);
 const existing=state.session&&state.session.date===today()&&state.session.done.length<state.session.items.length;
 return title('Từ vựng','Tra cứu, ghi nhớ và ôn tập từng ngày.',pill(state.known.length+'/'+V.length+' đã nhớ'))+
 '<section class="panel session-banner"><div><h2>'+ (existing?'Tiếp tục phiên học':'Phiên học hôm nay')+'</h2><p class="muted small">'+(existing?state.session.done.length+'/'+state.session.items.length+' thẻ đã học':Math.max(0,state.vocabDaily-(state.days[today()]?.words||0))+' từ mới theo mục tiêu · '+progressModel.due(state).length+' từ cần ôn')+'</p></div>'+act('sessionStart',existing?'Tiếp tục ›':'Bắt đầu học ›','btn')+'</section>'+
 '<div class="vocab-layout"><section class="panel vocab-session"><details class="vocab-filter-panel" '+((filterOpen??!matchMedia('(max-width:639px)').matches)?'open':'')+'><summary><span>Tra cứu & bộ lọc <small id="filter-count">'+filtered.length+' thẻ</small></span>'+isax('down')+'</summary><label class="vocab-search-label"><span>Tìm từ vựng</span><input id="vocab-search" type="search" maxlength="200" placeholder="Từ tiếng Anh hoặc nghĩa..." aria-label="Tìm từ vựng" autocomplete="off" value="'+esc(r.query)+'"></label><div class="vocab-filter-grid"><label class="vocab-type-label">Nhóm từ<select id="vocab-group" aria-label="Lọc nhóm từ vựng">'+groupOptions+'</select></label><label class="vocab-type-label">Loại từ<select id="vocab-type" aria-label="Lọc loại từ">'+VOCAB_TYPES.map(([v,t])=>'<option value="'+v+'" '+(r.type===v?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label></div><div class="filterbar" role="group" aria-label="Lọc tiến độ">'+[['all','Tất cả'],['todo','Chưa nhớ'],['known','Đã nhớ']].map(([v,t])=>act('flashFilter:'+v,t,'filter '+(r.subset===v?'active':''),'aria-pressed="'+(r.subset===v)+'"')).join('')+'</div>'+act('flashReset','Xóa bộ lọc','plain')+'</details><p id="filter-description" class="small muted active-filters">'+esc(active.join(' · ')||'Toàn bộ từ vựng')+'</p><div id="flash-stage">'+flashStage()+'</div></section><aside class="panel vocab-progress" id="vocab-progress">'+vocabProgress()+'</aside></div>';
}
function sessionView(){
 const s=state.session;
 if(!s||s.date!==today())return '<div class="focus-head">'+act('go:vocab','‹ Thư viện','btn secondary')+'<h1>Phiên học</h1></div>'+empty('vocab','Bạn đã sẵn sàng?','Tạo phiên học theo mục tiêu và các từ đến hạn ôn.',act('sessionStart','Bắt đầu học','btn full'));
 const remaining=s.items.filter(x=>!s.done.includes(x)),x=wordIndex.get(remaining.includes(s.word)?s.word:remaining[0]);
 const header='<div class="focus-head">'+act('go:vocab','‹ Thư viện','btn secondary')+'<h1>Phiên học</h1><span class="pill">'+s.done.length+'/'+s.items.length+'</span></div>';
 if(!x)return header+'<section class="panel session-finished"><div class="empty-symbol">'+isax('check')+'</div><h2>Hoàn thành phiên học!</h2><p>'+s.done.length+' thẻ đã được ôn/học. Lịch ôn tiếp theo đã được lưu.</p>'+act('go:dashboard','Về trang chủ','btn full')+act('go:vocab','Về thư viện','btn secondary full')+'</section>';
 return '<div class="focus-study">'+header+'<div class="between small muted"><span>'+s.done.length+' / '+s.items.length+' thẻ</span><span>'+(s.fresh.includes(x[0])?'Từ mới':'Từ cần ôn')+'</span></div>'+bar(pct(s.done.length,s.items.length))+'<section class="panel focus-card">'+wordCard(x,true)+(flashFlip?'<div class="grade-grid">'+act('grade:again','Chưa nhớ','btn secondary')+act('grade:good','Đã nhớ','btn')+act('grade:easy','Rất dễ','btn secondary')+'</div><p class="small muted">Chưa nhớ: lặp lại trong phiên · Đã nhớ: lên lịch ôn · Rất dễ: giãn lịch</p>':'<p class="small muted">Hãy thử tự nhớ nghĩa trước khi lật thẻ.</p>')+'</section></div>';
}
function saveResume(patch,{repaint=true}={}){
 const ok=update(s=>{s.vocabResume={...s.vocabResume,...patch}},'',false);
 if(ok){flashFlip=false;if(repaint)render({preserve:true})}return ok;
}
function moveCard(step){
 const list=flashList();if(!list.length)return;
 const i=list.indexOf(currentWord(list)),x=list[(i+step+list.length)%list.length];saveResume({word:x[0]});
}
function startSession(){
 if(state.session?.date===today()&&state.session.items.length>state.session.done.length){flashFlip=false;go('session');return}
 const plan=progressModel.sessionPlan(state);if(!plan){toast('Đã đạt mục tiêu hôm nay, chưa có từ đến hạn ôn. Hãy ôn thêm trong thư viện.');if(activePage!=='vocab')go('vocab');return}
 if(update(s=>s.session=plan,'',false)){flashFlip=false;go('session')}
}
function speakWord(word){
 if(!('speechSynthesis' in window)||!('SpeechSynthesisUtterance' in window)){toast('Thiết bị chưa hỗ trợ phát âm.');return}
 speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(word);u.lang=state.voice;u.rate=state.rate;const voice=speechSynthesis.getVoices().find(x=>x.lang===state.voice);if(voice)u.voice=voice;
 u.onstart=()=>toast('Đang phát âm…');u.onerror=e=>{if(!['interrupted','canceled'].includes(e.error))toast('Không thể phát âm trên thiết bị này.')};speechSynthesis.speak(u);
}
function vocabAction(cmd,arg){
 switch(cmd){
 case 'sessionStart':startSession();break;
 case 'grade':{if(activePage!=='session'||!flashFlip)return true;const s=state.session;if(!s)return true;const id=s.word;if(update(d=>progressModel.markSession(d,id,arg),'',false)){flashFlip=false;render({preserve:true,focusCard:true})}break}
 case 'flashReset':saveResume({group:'all',type:'all',subset:'all',query:'',word:null});break;
 case 'reviewAll':saveResume({group:'all',type:'all',subset:'todo',query:'',word:null});break;
 case 'flashFilter':saveResume({subset:arg,word:null});break;
 case 'vocabJump':{if(!wordIndex.has(arg))return true;if(saveResume({group:'all',type:'all',subset:'all',query:'',word:arg},{repaint:false})){flashFlip=false;go('vocab')}break}
 case 'flip':flashFlip=!flashFlip;render({preserve:true,focusCard:true});break;
 case 'flashPrev':moveCard(-1);break;
 case 'flashNext':moveCard(1);break;
 case 'flashKnown':{const list=flashList(),i=list.indexOf(currentWord(list)),was=state.known.includes(arg);if(update(s=>{progressModel.markWord(s,arg);if(s.vocabResume.subset!=='all')s.vocabResume.word=(list[i+1]||list[0])?.[0]||null},was?'Đã đưa về nhóm chưa nhớ.':'Đã ghi nhớ từ!')){flashFlip=false;render({preserve:true})}break}
 case 'speak':speakWord(arg);break;
 default:return false;
 }return true;
}
