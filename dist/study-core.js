/* Shared, deterministic quiz model. No DOM or storage side effects. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.StudyCore=api})(typeof window==='undefined'?globalThis:window,()=>{
'use strict';
const VERSION=1, kinds=['practice','exam','test','review'], object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x), own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k), copy=x=>JSON.parse(JSON.stringify(x));
const validDate=k=>typeof k==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(k)&&!Number.isNaN(Date.parse(k))&&new Date(k+'T00:00:00Z').toISOString().slice(0,10)===k;
const date=(d=new Date())=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const addDays=(k,n)=>{const d=new Date(k+'T12:00:00');d.setDate(d.getDate()+n);return date(d)};
const fresh=()=>({bankVersion:VERSION,active:{},history:[]});
function model(bank,lessonIds){
 const byId=new Map(bank.map(q=>[q.id,q])), lessons=new Set(lessonIds), shuffle=(xs,rng=Math.random)=>{const a=[...xs];for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
 const question=id=>byId.get(id), lessonPool=id=>bank.filter(q=>q.lesson===id), eligible=id=>{const a=lessonPool(id);return a.length>=20&&['recognize','apply','distinguish'].every((t,i)=>a.filter(q=>q.tier===t).length>=[4,10,6][i])};
 function validateAttempt(a,finished){
  if(!object(a)||typeof a.id!=='string'||!/^[-a-zA-Z0-9:]{1,100}$/.test(a.id)||!kinds.includes(a.kind)||a.version!==VERSION||!validDate(a.started)||!Array.isArray(a.items)||!a.items.length||a.items.length>500||!object(a.answers)||!Number.isInteger(a.cursor)||a.cursor<0||a.cursor>=a.items.length)throw Error('Phiên bài tập không hợp lệ');
  const ids=a.items.map(x=>x?.id);if(new Set(ids).size!==ids.length||ids.some(id=>!byId.has(id)))throw Error('ID câu hỏi hoặc phiên bản ngân hàng không khớp');
  for(const item of a.items){const q=question(item.id);if(!Array.isArray(item.order)||item.order.length!==q.options.length||new Set(item.order).size!==item.order.length||item.order.some(x=>!Number.isInteger(x)||x<0||x>=q.options.length))throw Error('Thứ tự lựa chọn không hợp lệ')}
  for(const [id,v] of Object.entries(a.answers)){const q=question(id);if(!ids.includes(id)||(v!==null&&(!Number.isInteger(v)||v<0||v>=q.options.length)))throw Error('Đáp án phiên không hợp lệ')}
  if(a.kind==='test'||a.kind==='review'){
   if(!lessons.has(a.lesson)||!eligible(a.lesson)||a.items.some(x=>question(x.id).lesson!==a.lesson)||(a.kind==='test'&&a.items.length!==10)||(a.kind==='review'&&(a.items.length!==5||!Number.isInteger(a.stage)||a.stage<1||a.stage>4)))throw Error('Bài kiểm tra không đủ điều kiện');
   if(a.kind==='test'&&!['recognize','apply','distinguish'].every((t,i)=>a.items.filter(x=>question(x.id).tier===t).length===[2,5,3][i]))throw Error('Cơ cấu bài kiểm tra không hợp lệ');
  }
  if(finished){if(!validDate(a.finished)||a.finished<a.started||Object.keys(a.answers).length!==ids.length)throw Error('Kết quả chưa hoàn tất')}
  else if(a.finished!==null)throw Error('Phiên đang học không hợp lệ');
  // Copy only validated fields; question answer positions are resolved from the pinned bank.
  return {id:a.id,kind:a.kind,version:VERSION,lesson:lessons.has(a.lesson)?a.lesson:null,source:typeof a.source==='string'?a.source.slice(0,30):null,stage:a.kind==='review'?a.stage:null,started:a.started,finished:finished?a.finished:null,cursor:a.cursor,items:a.items.map(x=>({id:x.id,order:[...x.order]})),answers:{...a.answers},...(typeof a.startedAt==='number'&&Number.isFinite(a.startedAt)?{startedAt:a.startedAt}:{}),...(finished&&Number.isInteger(a.seconds)&&a.seconds>=0&&a.seconds<=10000000?{seconds:a.seconds}:{})};
 }
 function normalize(raw){if(raw===undefined)return fresh();if(!object(raw)||raw.bankVersion!==VERSION||!object(raw.active)||!Array.isArray(raw.history))throw Error('Phiên bản dữ liệu bài tập không hỗ trợ');const out=fresh(),ids=new Set();for(const a of raw.history){const x=validateAttempt(a,true);if(ids.has(x.id))throw Error('Trùng ID phiên');ids.add(x.id);out.history.push(x)}for(const [kind,a] of Object.entries(raw.active)){if(!kinds.includes(kind)||a?.kind!==kind)throw Error('Loại phiên học không hợp lệ');const x=validateAttempt(a,false);if(ids.has(x.id))throw Error('Trùng ID phiên');ids.add(x.id);out.active[kind]=x}return out}
 function score(a){let correct=0,wrong=0,skip=0,unanswered=0;for(const {id} of a.items){if(!own(a.answers,id))unanswered++;else if(a.answers[id]===null)skip++;else if(a.answers[id]===question(id).answer)correct++;else wrong++}return {correct,wrong,skip,unanswered,total:a.items.length,percent:Math.round(100*correct/a.items.length)}}
 function mastery(s,id){const results=s.history.filter(a=>a.kind==='test'&&a.lesson===id),passes=results.filter(a=>score(a).correct>=8),first=passes.map(x=>x.finished).sort()[0]||null;return {passed:!!first,first,best:results.length?Math.max(...results.map(a=>score(a).correct)):null,latest:results.length?score(results.at(-1)).correct:null,attempts:results.length}}
 function review(s,id){const m=mastery(s,id);if(!m.passed)return null;let stage=1,due=addDays(m.first,1),failed=null;for(const a of [...s.history].filter(x=>x.kind==='review'&&x.lesson===id).sort((a,b)=>a.finished.localeCompare(b.finished))){if(stage>4||a.stage!==stage||a.finished<due&&a.finished!==failed)continue;if(score(a).correct>=4){stage++;due=stage<=4?addDays(a.finished,[0,0,2,4,7][stage]):null;failed=null}else{failed=a.finished;due=addDays(a.finished,1)}}return {stage,due,failed,complete:stage>4}}
 function mistakes(s){const m=new Map();for(const a of s.history)for(const {id} of a.items){const old=m.get(id)||{id,wrong:0,skip:0,needs:false,last:a.finished};const answer=a.answers[id];if(answer===null){old.skip++;old.needs=true}else if(answer!==question(id).answer){old.wrong++;old.needs=true}else old.needs=false;old.last=a.finished;if(old.wrong||old.skip)m.set(id,old)}return [...m.values()].sort((a,b)=>Number(b.needs)-Number(a.needs)||b.wrong-a.wrong)}
 function start(s,{kind='practice',lesson=null,source=null,size=10,mixed=true,wrongOnly=false,k=date(),rng=Math.random,id=globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2)}={}){
  if(!kinds.includes(kind)||s.active[kind]||!validDate(k)||s.history.some(a=>a.id===id))return false;
  let pool=bank.filter(q=>(!lesson||q.lesson===lesson)&&(!source||q.source===source)),items,stage=null;
  if(wrongOnly){const bad=new Set(mistakes(s).filter(m=>m.needs).map(m=>m.id));pool=pool.filter(q=>bad.has(q.id))}
  if(kind==='test'){if(!eligible(lesson))return false;const last=s.history.filter(a=>a.kind==='test'&&a.lesson===lesson).at(-1);const prev=new Set(last?.items.map(x=>x.id)||[]);items=['recognize','apply','distinguish'].flatMap((t,i)=>{const a=lessonPool(lesson).filter(q=>q.tier===t);return [...shuffle(a.filter(q=>!prev.has(q.id)),rng),...shuffle(a.filter(q=>prev.has(q.id)),rng)].slice(0,[2,5,3][i])});items=shuffle(items,rng)}
  else if(kind==='review'){const r=review(s,lesson);if(!r||r.complete||r.due>k&&r.failed!==k)return false;stage=r.stage;const bad=new Set(mistakes(s).filter(m=>m.needs).map(m=>m.id));pool=lessonPool(lesson);items=[...shuffle(pool.filter(q=>bad.has(q.id)),rng),...shuffle(pool.filter(q=>!bad.has(q.id)),rng)].slice(0,5)}
  else{if(![10,20,30,50,500].includes(size))return false;items=(mixed?shuffle(pool,rng):pool).slice(0,size)}
  if(!items.length)return false;s.active[kind]={id,kind,version:VERSION,lesson,source,stage,started:k,startedAt:Date.now(),finished:null,cursor:0,items:items.map(q=>({id:q.id,order:mixed?shuffle(q.options.map((_,i)=>i),rng):q.options.map((_,i)=>i)})),answers:{}};return true;
 }
 function guard(s,kind,id,index){const a=s.active[kind];return a&&a.id===id&&a.cursor===index?a:null}
 function answer(s,kind,id,index,value){const a=guard(s,kind,id,index);if(!a)return false;const item=a.items[index],q=question(item.id);if(value!==null&&(!Number.isInteger(value)||!item.order.includes(value)))return false;if(kind!=='exam'&&own(a.answers,item.id))return false;a.answers[item.id]=value;return true}
 function jump(s,kind,id,index,target){const a=guard(s,kind,id,index);if(!a||!Number.isInteger(target)||target<0||target>=a.items.length)return false;if(kind!=='exam'&&(target!==index+1||!own(a.answers,a.items[index].id)))return false;a.cursor=target;return true}
 function finish(s,kind,id,k=date()){const a=s.active[kind];if(!a||a.id!==id||!validDate(k)||k<a.started)return false;if(kind!=='exam'&&Object.keys(a.answers).length!==a.items.length)return false;for(const {id} of a.items)if(!own(a.answers,id))a.answers[id]=null;a.finished=k;a.seconds=Math.max(0,Math.min(10000000,Math.floor((Date.now()-(a.startedAt||Date.now()))/1000)));s.history.push(a);delete s.active[kind];return a}
 function abandon(s,kind,id){if(s.active[kind]?.id!==id)return false;delete s.active[kind];return true}
 function merge(a,b){const out=copy(a),map=new Map(out.history.map(x=>[x.id,x]));for(const x of b.history){if(map.has(x.id)&&JSON.stringify(map.get(x.id))!==JSON.stringify(x))throw Error('Kết quả có cùng ID nhưng khác dữ liệu');if(!map.has(x.id)){map.set(x.id,x);out.history.push(copy(x))}}for(const kind of kinds){if(out.active[kind]&&map.has(out.active[kind].id))delete out.active[kind];const x=b.active[kind];if(!out.active[kind]&&x&&!map.has(x.id))out.active[kind]=copy(x);/* same-kind conflicts retain local active */}return normalize(out)}
 return {normalize,score,mastery,review,mistakes,start,answer,jump,finish,abandon,merge,eligible,question,lessonPool};
}
return {VERSION,fresh,model,date,addDays};
});
