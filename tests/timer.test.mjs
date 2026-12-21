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
 input.value='저는 실존 인물인가요?';
 context.switchMode('guess');
 assert.equal(input.value,'');
 input.value='장영실';
 context.now=21500;
 context.tick();
 context.switchMode('question');
 assert.equal(input.value,'저는 실존 인물인가요?');
 context.switchMode('guess');
 assert.equal(input.value,'장영실');
 assert.equal(timer.textContent,'9초');
 assert.equal(sounds.filter(f=>f===880).length,1);
 assert.equal(context.snapshot.deadline,30000);
});
