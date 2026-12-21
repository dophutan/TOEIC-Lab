// Active recall: no answer is rendered until the learner checks or skips.
function recallView(){
 const r=state.recall,header='<div class="focus-head">'+act('go:vocab','‹ Từ vựng','btn secondary')+'<h1 tabindex="-1">Vocabulary Recall</h1>'+(r?pill(Math.min(r.index+1,r.items.length)+'/'+r.items.length):'')+'</div>';
 if(!r){const eligible=progressModel.recallIds(state,recallGroup==='all'?null:V.filter(v=>v[4].groups.includes(recallGroup)).map(v=>v[0]),recallLength).length;return header+'<section class="panel recall-setup"><h2>Ôn từ đã nhớ</h2><p class="muted">Nhìn nghĩa tiếng Việt và nhập từ tiếng Anh. Kết quả không tính vào chỉ tiêu từ mới.</p><label class="field">Nhóm từ<select id="recall-group">'+VOCAB_GROUPS.map(([id,t])=>'<option value="'+id+'" '+(recallGroup===id?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label><label class="field">Số từ<select id="recall-length">'+[5,10,20,50,1804].map(n=>'<option value="'+n+'" '+(recallLength===n?'selected':'')+'>'+(n===1804?'Toàn bộ':n+' từ')+'</option>').join('')+'</select></label><p class="small muted">'+eligible+' từ phù hợp</p>'+act('recallStart','Bắt đầu Recall','btn full',eligible?'':'disabled')+'</section>';}
 const count=r.results.filter(v=>v.result==='correct').length,hinted=r.results.filter(v=>v.result==='hinted').length,wrong=r.results.filter(v=>['wrong','skipped'].includes(v.result)).length;
 if(r.index>=r.items.length)return header+'<section class="panel recall-results"><div class="empty-symbol">'+isax('check')+'</div><h2>Hoàn thành ôn tập!</h2><div class="stat-value">'+pct(count+hinted,r.items.length)+'%</div><p class="small muted">Tỷ lệ đúng (bao gồm gợi ý)</p><div class="recall-metrics"><span><b>'+count+'</b>Đúng độc lập</span><span><b>'+hinted+'</b>Có gợi ý</span><span><b>'+wrong+'</b>Sai / bỏ qua</span></div>'+(wrong?'<h3>Từ cần ôn lại</h3><ul class="recall-wrong-list">'+r.results.filter(v=>['wrong','skipped'].includes(v.result)).map(v=>'<li><b lang="en">'+esc(v.word)+'</b><span>'+esc(wordIndex.get(v.word)[2])+'</span></li>').join('')+'</ul>'+act('recallRetry','Ôn lại '+wrong+' từ sai','btn full'):'')+act('recallNew','Phiên Recall mới','btn secondary full')+act('go:vocab','Về thư viện','btn secondary full')+'</section>';
 const id=r.items[r.index],v=wordIndex.get(id),result=r.results[r.index],correct=result&&['correct','hinted'].includes(result.result),answerClass=result?(correct?'correct':'wrong'):'';
 const glossKey=t=>t.normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' ');
 const alternatives=!v[4].recallPrompt?V.filter(w=>w[0]!==id&&w[1]===v[1]&&glossKey(w[2])===glossKey(v[2])):[];
 let prefix=id[0];while(prefix.length<id.length&&alternatives.some(w=>w[0].length===id.length&&w[0].startsWith(prefix)))prefix=id.slice(0,prefix.length+1);
 const hint=r.hint?'<p class="recall-hint">Gợi ý: <b lang="en">'+esc(id[0])+'</b> · '+id.length+' ký tự</p>':'';
 const response=result?'<div id="recall-feedback" class="recall-feedback '+answerClass+'" ><strong>'+(correct?(result.result==='hinted'?'Chính xác (có gợi ý)':'Chính xác!'):(result.result==='skipped'?'Đã bỏ qua':'Chưa chính xác!'))+'</strong><div>Đáp án mục tiêu: <b lang="en">'+esc(id)+'</b></div>'+(correct&&progressModel.normalizeAnswer(result.answer)!==progressModel.normalizeAnswer(id)?'<div>Đáp án đã được chấp nhận: <b lang="en">'+esc(result.answer)+'</b></div>':'')+(!correct&&result.answer?'<div class="spelling">Bạn nhập: <span lang="en">'+spellingDiff(result.answer,id)+'</span></div>':'')+(v[3]?'<p lang="en">'+esc(v[3])+'</p>':'')+act('speak:'+id,'♪ Phát âm','plain')+'</div>':'';
 return header+bar(pct(r.results.length,r.items.length))+'<div class="recall-layout"><section class="panel recall-card" data-recall-key="'+esc(r.id+':'+r.index)+'" data-recall-graded="'+!!result+'"><div class="recall-prompt"><span class="small">'+esc(v[1])+' · Từ đã nhớ</span><h2>'+esc(v[4].recallPrompt||v[2])+'</h2><p class="small">Nhập từ tiếng Anh tương ứng'+(alternatives.length?' · Từ mục tiêu bắt đầu bằng '+esc(prefix)+' ('+id.length+' ký tự)':'')+'</p></div><form id="recall-form" autocomplete="off"><label class="field" for="recall-answer">Từ tiếng Anh<input type="text" id="recall-answer" name="answer" value="'+esc(result?result.answer:recallDraft)+'" placeholder="Nhập tiếng Anh…" lang="en" maxlength="200" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" enterkeyhint="'+(result?'next':'done')+'" class="'+answerClass+'" '+(result?'aria-readonly="true" aria-describedby="recall-feedback"':'')+'></label><div id="recall-message" role="status" aria-live="polite" aria-atomic="true">'+hint+response+'</div><button type="submit" class="btn full" id="recall-submit">'+(result?'Từ tiếp theo ›':'Kiểm tra đáp án')+'</button></form><div class="recall-tools">'+(!result&&state.preferences.recallHints&&!r.hint?act('recallHint','Gợi ý','plain'):'')+(!result?act('recallSkip','Bỏ qua','plain'):'')+act('recallNew','Phiên mới','plain')+'</div></section><aside class="panel recall-side"><h2>Tiến độ kiểm tra</h2><div class="recall-metrics"><span><b>'+count+'</b>Đúng</span><span><b>'+hinted+'</b>Gợi ý</span><span><b>'+wrong+'</b>Sai</span></div></aside></div>';
}
// Highlight the first mismatch and remaining unmatched text without claiming a semantic correction.
function spellingDiff(input,target){const a=String(input),b=String(target);let i=0;while(i<a.length&&i<b.length&&a[i].toLowerCase()===b[i].toLowerCase())i++;return esc(a.slice(0,i))+'<mark>'+esc(a.slice(i)||'∅')+'</mark>'}
async function beginRecall(ids,limit){
 if(!limit){toast('Hãy chọn từ đã nhớ.');return}
 const previousId=state.recall?.id;
 if(state.recall&&state.recall.index<state.recall.items.length&&!confirm('Tạo phiên Recall khác? Các lượt đã kiểm tra được giữ.'))return;
 if(await update(s=>{if(s.recall?.id!==previousId)return false;if(!progressModel.startRecall(s,ids,limit)){toast('Chưa có từ đã nhớ phù hợp.');return false}},'',false)){recallDraft='';go('recall');$('#recall-answer')?.focus({preventScroll:true})}
}
async function submitRecall(skip=false){
 if(activePage!=='recall'||!state.recall||mutationBusy)return;const r=state.recall,id=r.items[r.index];if(r.results[r.index]){if(!skip)await advanceRecall();return}
 const answer=$('#recall-answer')?.value||'';if(!skip&&!progressModel.normalizeAnswer(answer)){toast('Hãy nhập từ tiếng Anh.');$('#recall-answer')?.focus();return}
 let result;
 if(await update(s=>{result=progressModel.checkRecall(s,id,answer,{skip,sessionId:r.id,index:r.index});return !!result},'',false)){recallDraft='';render({preserve:true});if(state.preferences.recallSpeak)speakWord(id);if(result==='correct'&&state.preferences.recallAutoNext){const rid=state.recall.id;clearTimeout(recallTimer);recallTimer=setTimeout(()=>{if(activePage==='recall'&&state.recall?.id===rid&&state.recall.items[state.recall.index]===id)advanceRecall()},1100)}}
}
async function advanceRecall(){
 if(mutationBusy)return;clearTimeout(recallTimer);const r=state.recall,id=r?.items[r.index];if(!id)return;
 if(await update(s=>progressModel.nextRecall(s,id,{sessionId:r.id,index:r.index}),'',false)){recallDraft='';render({preserve:true})}
}

// Patch only the surrounding Recall UI. Keep the actual focused input in its
// original parent; replacing/moving it or toggling readonly can close iOS's keyboard.
function patchRecallView(view,html){
 const card=view.querySelector('.recall-card'),input=card?.querySelector('#recall-answer');
 if(!input||!html.includes('class="panel recall-card"')||recovery||view.querySelector('.recovery-alert'))return false;
 const template=document.createElement('template');template.innerHTML=html;
 const next=template.content.querySelector('.recall-card'),nextInput=next.querySelector('#recall-answer');
 const changed=card.dataset.recallKey!==next.dataset.recallKey,graded=next.dataset.recallGraded==='true';
 const sameGrade=card.dataset.recallGraded===next.dataset.recallGraded;
 if(changed){recallDraft='';input.value=graded?nextInput.value:''}
 else if(graded&&!sameGrade)input.value=nextInput.value;
 input.className=nextInput.className;
 for(const attr of ['aria-readonly','aria-describedby','enterkeyhint']){
  if(nextInput.hasAttribute(attr))input.setAttribute(attr,nextInput.getAttribute(attr));else input.removeAttribute(attr);
 }
 card.dataset.recallKey=next.dataset.recallKey;card.dataset.recallGraded=next.dataset.recallGraded;
 for(const sel of ['.focus-head','.recall-prompt','#recall-message','.recall-tools','.recall-side']){
  const a=view.querySelector(sel),b=template.content.querySelector(sel);
  if(a&&b&&a.innerHTML!==b.innerHTML)a.innerHTML=b.innerHTML;
 }
 const progress=view.querySelector('.progress'),nextProgress=template.content.querySelector('.progress');
 progress.setAttribute('aria-valuenow',nextProgress.getAttribute('aria-valuenow'));progress.innerHTML=nextProgress.innerHTML;
 const button=view.querySelector('#recall-submit'),nextButton=template.content.querySelector('#recall-submit');
 button.textContent=nextButton.textContent;
 return true;
}
function recallGraded(){const r=state.recall;return !!(activePage==='recall'&&r?.results[r.index])}
