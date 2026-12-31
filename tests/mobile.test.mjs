import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {existsSync, mkdtempSync, readFileSync} from 'node:fs';
import {rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createApp} from '../server.mjs';

// A private, loopback-only fixture. Production pages still forbid embedding.
const chrome = process.env.CHROME_BIN || ['/usr/bin/google-chrome','/usr/lib/chromium/chromium'].find(existsSync);
const asset = file => readFileSync(new URL('../dist/'+file,import.meta.url));

test('mobile assets load as WebP, retain the original desktop sheets and save over 80%', async t=>{
  const {server}=createApp();
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  for(const name of ['characters','club']){
    const file='assets/'+name+'-mobile.webp';
    const response=await fetch('http://127.0.0.1:'+server.address().port+'/'+file);
    assert.equal(response.headers.get('content-type'),'image/webp');
    const data=Buffer.from(await response.arrayBuffer());
    assert.equal(data.toString('ascii',8,12),'WEBP');
    assert.ok(data.length<asset('assets/'+name+'.png').length*.20);
    assert.ok(asset('mobile.css').toString().includes(file));
  }
});

test('both entry points load the shared phone UI before the game', ()=>{
  for(const name of ['index.html','online.html']){
    const page=asset(name).toString();
    assert.match(page,/viewport-fit=cover/);
    assert.match(page,/id="phoneStyle".*max-width: 720px/);
    assert.match(page,/<script src="mobile.js".*<script src="timer.js"/);
  }
  assert.doesNotThrow(()=>new Function(asset('mobile.js').toString()));
});

test('Chrome checks 8 seats, room options, untimed progress, keyboard, history, preview and desktop',
  {skip:!chrome && !process.env.GITHUB_ACTIONS ? 'Set CHROME_BIN to run the browser suite' : false,timeout:60000}, async t=>{
  assert.ok(chrome,'Expected Chrome on the Actions runner');
  const dir=mkdtempSync(join(tmpdir(),'who-mobile-'));
  const report=Promise.withResolvers();
  const files=['online.html','index.html','app.js','timer.js','online.js','mobile.js','mobile.css','online.css','style.css',
    'assets/characters-mobile.webp','assets/club-mobile.webp','assets/club.png','assets/characters.png'];
  const server=createServer(async(req,res)=>{
    if(req.url==='/done' && req.method==='POST'){
      let message='';
      for await(const c of req) message+=c;
      res.end();
      report.resolve(message);
      return;
    }
    if(req.url==='/'){
      res.setHeader('Content-Type','text/html;charset=utf-8');
      res.end(`<!doctype html><meta charset="utf-8"><iframe></iframe><script>
        const done = text=>fetch('/done',{method:'POST',body:text});
        (${exerciseLayout.toString()})().then(()=>done('OK'),err=>done(err.stack||String(err)));
      </script>`);
      return;
    }
    const file=req.url.slice(1);
    if(!files.includes(file)){res.writeHead(404);res.end();return}
    const type={css:'text/css',js:'text/javascript',html:'text/html;charset=utf-8',png:'image/png',webp:'image/webp'};
    res.setHeader('Content-Type',type[file.split('.').at(-1)]);
    res.end(asset(file));
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const proc=spawn(chrome,['--headless','--disable-gpu','--disable-background-networking','--no-first-run',
    '--no-default-browser-check','--user-data-dir='+dir,'http://127.0.0.1:'+server.address().port+'/'],
    {stdio:['ignore','ignore','pipe']});
  // Chrome helpers inherit stderr and can finish writing the profile after the parent exits.
  const closed=new Promise(resolve=>proc.once('close',resolve));
  let diagnostics='';
  proc.stderr.on('data',d=>{diagnostics=(diagnostics+d).slice(-1400)});
  proc.on('error',report.reject);
  proc.on('exit',code=>report.reject(Error('Chrome exited '+code+' '+diagnostics)));
  const timeout=setTimeout(()=>report.reject(Error('Browser fixture timed out '+diagnostics)),42000);
  t.after(async()=>{
    clearTimeout(timeout);
    server.closeAllConnections();
    server.close();
    if(proc.exitCode===null && proc.pid) proc.kill();
    await closed;
    await rm(dir,{recursive:true,force:true,maxRetries:3,retryDelay:200});
  });
  assert.equal(await report.promise,'OK');
});

async function exerciseLayout() {
  const frame=document.querySelector('iframe');
  const check=(ok,reason)=>{ if (!ok) throw new Error(`${frame.width}x${frame.height} ${reason}`) };
  const page=()=>frame.contentWindow;
  const el=selector=>frame.contentDocument.querySelector(selector);
  const click=selector=>{check(el(selector),selector+' missing');el(selector).click()};
  const settle=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const load=async(path,w,h)=>{
    frame.width=w;frame.height=h;
    await new Promise(r=>{frame.onload=r;frame.src=path});
    await settle();
  };
  const fits=(...selectors)=>{
    const stage=el('#stage').getBoundingClientRect();
    for (const sel of selectors) {
      const item=el(sel);
      const rect=item?.getBoundingClientRect();
      const container=item?.closest('#stage')?stage:{top:0,bottom:Number(frame.height)};
      check(rect && rect.width>0 && rect.height>0 && rect.left>=-1 && rect.right<=+frame.width+1 &&
        rect.top>=container.top-1 && rect.bottom<=container.bottom+1,
        `${sel} clipped, box ${JSON.stringify(rect)}, stage ${JSON.stringify(stage)}`);
    }
    check(el('html').scrollWidth<=+frame.width+1,'horizontal overflow');
  };
  const players=Array.from({length:8},(_,i)=>({
    id:'p'+i,avatar:i,name:'친구'+i,number:i+1,connected:true,ready:i!==0,secret:i===0?null:'제시어'+i
  }));
  const game={
    me:'p0',host:'p0',players,code:'ABCDEF',serverNow:Date.now(),seq:0,rev:0,
    chats:[],logs:[],round:0,turn:null,upNext:null,answerer:null,deadline:null,
    questionSeconds:90,answerSeconds:60,ownVote:null,ownProposal:null
  };
  const update=(changes,advance=true)=>{
    Object.assign(game,changes);
    if (advance) game.seq++;
    game.rev++;
    game.serverNow=Date.now();
    page().update(structuredClone(game));
  };
  for (const [w,h] of [[320,568],[360,640],[390,844],[430,932]]) {
    await load('/online.html',w,h);
    check(el('body').classList.contains('is-mobile'),'phone layout inactive');
    fits('#nickname','#timeSetup','#roomCode','#join');
    click('#timeSetup');
    check(el('#clubSheet').open,'time sheet closed');
    await Promise.all(el('#clubSheet').getAnimations().map(a=>a.finished));
    fits('#sheetTitle','#create');
    click('input[name=questionSeconds][value="90"]');
    click('input[name=answerSeconds][value="60"]');
    click('#sheetClose');
    check(page().readDurations().questionSeconds===90 && page().readDurations().answerSeconds===60,'room times lost');
    update({phase:'lobby',turn:null,answerer:null,round:0,deadline:null,chats:[],logs:[]});
    check(el('#playerStrip').children.length===8,'8-player strip missing');
    fits('#playerStrip button:last-child','#ready','#startGame','#chooseAvatar','#phoneDock');
    click('#chooseAvatar');
    check(el('#clubSheet .characters').children.length===16,'avatar list');
    await Promise.all(el('#clubSheet').getAnimations().map(a=>a.finished));
    fits('[data-character="0"]','[data-character="15"]');
    click('#sheetClose');
    click('[data-sheet=chat]');
    el('#message').value='초안';
    update({phase:'propose',subject:'p1',eligible:7,submitted:['p2','p3']});
    check(!el('#clubSheet').open && el('#chat').parentElement===el('footer'),'chat did not close');
    check(el('#setupBar').value===2 && !el('#timer'),'proposal progress');
    fits('#word','#propose','#setupBar');
    update({phase:'vote',votesCount:2,candidates:['제주도','치즈','장미','달','사자','나비','인천공항']});
    fits('#vote','#setupBar');
    check(!el('#timer'),'unexpected vote timer');
    update({phase:'turn',turn:'p0',subject:null,upNext:'p1',round:2,deadline:Date.now()+90000});
    fits('#targetName','#question','#questionSend','#timer','#phoneDock');
    click('#targetName');
    click('[data-pick=p3]');
    check(el('#targetName').textContent.includes('친구3'),'picker did not select');
    click('[data-seat=p2]');
    check(el('#targetName').textContent.includes('친구2'),'direct seat pick');
    el('#question').value='테스트 입력';
    update({chats:[{id:'chat',player:'p1',name:'친구1',text:'안녕',at:0}]},false);
    check(el('#unread').textContent==='1','chat badge');
    click('[data-sheet=chat]');
    check(el('#message').value==='초안' && el('#unread').hidden,'chat restored');
    click('#sheetClose');
    click('#guessMode');
    fits('#guess','#guessSend','#timer');
    click('#questionMode');
    check(el('#question').value==='테스트 입력' && el('#targetName').textContent.includes('친구2'),'draft or target changed');
    el('#question').focus();
    frame.height=280;
    await settle();
    fits('#question','#questionSend','#timer','#targetName');
    check(el('#timer').getBoundingClientRect().bottom<=el('#question').getBoundingClientRect().top,'timer overlap');
    el('#question').blur();
    frame.height=h;
    await settle();
    update({phase:'turn',turn:'p1',upNext:'p2'});
    click('[data-sheet=players]');
    update({phase:'answer',answerer:'p0',question:'가'.repeat(120),deadline:Date.now()+60000});
    check(!el('#clubSheet').open && el('.word-hint').textContent.includes('제시어1'),'answerer context');
    el('#answer').focus();
    frame.height=280;
    await settle();
    fits('.question-card','.word-hint','#answer','#answerSend','#timer');
    el('#answer').blur();
    frame.height=h;
    await settle();
    update({phase:'reveal',answer:'네',logs:[
      {asker:'p0',responder:'p1',question:'내 질문',answer:'네'},
      {asker:'p1',responder:'p0',question:'다른 질문',answer:'글쎄요'}
    ]});
    click('[data-sheet=history]');
    click('#onlyMine');
    check(el('#sheetContent').textContent.includes('내 질문')&&!el('#sheetContent').textContent.includes('다른 질문'),'history filter');
    click('#sheetClose');
    await load('/index.html',w,h);
    fits('#start','#ready','#nick','#chooseAvatar');
    const nav=el('#nav');
    for(const button of nav.querySelectorAll('button')){
      check(button.scrollWidth<=button.clientWidth+1,'preview tab too small: '+button.textContent);
    }
    click('[data-page="2"]');
    fits('#vote','#progress');
    click('[data-page="3"]');
    const active=el('#nav .active').getBoundingClientRect();
    const menu=nav.getBoundingClientRect();
    check(active.left>=menu.left-1 && active.right<=menu.right+1,'active preview tab clipped');
    click('[data-seat="3"]');
    check(!el('#ask').disabled,'preview player selection');
    fits('#ask','#question','#timer');
    click('#ask');
    fits('#respond','#answer','#timer');
  }
  await load('/online.html',1280,900);
  check(!el('body').classList.contains('is-mobile') && !el('#timeSetup').offsetWidth,'desktop mode');
  fits('#create','#join');
}
