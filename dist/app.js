const $=s=>document.querySelector(s),esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const titles=['대기방','제시어 제안','익명 투표','질문하기','답변하기','정답 도전','인정 투표','탈출 성공','최종 결과'];
const types=['신사','젊은 신사','귀부인','교수','메이드','탐정','신문 소년','선원','비행사','화가','집사','간호사','기자','마술사','노동자','사교계 여성'];
let players=[{n:'로즈',a:2},{n:localStorage.getItem('wai-name')||'잭',a:Number(localStorage.getItem('wai-avatar')??1)},{n:'올리버',a:3},{n:'엘리스',a:15},{n:'찰리',a:13},{n:'메리',a:4}],page=0,ready=false,choice='',proposal='붕어빵',question='놀이공원에서 볼 수 있나요?',answer='네, 빙글빙글 돌아가요.',guess='회전 목마',target=3,remaining=0,timer,logs=[],sound=false;
const portrait=a=>`<div class="portrait" role="img" aria-label="${types[a]}" style="background-position:${a%4*100/3}% ${Math.floor(a/4)*100/3}%"></div>`;
const hero=i=>`<div class="hero">${portrait(players[i].a)}<div class="hero-label">${page?String(i+1).padStart(2,'0')+' ':''}${esc(players[i].n)}</div></div>`;
function tone(frequency=440){if(!sound)return;let a=new AudioContext(),o=a.createOscillator(),g=a.createGain();o.connect(g);g.connect(a.destination);g.gain.value=.03;o.frequency.value=frequency;o.start();o.stop(a.currentTime+.08);o.onended=()=>a.close()}
let previewTimes={questionSeconds:30,answerSeconds:30};
// Feed the shared phone controls the same public fields used by the live client.
const samplePhases=['lobby','propose','vote','turn','answer','turn','judge','success','results'];
const previewChats=[],previewLog=[];
let selectedTarget='',previewStep=0;
function syncPreview(phase=samplePhases[page]){
 const setup=phase==='propose'||phase==='vote';
 const me=page===4?String(target):page===6?'0':'1';
 const roster=players.map((p,i)=>({
   id:String(i),name:p.n,number:i+1,avatar:p.a,connected:true,ready:i!==1||ready,
   secret:page<3||String(i)===me&&page<7?null:['붕어빵','회전목마','제주도','고래','지우개','수달'][i],
   rank:page>=3&&i===0?1:page>=7&&i===1?2:null
 }));
 const isTurn=page>=3&&page<=7;
 globalThis.clubMobile?.sync({
   phase,seq:previewStep,me,players:roster,turn:isTurn?'1':null,
   upNext:isTurn?'2':null,answerer:String(target),canJudge:page===6,
   logs:previewLog,chats:setup?[]:previewChats
 },selectedTarget);
}
function go(p,carryTime=false){
 previewStep++;
 selectedTarget='';
 clearInterval(timer);
 page=p;choice='';
 if(!carryTime)tone();
 render(carryTime);
}
function clock(n,fn,turn=false){
 remaining=n;
 clearInterval(timer);
 placeTimer($('.panel'));
 showTime(remaining,turn);
 timer=setInterval(()=>{
  remaining--;
  showTime(remaining,turn);
  if(turn&&remaining===10)tone(880);
  if(remaining<=0){clearInterval(timer);fn()}
 },1000);
}
function render(carryTime=false){let main=page===1||page===2?0:page===4?target:1;$('#phase').textContent=page===0?'대기방 · 6 / 8':titles[page];$('#nav').innerHTML=titles.map((t,i)=>`<button class="${i===page?'active':''}" data-page="${i}">${t}</button>`).join('');$('#nav').querySelectorAll('button').forEach(b=>b.onclick=()=>go(+b.dataset.page));$('#roster').innerHTML=players.map((p,i)=>`<div class="player ${page&&i===1?'self':''} ${page>=3&&page<=7&&i===1?'current':''}">${portrait(p.a)}<div>${page?String(i+1).padStart(2,'0')+' ':''}${esc(p.n)}<small>${page===0?(i===1?(ready?'준비 완료':'설정 중'):'준비 완료'):page>=3&&i===0?'탈출 1위':page>=7&&i===1?'탈출 2위':page>=3&&page<=7&&i===2?'다음 차례':main===i?'진행 중':'대기 중'}</small></div></div>`).join('');$('#bottom').innerHTML=page===0?`<div class="characters">${types.map((n,i)=>`<button data-avatar="${i}" class="${players[1].a===i?'selected':''}" aria-label="${n} 선택">${portrait(i)}<small>${n}</small></button>`).join('')}</div>`:players.map((p,i)=>i===main?'':`<div class="card">${portrait(p.a)}<span>${String(i+1).padStart(2,'0')} ${esc(p.n)}</span></div>`).join('');
let body='',eyebrow='A PRIVATE SOCIAL CLUB';
if(page===0)body=`<h1>제시어 맞히기</h1><button id="chooseAvatar" class="mobile-only">캐릭터 변경</button><label for="nick">닉네임</label><input aria-label="닉네임" id="nick" maxlength="16" value="${esc(players[1].n)}">${durationFields(previewTimes)}<div class="actions"><button id="ready">${ready?'준비 취소':'준비 완료'}</button><button id="start" ${ready?'':'disabled'}>체험 시작</button></div><p class="muted">사물, 음식, 동물, 장소, 인물 등 자유롭게 제안하세요.<br>제시어 선정에는 시간 제한이 없습니다.</p>`;
if(page===1){body=`<h1>로즈 님이 맞힐<br>제시어를 제안하세요.</h1><label for="proposal">제시어</label><input id="proposal" maxlength="40" placeholder="예) 붕어빵, 수달, 놀이공원"><div class="actions"><button id="submit">제안 제출</button></div><p class="muted">시간 제한 없음 · 모두 제출하면 넘어가요.<br>다른 참가자의 제안은 이미 준비되어 있어요.</p>`}
if(page===2){body=`<h1>로즈 님이 맞힐 제시어를 골라 주세요.</h1><div class="choices">${[...new Set([proposal,'제주도','고래','세종대왕','지우개'])].map(n=>`<button data-choice="${esc(n)}">${esc(n)}</button>`).join('')}</div><div class="actions"><button id="vote" disabled>투표 확정</button></div><p class="muted">시간 제한 없음 · 모두 투표하면 넘어가요.<br>익명 투표이며 자신이 낸 후보도 고를 수 있어요.</p>`}
if(page===3){body=`<span class="eyebrow">ROUND 02 · 질문 차례</span><h1>누구에게 물어볼까요?</h1><button class="mobile-only" id="targetName">답변자 선택</button><label for="question">질문 작성</label><input id="question" value="${esc(question)}" maxlength="100" aria-label="질문"><div class="choices" style="margin-top:15px">${players.map((p,i)=>i===1?'':`<button data-target="${i}">${esc(p.n)}</button>`).join('')}</div><div class="actions"><button id="ask" disabled>질문 제출</button><button id="guess">정답 도전</button></div><p class="muted">체험은 2바퀴째입니다. 실제 게임의 첫 바퀴에는 정답 도전이 잠깁니다.</p>`}
if(page===4){body=`<span class="eyebrow">${esc(players[1].n)}의 질문</span><h1 class="question-card">${esc(question)}</h1><div class="mobile-only word-hint">질문자의 제시어 <b>회전목마</b></div><label for="answer">답변 작성</label><input id="answer" maxlength="150" placeholder="답변을 입력하세요" value="${esc(answer)}"><div class="actions"><button id="respond">답변 공개</button></div><p class="muted">답변자 조작 체험 · 답변 제출 후 5초간 공개합니다.<br>아래 채팅을 보내면 주변에 떠올랐다가 사라집니다.</p>`}
if(page===5){body=`<span class="eyebrow">ROUND 02 · 정답 도전</span><h1>내 제시어는 뭘까요?</h1><label for="guessInput">정답 입력</label><input id="guessInput" maxlength="40" placeholder="정답 입력"><div class="actions"><button id="sendGuess">정답 제출</button></div><p class="muted">제시어와 일치하면 자동 정답.<br>불일치하면 나머지 플레이어가 인정 여부를 선택합니다.</p>`}
if(page===6){body=`<span class="eyebrow">투표 참여자 시점 · 도전자에게 비공개</span><h1>정답으로 인정할까요?</h1><div class="paper">제시어: <b>회전목마</b><br>제출한 답: <b>${esc(guess)}</b></div><div class="actions"><button id="accept">인정</button><button class="danger" id="reject">인정하지 않음</button></div><p class="muted">예시: 다른 4명 중 2명 인정 · 2명 불인정<br>당신의 선택까지 합쳐 5명 중 3명 이상이면 정답.<br>도전자는 이 화면 대신 결과 대기 화면을 보게 됩니다.</p>`}
if(page===7)body=`<span class="eyebrow">CONGRATULATIONS</span><div class="rank">탈출 2위</div><h1>${esc(players[1].n)} 님, 정답입니다!</h1><div class="paper">내 제시어 <b>회전목마</b></div><p class="muted">질문 차례는 종료되지만 답변자로 계속 참여할 수 있습니다.</p><div class="actions"><button id="observe">관전 체험</button><button id="results">결과 화면</button></div>`;
$('#stage').innerHTML=page===8?`<div class="results"><span class="eyebrow">THE EVENING'S RESULTS</span><h1>오늘의 탈출 기록</h1><table><thead><tr><th>등수</th><th>플레이어</th><th>제시어</th><th>결과</th></tr></thead><tbody>${[0,1,3,2,5,4].map((i,k)=>`<tr><td>${k+1}위</td><td>${String(i+1).padStart(2,'0')} ${esc(players[i].n)}</td><td>${['붕어빵','회전목마','제주도','고래','세종대왕','지우개'][k]}</td><td>${k===5?'미탈출':'정답'}</td></tr>`).join('')}</tbody></table><div class="actions"><button id="return">대기방으로</button></div><p class="muted">결과 화면 구성 확인용 예시 순위입니다.</p></div>`:`${hero(main)}<div class="panel"><span class="eyebrow">${eyebrow}</span>${body}</div>`;
if(page===1||page===2){
 const setup=document.createElement('div');
 setup.className='mobile-only setup-progress';
 setup.innerHTML=`<p class="progress" id="progress">${page===1?'제출':'투표'} 완료 4 / 5</p><progress aria-labelledby="progress" max="5" value="4"></progress><small>시간 제한 없음</small>`;
 $('.panel').append(setup);
}
syncPreview();
const on=(id,f)=>{if($(id))$(id).onclick=f};
if(page===0){
 document.querySelectorAll('.duration-options input').forEach(input=>input.onchange=()=>{previewTimes=readDurations()});
 $('#nick').onchange=e=>{players[1].n=e.target.value.trim()||'잭';localStorage.setItem('wai-name',players[1].n)};
 $('#bottom').querySelectorAll('[data-avatar]').forEach(b=>b.onclick=()=>{players[1].a=+b.dataset.avatar;localStorage.setItem('wai-avatar',players[1].a);render()});on('#ready',()=>{ready=!ready;render()});on('#start',()=>go(1))}
if(page===1)on('#submit',()=>{
 const word=$('#proposal').value.trim();
 if(!word)return $('#proposal').focus();
 proposal=word;go(2);
});
if(page===2){document.querySelectorAll('[data-choice]').forEach(b=>b.onclick=()=>{choice=b.dataset.choice;document.querySelectorAll('[data-choice]').forEach(c=>c.classList.toggle('selected',c===b));$('#vote').disabled=false});on('#vote',()=>{logs.push('로즈 후보 투표: '+choice+' (체험)');go(3)})}
if(page===3){document.querySelectorAll('[data-target]').forEach(b=>b.onclick=()=>{target=+b.dataset.target;document.querySelectorAll('[data-target]').forEach(c=>c.classList.toggle('selected',c===b));$('#ask').disabled=false;selectedTarget=String(target);syncPreview()});on('#ask',()=>{question=$('#question').value.trim();if(!question)return $('#question').focus();go(4)});on('#guess',()=>go(5,true));clock(previewTimes.questionSeconds,()=>{logs.push('질문 입력 시간 초과 · 차례 패스');go(5)},true)}
if(page===4){const reveal=()=>{clearInterval(timer);answer=$('#answer').value.trim()||'시간 내 답변하지 않았습니다';logs.push(question+' → '+answer);previewLog.push({asker:'1',responder:String(target),question,answer});$('.panel').innerHTML=`<h1>${esc(question)}</h1><div class="paper">${esc(answer)}</div><p class="muted">답변 공개 후 다음 화면으로 이동합니다.</p>`;syncPreview('reveal');clock(5,()=>go(5))};on('#respond',reveal);clock(previewTimes.answerSeconds,()=>{$('#answer').value='';reveal()})}
if(page===5){on('#sendGuess',()=>{guess=$('#guessInput').value.trim();if(!guess)return $('#guessInput').focus();go(guess==='회전목마'?7:6)});clock(carryTime?remaining:previewTimes.questionSeconds,()=>{logs.push('정답 입력 시간 초과 · 차례 패스');go(3)},true)}
if(page===6){on('#accept',()=>go(7));on('#reject',()=>{logs.push('정답 인정 2 / 5 · 오답');go(3)});clock(10,()=>{logs.push('인정 투표 시간 초과 · 기권, 오답');go(3)})}
on('#observe',()=>go(4));on('#results',()=>go(8));on('#return',()=>{ready=false;go(0)})}
$('#closeRecords').onclick=()=>$('#records').close();
$('#chat').onsubmit=e=>{e.preventDefault();let s=$('#message').value.trim();if(!s)return;
previewChats.push({id:previewChats.length+1,player:'1',name:players[1].n,text:s});
syncPreview();
let d=document.createElement('div');d.className='bubble';d.textContent=players[1].n+': '+s;$('#stage').append(d);setTimeout(()=>d.remove(),5000);$('#message').value=''};$('#history').onclick=()=>{$('#log').innerHTML=logs.length?logs.map(l=>'<p>'+esc(l)+'</p>').join(''):'아직 기록이 없습니다.';$('#records').showModal()};$('#sound').onclick=()=>{sound=!sound;$('#sound').textContent=sound?'소리 켜짐':'소리 꺼짐';tone()};go(0);
