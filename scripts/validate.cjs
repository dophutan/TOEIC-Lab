const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const dist=path.resolve(__dirname,'../dist');
global.window={};require(path.join(dist,'data.js'));
const {LESSONS:L,QUESTIONS:Q,VOCAB:V}=window;
assert.equal(L.length,25);assert.equal(Q.length,39);assert.equal(V.length,1804);
assert.deepEqual({lessons:L.map(l=>l.id),words:V.map(v=>v[0]),questions:Q.map(q=>q.id)},require('./identity-v4.2.json'));
const ids=new Set(L.map(x=>x.id)),words=new Set(V.map(x=>x[0])),questionIds=new Set(Q.map(x=>x.id));
assert.equal(ids.size,L.length);assert.equal(words.size,V.length);assert.equal(questionIds.size,Q.length);
assert.equal(V.filter(v=>v[4].groups.includes('core')).length,18);
assert(V.filter(v=>v[4].groups.includes('ets')).length>=488);
const aliases=new Set();
for(const v of V){
 assert(typeof v[0]==='string'&&v[0]&&v[4].id===v[0]);
 assert(typeof v[1]==='string'&&v[1]&&typeof v[2]==='string'&&v[2]);
 assert(Array.isArray(v[4].groups)&&v[4].groups.length&&typeof v[3]==='string');
 if(v[4].ipa)assert(/^\/.*\/$/.test(v[4].ipa));
 for(const a of v[4].aliases||[]){assert(!aliases.has(a)&&!words.has(a));aliases.add(a)}
 for(const f of [...(v[4].family||[]),...(v[4].synonyms||[])])assert(words.has(f),'Missing linked word '+f);
}
for(const l of L){assert(Q.some(q=>q.topic===l.id));assert(!l.pdf&&!l.source);assert(l.rules.length&&l.example&&l.vi&&l.extraExample?.en&&l.extraExample?.vi)}
for(const q of Q){assert(ids.has(q.topic));assert.equal(q.options.length,4);assert.equal(q.explain.length,4);assert(Number.isInteger(q.answer)&&q.answer>=0&&q.answer<4);assert(q.translation)}
const html=fs.readFileSync(path.join(dist,'index.html'),'utf8');
const assets=['favicon.png','icon-192.png','apple-touch-icon.png','style.css','study.css','iconsax.js','data.js','study-core.js','exercise-bank.js','core.js','lessons.js','part5.js','vocab.js','recall.js','exercises.js','app.js'];
for(const f of assets){assert(f==='part5.js'||html.includes('"'+f+'?v=')||html.includes('"'+f+'"'));assert(fs.existsSync(path.join(dist,f)))}
assert.deepEqual(fs.readdirSync(dist).sort((a,b)=>a.localeCompare(b,'en')),['.nojekyll','index.html',...assets].sort((a,b)=>a.localeCompare(b,'en')));
assert(fs.readFileSync(path.join(dist,'app.js'),'utf8').includes('part5:false'));
console.log('PASS data integrity:',L.length,'lessons,',Q.length,'hidden questions,',V.length,'vocabulary entries; aliases',aliases.size,'examples',V.filter(v=>v[3]).length,'IPA',V.filter(v=>v[4].ipa).length);
