// Shared phone controls for multiplayer and the independent preview.
globalThis.clubMobile = (function installMobileLayout() {
  const find = selector => document.querySelector(selector);
  const body = document.body;
  const style = find('#phoneStyle');
  const small = matchMedia(style.media);
  const demo = !body.classList.contains('online');
  // Explicit phone widths also let a desktop user try the same responsive interface.
  const requested = Number(new URL(location.href).searchParams.get('phone'));
  const simulated = [320,390,430].includes(requested) ? requested : 0;
  if (simulated) style.media = 'all';
  const viewport = window.visualViewport;
  const html = value => String(value ?? '').replace(/[&<>"']/g, c =>
    ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const labels = {
    time:'새 방 설정', players:'참가자', chat:'채팅', history:'문답 기록',
    settings:'게임 설정', avatars:'캐릭터 선택'
  };
  const paths = {
    players:'M15 21v-2a6 6 0 0 0-12 0v2 M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M17 4a4 4 0 0 1 0 7 M21 21v-2a6 6 0 0 0-4-6',
    chat:'M5 3h14a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H9l-6 4V5a2 2 0 0 1 2-2 M7 9h10 M7 13h6',
    history:'M12 6C9 4 6 4 2 5v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1v14',
    settings:'M3 7h4m5 0h9M3 17h10m5 0h3M12 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
    close:'M6 6l12 12M18 6 6 18'
  };
  const icon = key => `<svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"><path d="${paths[key]}"/></svg>`;
  let view = null, chosen = '', openKey = '', pending = 0, firstSnapshot = true;
  let focusId = null, mine = false, savedNode = null, stripHTML = '', beforeFocus = 0;
  let seen = new Set(), lastChat;
  const phone = () => Boolean(simulated || small.matches);
  const active = p => p.connected && !p.left;
  const canPick = () => view?.phase==='turn' && view.turn===view.me && !!find('#question');
  const eligible = p => canPick() && p.id!==view.me && active(p);
  const sorted = () => view.players.slice().sort((a,b)=>(a.number??99)-(b.number??99));
  const member = id => view.players.find(p=>p.id===id);
  const portraitOf = p => `<div class="portrait" aria-hidden="true" style="background-position:${p.avatar%4*100/3}% ${Math.floor(p.avatar/4)*100/3}%"></div>`;
  const role = p => {
    if (p.left) return '퇴장';
    if (!p.connected) return '재접속 대기';
    if (view.phase==='lobby') return p.ready?'준비 완료':'설정 중';
    if (view.phase==='answer' && p.id===view.answerer) return '답변 중';
    if (p.rank) return p.rank+'위 · '+(p.result==='미탈출'?'미탈출':'탈출');
    if (p.id===view.turn) return '현재 차례';
    if (p.id===view.upNext) return '다음 차례';
    return '대기 중';
  };
  find('header').insertAdjacentHTML('beforeend',`<button class="mobile-only" id="phoneSettings" aria-label="게임 설정">${icon('settings')}</button>`);
  find('aside').insertAdjacentHTML('beforeend','<div class="mobile-only" id="playerStrip" aria-label="참가자 순서"></div>');
  find('footer').insertAdjacentHTML('beforeend',`<div class="mobile-only" id="phoneDock">
    ${['players','chat','history'].map(key=>`<button data-sheet="${key}">${icon(key)}${labels[key]}${key==='chat'?'<b id="unread" hidden></b>':''}</button>`).join('')}
  </div>`);
  body.insertAdjacentHTML('beforeend',`<dialog id="clubSheet" aria-labelledby="sheetTitle">
    <div class="sheet-head"><h2 id="sheetTitle"></h2><button id="sheetClose" aria-label="닫기" autofocus>${icon('close')}</button></div>
    <p id="sheetError" role="alert" hidden></p>
    <div id="sheetContent"></div>
    <div id="sheetEnd"></div>
  </dialog>`);
  const sheet = find('#clubSheet'), content = find('#sheetContent'), dock = find('#phoneDock');
  const strip = find('#playerStrip');
  const chatButton = dock.querySelector('[data-sheet="chat"]');
  function position() {
    const enabled = phone();
    body.classList.toggle('is-mobile',enabled);
    if (!enabled) {
      body.classList.remove('writing');
      return;
    }
    const fake = simulated && innerWidth>720;
    const width = fake?simulated:innerWidth;
    const visible = viewport && viewport.scale===1 ? viewport : null;
    const available = Math.floor(visible?.height || innerHeight);
    const height = fake ? Math.min(available, {320:568,390:844,430:932}[width]) : available;
    const top = Math.round((visible?.offsetTop||0)+(fake?(available-height)/2:0));
    const typing = document.activeElement?.matches('input:not([type="radio"])');
    // Some engines resize only the visual viewport. Others resize the layout viewport too.
    const keyboard = (Math.max(innerHeight,beforeFocus) - available > 100) ||
      (typing && height<540);
    const root = document.documentElement.style;
    root.setProperty('--phone-w',width+'px');
    root.setProperty('--phone-h',height+'px');
    root.setProperty('--phone-top',top+'px');
    body.classList.toggle('short-phone',height<730);
    body.classList.toggle('tiny-phone',height<610);
    body.classList.toggle('narrow-phone',width<360);
    body.classList.toggle('writing',!!keyboard && !sheet.open && !!find('#stage input'));
    body.classList.toggle('low-phone',height<395);
    body.classList.toggle('phone-demo',!!fake);
    const count = strip.childElementCount;
    // Preserve a 48px hit area. Narrow phones use a smaller gap between seats.
    const wrap = width < 360 ? count*49 > width-22 : count*52 > width-26;
    strip.classList.toggle('two-rows',wrap);
    body.classList.toggle('crowded',height-(wrap?100:58)-(demo?55:0)<703);
    strip.style.setProperty('--columns',Math.max(1,wrap?Math.ceil(count/2):count));
  }
  function drawStrip() {
    const items = sorted().filter(p=>!p.left).map(p=>{
      const self = p.id===view.me, next = p.id===view.upNext, current = p.id===view.turn;
      const selected = eligible(p) && chosen===p.id;
      const tag = selected?'✓':next?'➜':self?'나':view.phase==='lobby'&&p.ready?'✓':p.rank?p.rank+'위':'';
      const classes = [self&&'mine',next&&'next',current&&'turn',selected&&'picked',!active(p)&&'offline'].filter(Boolean).join(' ');
      const label = `${p.name}${self?' (나)':''} · ${role(p)}${eligible(p)?' · 답변자 선택':' · 정보'}`;
      return `<button data-seat="${html(p.id)}" class="${classes}" aria-label="${html(label)}" ${eligible(p)?`aria-pressed="${selected}"`:''}>
        ${portraitOf(p)}<span>${html(p.name)}</span>${tag?`<b>${tag}</b>`:''}</button>`;
    }).join('');
    if (stripHTML!==items) {
      strip.innerHTML=items;
      stripHTML=items;
    }
    const hint=find('#targetName');
    if (hint) {
      const selected=member(chosen);
      hint.textContent=selected && eligible(selected)?'답변자 · '+selected.name+'  ⌄':'위 프로필을 눌러 답변자 선택  ⌄';
      hint.classList.toggle('picked',!!selected && eligible(selected));
    }
  }
  function pick(id) {
    if (!member(id) || !eligible(member(id))) return;
    // Both layouts trigger the same selection logic, with the same turn deadline.
    const button = [...find('#stage').querySelectorAll('[data-target]')].find(b=>b.dataset.target===id);
    close();
    button?.click();
  }
  function showPlayers() {
    const list=sorted();
    if (focusId) list.sort((a,b)=>Number(b.id===focusId)-Number(a.id===focusId));
    content.innerHTML=list.map(p=>{
      const secret=view.phase==='lobby'?'':`<span>${html(p.secret ?? (p.id===view.me?'내 제시어 · ???':'제시어 선정 중'))}</span>`;
      return `<div class="member-row ${p.id===focusId?'highlight':''}">${portraitOf(p)}
        <div><b>${p.number?p.number+'. ':''}${html(p.name)}${p.id===view.me?' (나)':''}</b>
        <small>${role(p)}${p.id===view.host?' · 방장':''}</small>${secret}</div>
        ${eligible(p)?`<button data-pick="${html(p.id)}">${chosen===p.id?'선택됨':'선택'}</button>`:''}
      </div>`;
    }).join('');
  }
  function showHistory() {
    const logs=view.logs.filter(item=>!mine||item.asker===view.me);
    const logName = id => html(member(id)?.name || '퇴장한 유저');
    content.innerHTML=`<button id="onlyMine" aria-pressed="${mine}">${mine?'✓ ':''}내 질문만 보기</button>`+
      (logs.slice().reverse().map(l=>`<article class="entry"><small>${logName(l.asker)} → ${logName(l.responder)}</small>
        <strong>Q. ${html(l.question)}</strong><span>A. ${html(l.answer)}</span></article>`).join('') ||
        '<p class="muted">아직 문답 기록이 없어요.</p>');
  }
  function badge() {
    const mark=find('#unread');
    mark.hidden=!pending || chatButton.disabled;
    mark.textContent=String(pending);
  }
  function showChat(initial=false) {
    const chats=view.chats;
    if (!initial && lastChat===chats.at(-1)?.id) return;
    const bottom=initial || content.scrollHeight-content.scrollTop-content.clientHeight<60;
    const latest=chats.at(-1);
    lastChat=latest?.id;
    content.innerHTML=chats.map(msg=>`<div class="chat-entry ${msg.player===view.me?'sent':''}">
      <small>${html(msg.name)}</small><span>${html(msg.text)}</span></div>`).join('') ||
      '<p class="muted">첫 메시지를 남겨 보세요.</p>';
    if (bottom || latest?.player===view.me) content.scrollTop=content.scrollHeight;
    pending=0;
    badge();
  }
  // Borrow the original controls so typed chat and room choices survive open/close and rotation.
  function move(node,destination) {
    const marker=document.createComment('mobile sheet');
    node.before(marker);
    savedNode=()=>marker.replaceWith(node);
    destination.append(node);
  }
  function clearSheet() {
    savedNode?.();
    savedNode=null;
    content.replaceChildren();
    find('#sheetError').hidden=true;
    openKey='';
    focusId=null;
    position();
  }
  function close() {
    if (sheet.open) sheet.close();
    if (openKey) clearSheet();
  }
  function open(key,focus=null) {
    if (!phone() || !labels[key] || (key==='chat' && chatButton.disabled)) return;
    close();
    document.activeElement?.blur();
    openKey=key;
    focusId=focus;
    sheet.dataset.kind=key;
    find('#sheetTitle').textContent=labels[key];
    if (key==='time') {
      move(find('.create-room'),content);
    } else if (key==='players') {
      if (canPick()) find('#sheetTitle').textContent='답변자 선택';
      showPlayers();
    } else if (key==='avatars') {
      const choices = [...find('#bottom').querySelectorAll('[data-avatar]')];
      content.innerHTML=`<div class="characters">${choices.map((b,i)=>`<button data-character="${i}" class="${b.classList.contains('selected')?'selected':''}" ${b.disabled?'disabled':''}>${b.innerHTML}</button>`).join('')}</div>`;
    } else if (key==='settings') {
      content.innerHTML=`<button id="toggleSound">${html(find('#sound').textContent)}</button>`+
        (demo?'':`<button id="phoneLeave" class="danger">방 나가기</button>`);
    } else if (key==='history') showHistory();
    else if (key==='chat') move(find('#chat'),find('#sheetEnd'));
    sheet.showModal();
    content.scrollTop=0;
    if (key==='chat') showChat(true);
  }
  function showError(message) {
    if (!sheet.open) return false;
    find('#sheetError').textContent=message;
    find('#sheetError').hidden=false;
    return true;
  }
  function sync(s,target='') {
    const changed = view?.seq!==s.seq || view?.phase!==s.phase;
    view=s;
    chosen=target;
    const setup = ['propose','vote'].includes(s.phase);
    const myAction=(s.phase==='turn' && s.turn===s.me) || (s.phase==='answer' && s.answerer===s.me) ||
      (s.phase==='judge' && s.canJudge) || setup;
    if (changed) {
      if (myAction || openKey==='avatars' || openKey==='time' || s.phase==='results') close();
      find('#stage').scrollTop=0;
    }
    chatButton.disabled=setup;
    if (setup) chatButton.title='제시어 선정 중에는 채팅을 쉬어갑니다.';
    else chatButton.removeAttribute('title');
    for (const c of s.chats) {
      if (!firstSnapshot && !seen.has(c.id) && c.player!==s.me && openKey!=='chat' && phone()) pending++;
      seen.add(c.id);
    }
    if (seen.size>120) seen=new Set(s.chats.map(c=>c.id));
    firstSnapshot=false;
    if (!phone()) return;
    if (demo && changed) {
      const nav = find('#nav'), activeItem = nav.querySelector('.active');
      if (activeItem) nav.scrollLeft=activeItem.offsetLeft-nav.offsetLeft-(nav.clientWidth-activeItem.offsetWidth)/2;
    }
    body.dataset.phase=s.phase;
    body.classList.toggle('choosing',canPick());
    if (!demo) find('#phase').textContent=`${s.code} · ${s.round?s.round+'바퀴째':({lobby:'대기방',propose:'제시어 제안',vote:'익명 투표',countdown:'시작 준비',results:'게임 결과'}[s.phase]||'게임 중')}`;
    drawStrip();
    badge();
    if (openKey==='players') showPlayers();
    if (openKey==='chat') showChat();
    if (openKey==='history' && changed) showHistory();
    position();
    if (changed && !sheet.open) find('#stage').scrollTop=0;
  }
  function reset() {
    close();
    view=null;
    stripHTML='';
    strip.replaceChildren();
    pending=0;
    seen.clear();
    firstSnapshot=true;
    mine=false;
    body.dataset.phase='welcome';
    body.classList.remove('choosing','writing');
    position();
  }
  let layoutIsMobile=phone();
  function resize() {
    position();
    if (layoutIsMobile===phone()) return;
    layoutIsMobile=phone();
    close();
    find('#records')?.close();
    if (phone() && view) sync(view,chosen);
    if (!phone() && !demo && view) find('#phase').textContent=`${titles[view.phase]} · 방 ${view.code}${view.round?' · '+view.round+'바퀴째':''}`;
  }
  strip.onclick=e=>{
    const seat=e.target.closest('[data-seat]');
    if (!seat) return;
    const id=seat.dataset.seat;
    if (eligible(member(id))) pick(id);
    else open('players',id);
  };
  dock.onclick=e=>{
    const action=e.target.closest('[data-sheet]');
    if (action) open(action.dataset.sheet);
  };
  find('#phoneSettings').onclick=()=>open('settings');
  find('#stage').addEventListener('click',e=>{
    if (e.target.closest('#targetName')) open('players');
    if (e.target.closest('#chooseAvatar')) open('avatars');
  });
  find('#sheetClose').onclick=close;
  sheet.onclose=()=>{if (!sheet.open && openKey) clearSheet()};
  sheet.onclick=e=>{
    if (e.target===sheet && e.clientY<sheet.getBoundingClientRect().top) return close();
    const b=e.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-character')) {
      const original=find('#bottom').querySelectorAll('[data-avatar]')[Number(b.dataset.character)];
      close();
      original?.click();
    } else if (b.hasAttribute('data-pick')) pick(b.dataset.pick);
    else if (b.id==='onlyMine') {mine=!mine;showHistory();find('#onlyMine').focus()}
    else if (b.id==='phoneLeave') {close();find('#leave').click()}
    else if (b.id==='toggleSound') {find('#sound').click();b.textContent=find('#sound').textContent}
  };
  document.addEventListener('focusin',e=>{
    if (!e.target.matches('input')) return;
    beforeFocus=Math.max(beforeFocus,innerHeight);
    position();
  });
  document.addEventListener('focusout',()=>requestAnimationFrame(()=>{
    if (!document.activeElement?.matches('input')) beforeFocus=0;
    position();
  }));
  window.addEventListener('resize',resize);
  small.addEventListener('change',resize);
  viewport?.addEventListener('resize',position);
  viewport?.addEventListener('scroll',position);
  position();
  return {sync,reset,close,open,showError};
})();
