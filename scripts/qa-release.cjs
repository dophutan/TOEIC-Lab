// Release-gate runner. Local loopback only; never deploy/push/publish.
// Records real executed results, source identity, browser versions and artifacts.
'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto'),{spawn}=require('node:child_process');
const root=path.resolve(__dirname,'..'),stamp=new Date().toISOString().replace(/[:.]/g,'-'),out=path.join(root,'qa-results',stamp);
fs.mkdirSync(out,{recursive:true});
const hashFile=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)]);
const files=[...walk(path.join(root,'dist')),...walk(path.join(root,'scripts')),path.join(root,'package.json'),path.join(root,'.github/workflows/deploy.yml')].sort();
const manifest={version:require('../package.json').version,startedAt:new Date().toISOString(),node:process.version,platform:process.platform,arch:process.arch,sourceFiles:files.map(f=>({file:path.relative(root,f),sha256:hashFile(f)})),results:[],disclaimer:'Browser automation is not physical iOS Safari. No deploy.'};
manifest.sourceDigest=crypto.createHash('sha256').update(JSON.stringify(manifest.sourceFiles)).digest('hex');
function persist(){fs.writeFileSync(path.join(out,'summary.json'),JSON.stringify(manifest,null,2)+'\n')}
function record(r){manifest.results.push(r);persist();console.log(r.status,r.name,r.details||'')}
const run=(name,args,extraEnv={},expected)=>new Promise(resolve=>{
 const logName=name+'.log',log=fs.createWriteStream(path.join(out,logName));let output='',done=false;
 const env={...process.env};for(const k of ['TOEIC_ENGINE','TOEIC_PROFILE','TOEIC_CHROMIUM_PATH','TOEIC_WEBKIT_PATH','TOEIC_SCREENSHOTS'])delete env[k];
 Object.assign(env,extraEnv);
 const start=Date.now(),child=spawn(process.execPath,args,{cwd:root,env,stdio:['ignore','pipe','pipe']});
 const consume=d=>{const t=d.toString();output+=t;log.write(t);process.stdout.write(t)};
 child.stdout.on('data',consume);child.stderr.on('data',consume);
 const finish=(code,err='')=>{if(done)return;done=true;clearTimeout(timer);log.end();let status=code===0?'PASS':'FAIL',details=err||'exit '+code;if(status==='PASS'&&expected){const matches=output.split(/\r?\n/).filter(l=>expected.pattern.test(l)).length;if(matches!==expected.count||(expected.extra&&!output.includes(expected.extra))){status='FAIL';details='Expected '+expected.count+' profile PASS lines and all additional gates; got '+matches}}record({name,status,exitCode:code,durationMs:Date.now()-start,log:logName,details});resolve(status)};
 const timer=setTimeout(()=>{child.kill();finish(null,'Test timed out after 20 minutes')},20*60*1000);
 child.on('error',e=>finish(null,e.message));child.on('close',code=>finish(code));
});
async function probe(engine,launcher,base){
 let browser;const start=Date.now();
 try{
  browser=await launcher.launch({headless:true});const context=await browser.newContext(),page=await context.newPage();
  await page.goto(base);const capabilities=await page.evaluate(async()=>({secureContext:isSecureContext,webLocks:!!navigator.locks,rendered:document.querySelector('main').getBoundingClientRect().width===200,lock:!!navigator.locks&&await navigator.locks.request('toeic-qa-probe',()=>true)}));
  if(!capabilities.secureContext||!capabilities.webLocks||!capabilities.rendered||!capabilities.lock)throw Error('Browser capability probe did not pass: '+JSON.stringify(capabilities));
  record({name:engine+'-preflight',status:'PASS',browserVersion:browser.version(),capabilities,durationMs:Date.now()-start});return true;
 }catch(e){record({name:engine+'-preflight',status:'BLOCKED',details:e.message,durationMs:Date.now()-start});return false}
 finally{await browser?.close()}
}
(async()=>{
 persist();let server;
 try{
  let syntax=true;for(const f of files.filter(f=>/\.(js|cjs)$/.test(f)))if(await run('syntax-'+path.basename(f),['--check',f])!=='PASS')syntax=false;
  await run('data-integrity',['scripts/validate.cjs']);await run('unit',['scripts/unit.cjs']);await run('study-unit',['scripts/study-unit.cjs']);await run('integration-vm',['scripts/integration.cjs']);await run('content-audit',['scripts/content-audit.cjs']);
  let pw;try{pw=require('playwright');manifest.playwright=require('playwright/package.json').version}catch(e){manifest.playwright='not installed'}
  const expectedVersion=require('../package.json').devDependencies.playwright;record({name:'playwright-version',status:manifest.playwright===expectedVersion?'PASS':'BLOCKED',details:'Required '+expectedVersion+'; found '+manifest.playwright});
  server=http.createServer((req,res)=>{res.setHeader('Content-Type','text/html');res.end('<!doctype html><meta name="viewport" content="width=device-width"><main style="width:200px">QA probe</main>')});
  let base;try{await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});base='http://127.0.0.1:'+server.address().port+'/'}catch(e){record({name:'loopback-server',status:'BLOCKED',details:e.message})}
  for(const [engine,broadCount] of [['chromium',10],['webkit',3]]){
   const available=!!pw&&!!base&&await probe(engine,pw[engine],base);
   if(!available){if(!pw||!base)record({name:engine+'-preflight',status:'BLOCKED',details:!pw?'Playwright library missing':'Loopback server unavailable'});record({name:engine+'-responsive',status:'BLOCKED',details:'Engine preflight not passed'});record({name:engine+'-mobile',status:'BLOCKED',details:'Engine preflight not passed'});record({name:engine+'-exercise',status:'BLOCKED',details:'Engine preflight not passed'});continue}
   if(!syntax){record({name:engine+'-responsive',status:'BLOCKED',details:'Syntax test failed'});record({name:engine+'-mobile',status:'BLOCKED',details:'Syntax test failed'});continue}
   const env={TOEIC_ENGINE:engine,TOEIC_SCREENSHOTS:path.join(out,'screenshots',engine)};
   await run(engine+'-responsive',['scripts/responsive.cjs'],env,{pattern:new RegExp('^PASS '+engine+' \\d'),count:broadCount});
   await run(engine+'-mobile',['scripts/mobile-qa.cjs'],env,{pattern:new RegExp('^PASS '+engine+' '),count:14,extra:'PASS real same-origin two-tab independent writes'});
   await run(engine+'-exercise',['scripts/study-browser.cjs'],env,{pattern:new RegExp('^PASS '+engine+' exercise '),count:4});
  }
 }finally{if(server?.listening)server.close();manifest.finishedAt=new Date().toISOString();manifest.automatedGate=manifest.results.length>0&&manifest.results.every(x=>x.status==='PASS')?'PASS':'BLOCKED_OR_FAILED';manifest.physicalDeviceGate='PENDING_MANUAL';manifest.releaseReady=false;persist();console.log('Automated gate:',manifest.automatedGate,'\nReport:',path.join(out,'summary.json'),'\nPhysical-device gate: PENDING_MANUAL; no deploy performed.');if(manifest.automatedGate!=='PASS')process.exitCode=1}
})().catch(e=>{record({name:'runner',status:'FAIL',details:e.message});manifest.automatedGate='BLOCKED_OR_FAILED';persist();process.exitCode=1});
