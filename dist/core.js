/* Pure progress model. Node-compatible for regression tests. */
(function(root,factory){const api=factory(typeof module==='object'&&module.exports?require('./study-core.js'):root.StudyCore);if(typeof module==='object'&&module.exports)module.exports=api;else root.ToeicCore=api})(typeof window==='undefined'?globalThis:window,StudyCore=>{
  'use strict';
  const KEY='toeic-lab-v1', BACKUP=KEY+'-backup', VERSION=4, copy=x=>JSON.parse(JSON.stringify(x));
  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k), object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
  const int=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
  const count=n=>int(n,0,10000000)?n:0;
  const date=d=>{d=d||new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
  const isDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
  const blankDay=()=>({questions:0,correct:0,lessons:0,words:0,reviews:0,lessonIds:[],wordIds:[],reviewIds:[],lessonReviewIds:[]});
  const fresh=()=>({schemaVersion:VERSION,study:StudyCore.fresh(),revision:0,epoch:'initial',wordStamp:{},lessonStamp:{},recall:null,recallHistory:[],preferences:{swipe:true,autoSpeak:false,autoFlip:false,recallSpeak:false,recallAutoNext:false,recallHints:true},goal:750,daily:10,learnDaily:1,vocabDaily:5,completed:[],everLessons:[],attempts:[],mistakes:{},bookmarks:[],known:[],everWords:[],days:{},reviews:{},theme:'light',lastLesson:null,vocabResume:{group:'all',type:'all',subset:'all',query:'',word:null},session:null,voice:'en-US',rate:.85});
  function model(lessons,vocab,questions,bank=[]){
    const studyModel=StudyCore.model(bank,lessons.map(x=>x.id));
    const lessonIds=new Set(lessons.map(x=>x.id)),wordIds=new Set(vocab.map(x=>x[0])),qIds=new Set(questions.map(x=>x.id));
    const aliases=new Map(vocab.flatMap(x=>(x[4]?.aliases||[]).map(a=>[a,x[0]])));
    const groupIds=new Set(['all',...vocab.flatMap(x=>x[4]?.groups||[])]),typeIds=new Set(['all',...vocab.flatMap(x=>x[1].split('/'))]);
    const word=x=>wordIds.has(x)?x:aliases.get(x)||null;
    const unique=(items,lookup)=>[...new Set((Array.isArray(items)?items:[]).map(lookup).filter(Boolean))];
    const pick=(x,set)=>set.has(x)?x:null;
    function normalize(raw,strict=false){
      if(!object(raw))throw Error('File dữ liệu phải là một object JSON.');
      if(raw.schemaVersion!==undefined&&!int(raw.schemaVersion,1,VERSION))throw Error('Phiên bản dữ liệu chưa được hỗ trợ.');
      if(strict){
        for(const k of ['completed','known','attempts','bookmarks'])if(!Array.isArray(raw[k]))throw Error('Thiếu danh sách '+k);
        for(const k of ['days','mistakes'])if(!object(raw[k]))throw Error('Thiếu dữ liệu '+k);
        for(const [k,min,max,step] of [['goal',10,990,5],['daily',1,200,1],['learnDaily',1,25,1],['vocabDaily',1,100,1]])if((k==='goal'||k==='daily'||own(raw,k))&&(!int(raw[k],min,max)||raw[k]%step))throw Error('Mục tiêu không hợp lệ: '+k);
        if(raw.attempts.some(a=>!object(a)||!isDate(a.date)||!int(a.total,0,10000000)||!int(a.correct,0,a.total)))throw Error('Lịch sử làm bài không hợp lệ.');
        if(Object.entries(raw.days).some(([k,d])=>!isDate(k)||!object(d)||['questions','correct','lessons','words','reviews'].some(n=>own(d,n)&&!int(d[n],0,10000000))))throw Error('Thống kê ngày không hợp lệ.');
      }
      const s=fresh();
      s.study=studyModel.normalize(raw.study);
      s.revision=Number.isSafeInteger(raw.revision)&&raw.revision>=0?raw.revision:0;
      if(typeof raw.epoch==='string'&&raw.epoch.length<=100)s.epoch=raw.epoch;
      for(const [field,lookup] of [['wordStamp',word],['lessonStamp',x=>pick(x,lessonIds)]])if(object(raw[field]))for(const [id,v] of Object.entries(raw[field])){const k=lookup(id);if(k&&Number.isSafeInteger(v)&&v>0)s[field][k]=v}
      if(object(raw.preferences))for(const k of Object.keys(s.preferences))if(typeof raw.preferences[k]==='boolean')s.preferences[k]=raw.preferences[k];
      for(const [k,min,max,step] of [['goal',10,990,5],['daily',1,200,1],['learnDaily',1,25,1],['vocabDaily',1,100,1]])if(int(raw[k],min,max)&&raw[k]%step===0)s[k]=raw[k];
      s.theme=raw.theme==='dark'?'dark':'light';
      s.completed=unique(raw.completed,x=>pick(x,lessonIds));s.known=unique(raw.known,word);
      s.everLessons=unique([...(Array.isArray(raw.everLessons)?raw.everLessons:[]),...s.completed],x=>pick(x,lessonIds));
      s.everWords=unique([...(Array.isArray(raw.everWords)?raw.everWords:[]),...s.known],word);
      s.bookmarks=unique(raw.bookmarks,x=>pick(x,qIds));s.lastLesson=pick(raw.lastLesson,lessonIds);
      if(Array.isArray(raw.attempts))s.attempts=raw.attempts.filter(a=>object(a)&&isDate(a.date)&&int(a.total,0,10000000)&&int(a.correct,0,a.total)).map(a=>{
        const {date,total,correct}=a, out={date,total,correct};
        if(Array.isArray(a.questions))out.questions=a.questions.filter(r=>object(r)&&qIds.has(r.id)&&typeof r.correct==='boolean').map(r=>({id:r.id,correct:r.correct}));
        if(typeof a.topic==='string'&&(lessonIds.has(a.topic)||['all','mistakes','saved','grammar','word'].includes(a.topic)))out.topic=a.topic;
        if(int(a.seconds,0,10000000))out.seconds=a.seconds;
        return out;
      });
      if(object(raw.mistakes))for(const [id,m] of Object.entries(raw.mistakes))if(qIds.has(id)&&object(m)&&int(m.answer,0,3)&&int(m.times,1,10000000)){s.mistakes[id]={answer:m.answer,times:m.times};if(isDate(m.date))s.mistakes[id].date=m.date}
      if(object(raw.days))for(const [k,d] of Object.entries(raw.days))if(isDate(k)&&object(d)){
        const out=blankDay();for(const key of ['questions','correct','lessons','words','reviews'])out[key]=count(d[key]);out.correct=Math.min(out.correct,out.questions);
        out.lessonIds=unique(d.lessonIds,x=>pick(x,lessonIds));out.wordIds=unique(d.wordIds,word);out.reviewIds=unique(d.reviewIds,word);out.lessonReviewIds=unique(d.lessonReviewIds,x=>pick(x,lessonIds));
        out.lessons=Math.max(out.lessonIds.length,out.lessons);out.words=Math.max(out.wordIds.length,out.words);out.reviews=Math.max(out.reviewIds.length+out.lessonReviewIds.length,out.reviews);
        s.days[k]=out;
      }
      for(const id of lessonIds)if(studyModel.mastery(s.study,id).passed){if(!s.completed.includes(id))s.completed.push(id);if(!s.everLessons.includes(id))s.everLessons.push(id)}
      s.everLessons=unique([...s.everLessons,...Object.values(s.days).flatMap(d=>d.lessonIds)],x=>pick(x,lessonIds));
      s.everWords=unique([...s.everWords,...Object.values(s.days).flatMap(d=>d.wordIds)],word);
      if(object(raw.reviews))for(const [id,r] of Object.entries(raw.reviews)){const k=word(id);if(k&&object(r)&&isDate(r.due)&&isDate(r.last)&&int(r.interval,0,365)&&int(r.times,0,10000000))s.reviews[k]={due:r.due,last:r.last,interval:r.interval,times:r.times}}
      if(object(raw.vocabResume)){const r=raw.vocabResume;s.vocabResume={group:groupIds.has(r.group)?r.group:'all',type:typeIds.has(r.type)?r.type:'all',subset:['all','todo','known'].includes(r.subset)?r.subset:'all',query:typeof r.query==='string'?r.query.slice(0,200):'',word:word(r.word)}}
      if(object(raw.session)&&isDate(raw.session.date)&&Array.isArray(raw.session.items)){
        const items=unique(raw.session.items,word).slice(0,150);
        const reviewed=unique(raw.session.done,word).filter(x=>items.includes(x));
        const freshIds=unique(raw.session.fresh,word).filter(x=>items.includes(x));
        if(items.length)s.session={date:raw.session.date,mode:['daily','quick','difficult','custom','reverse','listening'].includes(raw.session.mode)?raw.session.mode:'daily',items,done:reviewed,fresh:freshIds,word:items.includes(word(raw.session.word))&&!reviewed.includes(word(raw.session.word))?word(raw.session.word):items.find(x=>!reviewed.includes(x))||items[0]};
      }
      if(Array.isArray(raw.recallHistory))s.recallHistory=[...new Map(raw.recallHistory.filter(r=>object(r)&&typeof r.id==='string'&&r.id.length<=150&&word(r.word)&&isDate(r.date)&&['correct','hinted','wrong','skipped'].includes(r.result)).map(r=>[r.id,{id:r.id,word:word(r.word),date:r.date,result:r.result}])).values()];
      if(object(raw.recall)&&typeof raw.recall.id==='string'&&raw.recall.id.length<=100){
        const items=unique(raw.recall.items,word).slice(0,1804),results=Array.isArray(raw.recall.results)?raw.recall.results.filter(r=>object(r)&&items.includes(word(r.word))&&['correct','hinted','wrong','skipped'].includes(r.result)).map(r=>({word:word(r.word),result:r.result,answer:typeof r.answer==='string'?r.answer.slice(0,200):''})):[]; 
        const valid=results.every((r,i)=>r.word===items[i])&&results.length<=items.length;
        if(items.length&&valid)s.recall={id:raw.recall.id,items,results,index:int(raw.recall.index,Math.max(0,results.length-1),results.length)?raw.recall.index:results.length,hint:raw.recall.hint===true};
      }
      s.voice=['en-US','en-GB'].includes(raw.voice)?raw.voice:s.voice;
      if(typeof raw.rate==='number'&&raw.rate>=.6&&raw.rate<=1.2)s.rate=raw.rate;
      return s;
    }
    function day(s,k=date()){return s.days[k]||(s.days[k]=blankDay())}
    const stamp=(s,field,id)=>{s[field][id]=Math.max(Date.now(),(s[field][id]||0)+1)};
    function markLesson(s,id,k=date()){
      if(!lessonIds.has(id))return false;
      stamp(s,'lessonStamp',id);
      if(s.completed.includes(id)){s.completed=s.completed.filter(x=>x!==id);return false}
      s.completed.push(id);if(!s.everLessons.includes(id)){s.everLessons.push(id);const d=day(s,k);d.lessonIds.push(id);d.lessons++}
      return true;
    }
    function reviewLesson(s,id,k=date()){if(!lessonIds.has(id)||!s.completed.includes(id))return false;const d=day(s,k);if(!d.lessonReviewIds.includes(id)){d.lessonReviewIds.push(id);d.reviews++}return true}
    function reconcile(s,id,known,k=date()){
      const session=s.session;if(!session||session.date!==k||!session.items.includes(id))return;
      if(known&&!session.done.includes(id))session.done.push(id);
      if(!known)session.done=session.done.filter(x=>x!==id);
      if(session.done.includes(session.word)||!session.items.includes(session.word))session.word=session.items.find(x=>!session.done.includes(x))||id;
    }
    function markWord(s,id,k=date()){
      if(!wordIds.has(id))return false;
      const old=s.reviews[id], known=!s.known.includes(id);
      if(known){s.known.push(id);if(!s.everWords.includes(id)){s.everWords.push(id);const d=day(s,k);d.wordIds.push(id);d.words++}}
      else s.known=s.known.filter(x=>x!==id);
      const d=new Date(k+'T12:00:00');d.setDate(d.getDate()+1);
      s.reviews[id]={due:known?(old?.due>k?old.due:date(d)):k,last:k,interval:known?Math.max(1,old?.interval||1):1,times:old?.times||0};
      stamp(s,'wordStamp',id);reconcile(s,id,known,k);return known;
    }
    function schedule(s,id,grade,k=date(),review=true){
      if(!wordIds.has(id)||!['again','good','easy'].includes(grade))return false;
      const old=s.reviews[id],interval=grade==='again'?1:grade==='easy'?Math.min(365,Math.max(4,(old?.interval||1)*3)):Math.min(365,Math.max(1,(old?.interval||0)*2));
      const d=new Date(k+'T12:00:00');d.setDate(d.getDate()+interval);
      s.reviews[id]={last:k,due:grade==='again'?k:date(d),interval,times:(old?.times||0)+1};
      if(review){const r=day(s,k);if(!r.reviewIds.includes(id)){r.reviewIds.push(id);r.reviews++}}
      if(grade==='again')s.known=s.known.filter(x=>x!==id);
      else if(!s.known.includes(id)){s.known.push(id);if(!s.everWords.includes(id)){s.everWords.push(id);const r=day(s,k);r.wordIds.push(id);r.words++}}
      stamp(s,'wordStamp',id);return true;
    }
    function due(s,k=date()){const known=new Set(s.known);return vocab.filter(v=>s.reviews[v[0]]?s.reviews[v[0]].due<=k:known.has(v[0])).map(v=>v[0]).sort((a,b)=>(s.reviews[a]?.due||'0000-00-00').localeCompare(s.reviews[b]?.due||'0000-00-00')||a.localeCompare(b))}
    function buildSession(s,ids,k=date(),mode='daily'){
      const items=unique(ids,word).slice(0,150),ever=new Set(s.everWords);
      return items.length?{date:k,mode,items,done:[],fresh:items.filter(id=>!ever.has(id)),word:items[0]}:null;
    }
    function sessionPlan(s,k=date()){
      const ever=new Set(s.everWords);let quota=Math.max(0,s.vocabDaily-(s.days[k]?.words||0));
      const review=[];for(const id of due(s,k)){if(review.length===20)break;if(!ever.has(id)){if(quota===0)continue;quota--}review.push(id)}
      // Reserve only scheduled, not all overdue, unmastered items.
      quota=Math.max(0,s.vocabDaily-(s.days[k]?.words||0)-review.filter(id=>!ever.has(id)).length);
      const selected=new Set(review);
      const freshIds=vocab.filter(v=>!ever.has(v[0])&&!selected.has(v[0])&&!s.reviews[v[0]]).slice(0,quota).map(v=>v[0]);
      const plan=buildSession(s,[...review,...freshIds],k);
      // Fresh contains never mastered words (including overdue attempts).
      return plan;
    }
    function limitDaily(s,k=date()){
      const r=s.session;if(!r||r.date!==k||r.mode!=='daily')return;
      let slots=Math.max(0,s.vocabDaily-(s.days[k]?.words||0));const ever=new Set(s.everWords);
      r.items=r.items.filter(id=>{if(r.done.includes(id)||ever.has(id))return true;if(slots>0){slots--;return true}return false});
      r.fresh=r.fresh.filter(id=>r.items.includes(id));r.done=r.done.filter(id=>r.items.includes(id));
      if(!r.items.length){s.session=null;return}
      if(!r.items.includes(r.word)||r.done.includes(r.word))r.word=r.items.find(id=>!r.done.includes(id))||r.items[0]
    }
    function sessionSummary(s,k=date()){
      const active=s.session?.date===k&&s.session.done.length<s.session.items.length?s.session:null,plan=active||sessionPlan(s,k);
      const remaining=plan?plan.items.filter(id=>!plan.done.includes(id)):[],ever=new Set(s.everWords);
      return {active,plan,newWords:remaining.filter(id=>!ever.has(id)).length,review:remaining.filter(id=>ever.has(id)).length,due:due(s,k).length};
    }
    function markSession(s,id,grade,k=date()){
      if(!s.session||s.session.date!==k||s.session.word!==id||!s.session.items.includes(id)||s.session.done.includes(id))return false;
      if(s.session.mode==='daily'&&grade!=='again'&&!s.everWords.includes(id)&&(s.days[k]?.words||0)>=s.vocabDaily)return false;
      if(!schedule(s,id,grade,k,s.everWords.includes(id)))return false;
      if(grade!=='again')s.session.done.push(id);
      const remaining=s.session.items.filter(x=>!s.session.done.includes(x));s.session.word=remaining.find(x=>x!==id)||remaining[0]||id;return true;
    }
    const normalizeAnswer=x=>String(x??'').normalize('NFKC').trim().replace(/\s+/g,' ').replace(/[‘’]/g,"'").replace(/[‐‑–—]/g,'-').replace(/[.!?…]+$/,'').trim().toLowerCase();
    const vocabById=new Map(vocab.map(v=>[v[0],v]));
    function recallIds(s,ids,limit=10){const known=new Set(s.known),errors=new Map();for(const r of s.recallHistory)if(['wrong','skipped'].includes(r.result))errors.set(r.word,(errors.get(r.word)||0)+1);return unique(ids||s.known,word).filter(id=>known.has(id)).sort((a,b)=>(errors.get(b)||0)-(errors.get(a)||0)||(s.reviews[a]?.due||'').localeCompare(s.reviews[b]?.due||'')||a.localeCompare(b)).slice(0,limit)}
    function startRecall(s,ids,limit=10){const items=recallIds(s,ids,limit);if(!items.length)return false;s.recall={id:globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2),items,results:[],index:0,hint:false};return true}
    function checkRecall(s,expected,answer,{skip=false,k=date(),sessionId,index}={}){
      const r=s.recall;if(!r||!expected||!vocabById.has(expected)||(sessionId!==undefined&&r.id!==sessionId)||(index!==undefined&&r.index!==index)||r.items[r.index]!==expected||r.results.length!==r.index||(!skip&&!normalizeAnswer(answer)))return false;
      const v=vocabById.get(expected),correct=[expected,...(v[4].recallAnswers||[])].some(x=>normalizeAnswer(x)===normalizeAnswer(answer));
      const result=skip?'skipped':correct?(r.hint?'hinted':'correct'):'wrong';
      r.results.push({word:expected,result,answer:String(answer||'').slice(0,200)});
      s.recallHistory.push({id:r.id+':'+r.index,word:expected,date:k,result});
      // A wrong recall makes the item due today but preserves the learned flag/history; hinted remains due soon.
      const old=s.reviews[expected],d=new Date(k+'T12:00:00');d.setDate(d.getDate()+1);
      // A word manually unmarked in another tab during Recall stays unmarked.
      if(!s.known.includes(expected)){const dayRec=day(s,k);if(!dayRec.reviewIds.includes(expected)){dayRec.reviewIds.push(expected);dayRec.reviews++}return result}
      if(result==='correct'){if(!old||old.due<=k)schedule(s,expected,'good',k,true);else {const dayRec=day(s,k);if(!dayRec.reviewIds.includes(expected)){dayRec.reviewIds.push(expected);dayRec.reviews++}stamp(s,'wordStamp',expected)}}
      else {s.reviews[expected]={last:k,due:result==='hinted'?(old?.due&&old.due<date(d)?old.due:date(d)):k,interval:1,times:(old?.times||0)+1};stamp(s,'wordStamp',expected);const dayRec=day(s,k);if(!dayRec.reviewIds.includes(expected)){dayRec.reviewIds.push(expected);dayRec.reviews++}}
      if(result==='wrong'||result==='skipped')reconcile(s,expected,false,k);
      return result;
    }
    function nextRecall(s,expected,{sessionId,index}={}){const r=s.recall;if(!r||!expected||(sessionId!==undefined&&r.id!==sessionId)||(index!==undefined&&r.index!==index)||r.items[r.index]!==expected||r.results.length!==r.index+1)return false;r.index++;r.hint=false;return true}
    function active(d){return Boolean(d&&(d.lessons||d.words||d.reviews))}
    function streak(s,k=date()){
      let d=new Date(k+'T12:00:00'),n=0;if(!active(s.days[date(d)]))d.setDate(d.getDate()-1);
      while(active(s.days[date(d)])){n++;d.setDate(d.getDate()-1)}return n;
    }
    function merge(a,b){
      const s=copy(a);
      s.study=studyModel.merge(a.study,b.study);
      for(const k of ['everLessons','everWords','bookmarks'])s[k]=[...new Set([...a[k],...b[k]])];
      s.attempts=[...new Map([...a.attempts,...b.attempts].map(v=>[JSON.stringify(v),v])).values()];
      for(const [id,m] of Object.entries(b.mistakes))if(!s.mistakes[id]||(m.date||'')>(s.mistakes[id].date||''))s.mistakes[id]=m;
      for(const [field,stamps,ids] of [['known','wordStamp',wordIds],['completed','lessonStamp',lessonIds]]){
        const union=new Set([...a[field],...b[field]]),out=[];
        for(const id of ids){const x=a[stamps][id]||0,y=b[stamps][id]||0;const takeB=y>x||(!x&&!y&&field==='known'&&(b.reviews[id]?.last||'')>(a.reviews[id]?.last||''));const takeA=x>y;
          if(takeB?b[field].includes(id):takeA||x?a[field].includes(id):union.has(id))out.push(id);
          if(x||y)s[stamps][id]=Math.max(x,y);
          if(field==='known'&&(takeB||(!a.reviews[id]&&b.reviews[id]))){if(b.reviews[id])s.reviews[id]=copy(b.reviews[id]);else delete s.reviews[id]}
        }
        s[field]=out;
      }
      s.recallHistory=[...new Map([...a.recallHistory,...b.recallHistory].map(v=>[v.id,v])).values()];
      if(s.session?.date===date())for(const id of s.session.items)if((b.wordStamp[id]||0)>(a.wordStamp[id]||0))reconcile(s,id,s.known.includes(id));

      for(const [k,d] of Object.entries(b.days)){
        if(!s.days[k]){s.days[k]=d;continue}
        const t=s.days[k];for(const [field,ids] of [['lessons','lessonIds'],['words','wordIds'],['reviews','reviewIds']]){t[ids]=[...new Set([...t[ids],...d[ids]])];t[field]=Math.max(t[field],d[field],t[ids].length)}
        t.lessonReviewIds=[...new Set([...t.lessonReviewIds,...d.lessonReviewIds])];t.reviews=Math.max(t.reviews,t.reviewIds.length+t.lessonReviewIds.length);
        for(const field of ['questions','correct'])t[field]=Math.max(t[field],d[field]);
      }
      return normalize(s);
    }
    function read(storage,{migrate=true}={}){
      let raw;try{raw=storage.getItem(KEY);if(raw===null)return {state:fresh(),notice:'',raw};const parsed=JSON.parse(raw);const state=normalize(parsed,true);if(parsed.schemaVersion!==VERSION&&migrate){
        try{if(storage.getItem(BACKUP)===null)storage.setItem(BACKUP,raw);else if(storage.getItem(KEY+'-migration-backup')===null)storage.setItem(KEY+'-migration-backup',raw);storage.setItem(KEY,JSON.stringify(state));return {state,notice:'Đã nâng cấp tiến độ cũ. Có bản sao lưu trong Cài đặt.',raw:JSON.stringify(state)}}catch(e){return {state,locked:true,raw,notice:'Không thể lưu bản nâng cấp. Tiến độ gốc vẫn được giữ trên trình duyệt.'}}
      }return {state,notice:'',raw}}catch(e){try{if(raw!==null&&raw!==undefined&&!storage.getItem(KEY+'-quarantine'))storage.setItem(KEY+'-quarantine',raw)}catch(_){}return {state:fresh(),locked:true,raw,notice:'Không đọc được tiến độ. Dữ liệu gốc đang được giữ nguyên; hãy khôi phục hoặc tải xuống trong Cài đặt.'}}
    }
    function write(storage,s,{backup=false,recover=false,expectedRaw}={}){
      try{const current=storage.getItem(KEY);if(expectedRaw!==undefined&&current!==expectedRaw)return false;
        if(!recover&&read(storage,{migrate:false}).locked)return false;
        if(backup&&current!==null)storage.setItem(recover?KEY+'-quarantine':BACKUP,current);
        storage.setItem(KEY,JSON.stringify(s));return true
      }catch(e){return false}
    }
    return {studyModel,normalize,day,markLesson,reviewLesson,markWord,schedule,due,sessionPlan,sessionSummary,limitDaily,buildSession,markSession,reconcile,recallIds,startRecall,checkRecall,nextRecall,normalizeAnswer,streak,merge,read,write,word,active};
  }
  return {KEY,BACKUP,VERSION,copy,date,fresh,model};
});
