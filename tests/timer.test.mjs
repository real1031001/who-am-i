import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';

const source = file => readFileSync(new URL('../dist/'+file,import.meta.url),'utf8');

function client(){
 const labels=new Map(),sounds=[];
 const timer={
  setAttribute(name,value){this[name]=value},
  classList:{toggle(name,active){timer[name]=active}}
 };
 const document={
  createElement(tag){return tag==='span'?timer:{items:[],append(item){this.items.push(item)}}},
  querySelector(selector){
   if(!labels.has(selector))labels.set(selector,{});
   return labels.get(selector);
  }
 };
 const storage={getItem(){return null}};
 const context=createContext({document,URL,location:{href:'http://localhost/'},localStorage:storage,sessionStorage:storage,
  Date:{now:()=>context.now},setInterval(fn){context.tick=fn},
  AudioContext:class {
   createGain(){return {gain:{},connect(){}}}
   createOscillator(){return {frequency:{},connect(){},start(){sounds.push(this.frequency.value)},stop(){}}}
  }
 });
 runInContext(source('characters.js'),context);
 runInContext(source('timer.js'),context);
 runInContext(source('online.js'),context);
 return {context,timer,sounds,toggleSound:()=>labels.get('#sound').onclick()};
}

test('one timer sits next to the active label or above read-only content',()=>{
 const {context,timer}=client();
 const label={},input={labels:[label],before(row){this.above=row}};
 const field={querySelector:()=>input};
 context.placeTimer(field);
 assert.deepEqual(input.above.items,[label,timer]);
 const waiting={querySelector:()=>null,prepend(row){this.first=row}};
 context.placeTimer(waiting);
 assert.deepEqual(waiting.first.items,[timer]);
 assert.equal(timer.role,'timer');
 for(const file of ['online.html','index.html']){
  const page=source(file);
  assert.doesNotMatch(page,/<header>.*id="timer".*<\/header>/);
  assert.match(page,/<script src="timer.js"><\/script><script src="(?:online|app).js">/);
 }
});

test('a 10-second warning sounds just once on the active player’s turn',()=>{
 const {context,timer,sounds,toggleSound}=client();
 context.snapshot={seq:1,phase:'turn',turn:'a',me:'a',deadline:30000};
 runInContext('state=snapshot',context);
 const tick=now=>{context.now=now;context.tick()};
 toggleSound();
 tick(0);
 assert.equal(timer.textContent,'30초');
 tick(19999);
 assert.equal(timer.textContent,'11초');
 assert.equal(timer.urgent,false);
 tick(20000);
 assert.equal(timer.textContent,'10초');
 assert.equal(timer.urgent,true);
 tick(20001);tick(21400);tick(29999);tick(30000);
 assert.equal(timer.textContent,'0초');
 const warnings=()=>sounds.filter(f=>f===880).length;
 assert.equal(warnings(),1);
 context.snapshot.phase='answer';
 context.snapshot.seq++;
 tick(20000);
 assert.equal(timer.urgent,false);
 context.snapshot.phase='turn';
 context.snapshot.me='b';
 context.snapshot.seq++;
 tick(20000);
 assert.equal(warnings(),1);
 context.snapshot.me='a';
 context.snapshot.seq++;
 tick(21500);
 assert.equal(warnings(),2);
 toggleSound();
 context.snapshot.seq++;
 tick(20000);
 assert.equal(timer.urgent,true);
 assert.equal(warnings(),2);
});

test('changing modes keeps the same deadline, drafts and warning count',()=>{
 const {context,timer,sounds,toggleSound}=client();
 const input={value:'',labels:[{}],before(){}};
 const form=context.document.querySelector('#turnForm');
 Object.assign(form,{dataset:{},querySelector:()=>input,querySelectorAll:()=>[]});
 for(const id of ['#questionMode','#guessMode'])context.document.querySelector(id).classList={toggle(){}};
 context.snapshot={seq:3,phase:'turn',turn:'a',me:'a',deadline:30000,players:[]};
 runInContext('state=snapshot',context);
 toggleSound();
 context.now=20500;
 context.turnForm();
 context.tick();
 input.value='바다에 사나요?';
 context.switchMode('guess');
 assert.equal(input.value,'');
 input.value='돌고래';
 context.now=21500;
 context.tick();
 context.switchMode('question');
 assert.equal(input.value,'바다에 사나요?');
 context.switchMode('guess');
 assert.equal(input.value,'돌고래');
 assert.equal(timer.textContent,'9초');
 assert.equal(sounds.filter(f=>f===880).length,1);
 assert.equal(context.snapshot.deadline,30000);
});

test('create shows four options for each clock and only the host sends the two choices',async()=>{
 const {context}=client();
 const node=selector=>context.document.querySelector(selector);
 const welcome=node('#welcome').innerHTML;
 for(const key of ['questionSeconds','answerSeconds']){
  const choices=[...welcome.matchAll(new RegExp('name="'+key+'" value="(\\d+)"( checked)?','g'))];
  assert.deepEqual(choices.map(m=>m[1]),['30','60','90','120']);
  assert.deepEqual(choices.filter(m=>m[2]).map(m=>m[1]),['30']);
 }
 assert.match(welcome,/내 제시어/);
 node('#nickname').value='테스트';
 node('#roomCode').value='ABC123';
 node('input[name="questionSeconds"]:checked').value='90';
 node('input[name="answerSeconds"]:checked').value='120';
 context.sessionStorage.setItem=context.localStorage.setItem=()=>{};
 const requests=[];
 context.fetch=async(path,options)=>{
  requests.push([path,JSON.parse(options.body)]);
  return {ok:true,json:async()=>({})};
 };
 context.update=context.listen=()=>{};
 await node('#create').onclick();
 await node('#join').onclick();
 assert.deepEqual(requests,[
  ['/api/create',{name:'테스트',avatar:0,questionSeconds:90,answerSeconds:120}],
  ['/api/join',{name:'테스트',avatar:0,code:'ABC123'}]
 ]);
});

test('proposal and vote screens have progress but no clock, and hide candidates from the subject',()=>{
 const {context}=client();
 context.document.querySelectorAll=()=>[];
 context.placeTimer=()=>assert.fail('a clock was mounted during word selection');
 const render=(phase,me)=>{
  context.snapshot={phase,me,subject:'a',players:[{id:'a',name:'가',avatar:1},{id:'b',name:'나',avatar:2}],
   candidates:['펭귄','제주도'],deadline:null};
  runInContext('state=snapshot;render()',context);
  return context.document.querySelector('#stage').innerHTML;
 };
 for(const phase of ['propose','vote']){
  const target=render(phase,'a');
  assert.match(target,/id="progress"/);
  assert.match(target,/시간 제한 없음/);
  assert.doesNotMatch(target,/펭귄|제주도|id="word"|data-vote/);
  const participant=render(phase,'b');
  assert.match(participant,phase==='vote'?/data-vote/:/id="word"/);
  assert.match(participant,/제시어/);
 }
});
