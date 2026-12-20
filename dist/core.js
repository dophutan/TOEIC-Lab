/* Pure progress model. Node-compatible for regression tests. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.ToeicCore=api})(typeof window==='undefined'?globalThis:window,()=>{
  'use strict';
  const KEY='toeic-lab-v1', BACKUP=KEY+'-backup', VERSION=2, copy=x=>JSON.parse(JSON.stringify(x));
  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k), object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
  const int=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
  const count=n=>int(n,0,10000000)?n:0;
  const date=d=>{d=d||new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
  const isDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
  const blankDay=()=>({questions:0,correct:0,lessons:0,words:0,reviews:0,lessonIds:[],wordIds:[],reviewIds:[],lessonReviewIds:[]});
  const fresh=()=>({schemaVersion:VERSION,goal:750,daily:10,learnDaily:1,vocabDaily:5,completed:[],everLessons:[],attempts:[],mistakes:{},bookmarks:[],known:[],everWords:[],days:{},reviews:{},theme:'light',lastLesson:null,vocabResume:{group:'all',type:'all',subset:'all',query:'',word:null},session:null,voice:'en-US',rate:.85});
  function model(lessons,vocab,questions){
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
      s.everLessons=unique([...s.everLessons,...Object.values(s.days).flatMap(d=>d.lessonIds)],x=>pick(x,lessonIds));
      s.everWords=unique([...s.everWords,...Object.values(s.days).flatMap(d=>d.wordIds)],word);
      if(object(raw.reviews))for(const [id,r] of Object.entries(raw.reviews)){const k=word(id);if(k&&object(r)&&isDate(r.due)&&isDate(r.last)&&int(r.interval,0,365)&&int(r.times,0,10000000))s.reviews[k]={due:r.due,last:r.last,interval:r.interval,times:r.times}}
      if(object(raw.vocabResume)){const r=raw.vocabResume;s.vocabResume={group:groupIds.has(r.group)?r.group:'all',type:typeIds.has(r.type)?r.type:'all',subset:['all','todo','known'].includes(r.subset)?r.subset:'all',query:typeof r.query==='string'?r.query.slice(0,200):'',word:word(r.word)}}
      if(object(raw.session)&&isDate(raw.session.date)&&Array.isArray(raw.session.items)){
        const items=unique(raw.session.items,word).slice(0,150);
        const reviewed=unique(raw.session.done,word).filter(x=>items.includes(x));
        const freshIds=unique(raw.session.fresh,word).filter(x=>items.includes(x));
        if(items.length)s.session={date:raw.session.date,items,done:reviewed,fresh:freshIds,word:items.includes(word(raw.session.word))&&!reviewed.includes(word(raw.session.word))?word(raw.session.word):items.find(x=>!reviewed.includes(x))||items[0]};
      }
      s.voice=['en-US','en-GB'].includes(raw.voice)?raw.voice:s.voice;
      if(typeof raw.rate==='number'&&raw.rate>=.6&&raw.rate<=1.2)s.rate=raw.rate;
      return s;
    }
    function day(s,k=date()){return s.days[k]||(s.days[k]=blankDay())}
    function markLesson(s,id,k=date()){
      if(!lessonIds.has(id))return false;
      if(s.completed.includes(id)){s.completed=s.completed.filter(x=>x!==id);return false}
      s.completed.push(id);if(!s.everLessons.includes(id)){s.everLessons.push(id);const d=day(s,k);d.lessonIds.push(id);d.lessons++}
      return true;
    }
    function reviewLesson(s,id,k=date()){if(!lessonIds.has(id)||!s.completed.includes(id))return false;const d=day(s,k);if(!d.lessonReviewIds.includes(id)){d.lessonReviewIds.push(id);d.reviews++}return true}
    function markWord(s,id,k=date()){
      if(!wordIds.has(id))return false;
      if(s.known.includes(id)){s.known=s.known.filter(x=>x!==id);const old=s.reviews[id];s.reviews[id]={due:k,last:k,interval:1,times:old?.times||0};return false}
      s.known.push(id);
      if(!s.everWords.includes(id)){s.everWords.push(id);const d=day(s,k);d.wordIds.push(id);d.words++}
      if(!s.reviews[id])schedule(s,id,'good',k,false);
      return true;
    }
    function schedule(s,id,grade,k=date(),review=true){
      if(!wordIds.has(id)||!['again','good','easy'].includes(grade))return;
      const old=s.reviews[id],interval=grade==='again'?1:grade==='easy'?Math.min(365,Math.max(4,(old?.interval||1)*3)):Math.min(365,Math.max(1,(old?.interval||0)*2));
      const d=new Date(k+'T12:00:00');d.setDate(d.getDate()+interval);
      s.reviews[id]={last:k,due:grade==='again'?k:date(d),interval,times:(old?.times||0)+1};
      if(review){const r=day(s,k);if(!r.reviewIds.includes(id)){r.reviewIds.push(id);r.reviews++}}
      if(grade==='again')s.known=s.known.filter(x=>x!==id);
      else if(!s.known.includes(id)){s.known.push(id);if(!s.everWords.includes(id)){s.everWords.push(id);const r=day(s,k);r.wordIds.push(id);r.words++}}
    }
    function due(s,k=date()){const known=new Set(s.known);return vocab.filter(v=>s.reviews[v[0]]?s.reviews[v[0]].due<=k:known.has(v[0])).map(v=>v[0])}
    function sessionPlan(s,k=date()){
      const review=due(s,k).slice(0,20),reviewSet=new Set(review),ever=new Set(s.everWords);
      const freshIds=vocab.filter(v=>!ever.has(v[0])&&!reviewSet.has(v[0])).slice(0,Math.max(0,s.vocabDaily-(s.days[k]?.words||0))).map(v=>v[0]);
      const items=[...review,...freshIds];
      return items.length?{date:k,items,done:[],fresh:freshIds,word:items[0]}:null;
    }
    function markSession(s,id,grade,k=date()){
      if(!s.session||!s.session.items.includes(id))return false;
      schedule(s,id,grade,k,!s.session.fresh.includes(id)||s.everWords.includes(id));
      if(grade!=='again'&&!s.session.done.includes(id))s.session.done.push(id);
      if(grade==='again')s.session.done=s.session.done.filter(x=>x!==id);
      let remaining=s.session.items.filter(x=>!s.session.done.includes(x));
      s.session.word=remaining.find(x=>x!==id)||remaining[0]||id;
      return true;
    }
    function active(d){return Boolean(d&&(d.lessons||d.words||d.reviews))}
    function streak(s,k=date()){
      let d=new Date(k+'T12:00:00'),n=0;if(!active(s.days[date(d)]))d.setDate(d.getDate()-1);
      while(active(s.days[date(d)])){n++;d.setDate(d.getDate()-1)}return n;
    }
    function merge(a,b){
      const s=copy(a);
      for(const k of ['completed','known','everLessons','everWords','bookmarks'])s[k]=[...new Set([...a[k],...b[k]])];
      s.attempts=[...new Map([...a.attempts,...b.attempts].map(v=>[JSON.stringify(v),v])).values()];
      for(const [id,m] of Object.entries(b.mistakes))if(!s.mistakes[id]||(m.date||'')>(s.mistakes[id].date||''))s.mistakes[id]=m;
      for(const [id,r] of Object.entries(b.reviews))if(!s.reviews[id]||r.last>s.reviews[id].last)s.reviews[id]=r;
      for(const [k,d] of Object.entries(b.days)){
        if(!s.days[k]){s.days[k]=d;continue}
        const t=s.days[k];for(const [field,ids] of [['lessons','lessonIds'],['words','wordIds'],['reviews','reviewIds']]){t[ids]=[...new Set([...t[ids],...d[ids]])];t[field]=Math.max(t[field],d[field],t[ids].length)}
        t.lessonReviewIds=[...new Set([...t.lessonReviewIds,...d.lessonReviewIds])];t.reviews=Math.max(t.reviews,t.reviewIds.length+t.lessonReviewIds.length);
        for(const field of ['questions','correct'])t[field]=Math.max(t[field],d[field]);
      }
      return normalize(s);
    }
    function read(storage){
      let raw;try{raw=storage.getItem(KEY);if(!raw)return {state:fresh(),notice:''};const parsed=JSON.parse(raw);const state=normalize(parsed);if(parsed.schemaVersion!==VERSION){
        try{storage.setItem(BACKUP,raw);storage.setItem(KEY,JSON.stringify(state));return {state,notice:'Đã nâng cấp tiến độ cũ. Có bản sao lưu trong Cài đặt.'}}catch(e){return {state,notice:'Không thể lưu bản nâng cấp. Tiến độ gốc vẫn được giữ trên trình duyệt.'}}
      }return {state,notice:''}}catch(e){try{if(raw&&!storage.getItem(BACKUP))storage.setItem(BACKUP,raw)}catch(_){}return {state:fresh(),notice:'Không đọc được tiến độ đã lưu. Hãy kiểm tra bản sao lưu trước khi học.'}}
    }
    function write(storage,s,{backup=false}={}){try{if(backup){const current=storage.getItem(KEY);if(current!==null)storage.setItem(BACKUP,current)}storage.setItem(KEY,JSON.stringify(s));return true}catch(e){return false}}
    return {normalize,day,markLesson,reviewLesson,markWord,schedule,due,sessionPlan,markSession,streak,merge,read,write,word,active};
  }
  return {KEY,BACKUP,VERSION,copy,date,fresh,model};
});
