'use strict';
// Application shell: routing, shared UI, persistence, dashboard and settings.
const $=s=>document.querySelector(s), L=LESSONS,Q=QUESTIONS,V=VOCAB;
const FEATURES=Object.freeze({part5:false});
const PART5_ROUTES=new Set(['practice','quiz','result','mistakes','saved']);
const ROUTES=new Set(['dashboard','grammar','word','lesson','vocab','session','analytics','settings',...PART5_ROUTES]);
const progressModel=ToeicCore.model(L,V,Q);
const boot=progressModel.read(localStorage);
let state=boot.state,activePage='',activeId=null,toastTimer=null,quiz=null,result=null,practiceTopic='all',pendingImport=null,swipeStart=null,suppressFlipUntil=0;
const catalogFilters={grammar:{level:'all',progress:'all',query:''},word:{level:'all',progress:'all',query:''}};
const cats={grammar:'Ngữ pháp',word:'Từ loại'};
const allNavs=[['dashboard','home','Tổng quan'],['grammar','grammar','Ngữ pháp'],['word','word','Từ loại'],['vocab','vocab','Từ vựng'],['practice','edit','Luyện Part 5']];
const allPersonals=[['mistakes','review','Sổ tay lỗi sai'],['saved','bookmark','Đã lưu'],['analytics','chart','Thống kê'],['settings','settings','Cài đặt']];
const navs=allNavs.filter(x=>FEATURES.part5||!PART5_ROUTES.has(x[0])),personals=allPersonals.filter(x=>FEATURES.part5||!PART5_ROUTES.has(x[0]));
const today=ToeicCore.date;
function day(){return progressModel.day(state)}
const norm=cleanText;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function toast(t){const el=$('#toast');el.textContent=t;el.classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('visible'),4000)}
function update(change,message='',report=true,backup=false){
 const next=ToeicCore.copy(state);
 try{change(next)}catch(e){toast('Không thể cập nhật tiến độ.');return false}
 if(!progressModel.write(localStorage,next,{backup})){toast('Không thể lưu tiến độ. Dữ liệu trước đó được giữ nguyên.');return false}
 state=next;if(message&&report)toast(message);return true;
}
function save(){if(!progressModel.write(localStorage,state)){toast('Không thể lưu tiến độ.');return false}return true}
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
 const [p,id]=route(),current=p==='lesson'?(L.find(x=>x.id===id)?.cat||'grammar'):p==='session'?'vocab':p==='quiz'||p==='result'?'practice':p;
 if(navKey!==current){const make=(arr,mobile=false)=>arr.map(([key,icon,name])=>'<a href="#'+key+'" class="nav-item '+(current===key?'active':'')+'" '+(current===key?'aria-current="page"':'')+'><span class="nav-icon" aria-hidden="true">'+isax(icon)+'</span><span class="nav-name">'+(mobile&&key==='dashboard'?'Trang chủ':name)+'</span></a>').join('');
 $('#nav').innerHTML=make(navs);$('#personal-nav').innerHTML=make(personals);$('#bottom-nav').innerHTML=make(navs,true);navKey=current}
 $('#side-goal').innerHTML=esc(state.goal)+' <small>/ 990</small>';
 $('#breadcrumb').textContent=[...navs,...personals].find(x=>x[0]===current)?.[2]||'Học tập';
 applyTheme();
}
function stat(label,val,desc,icon,gold=false){return '<div class="panel stat"><div class="stat-top">'+label+'<span class="stat-icon '+(gold?'amber':'')+'" aria-hidden="true">'+isax(icon)+'</span></div><div class="stat-value">'+val+'</div><div class="stat-caption">'+desc+'</div></div>'}
function last7(){return Array.from({length:7},(_,i)=>{let d=new Date();d.setDate(d.getDate()-6+i);return {date:today(d),label:['CN','T2','T3','T4','T5','T6','T7'][d.getDay()],num:d.getDate(),record:state.days[today(d)]||{}}})}
function nextLesson(){return L.find(x=>x.id===state.lastLesson&&!state.completed.includes(x.id))||L.find(x=>!state.completed.includes(x.id))}
function dashboard(){
 if(FEATURES.part5)return dashboardPart5();
 const next=nextLesson(),d=state.days[today()]||{},due=progressModel.due(state).length,newWords=Math.max(0,state.vocabDaily-(d.words||0));
 const courses=[['grammar','grammar','Ngữ pháp','Nắm chắc cấu trúc câu',done('grammar'),count('grammar')],['word','word','Từ loại','Nhận diện vị trí từ loại',done('word'),count('word')],['vocab','vocab','Từ vựng','Flashcard, phát âm, ôn tập',state.known.length,V.length]];
 const course=([key,ico,name,sub,n,total])=>'<a href="#'+key+'" class="learning-card"><span class="course-image '+(key==='word'?'gold':key==='vocab'?'purple':'')+'" aria-hidden="true">'+isax(ico)+'</span><div class="course-info"><h3>'+name+'</h3><p>'+sub+'</p>'+bar(pct(n,total))+'<small>'+n+' / '+total+' '+(key==='vocab'?'từ đã nhớ':'bài hoàn thành')+'</small></div><span class="course-arrow" aria-hidden="true">'+isax('right')+'</span></a>';
 const goal=(label,n,total,action,unit)=>'<div class="daily-goal"><div class="between"><b>'+label+'</b><span class="goal-count">'+n+'/'+total+' '+unit+'</span></div>'+bar(pct(n,total))+act(action,n>=total?'Ôn thêm':'Học ngay','btn secondary full')+'</div>';
 return '<div class="page-head"><h1 tabindex="-1">Học TOEIC mỗi ngày</h1><p>Tiếp tục lộ trình học của bạn.</p></div><section class="hero"><div><div class="eyebrow">'+(next?cats[next.cat]+' · '+next.level:'HOÀN THÀNH LỘ TRÌNH')+'</div><h2>'+esc(next?next.title:'Bạn đã hoàn thành 25 bài học!')+'</h2><p>'+esc(next?next.summary:'Ôn lại kiến thức đã học hoặc tiếp tục với phiên từ vựng.')+'</p>'+act(next?'lesson:'+next.id:'go:grammar',next?'Tiếp tục học ›':'Ôn lại ngữ pháp ›','btn lime')+'</div><div class="hero-art"><div class="hero-rings"><span class="mark"></span><div><strong>'+esc(state.goal)+'</strong><small>Mục tiêu TOEIC</small></div></div></div></section>'+
 '<section class="panel session-banner dashboard-session"><div><h2>Phiên từ vựng hôm nay</h2><p class="small muted">'+newWords+' từ mới theo mục tiêu · '+due+' từ đến hạn ôn</p></div>'+act('sessionStart','Bắt đầu học ›','btn')+'</section>'+
 '<div class="stats learning-stats">'+stat('Bài đã học',state.completed.length+'/'+L.length,'Bài học hoàn thành','grammar')+stat('Từ đã nhớ',state.known.length+'/'+V.length,'Tiến độ từ vựng','vocab')+stat('Chuỗi học',streak()+' ngày','Duy trì mỗi ngày','streak',true)+'</div><div class="dash-grid"><div class="stack"><section class="panel"><div class="section-head"><h2>Chuyên mục học tập</h2></div><div class="learning-list">'+courses.map(course).join('')+'</div></section></div><div class="stack"><section class="panel"><div class="section-head between"><h2>Mục tiêu hôm nay</h2>'+act('go:settings','Chỉnh sửa','plain')+'</div>'+goal('Hoàn thành bài học',d.lessons||0,state.learnDaily,next?'lesson:'+next.id:'go:grammar','bài')+goal('Ghi nhớ từ mới',d.words||0,state.vocabDaily,'sessionStart','từ')+'<div class="week">'+last7().map(x=>'<div class="day '+(progressModel.active(x.record)?'done ':'')+(x.date===today()?'today':'')+'">'+x.label+'<b>'+(progressModel.active(x.record)?isax('check'):x.num)+'</b></div>').join('')+'</div></section><section class="panel"><div class="section-head between"><h2>Hoạt động tuần</h2>'+act('go:analytics','Chi tiết','plain')+'</div>'+learningActivity()+'</section></div></div>';
}
function learningActivity(){
 const days=last7(),max=Math.max(1,...days.flatMap(x=>[x.record.lessons||0,x.record.words||0,x.record.reviews||0]));
 return '<div class="activity-bars learning-bars" aria-label="Hoạt động 7 ngày">'+days.map(x=>'<div><div class="bar-pair" title="'+esc((x.record.lessons||0)+' bài; '+(x.record.words||0)+' từ mới; '+(x.record.reviews||0)+' ôn')+'">'+[['',x.record.lessons||0],['vocab-bar',x.record.words||0],['review-bar',x.record.reviews||0]].map(([cls,n])=>'<span class="'+cls+'" style="height:'+Math.round(n/max*76)+'px" aria-hidden="true"></span>').join('')+'</div><small>'+x.label+'</small><span class="chart-number">'+(x.record.lessons||0)+'/'+(x.record.words||0)+'/'+(x.record.reviews||0)+'</span></div>').join('')+'</div><div class="activity-legend"><span><i></i> Bài</span><span><i></i> Từ mới</span><span><i></i> Ôn</span></div>';
}
function analytics(){
 if(FEATURES.part5)return analyticsPart5();
 return title('Thống kê học tập','Tiến độ bài học, từ mới và ôn tập.')+'<div class="stats learning-stats">'+stat('Bài học',state.completed.length+'/'+L.length,'Đã hoàn thành','grammar')+stat('Từ vựng',state.known.length+'/'+V.length,'Đã ghi nhớ','vocab')+stat('Chuỗi học',streak()+' ngày','Duy trì mỗi ngày','streak',true)+'</div><div class="grid2"><section class="panel"><h2>Tiến độ chuyên mục</h2>'+[['Ngữ pháp',done('grammar'),count('grammar')],['Từ loại',done('word'),count('word')],['Từ vựng',state.known.length,V.length]].map(([t,n,total])=>'<div class="bar-row"><span>'+t+'</span><b>'+n+'/'+total+'</b>'+bar(pct(n,total))+'</div>').join('')+'</section><section class="panel"><h2>Hoạt động tuần</h2>'+learningActivity()+'</section></div><section class="panel" style="margin-top:18px"><h2>Lịch sử học 7 ngày</h2><p class="small muted">Tính lần học mới duy nhất và số mục ôn mỗi ngày.</p><div class="history-list">'+last7().reverse().map(x=>'<div class="history-row"><strong>'+esc(x.date.split('-').reverse().join('/'))+'</strong><span>'+(x.record.lessons||0)+' bài</span><span>'+(x.record.words||0)+' từ mới</span><span>'+(x.record.reviews||0)+' ôn</span></div>').join('')+'</div></section>';
}
function settingField(id,label,min,max,step,value){return '<div class="field"><label for="'+id+'">'+label+'</label><input id="'+id+'" type="number" min="'+min+'" max="'+max+'" step="'+step+'" value="'+esc(value)+'" required></div>'}
function settings(){
 return title('Cài đặt','Mục tiêu, phát âm và dữ liệu học tập.')+'<div class="grid2"><section class="panel"><h2>Mục tiêu học</h2><form id="goal-form">'+settingField('goal','Điểm TOEIC mục tiêu (10–990)',10,990,5,state.goal)+settingField('learn-daily','Bài học mỗi ngày',1,25,1,state.learnDaily)+settingField('vocab-daily','Từ mới mỗi ngày',1,100,1,state.vocabDaily)+'<button type="submit" class="btn full" data-action="saveSettings">'+isax('check')+'Lưu mục tiêu</button></form><h2 style="margin-top:24px">Phát âm</h2><label class="field">Giọng đọc<select id="voice"><option value="en-US" '+(state.voice==='en-US'?'selected':'')+'>Anh-Mỹ (US)</option><option value="en-GB" '+(state.voice==='en-GB'?'selected':'')+'>Anh-Anh (UK)</option></select></label><label class="field">Tốc độ<select id="rate">'+[[.65,'Chậm'],[.85,'Vừa'],[1,'Tự nhiên'],[1.2,'Nhanh']].map(([r,t])=>'<option value="'+r+'" '+(r===state.rate?'selected':'')+'>'+t+'</option>').join('')+'</select></label>'+act('speak:Thank you for your time.','♪ Nghe thử','btn secondary full')+'<p class="small muted" style="margin-top:10px">Giọng đọc tùy trình duyệt; IPA giữ theo tài liệu gốc.</p></section><section class="panel"><h2>Giao diện & dữ liệu</h2><p style="margin:12px 0">Chế độ hiện tại: <b id="theme-current">'+(state.theme==='dark'?'Tối':'Sáng')+'</b></p>'+act('theme',isax(state.theme==='dark'?'sun':'moon')+'Đổi chế độ','btn secondary full')+'<div style="margin:12px 0">'+act('go:analytics',isax('chart')+'Xem thống kê','btn secondary full')+'</div><p class="small muted">Tiến độ lưu trên thiết bị này. Xuất JSON để chuyển sang máy khác. Nhập dữ liệu có xem trước, hợp nhất hoặc thay thế.</p><div class="data-actions">'+act('export',isax('download')+'Xuất tiến độ JSON','btn secondary full')+act('backupExport',isax('archive')+'Tải bản sao lưu gần nhất','btn secondary full')+act('backupRestore',isax('review')+'Khôi phục từ bản sao lưu','btn secondary full')+'</div><label class="field"><span>Nhập tiến độ từ JSON</span><input id="import-file" type="file" accept="application/json,.json"></label><div id="import-preview">'+importPreview()+'</div>'+act('reset',isax('trash')+'Xóa tiến độ','btn danger full')+'</section></div>';
}
function importPreview(){
 if(!pendingImport)return '';
 const s=pendingImport;
 return '<div class="import-review" role="status"><h3>Xem trước dữ liệu</h3><p>'+s.completed.length+' bài · '+s.known.length+' từ · '+s.attempts.length+' lượt làm bài cũ</p><p class="small muted">Các ID trùng/không còn tồn tại được làm sạch. Hợp nhất giữ tiến độ và cài đặt đang dùng; thay thế dùng dữ liệu nhập. Luôn tạo bản sao trước khi ghi.</p>'+act('importMerge','Hợp nhất tiến độ','btn full')+act('importReplace','Thay thế tiến độ','btn secondary full')+act('importCancel','Hủy','plain')+'</div>';
}
function exportJSON(raw,filename='toeic-lab-progress.json'){const blob=new Blob([raw],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function importBackup(){try{const raw=localStorage.getItem(ToeicCore.BACKUP);if(!raw){toast('Chưa có bản sao lưu.');return}pendingImport=progressModel.normalize(JSON.parse(raw),true);$('#import-preview').innerHTML=importPreview();$('#import-preview').scrollIntoView({block:'nearest'});}catch(e){toast('Bản sao lưu không hợp lệ.')}}
function applyImport(mode){
 if(!pendingImport)return;const next=mode==='merge'?progressModel.merge(state,pendingImport):pendingImport;
 if(!progressModel.write(localStorage,next,{backup:true})){toast('Không thể lưu hoặc sao lưu. Tiến độ hiện tại không bị thay thế.');return}
 state=next;pendingImport=null;flashFlip=false;render({preserve:true});toast(mode==='merge'?'Đã hợp nhất tiến độ.':'Đã thay thế tiến độ.');
}
function saveSettings(){
 const g=Number($('#goal').value),l=Number($('#learn-daily').value),v=Number($('#vocab-daily').value);
 if(!Number.isInteger(g)||g<10||g>990||g%5||!Number.isInteger(l)||l<1||l>25||!Number.isInteger(v)||v<1||v>100){toast('Nhập mục tiêu hợp lệ: 10–990 điểm (bội số 5), 1–25 bài, 1–100 từ.');return}
 if(update(s=>{s.goal=g;s.learnDaily=l;s.vocabDaily=v},'Đã lưu mục tiêu.'))nav();
}
function focusKey(el){if(!el||!$('#view').contains(el))return null;return {id:el.id,action:el.dataset?.action,href:el.getAttribute('href'),summary:el.tagName==='SUMMARY'?[...$('#view').querySelectorAll('summary')].indexOf(el):-1}}
function restoreFocus(key){if(!key)return;const view=$('#view'),target=key.id?document.getElementById(key.id):key.action?[...view.querySelectorAll('[data-action]')].find(x=>x.dataset.action===key.action):key.href?[...view.querySelectorAll('a')].find(x=>x.getAttribute('href')===key.href):key.summary>=0?view.querySelectorAll('summary')[key.summary]:null;(target&&!target.disabled?target:view.querySelector('.flashcard')||view).focus({preventScroll:true})}
function render({preserve=false,focusCard=false}={}){
 let [p,id]=route(),oldPage=activePage,oldId=activeId;
 if(!ROUTES.has(p)||(!FEATURES.part5&&PART5_ROUTES.has(p))||(p==='lesson'&&!L.some(x=>x.id===id))){history.replaceState(null,'','#dashboard');p='dashboard';id=null}
 const same=oldPage===p&&oldId===id,key=preserve&&same?focusKey(document.activeElement):null;
 const view=$('#view'),details=preserve&&same?[...view.querySelectorAll('details')].map(x=>x.open):null;
 if(p==='vocab'&&same&&view.querySelector('.vocab-filter-panel'))filterOpen=view.querySelector('.vocab-filter-panel').open;
 activePage=p;activeId=id;document.body.classList.toggle('focus-mode',p==='session');nav();
 let html;
 switch(p){case 'grammar':case 'word':html=catalog(p);break;case 'lesson':html=lesson(id);break;case 'vocab':html=vocab();break;case 'session':html=sessionView();break;case 'analytics':html=analytics();break;case 'settings':html=settings();break;case 'practice':html=setup();break;case 'quiz':html=quizView();break;case 'result':html=resultView();break;case 'mistakes':html=review();break;case 'saved':html=review(true);break;default:html=dashboard()}
 view.innerHTML=html;
 if(p==='practice'){const sel=$('#topic');sel.value=practiceTopic;updatePool()}
 if(details) [...view.querySelectorAll('details')].forEach((x,i)=>{if(details[i]!==undefined)x.open=details[i]});
 else if(p==='lesson'&&matchMedia('(max-width:1023px)').matches)view.querySelector('.lesson-toc').open=false;
 document.body.classList.remove('menu-open');
 if(focusCard){(view.querySelector('.flashcard')||view).focus({preventScroll:true})}else if(key)restoreFocus(key);
 else if(oldPage&&!same)(view.querySelector('h1')||view).focus({preventScroll:true});
 document.title=(view.querySelector('h1')?.textContent||'TOEIC Lab')+' — TOEIC Lab';
}
function onAction(a){
 const split=a.indexOf(':'),cmd=split<0?a:a.slice(0,split),arg=split<0?'':a.slice(split+1);
 if(!FEATURES.part5&&((cmd==='go'&&PART5_ROUTES.has(arg))||['start','begin','select','check','next','previous','jump','finish','bookmark','clearMistake'].includes(cmd)))return;
 switch(cmd){
 case 'go':go(arg);break;
 case 'lesson':go('lesson/'+arg);break;
 case 'filterLevel':case 'filterProgress':{const f=catalogFilters[activePage];if(!f)return;f[cmd==='filterLevel'?'level':'progress']=arg;render({preserve:true});break}
 case 'toggleLesson':{const was=state.completed.includes(arg);if(update(s=>progressModel.markLesson(s,arg),was?'Đã bỏ đánh dấu hoàn thành.':'Đã hoàn thành bài học!'))render({preserve:true});break}
 case 'reviewLesson':if(update(s=>progressModel.reviewLesson(s,arg),'Đã ghi nhận ôn bài.'))render({preserve:true});break;
 case 'theme':if(update(s=>s.theme=s.theme==='dark'?'light':'dark','',false))applyTheme();break;
 case 'menu':document.body.classList.toggle('menu-open');break;
 case 'export':exportJSON(JSON.stringify(state,null,2));break;
 case 'backupExport':{try{const raw=localStorage.getItem(ToeicCore.BACKUP);if(!raw)toast('Chưa có bản sao lưu.');else exportJSON(raw,'toeic-lab-progress-backup.json')}catch(e){toast('Không thể mở bản sao lưu.')}break}
 case 'backupRestore':importBackup();break;
 case 'importMerge':applyImport('merge');break;
 case 'importReplace':if(confirm('Thay thế tiến độ hiện tại? Bản sao sẽ được lưu trước.'))applyImport('replace');break;
 case 'importCancel':pendingImport=null;$('#import-preview').innerHTML='';break;
 case 'reset':if(confirm('Xóa toàn bộ tiến độ trên thiết bị? Một bản sao lưu sẽ được tạo trước.')){const clean=ToeicCore.fresh();if(progressModel.write(localStorage,clean,{backup:true})){state=clean;pendingImport=null;render({preserve:true});toast('Đã xóa tiến độ. Có thể khôi phục bản sao.')}else toast('Không thể sao lưu hoặc xóa tiến độ.');}break;
 default:if(!vocabAction(cmd,arg)&&FEATURES.part5)part5Action(cmd,arg);
 }
}
document.addEventListener('submit',e=>{if(e.target.id==='goal-form'){e.preventDefault();saveSettings()}});
document.addEventListener('pointerdown',e=>{if(activePage==='vocab'&&e.target.closest('.flashcard')&&e.isPrimary)swipeStart={x:e.clientX,y:e.clientY,id:e.pointerId}});
document.addEventListener('pointercancel',()=>swipeStart=null);
document.addEventListener('pointerup',e=>{if(!swipeStart||swipeStart.id!==e.pointerId)return;const dx=e.clientX-swipeStart.x,dy=e.clientY-swipeStart.y;swipeStart=null;if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*1.4){suppressFlipUntil=Date.now()+400;onAction(dx<0?'flashNext':'flashPrev')}});
document.addEventListener('input',e=>{
 if(e.target.id==='catalog-search'&&catalogFilters[activePage]){catalogFilters[activePage].query=e.target.value;$('#catalog-results').innerHTML=catalogCards(activePage)}
 if(e.target.id==='vocab-search'){if(saveResume({query:e.target.value.slice(0,200),word:null},{repaint:false})){$('#flash-stage').innerHTML=flashStage();$('#filter-count').textContent=flashList().length+' thẻ';$('#filter-description').textContent='Tra cứu: '+(state.vocabResume.query||'tất cả')}}
});
document.addEventListener('click',e=>{
 if(e.target.closest('.flashcard')&&Date.now()<suppressFlipUntil)return;
 const el=e.target.closest('[data-action]');
 if(el&&el.dataset.action!=='saveSettings'){const searched=!!el.closest('#search-results');onAction(el.dataset.action);if(searched){$('#global-search').value='';closeSearch()}}
 else if(!e.target.closest('.search-box'))closeSearch();
});
document.addEventListener('change',async e=>{
 const t=e.target;if(t.id==='topic'&&FEATURES.part5)updatePool();
 if(t.id==='vocab-type')saveResume({type:t.value,word:null});
 if(t.id==='vocab-group')saveResume({group:t.value,word:null});
 if(t.id==='voice'){if(!update(s=>s.voice=t.value,'Đã lưu giọng đọc.'))t.value=state.voice}
 if(t.id==='rate'){if(!update(s=>s.rate=Number(t.value),'Đã lưu tốc độ.'))t.value=state.rate}
 if(t.id==='import-file'&&t.files[0]){try{if(t.files[0].size>5*1024*1024)throw new Error('File vượt quá 5 MB.');const raw=JSON.parse(await t.files[0].text());pendingImport=progressModel.normalize(raw,true);$('#import-preview').innerHTML=importPreview()}catch(err){pendingImport=null;$('#import-preview').innerHTML='';toast('File tiến độ không hợp lệ. '+(err.message||''));}finally{t.value=''}}
});
function closeSearch(){const r=$('#search-results');r.hidden=true}
$('#global-search').addEventListener('input',e=>{
 const query=norm(e.target.value.trim()),r=$('#search-results');if(!query){closeSearch();return}
 const lessons=L.filter(l=>norm(l.title+' '+l.en+' '+l.summary).includes(query)).slice(0,5),words=searchWords(e.target.value).slice(0,5);
 r.hidden=false;
 r.innerHTML=(lessons.length?'<div class="search-group-label">Bài học</div>'+lessons.map(x=>act('lesson:'+x.id,esc(x.title)+'<span class="small muted">'+cats[x.cat]+'</span>','search-option')).join(''):'')+(words.length?'<div class="search-group-label">Từ vựng</div>'+words.map(x=>act('vocabJump:'+x[0],esc(x[0])+'<span class="small muted">'+esc(x[2])+'</span>','search-option')).join(''):'')+(!lessons.length&&!words.length?'<div class="muted small" style="padding:12px">Không tìm thấy kết quả.</div>':'');
});
document.addEventListener('keydown',e=>{
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&activePage!=='session'){e.preventDefault();$('#global-search').focus()}
 if(e.key==='Escape'){const open=!$('#search-results').hidden;closeSearch();if(open)$('#global-search').focus();document.body.classList.remove('menu-open')}
 if(!$('#search-results').hidden&&(e.target.id==='global-search'||e.target.closest('#search-results'))&&['ArrowDown','ArrowUp','Enter'].includes(e.key)){
 const buttons=[...$('#search-results').querySelectorAll('button')];if(!buttons.length)return;const i=buttons.indexOf(document.activeElement);if(e.key==='Enter'&&i===-1){e.preventDefault();buttons[0].click()}else if(e.key!=='Enter'){e.preventDefault();buttons[(i+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length].focus()}return}
 if(activePage==='vocab'&&e.target.matches('.flashcard')&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();onAction(e.key==='ArrowLeft'?'flashPrev':'flashNext');$('.flashcard')?.focus({preventScroll:true})}
});
window.addEventListener('hashchange',()=>{flashFlip=false;closeSearch();render();window.scrollTo({top:0,behavior:'instant'})});
if(FEATURES.part5)setInterval(tick,1000);
render();if(boot.notice)toast(boot.notice);
