import {randomUUID,randomInt} from 'node:crypto';
export class RuleError extends Error {}
const fail=m=>{throw new RuleError(m)};
export const clean=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
export const AVATAR_COUNT=9;
const validAvatar=value=>Number.isInteger(value)&&value>=0&&value<AVATAR_COUNT;
const durations=[30,60,90,120];
function duration(value){
 if(!durations.includes(value))fail('질문과 답변 시간은 각각 30초, 60초, 90초, 120초 중에서 선택하세요.');
 return value;
}
export class Game {
 constructor({code='TEST',now=()=>Date.now(),pick=n=>randomInt(n),questionSeconds=30,answerSeconds=30}={}){
  this.questionSeconds=duration(questionSeconds);
  this.answerSeconds=duration(answerSeconds);
  this.code=code;this.now=now;this.pick=pick;this.players=[];this.host=null;this.phase='lobby';this.rev=0;this.deadline=null;this.round=0;this.order=[];this.turn=null;this.subject=null;this.target=null;this.question='';this.answer='';this.guess='';this.message='';this.proposals={};this.votes={};this.candidates=[];this.electorate=[];this.logs=[];this.chats=[];this.rank=0;this.seq=0;this.created=now();this.touched=now();}
 p(id){return this.players.find(p=>p.id===id)}
 alive(){return this.players.filter(p=>!p.left)}
 active(){return this.alive().filter(p=>!p.rank)}
 change(){this.rev++;this.touched=this.now()}
 phaseTo(phase,seconds=null){this.phase=phase;this.deadline=seconds===null?null:this.now()+seconds*1000;this.seq++;this.change()}
 add(name,avatar=0){if(this.phase!=='lobby')fail('이미 시작된 방입니다.');if(this.alive().length>=8)fail('방이 가득 찼습니다.');name=clean(name,16);if(!name)fail('닉네임을 입력하세요.');if(this.alive().some(p=>p.name===name))fail('같은 닉네임이 있습니다.');let p={id:randomUUID(),name,avatar:validAvatar(avatar)?avatar:0,connected:true,awayAt:null,ready:false,left:false,number:null,rank:null,secret:null,result:null};this.players.push(p);this.host??=p.id;this.change();return p.id}
 connect(id){const p=this.p(id);if(!p||p.left)fail('종료된 참가 정보입니다.');p.connected=true;p.awayAt=null;this.change()}
 disconnect(id){const p=this.p(id);if(!p||p.left||!p.connected)return;p.connected=false;p.awayAt=this.now();this.change()}
 leave(id){const p=this.p(id);if(!p||p.left)return;p.left=true;p.connected=false;p.rank=null;p.result='중도 퇴장';if(this.host===id)this.host=this.alive().filter(p=>p.connected).sort((a,b)=>(a.number??99)-(b.number??99))[0]?.id??null;this.change();if(this.phase==='lobby'||this.phase==='results')return;
 if(['propose','vote'].includes(this.phase)){
  delete this.proposals[id];
  delete this.votes[id];
  if(this.alive().length<=1){this.subject=null;this.finish();return}
  if(this.subject===id)this.nextSubject();
  else this.maybeDone();
  return;
 }
 if(this.phase==='countdown'){if(this.active().length<2)this.finish();return}
 if(this.active().length<=1){this.finish();return}
 if(this.turn===id){this.nextTurn();return}
 // A running recognition vote keeps its original denominator, including departures.
 if(this.phase==='judge')this.maybeDone();
 }
 action(id,type,data={}){this.tick();const p=this.p(id);if(!p||p.left)fail('방에 다시 입장해 주세요.');if(type==='chat'){if(['propose','vote'].includes(this.phase))fail('제시어 선정 중에는 채팅할 수 없습니다.');let text=clean(data.text,160);if(text){this.chats.push({id:randomUUID(),player:id,name:p.name,text,at:this.now()});this.chats=this.chats.slice(-60);this.change()}return}
 if(type==='leave'){this.leave(id);return}
 if(type==='profile'){if(this.phase!=='lobby'||p.ready)fail('준비를 취소한 후 변경하세요.');const name=clean(data.name,16);if(!name)fail('닉네임을 입력하세요.');if(this.alive().some(x=>x.id!==id&&x.name===name))fail('같은 닉네임이 있습니다.');p.name=name;if(validAvatar(data.avatar))p.avatar=data.avatar;this.change();return}
 if(type==='ready'){if(this.phase!=='lobby')fail('대기방에서만 가능합니다.');p.ready=!!data.ready;this.change();return}
 if(type==='start'){if(id!==this.host||this.phase!=='lobby')fail('방장만 시작할 수 있습니다.');if(this.alive().length<3)fail('3명 이상 필요합니다.');if(this.alive().some(x=>!x.ready||!x.connected))fail('전원 연결 및 준비 완료가 필요합니다.');this.order=this.alive().map(x=>x.id);for(let i=this.order.length-1;i>0;i--){let j=this.pick(i+1);[this.order[i],this.order[j]]=[this.order[j],this.order[i]]}this.order.forEach((id,i)=>{this.p(id).number=i+1});this.subjectIndex=-1;this.nextSubject();return}
 if(type==='return'){if(id!==this.host||this.phase!=='results')fail('방장이 결과 화면에서 돌아갈 수 있습니다.');this.players=this.alive();for(const x of this.players)Object.assign(x,{ready:false,number:null,rank:null,secret:null,result:null});this.rank=0;this.round=0;this.turn=null;this.subject=null;this.logs=[];this.proposals={};this.votes={};this.candidates=[];this.order=[];this.phaseTo('lobby');return}
 if(data.seq!==this.seq)fail('이미 다음 단계로 넘어갔습니다.');
 if(type==='propose'){if(this.phase!=='propose'||id===this.subject)fail('제안할 차례가 아닙니다.');if(Object.hasOwn(this.proposals,id))fail('이미 제출했습니다.');const word=clean(data.text,40);if(!word)fail('제시어를 입력하세요.');this.proposals[id]=word;this.change();this.maybeDone();return}
 if(type==='vote'){if(this.phase!=='vote'||id===this.subject)fail('투표할 차례가 아닙니다.');if(Object.hasOwn(this.votes,id))fail('이미 투표했습니다.');if(!this.candidates.includes(data.text))fail('유효하지 않은 후보입니다.');this.votes[id]=data.text;this.change();this.maybeDone();return}
 if(type==='question'){if(this.phase!=='turn'||this.turn!==id)fail('자기 차례에 질문하세요.');const target=this.p(data.target),q=clean(data.text,120);if(!q)fail('질문을 입력하세요.');if(!target||target.id===id||target.left||!target.connected)fail('연결된 다른 답변자를 선택하세요.');this.target=target.id;this.question=q;this.answer='';this.phaseTo('answer',this.answerSeconds);return}
 if(type==='answer'){if(this.phase!=='answer'||this.target!==id)fail('지목된 답변자만 답변할 수 있습니다.');let a=clean(data.text,200);if(!a)fail('답변을 입력하세요.');this.reveal(a);return}
 if(type==='guess'){if(this.phase!=='turn'||this.turn!==id||this.round<2)fail('두 번째 바퀴의 자기 차례부터 가능합니다.');this.guess=clean(data.text,40);if(!this.guess)fail('정답을 입력하세요.');if(this.guess===p.secret)this.win();else{this.electorate=this.alive().filter(x=>x.id!==id).map(x=>x.id);this.votes={};this.phaseTo('judge',10)}return}
 if(type==='judge'){if(this.phase!=='judge'||!this.electorate.includes(id))fail('인정 투표 대상이 아닙니다.');if(Object.hasOwn(this.votes,id))fail('이미 투표했습니다.');if(typeof data.accept!=='boolean')fail('인정 여부를 선택하세요.');this.votes[id]=data.accept;this.change();this.maybeDone();return}
 fail('알 수 없는 요청입니다.')
 }
 nextSubject(){
  this.subjectIndex++;
  while(this.subjectIndex<this.order.length&&this.p(this.order[this.subjectIndex]).left)this.subjectIndex++;
  this.proposals={};this.votes={};this.candidates=[];
  this.subject=this.order[this.subjectIndex]??null;
  if(this.subject===null){
   if(this.active().length<2)this.finish();
   else this.phaseTo('countdown',10);
   return;
  }
  this.phaseTo('propose');
 }
 maybeDone(){
  if(this.phase==='judge'){
   if(this.electorate.every(id=>Object.hasOwn(this.votes,id)))this.closeJudge();
   return;
  }
  if(!['propose','vote'].includes(this.phase))return;
  // Disconnections retain their seat until the existing reconnect grace expires.
  const entries=this.phase==='propose'?this.proposals:this.votes;
  if(!this.alive().every(p=>p.id===this.subject||Object.hasOwn(entries,p.id)))return;
  if(this.phase==='vote'){this.closeVotes();return}
  this.candidates=[...new Set(Object.values(this.proposals))];
  if(this.candidates.length===1)this.assign(this.candidates[0]);
  else this.phaseTo('vote');
 }
 closeVotes(){const tally=this.candidates.map(word=>({word,n:Object.entries(this.votes).filter(([id,w])=>!this.p(id)?.left&&w===word).length}));let max=Math.max(...tally.map(t=>t.n)),ties=tally.filter(t=>t.n===max);this.assign(ties[this.pick(ties.length)].word)}
 assign(word){this.p(this.subject).secret=word;this.nextSubject()}
 reveal(answer){this.answer=answer;this.logs.push({question:this.question,answer,asker:this.turn,responder:this.target,round:this.round});this.logs=this.logs.slice(-200);this.phaseTo('reveal',5)}
 closeJudge(){const yes=Object.values(this.votes).filter(v=>v===true).length,need=Math.ceil(this.electorate.length/2);if(yes>=need)this.win();else{this.message=`정답 인정 ${yes} / ${this.electorate.length} · 오답`;this.phaseTo('miss',3)}}
 win(){const p=this.p(this.turn);p.rank=++this.rank;p.result='정답';this.phaseTo('success',5)}
 // Preview and advance use the same order without consuming a turn on a state refresh.
 turnCandidate(){
  let index=this.order.indexOf(this.turn)+1,round=this.round||1;
  for(let k=0;k<this.order.length;k++){
   if(index>=this.order.length){index=0;round++}
   const p=this.p(this.order[index++]);
   if(!p.left&&!p.rank&&p.connected)return {id:p.id,round};
  }
  return {id:null,round};
 }
 upcomingPlayer(){
  if((!this.turn&&this.phase!=='countdown')||this.active().length<=1)return null;
  const {id}=this.turnCandidate();
  return id===this.turn?null:id;
 }
 nextTurn(){
  if(this.active().length<=1){this.finish();return}
  const {id,round}=this.turnCandidate();
  this.turn=id;this.round=round;
  if(!id){this.phaseTo('waiting',1);return}
  this.target=null;this.question='';this.answer='';this.guess='';this.message='';
  this.phaseTo('turn',this.questionSeconds);
 }
 finish(){const last=this.active();if(last.length===1){last[0].rank=++this.rank;last[0].result='미탈출'}this.turn=null;this.phaseTo('results')}
 tick(){
  const now=this.now();
  for(const p of this.players){
   if(!p.left&&!p.connected&&p.awayAt!==null&&now-p.awayAt>=60000)this.leave(p.id);
  }
  if(!this.host)this.host=this.alive().filter(p=>p.connected).sort((a,b)=>(a.number??99)-(b.number??99))[0]?.id??null;
  if(this.deadline===null||now<this.deadline)return;
  switch(this.phase){
   case 'countdown':case 'reveal':case 'success':case 'miss':case 'waiting':this.nextTurn();break;
   case 'turn':this.message='시간 초과 · 차례 패스';this.nextTurn();break;
   case 'answer':this.reveal('시간 내 답변하지 않았습니다');break;
   case 'judge':this.closeJudge();break;
  }
 }
 view(id){const me=this.p(id),setup=['propose','vote'].includes(this.phase),privateSetup=setup&&id===this.subject;return {code:this.code,rev:this.rev,seq:this.seq,phase:this.phase,deadline:this.deadline,
  questionSeconds:this.questionSeconds,answerSeconds:this.answerSeconds,serverNow:this.now(),me:id,host:this.host,round:this.round,turn:this.turn,upNext:this.upcomingPlayer(),subject:this.subject,subjectIndex:this.subjectIndex,order:this.order,answerer:this.target,question:this.question,answer:this.answer,guess:this.guess,message:this.message,players:this.players.map(p=>({id:p.id,name:p.name,avatar:p.avatar,number:p.number,ready:p.ready,connected:p.connected,left:p.left,awayAt:p.awayAt,rank:p.rank,result:p.result,secret:(this.phase==='results'||me?.rank||p.id!==id)?p.secret:null})),candidates:this.phase==='vote'&&!privateSetup?this.candidates:[],ownProposal:privateSetup?null:this.proposals[id]??null,ownVote:privateSetup?null:this.votes[id]??null,submitted:setup?Object.keys(this.proposals).filter(x=>!this.p(x)?.left):[],votesCount:Object.keys(this.votes).length,eligible:this.phase==='judge'?this.electorate.length:setup?this.alive().length-1:0,needed:this.phase==='judge'?Math.ceil(this.electorate.length/2):0,canJudge:this.phase==='judge'&&this.electorate.includes(id),logs:this.logs,chats:setup?[]:this.chats};}
}
