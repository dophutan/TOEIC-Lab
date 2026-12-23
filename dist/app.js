'use strict';
// Application shell: routing, shared UI, persistence, dashboard and settings.
const $=s=>document.querySelector(s), L=LESSONS,Q=QUESTIONS,V=VOCAB;
const FEATURES=Object.freeze({part5:false});
const PART5_ROUTES=new Set(['practice','quiz','result','mistakes','saved']);
const ROUTES=new Set(['dashboard','grammar','word','lesson','vocab','session','recall','analytics','settings','exercises','exercise','exercise-results','mistake-book',...PART5_ROUTES]);
const progressModel=ToeicCore.model(L,V,Q,EXERCISE_BANK);
study=progressModel.studyModel;
const boot={state:ToeicCore.fresh(),notice:''};
let autoFlipTimer=null;
let recovery=false,ready=false,mutationBusy=false,importGeneration=0,importRevision=null,undoRecord=null,renderedDate=ToeicCore.date();
let state=boot.state,activePage='',activeId=null,toastTimer=null,quiz=null,result=null,practiceTopic='all',pendingImport=null,swipeStart=null,suppressFlipUntil=0;
const catalogFilters={grammar:{level:'all',progress:'all',query:''},word:{level:'all',progress:'all',query:''}};
const cats={grammar:'Ngữ pháp',word:'Từ loại'};
const allNavs=[['dashboard','home','Tổng quan'],['grammar','grammar','Ngữ pháp'],['word','word','Từ loại'],['vocab','vocab','Từ vựng'],['exercises','edit','Bài tập'],['practice','edit','Luyện Part 5']];
const allPersonals=[['mistake-book','review','Lỗi sai'],['mistakes','review','Sổ tay lỗi sai'],['saved','bookmark','Đã lưu'],['analytics','chart','Thống kê'],['settings','settings','Cài đặt']];
const navs=allNavs.filter(x=>FEATURES.part5||!PART5_ROUTES.has(x[0])),personals=allPersonals.filter(x=>FEATURES.part5||!PART5_ROUTES.has(x[0]));
const today=ToeicCore.date;
function day(){return progressModel.day(state)}
const norm=cleanText;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function toast(t){const el=$('#toast');el.textContent=t;el.classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('visible'),4000)}
// All mutations are serialized across tabs using the origin-scoped Web Lock.
// Without a safe lock, keep progress read-only rather than risk last-write-wins.
async function locked(fn){if(!navigator.locks){toast('Trình duyệt chưa hỗ trợ khóa lưu tiến độ an toàn. Hãy dùng Safari hoặc Chrome mới.');return false}return navigator.locks.request(ToeicCore.KEY,{mode:'exclusive'},fn)}
async function update(change,message='',report=true,backup=false,options={}){
 if(!ready||mutationBusy){if(ready)toast('Đang lưu thay đổi, vui lòng thử lại.');return false}mutationBusy=true;
 try{return await locked(()=>{
   const current=progressModel.read(localStorage,{migrate:false});
   if(current.locked&&!options.recover){recovery=true;state=current.state;render({preserve:true});toast('Dữ liệu đang ở chế độ phục hồi.');return false}
   if(!current.locked&&current.state.epoch!==state.epoch){state=current.state;undoRecord=null;render({preserve:true});toast('Tiến độ đã được thay thế ở tab khác. Hãy thử lại.');return false}
   if(options.expectedRevision!==undefined&&current.state.revision!==options.expectedRevision){state=current.state;pendingImport=null;undoRecord=null;flashFlip=false;render({preserve:true});toast('Tiến độ đã thay đổi ở tab khác. Hãy thử lại.');return false}
   const before=current.state,next=ToeicCore.copy(before);
   try{if(change(next)===false){const stale=state.revision!==before.revision;state=before;if(stale){undoRecord=null;flashFlip=false;render({preserve:true});toast('Phiên học đã được cập nhật ở tab khác. Hãy thử lại.')}return false}}catch(e){toast('Không thể cập nhật tiến độ.');return false}
   progressModel.limitDaily(next);next.revision=before.revision+1;
   if(!progressModel.write(localStorage,next,{backup,recover:options.recover,expectedRaw:current.raw})){toast('Không thể lưu tiến độ. Dữ liệu trước đó được giữ nguyên.');return false}
   state=next;recovery=false;undoRecord=options.undo?{before,revision:next.revision,epoch:next.epoch}:null;
   if(message&&report)toast(message);return true
 })}catch(e){toast('Không thể lưu tiến độ an toàn.');return false}finally{mutationBusy=false;setTimeout(syncState,0)}
}
async function undoGrade(){
 const record=undoRecord;if(!record)return toast('Không còn thao tác có thể hoàn tác.');
 if(await update(s=>{if(s.revision!==record.revision||s.epoch!==record.epoch||renderedDate!==today())return false;const stamp={...s.wordStamp};const changed=Object.keys(stamp).filter(id=>stamp[id]!==record.before.wordStamp[id]);Object.assign(s,ToeicCore.copy(record.before));for(const id of changed)s.wordStamp[id]=Math.max(Date.now(),stamp[id]+1);},'Đã hoàn tác đánh giá.',true,false,{expectedRevision:record.revision})){flashFlip=false;render({preserve:true})}
}
function refreshDate(){const k=today();if(renderedDate===k)return false;renderedDate=k;flashFlip=false;undoRecord=null;if(ready){render({preserve:true});toast('Ngày học mới đã bắt đầu. Tiến độ trước đó được giữ lại.')}return true}
function syncState(){if(!ready||mutationBusy)return;const cur=progressModel.read(localStorage,{migrate:false});if(cur.locked||cur.state.revision!==state.revision||cur.state.epoch!==state.epoch||recovery!==!!cur.locked){state=cur.state;recovery=!!cur.locked;undoRecord=null;pendingImport=null;importGeneration++;flashFlip=false;render({preserve:true});if(recovery)toast(cur.notice)}}
const act=(a,label,cls='btn',extra='')=>'<button type="button" class="'+cls+'" data-action="'+esc(a)+'" '+extra+'>'+iconLabel(label)+'</button>';
const go=p=>{if(location.hash.slice(1)===p){render({preserve:true});return}location.hash=p};
function route(){return (location.hash.slice(1)||'dashboard').split('/')}
function count(cat){return L.filter(x=>x.cat===cat).length}
function done(cat){return L.filter(x=>x.cat===cat&&state.completed.includes(x.id)).length}
function pct(a,b){return b?Math.max(0,Math.min(100,Math.round(100*a/b))):0}
function allCount(){return state.attempts.reduce((a,x)=>a+x.total,0)}
function allCorrect(){return state.attempts.reduce((a,x)=>a+x.correct,0)}
function misses(){return Object.keys(state.mistakes).filter(id=>Q.some(q=>q.id===id))}
function streak(){return progressModel.streak(state)}
function bar(n){n=Math.max(0,Math.min(100,Number(n)||0));return '<div class="progress" role="progressbar" aria-label="Tiến độ" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+n+'"><div style="width:'+n+'%"></div></div>'}
function pill(s,style=''){return '<span class="pill '+style+'">'+iconLabel(esc(s))+'</span>'}
function title(t,sub,other=''){return '<div class="page-head between"><div><h1 tabindex="-1">'+t+'</h1><p>'+sub+'</p></div>'+other+'</div>'}
function empty(symbol,h,p,button=''){return '<div class="panel empty"><div class="empty-symbol" aria-hidden="true">'+isax(symbol)+'</div><h2>'+h+'</h2><p>'+p+'</p>'+button+'</div>'}
function applyTheme(){document.body.classList.toggle('dark',state.theme==='dark');document.body.classList.toggle('part5-enabled',FEATURES.part5);const el=$('#theme-current');if(el)el.textContent=state.theme==='dark'?'Tối':'Sáng';const control=$('header [data-action="theme"]'),name=state.theme==='dark'?'sun':'moon';if(control&&control.querySelector('svg')?.dataset.isax!==name)control.innerHTML=isax(name)}
let navKey='';
function nav(){
 const [p,id]=route(),current=p==='lesson'?(L.find(x=>x.id===id)?.cat||'grammar'):['session','recall'].includes(p)?'vocab':['exercise','exercise-results'].includes(p)?'exercises':p==='quiz'||p==='result'?'practice':p;
 if(navKey!==current){const make=(arr,mobile=false)=>arr.map(([key,icon,name])=>'<a href="#'+key+'" class="nav-item '+(current===key?'active':'')+'" '+(current===key?'aria-current="page"':'')+'><span class="nav-icon" aria-hidden="true">'+isax(icon)+'</span><span class="nav-name">'+(mobile&&key==='dashboard'?'Trang chủ':name)+'</span></a>').join('');
 $('#nav').innerHTML=make(navs);$('#personal-nav').innerHTML=make(personals);$('#bottom-nav').innerHTML=make([...navs,...personals.filter(x=>x[0]==='analytics')],true);navKey=current}
 $('#side-goal').innerHTML=esc(state.goal)+' <small>/ 990</small>';
 $('#breadcrumb').textContent=[...navs,...personals].find(x=>x[0]===current)?.[2]||'Học tập';
 applyTheme();
}
function stat(label,val,desc,icon,gold=false){return '<div class="panel stat"><div class="stat-top">'+label+'<span class="stat-icon '+(gold?'amber':'')+'" aria-hidden="true">'+isax(icon)+'</span></div><div class="stat-value">'+val+'</div><div class="stat-caption">'+desc+'</div></div>'}
function last7(){return Array.from({length:7},(_,i)=>{let d=new Date();d.setDate(d.getDate()-6+i);return {date:today(d),label:['CN','T2','T3','T4','T5','T6','T7'][d.getDay()],num:d.getDate(),record:state.days[today(d)]||{}}})}
function nextLesson(){return L.find(x=>x.id===state.lastLesson&&!state.completed.includes(x.id))||L.find(x=>!state.completed.includes(x.id))}
function dashboard(){
 if(FEATURES.part5)return dashboardPart5();
 const next=nextLesson(),d=state.days[today()]||{},summary=progressModel.sessionSummary(state);
 const courses=[['grammar','grammar','Ngữ pháp','Nắm chắc cấu trúc câu',done('grammar'),count('grammar')],['word','word','Từ loại','Nhận diện vị trí từ loại',done('word'),count('word')],['vocab','vocab','Từ vựng','Flashcard, phát âm, ôn tập',state.known.length,V.length]];
 const course=([key,ico,name,sub,n,total])=>'<a href="#'+key+'" class="learning-card"><span class="course-image '+(key==='word'?'gold':key==='vocab'?'purple':'')+'" aria-hidden="true">'+isax(ico)+'</span><div class="course-info"><h3>'+name+'</h3><p>'+sub+'</p>'+bar(pct(n,total))+'<small>'+n+' / '+total+' '+(key==='vocab'?'từ đã nhớ':'bài hoàn thành')+'</small></div><span class="course-arrow" aria-hidden="true">'+isax('right')+'</span></a>';
 const goal=(label,n,total,action,unit)=>'<div class="daily-goal"><div class="between"><b>'+label+'</b><span class="goal-count">'+n+'/'+total+' '+unit+'</span></div>'+bar(pct(n,total))+act(action,n>=total?'Ôn thêm':'Học ngay','btn secondary full')+'</div>';
 return '<div class="page-head"><h1 tabindex="-1">Học TOEIC mỗi ngày</h1><p>Tiếp tục lộ trình học của bạn.</p></div><section class="hero"><div><div class="eyebrow">'+(next?cats[next.cat]+' · '+next.level:'HOÀN THÀNH LỘ TRÌNH')+'</div><h2>'+esc(next?next.title:'Bạn đã hoàn thành 25 bài học!')+'</h2><p>'+esc(next?next.summary:'Ôn lại kiến thức đã học hoặc tiếp tục với phiên từ vựng.')+'</p>'+act(next?'lesson:'+next.id:'go:grammar',next?'Tiếp tục học ›':'Ôn lại ngữ pháp ›','btn lime')+'</div><div class="hero-art"><div class="hero-rings"><span class="mark"></span><div><strong>'+esc(state.goal)+'</strong><small>Mục tiêu TOEIC</small></div></div></div></section>'+
 studyBanner(summary,true)+'<section class="panel recall-entry dashboard-recall"><div><h2>Vocabulary Recall</h2><p class="small muted">Nhìn nghĩa Việt · kiểm tra '+state.known.length+' từ đã nhớ</p></div>'+act('go:recall','Ôn từ đã nhớ','btn')+'</section>'+
 studyDashboard()+'<div class="stats learning-stats">'+stat('Bài đã học',state.completed.length+'/'+L.length,'Đã học (gồm cũ)','grammar')+stat('Từ đã nhớ',state.known.length+'/'+V.length,'Tiến độ từ vựng','vocab')+stat('Chuỗi học',streak()+' ngày','Duy trì mỗi ngày','streak',true)+'</div><div class="dash-grid"><div class="stack"><section class="panel"><div class="section-head"><h2>Chuyên mục học tập</h2></div><div class="learning-list">'+courses.map(course).join('')+'</div></section></div><div class="stack"><section class="panel"><div class="section-head between"><h2>Mục tiêu hôm nay</h2>'+act('go:settings','Chỉnh sửa','plain')+'</div>'+goal('Hoàn thành bài học',d.lessons||0,state.learnDaily,(d.lessons||0)>=state.learnDaily?'go:grammar':next?'lesson:'+next.id:'go:grammar','bài')+goal('Ghi nhớ từ mới',d.words||0,state.vocabDaily,summary.plan?'sessionStart':'go:vocab','từ')+'<div class="week">'+last7().map(x=>'<div class="day '+(progressModel.active(x.record)?'done ':'')+(x.date===today()?'today':'')+'">'+x.label+'<b>'+(progressModel.active(x.record)?isax('check'):x.num)+'</b></div>').join('')+'</div></section><section class="panel"><div class="section-head between"><h2>Hoạt động tuần</h2>'+act('go:analytics','Chi tiết','plain')+'</div>'+learningActivity()+'</section></div></div>';
}
function learningActivity(){
 const days=last7(),max=Math.max(1,...days.flatMap(x=>[x.record.lessons||0,x.record.words||0,x.record.reviews||0]));
 return '<div class="activity-bars learning-bars" aria-label="Hoạt động 7 ngày">'+days.map(x=>'<div><div class="bar-pair" title="'+esc((x.record.lessons||0)+' bài; '+(x.record.words||0)+' từ mới; '+(x.record.reviews||0)+' ôn')+'">'+[['',x.record.lessons||0],['vocab-bar',x.record.words||0],['review-bar',x.record.reviews||0]].map(([cls,n])=>'<span class="'+cls+'" style="height:'+Math.round(n/max*76)+'px" aria-hidden="true"></span>').join('')+'</div><small>'+x.label+'</small><span class="chart-number">'+(x.record.lessons||0)+'/'+(x.record.words||0)+'/'+(x.record.reviews||0)+'</span></div>').join('')+'</div><div class="activity-legend"><span><i></i> Bài</span><span><i></i> Từ mới</span><span><i></i> Ôn</span></div>';
}
function groupStats(){return '<details class="panel group-stats"><summary>Tiến độ theo nhóm '+isax('down')+'</summary>'+VOCAB_GROUPS.filter(([id])=>id!=='all').map(([id,t])=>{const list=V.filter(v=>v[4].groups.includes(id)),n=list.filter(v=>state.known.includes(v[0])).length;return '<div class="bar-row"><span>'+esc(t)+'</span><b>'+n+'/'+list.length+'</b>'+bar(pct(n,list.length))+'</div>'}).join('')+'</details>'}
function monthlyStats(){const dates=Array.from({length:30},(_,i)=>{const d=new Date();d.setDate(d.getDate()-i);return today(d)}),sum=key=>dates.reduce((n,d)=>n+(state.days[d]?.[key]||0),0),recall=state.recallHistory.filter(r=>dates.includes(r.date));return '<section class="panel recall-stats"><h2>30 ngày gần nhất</h2><div class="recall-metrics"><span><b>'+sum('words')+'</b>Từ mới</span><span><b>'+sum('reviews')+'</b>Mục ôn</span><span><b>'+recall.length+'</b>Lượt Recall</span></div></section>'}
function recallStats(){const records=state.recallHistory,correct=records.filter(r=>r.result==='correct').length,hinted=records.filter(r=>r.result==='hinted').length,wrong=records.filter(r=>['wrong','skipped'].includes(r.result)).length;return '<section class="panel recall-stats"><h2>Vocabulary Recall</h2><div class="recall-metrics"><span><b>'+correct+'</b>Đúng độc lập</span><span><b>'+hinted+'</b>Đúng có gợi ý</span><span><b>'+wrong+'</b>Sai / bỏ qua</span></div><p class="small muted">Tỷ lệ đúng độc lập: '+pct(correct,records.length)+'% · '+records.length+' lượt kiểm tra</p>'+act('go:recall','Ôn từ đã nhớ','btn secondary full')+'</section>'}
function analytics(){
 if(FEATURES.part5)return analyticsPart5();
 return title('Thống kê học tập','Tiến độ bài học, từ mới và ôn tập.')+'<div class="stats learning-stats">'+stat('Bài học',state.completed.length+'/'+L.length,'Đã hoàn thành','grammar')+stat('Từ vựng',state.known.length+'/'+V.length,'Đã ghi nhớ','vocab')+stat('Chuỗi học',streak()+' ngày','Duy trì mỗi ngày','streak',true)+'</div><div class="grid2"><section class="panel"><h2>Tiến độ chuyên mục</h2>'+[['Ngữ pháp',done('grammar'),count('grammar')],['Từ loại',done('word'),count('word')],['Từ vựng',state.known.length,V.length]].map(([t,n,total])=>'<div class="bar-row"><span>'+t+'</span><b>'+n+'/'+total+'</b>'+bar(pct(n,total))+'</div>').join('')+'</section><section class="panel"><h2>Hoạt động tuần</h2>'+learningActivity()+'</section></div>'+recallStats()+studyAnalytics()+monthlyStats()+groupStats()+'<section class="panel" style="margin-top:18px"><h2>Lịch sử học 7 ngày</h2><p class="small muted">Tính lần học mới duy nhất và số mục ôn mỗi ngày.</p><div class="history-list">'+last7().reverse().map(x=>'<div class="history-row"><strong>'+esc(x.date.split('-').reverse().join('/'))+'</strong><span>'+(x.record.lessons||0)+' bài</span><span>'+(x.record.words||0)+' từ mới</span><span>'+(x.record.reviews||0)+' ôn</span></div>').join('')+'</div></section>';
}
function settingField(id,label,min,max,step,value){return '<div class="field"><label for="'+id+'">'+label+'</label><input id="'+id+'" type="number" min="'+min+'" max="'+max+'" step="'+step+'" value="'+esc(value)+'" required></div>'}
function studyPreferences(){return '<h2 style="margin-top:24px">Trải nghiệm học</h2>'+[['swipe','Vuốt đánh giá'],['autoSpeak','Tự phát âm từ mới'],['autoFlip','Tự lật thẻ sau 4 giây'],['recallSpeak','Phát âm sau khi kiểm tra Recall'],['recallAutoNext','Tự chuyển khi Recall đúng'],['recallHints','Cho phép gợi ý Recall']].map(([k,t])=>'<label class="preference"><input type="checkbox" data-pref="'+k+'" '+(state.preferences[k]?'checked':'')+'> '+t+'</label>').join('')}
function settings(){
 return title('Cài đặt','Mục tiêu, phát âm và dữ liệu học tập.')+'<div class="grid2"><section class="panel"><h2>Mục tiêu học</h2><form id="goal-form">'+settingField('goal','Điểm TOEIC mục tiêu (10–990)',10,990,5,state.goal)+settingField('learn-daily','Bài học mỗi ngày',1,25,1,state.learnDaily)+settingField('vocab-daily','Từ mới mỗi ngày',1,100,1,state.vocabDaily)+'<button type="submit" class="btn full" data-action="saveSettings">'+isax('check')+'Lưu mục tiêu</button></form><h2 style="margin-top:24px">Phát âm</h2><label class="field">Giọng đọc<select id="voice"><option value="en-US" '+(state.voice==='en-US'?'selected':'')+'>Anh-Mỹ (US)</option><option value="en-GB" '+(state.voice==='en-GB'?'selected':'')+'>Anh-Anh (UK)</option></select></label><label class="field">Tốc độ<select id="rate">'+[[.65,'Chậm'],[.85,'Vừa'],[1,'Tự nhiên'],[1.2,'Nhanh']].map(([r,t])=>'<option value="'+r+'" '+(r===state.rate?'selected':'')+'>'+t+'</option>').join('')+'</select></label>'+act('speak:Thank you for your time.','♪ Nghe thử','btn secondary full')+'<p class="small muted" style="margin-top:10px">Giọng đọc tùy trình duyệt; IPA giữ theo tài liệu gốc.</p>'+studyPreferences()+'</section><section class="panel"><h2>Giao diện & dữ liệu</h2><p style="margin:12px 0">Chế độ hiện tại: <b id="theme-current">'+(state.theme==='dark'?'Tối':'Sáng')+'</b></p>'+act('theme',isax(state.theme==='dark'?'sun':'moon')+'Đổi chế độ','btn secondary full')+'<div style="margin:12px 0">'+act('go:analytics',isax('chart')+'Xem thống kê','btn secondary full')+'</div><p class="small muted">Tiến độ lưu trên thiết bị này. Xuất JSON để chuyển sang máy khác. Nhập dữ liệu có xem trước, hợp nhất hoặc thay thế.</p><div class="data-actions">'+act('export',isax('download')+'Xuất tiến độ JSON','btn secondary full')+act('backupExport',isax('archive')+'Tải bản sao lưu gần nhất','btn secondary full')+act('backupRestore',isax('review')+'Khôi phục từ bản sao lưu','btn secondary full')+'</div><label class="field"><span>Nhập tiến độ từ JSON</span><input id="import-file" type="file" accept="application/json,.json"></label><div id="import-preview">'+importPreview()+'</div>'+act('rawExport','Tải dữ liệu gốc','btn secondary full')+act('reset',isax('trash')+'Xóa tiến độ','btn danger full')+'</section></div>';
}
function importPreview(){
 if(!pendingImport)return '';
 const s=pendingImport;
 return '<div class="import-review" role="status"><h3>Xem trước dữ liệu</h3><p>'+s.completed.length+' bài · '+s.known.length+' từ · '+s.attempts.length+' lượt làm bài cũ</p><p class="small muted">Các ID trùng/không còn tồn tại được làm sạch. Hợp nhất chọn trạng thái có thời điểm mới hơn; dữ liệu cũ thiếu thời điểm được giữ bảo thủ. Thay thế dùng dữ liệu nhập. Luôn tạo bản sao trước khi ghi.</p>'+act('importMerge','Hợp nhất tiến độ','btn full')+act('importReplace','Thay thế tiến độ','btn secondary full')+act('importCancel','Hủy','plain')+'</div>';
}
function exportJSON(raw,filename='toeic-lab-progress.json'){const blob=new Blob([raw],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function importBackup(){try{const raw=localStorage.getItem(ToeicCore.BACKUP);if(!raw){toast('Chưa có bản sao lưu.');return}importGeneration++;pendingImport=progressModel.normalize(JSON.parse(raw),true);importRevision=state.revision;$('#import-preview').innerHTML=importPreview();$('#import-preview').scrollIntoView({block:'nearest'});}catch(e){toast('Bản sao lưu không hợp lệ.')}}
async function applyImport(mode){
 if(!pendingImport)return;const imported=ToeicCore.copy(pendingImport);
 if(recovery&&mode==='merge'){toast('Hãy chọn Thay thế để phục hồi dữ liệu đang lỗi.');return}
 if(await update(s=>{const next=mode==='merge'?progressModel.merge(s,imported):{...imported,epoch:crypto.randomUUID?.()||String(Date.now())};Object.assign(s,next)},mode==='merge'?'Đã hợp nhất tiến độ.':'Đã thay thế tiến độ.',true,true,{recover:recovery,expectedRevision:importRevision})){pendingImport=null;importGeneration++;flashFlip=false;render({preserve:true})}
}
async function saveSettings(){
 const g=Number($('#goal').value),l=Number($('#learn-daily').value),v=Number($('#vocab-daily').value);
 if(!Number.isInteger(g)||g<10||g>990||g%5||!Number.isInteger(l)||l<1||l>25||!Number.isInteger(v)||v<1||v>100){toast('Nhập mục tiêu hợp lệ: 10–990 điểm (bội số 5), 1–25 bài, 1–100 từ.');return}
 if(await update(s=>{s.goal=g;s.learnDaily=l;s.vocabDaily=v},'Đã lưu mục tiêu.'))nav();
}
function focusKey(el){if(!el||!$('#view').contains(el))return null;return {id:el.id,action:el.dataset?.action,href:el.getAttribute('href'),summary:el.tagName==='SUMMARY'?[...$('#view').querySelectorAll('summary')].indexOf(el):-1}}
function restoreFocus(key){if(!key)return;const view=$('#view'),target=key.id?document.getElementById(key.id):key.action?[...view.querySelectorAll('[data-action]')].find(x=>x.dataset.action===key.action):key.href?[...view.querySelectorAll('a')].find(x=>x.getAttribute('href')===key.href):key.summary>=0?view.querySelectorAll('summary')[key.summary]:null;(target&&!target.disabled?target:view.querySelector('.flashcard')||view).focus({preventScroll:true})}
function render({preserve=false,focusCard=false}={}){
 clearTimeout(autoFlipTimer);clearSwipe();
 let [p,id]=route(),oldPage=activePage,oldId=activeId;
 if(!ROUTES.has(p)||(!FEATURES.part5&&PART5_ROUTES.has(p))||(p==='lesson'&&!L.some(x=>x.id===id))){history.replaceState(null,'','#dashboard');p='dashboard';id=null}
 const same=oldPage===p&&oldId===id,key=preserve&&same?focusKey(document.activeElement):null;
 const view=$('#view'),details=preserve&&same?[...view.querySelectorAll('details')].map(x=>x.open):null;
 if(oldPage==='recall'&&p!=='recall')clearTimeout(recallTimer);
 if(oldPage==='settings'&&p!=='settings'){importGeneration++;pendingImport=null}
 if(p==='vocab'&&same&&view.querySelector('.vocab-filter-panel'))filterOpen=view.querySelector('.vocab-filter-panel').open;
 activePage=p;activeId=id;document.body.classList.toggle('focus-mode',['session','recall','exercise'].includes(p));nav();
 let html;
 switch(p){case 'exercises':html=exerciseCenter();break;case 'exercise':html=exerciseView(id);break;case 'exercise-results':html=exerciseResults(id);break;case 'mistake-book':html=mistakeBook();break;case 'grammar':case 'word':html=catalog(p);break;case 'lesson':html=lesson(id);break;case 'vocab':html=vocab();break;case 'session':html=sessionView();break;case 'recall':html=recallView();break;case 'analytics':html=analytics();break;case 'settings':html=settings();break;case 'practice':html=setup();break;case 'quiz':html=quizView();break;case 'result':html=resultView();break;case 'mistakes':html=review();break;case 'saved':html=review(true);break;default:html=dashboard()}
 const patched=p==='recall'&&same&&patchRecallView(view,html);
 // Release the active Recall text field before replacing its DOM. This lets
 // WebKit end its editing session when Recall completes or the learner leaves.
 if(!patched&&oldPage==='recall'&&document.activeElement?.id==='recall-answer')document.activeElement.blur();
 if(!patched)view.innerHTML=(recovery?'<section class="panel recovery-alert" role="alert"><b>Chế độ phục hồi — chưa thể ghi tiến độ.</b><p>Dữ liệu gốc được giữ nguyên.</p>'+act('go:settings','Mở Cài đặt','btn secondary')+act('rawExport','Tải dữ liệu gốc','btn secondary')+'</section>':'')+html;
 if(p==='practice'){const sel=$('#topic');sel.value=practiceTopic;updatePool()}
 if(details) [...view.querySelectorAll('details')].forEach((x,i)=>{if(details[i]!==undefined)x.open=details[i]});
 else if(p==='lesson'&&matchMedia('(max-width:1023px)').matches)view.querySelector('.lesson-toc').open=false;
 document.body.classList.remove('menu-open');
 if(focusCard){(view.querySelector('.flashcard')||view).focus({preventScroll:true})}else if(key&&!(patched&&document.activeElement?.id==='recall-answer'))restoreFocus(key);
 else if(oldPage&&!same)(view.querySelector('h1')||view).focus({preventScroll:true});
 document.title=(view.querySelector('h1')?.textContent||'TOEIC Lab')+' — TOEIC Lab';
 if(p==='session'&&state.preferences.autoFlip&&!flashFlip&&state.session?.date===today()&&state.session.done.length<state.session.items.length){const word=state.session.word;autoFlipTimer=setTimeout(()=>{if(activePage==='session'&&!document.hidden&&!flashFlip&&state.session?.word===word){flashFlip=true;render({preserve:true})}},4000)}
}
async function onAction(a){
 if(refreshDate()&&a.startsWith('grade:'))return;
 const split=a.indexOf(':'),cmd=split<0?a:a.slice(0,split),arg=split<0?'':a.slice(split+1);
 if(!FEATURES.part5&&((cmd==='go'&&PART5_ROUTES.has(arg))||['start','begin','select','check','next','previous','jump','finish','bookmark','clearMistake'].includes(cmd)))return;
 if(/^ex[A-Z]/.test(cmd)){await exerciseAction(cmd,arg);return}
 switch(cmd){
 case 'go':go(arg);break;
 case 'lesson':if(L.some(x=>x.id===arg))await update(s=>{s.lastLesson=arg},'',false);go('lesson/'+arg);break;
 case 'catalogReset':{if(catalogFilters[activePage]){catalogFilters[activePage]={level:'all',progress:'all',query:''};render();$('#catalog-search')?.focus()}break}
 case 'filterLevel':case 'filterProgress':{const f=catalogFilters[activePage];if(!f)return;f[cmd==='filterLevel'?'level':'progress']=arg;render({preserve:true});break}
 case 'theme':if(await update(s=>{s.theme=s.theme==='dark'?'light':'dark'},'',false))applyTheme();break;
 case 'menu':document.body.classList.toggle('menu-open');break;
 case 'rawExport':{try{const raw=localStorage.getItem(ToeicCore.KEY+'-quarantine')||localStorage.getItem(ToeicCore.KEY+'-migration-backup')||localStorage.getItem(ToeicCore.KEY);if(raw!==null)exportJSON(raw,'toeic-lab-raw-recovery.json');else toast('Chưa có dữ liệu gốc.')}catch(e){toast('Không thể truy cập kho lưu trữ.')}break}
 case 'export':exportJSON(JSON.stringify(state,null,2));break;
 case 'backupExport':{try{const raw=localStorage.getItem(ToeicCore.BACKUP);if(!raw)toast('Chưa có bản sao lưu.');else exportJSON(raw,'toeic-lab-progress-backup.json')}catch(e){toast('Không thể mở bản sao lưu.')}break}
 case 'backupRestore':importBackup();break;
 case 'importMerge':applyImport('merge');break;
 case 'importReplace':if(confirm('Thay thế tiến độ hiện tại? Bản sao sẽ được lưu trước.'))applyImport('replace');break;
 case 'importCancel':importGeneration++;pendingImport=null;$('#import-preview').innerHTML='';break;
 case 'reset':{const rev=state.revision;if(confirm('Xóa toàn bộ tiến độ trên thiết bị? Một bản sao lưu sẽ được tạo trước.')){if(await update(s=>{Object.assign(s,ToeicCore.fresh(),{epoch:crypto.randomUUID?.()||String(Date.now())})},'Đã xóa tiến độ. Có thể khôi phục bản sao.',true,true,{recover:recovery,expectedRevision:rev})){pendingImport=null;render({preserve:true})}}break}
 case 'undoGrade':await undoGrade();break;
 default:if(!await vocabAction(cmd,arg)&&FEATURES.part5)await part5Action(cmd,arg);
 }
}
document.addEventListener('submit',e=>{if(e.target.id==='goal-form'){e.preventDefault();saveSettings()}else if(e.target.id==='recall-form'){e.preventDefault();submitRecall()}});
// Touch taps on a study flashcard must not rely on native click after a drag.
let studyTap=null,suppressUndoClickUntil=0;
// A horizontal gesture belongs to the card that existed at pointer-down.
document.addEventListener('pointerdown',e=>{
 if(activePage==='recall'&&document.activeElement?.id==='recall-answer'&&e.target.closest('#recall-form button,.recall-tools [data-action="recallHint"],.recall-tools [data-action="recallSkip"]'))e.preventDefault();
 if(e.pointerType==='touch'&&e.isPrimary&&activePage==='session'){const button=e.target.closest('.flashcard,[data-action="undoGrade"]');if(button)studyTap={id:e.pointerId,button,action:button.dataset?.action||'flip',x:e.clientX,y:e.clientY,moved:false}}
 const card=e.target.closest('.flash-wrap');
 if(!e.isPrimary||e.button!==0||!card||!['vocab','session'].includes(activePage))return;
 if(activePage==='session'&&(!state.preferences.swipe||!flashFlip))return;
 swipeStart={x:e.clientX,y:e.clientY,id:e.pointerId,card,page:activePage,axis:null};
});
function clearSwipe(){if(swipeStart?.card){swipeStart.card.style.transform='';swipeStart.card.classList.remove('swipe-good','swipe-again')}swipeStart=null}
document.addEventListener('pointercancel',e=>{if(studyTap?.id===e.pointerId)studyTap=null;if(swipeStart?.id===e.pointerId)clearSwipe()});
document.addEventListener('pointermove',e=>{
 if(studyTap?.id===e.pointerId&&Math.hypot(e.clientX-studyTap.x,e.clientY-studyTap.y)>12)studyTap.moved=true;
 const g=swipeStart;if(!g||g.id!==e.pointerId)return;
 const dx=e.clientX-g.x,dy=e.clientY-g.y;
 if(!g.axis&&Math.max(Math.abs(dx),Math.abs(dy))>12)g.axis=Math.abs(dx)>Math.abs(dy)*1.4?'x':'y';
 if(g.axis!=='x'||g.page!=='session')return;
 g.card.classList.toggle('swipe-good',dx>0);g.card.classList.toggle('swipe-again',dx<0);
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)g.card.style.transform='translateX('+Math.max(-32,Math.min(32,dx*.15))+'px)';
});
document.addEventListener('pointerup',e=>{
 const tap=studyTap;if(tap?.id===e.pointerId){studyTap=null;if(activePage==='session'&&tap.button.isConnected&&!tap.moved&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)<=12){clearSwipe();if(tap.action==='undoGrade')suppressUndoClickUntil=Date.now()+400;else suppressFlipUntil=Date.now()+400;onAction(tap.action);return}}
 const g=swipeStart;if(!g||g.id!==e.pointerId)return;
 const dx=e.clientX-g.x,dy=e.clientY-g.y,valid=g.card.isConnected&&g.page===activePage&&g.axis!=='y'&&Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*1.4;
 clearSwipe();if(!valid)return;
 suppressFlipUntil=Date.now()+400;
 if(g.page==='session'&&state.preferences.swipe&&flashFlip)onAction(dx<0?'grade:again':'grade:good');
 else if(g.page==='vocab')onAction(dx<0?'flashNext':'flashPrev');
});
document.addEventListener('beforeinput',e=>{if(e.target.id==='recall-answer'&&recallGraded())e.preventDefault()});
document.addEventListener('input',e=>{
 if(e.target.id==='catalog-search'&&catalogFilters[activePage]){catalogFilters[activePage].query=e.target.value;$('#catalog-results').innerHTML=catalogCards(activePage)}
 if(e.target.id==='vocab-search')searchResume(e.target.value.slice(0,200));
 if(e.target.id==='recall-answer'){if(recallGraded())e.target.value=state.recall.results[state.recall.index].answer;else recallDraft=e.target.value;}
});
document.addEventListener('click',e=>{
 if(e.target.closest('.flash-wrap')&&Date.now()<suppressFlipUntil)return;
 if(e.target.closest('[data-action="undoGrade"]')&&Date.now()<suppressUndoClickUntil)return;
 const el=e.target.closest('[data-action]');
 if(el&&el.dataset.action!=='saveSettings'){const searched=!!el.closest('#search-results');onAction(el.dataset.action);if(searched){$('#global-search').value='';closeSearch()}}
 else if(!e.target.closest('.search-box'))closeSearch();
});
document.addEventListener('change',async e=>{
 const t=e.target;if(exerciseChange(t))return;if(t.dataset.pref){const key=t.dataset.pref;if(Object.hasOwn(state.preferences,key))await update(s=>{s.preferences[key]=t.checked});return}if(t.id==='topic'&&FEATURES.part5)updatePool();
 if(t.dataset.word){if(t.checked)selectedWords.add(t.dataset.word);else selectedWords.delete(t.dataset.word);$('#flash-stage').innerHTML=libraryStage();return}
 if(t.id==='recall-group'){recallGroup=t.value;render({preserve:true});return}
 if(t.id==='recall-length'){recallLength=Number(t.value);render({preserve:true});return}
 if(t.id==='vocab-type'){libraryPage=0;await saveResume({type:t.value,word:null});}
 if(t.id==='vocab-group'){libraryPage=0;await saveResume({group:t.value,word:null});}
 if(t.id==='voice'){if(!update(s=>s.voice=t.value,'Đã lưu giọng đọc.'))t.value=state.voice}
 if(t.id==='rate'){if(!update(s=>s.rate=Number(t.value),'Đã lưu tốc độ.'))t.value=state.rate}
 if(t.id==='import-file'&&t.files[0]){
   const gen=++importGeneration,file=t.files[0];pendingImport=null;const preview=$('#import-preview');if(preview)preview.textContent='Đang đọc dữ liệu…';
   try{if(file.size>5*1024*1024)throw Error('File vượt quá 5 MB.');const raw=JSON.parse(await file.text());if(gen!==importGeneration||activePage!=='settings')return;pendingImport=progressModel.normalize(raw,true);importRevision=state.revision;$('#import-preview').innerHTML=importPreview()}
   catch(err){if(gen!==importGeneration||activePage!=='settings')return;pendingImport=null;if($('#import-preview'))$('#import-preview').innerHTML='';toast('File tiến độ không hợp lệ. '+err.message)}finally{t.value=''}
 }
});
function closeSearch(){const r=$('#search-results');r.hidden=true;$('#global-search').setAttribute('aria-expanded','false')}
$('#global-search').addEventListener('input',e=>{
 const query=norm(e.target.value.trim()),r=$('#search-results');if(!query){closeSearch();return}
 const lessons=L.filter(l=>norm(l.title+' '+l.en+' '+l.summary).includes(query)).slice(0,5),words=searchWords(e.target.value).slice(0,5);
 r.hidden=false;$('#global-search').setAttribute('aria-expanded','true');
 r.innerHTML=(lessons.length?'<div class="search-group-label">Bài học</div>'+lessons.map(x=>act('lesson:'+x.id,esc(x.title)+'<span class="small muted">'+cats[x.cat]+'</span>','search-option')).join(''):'')+(words.length?'<div class="search-group-label">Từ vựng</div>'+words.map(x=>act('vocabJump:'+x[0],esc(x[0])+'<span class="small muted">'+esc(x[2])+'</span>','search-option')).join(''):'')+(!lessons.length&&!words.length?'<div class="muted small" style="padding:12px">Không tìm thấy kết quả.</div>':'');
});
document.addEventListener('keydown',e=>{
 if(e.target.id==='recall-answer'&&e.key==='Enter'){if(e.isComposing)return;e.preventDefault();if(!e.repeat)submitRecall();return}
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&activePage!=='session'){e.preventDefault();$('#global-search').focus()}
 if(e.key==='Escape'){const open=!$('#search-results').hidden;closeSearch();if(open)$('#global-search').focus();document.body.classList.remove('menu-open')}
 if(!$('#search-results').hidden&&(e.target.id==='global-search'||e.target.closest('#search-results'))&&['ArrowDown','ArrowUp','Enter'].includes(e.key)){
 const buttons=[...$('#search-results').querySelectorAll('button')];if(!buttons.length)return;const i=buttons.indexOf(document.activeElement);if(e.key==='Enter'&&i===-1){e.preventDefault();buttons[0].click()}else if(e.key!=='Enter'){e.preventDefault();buttons[i===-1?(e.key==='ArrowDown'?0:buttons.length-1):(i+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length].focus()}return}
 if(e.key==='Tab'&&!$('#search-results').hidden)closeSearch();
 if(activePage==='session'&&flashFlip&&e.target.matches('.flashcard')&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();onAction(e.key==='ArrowLeft'?'grade:again':'grade:good')}
 if(activePage==='vocab'&&e.target.matches('.flashcard')&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();onAction(e.key==='ArrowLeft'?'flashPrev':'flashNext');$('.flashcard')?.focus({preventScroll:true})}
});
window.addEventListener('hashchange',()=>{flashFlip=false;recallDraft='';closeSearch();render();const [p,id]=route();if(p==='lesson'&&id!==state.lastLesson&&L.some(x=>x.id===id))update(s=>{s.lastLesson=id},'',false);window.scrollTo({top:0,behavior:'instant'})});

async function initialize(){
 try{if(FEATURES.part5){await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='part5.js?v=20261221-5.0-rc3';script.onload=resolve;script.onerror=reject;document.head.appendChild(script)});setInterval(tick,1000)}
const load=()=>progressModel.read(localStorage,{migrate:!!navigator.locks});const loaded=navigator.locks?await navigator.locks.request(ToeicCore.KEY,{mode:'exclusive'},load):load();state=loaded.state;recovery=!!loaded.locked;ready=true;render();if(loaded.notice)toast(loaded.notice)}catch(e){ready=true;recovery=true;render();toast('Không thể mở dữ liệu.')}
}
window.addEventListener('storage',e=>{if(e.key===ToeicCore.KEY||e.key===null)syncState()});
window.addEventListener('focus',()=>{syncState();refreshDate()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){syncState();refreshDate()}});
setInterval(refreshDate,15000);
initialize();

// When a software keyboard shrinks the visual viewport, reserve room for scrolling
// without guessing device dimensions. No forced zoom or disabled native scrolling.
if(window.visualViewport){
 const adjustRecallViewport=()=>{
  const vv=window.visualViewport,keyboard=activePage==='recall'&&document.activeElement?.id==='recall-answer';
  const inset=keyboard?Math.max(0,window.innerHeight-vv.height-vv.offsetTop):0;
  document.documentElement.style.setProperty('--keyboard-inset',Math.round(inset)+'px');
 };
 window.visualViewport.addEventListener('resize',adjustRecallViewport);
 window.visualViewport.addEventListener('scroll',adjustRecallViewport);
 document.addEventListener('focusin',adjustRecallViewport);
 document.addEventListener('focusout',()=>setTimeout(adjustRecallViewport,0));
}
