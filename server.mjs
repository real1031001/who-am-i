import http from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
import {Game,RuleError} from './game.mjs';
const root=path.join(path.dirname(fileURLToPath(import.meta.url)),'dist');
export function createApp(){const rooms=new Map(),sessions=new Map(),streams=new Map(),rates=new Map();
const send=(res,status,data)=>{res.writeHead(status,{'content-type':'application/json;charset=utf-8','cache-control':'no-store'});res.end(JSON.stringify(data))};
const snapshot=room=>{for(const [token,s] of sessions){if(s.room!==room.code)continue;for(const res of streams.get(token)||[])if(!res.writableEnded&&!res.destroyed)res.write(`data: ${JSON.stringify(room.view(s.id))}\n\n`)}};
const body=async req=>{let chunks=[],size=0;for await(const c of req){size+=c.length;if(size>8192)throw new RuleError('요청이 너무 큽니다.');chunks.push(c)}try{return JSON.parse(Buffer.concat(chunks).toString()||'{}')}catch{throw new RuleError('잘못된 요청입니다.')}};
const server=http.createServer(async(req,res)=>{res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'");try{const url=new URL(req.url,'http://local');if(url.pathname==='/health')return send(res,200,{ok:true});if(url.pathname.startsWith('/api/')){if(req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host)return send(res,403,{error:'다른 사이트에서의 요청은 허용되지 않습니다.'});const ip=req.socket.remoteAddress;let r=rates.get(ip);if(!r||Date.now()-r.at>10000){r={at:Date.now(),n:0};rates.set(ip,r)}if(++r.n>200)return send(res,429,{error:'잠시 후 다시 시도하세요.'});
if(req.method==='POST'&&['/api/create','/api/join'].includes(url.pathname)){
 const d=await body(req),creating=url.pathname==='/api/create';
 let room;
 if(creating){
  if(rooms.size>=300)throw new RuleError('현재 방이 많습니다. 잠시 후 다시 시도하세요.');
  let code;
  do{code=randomBytes(3).toString('hex').toUpperCase()}while(rooms.has(code));
  room=new Game({code,questionSeconds:d.questionSeconds,answerSeconds:d.answerSeconds});
 }else{
  room=rooms.get(String(d.code||'').toUpperCase());
  if(!room)throw new RuleError('방 코드를 확인하세요.');
 }
 const id=room.add(d.name,d.avatar);
 if(creating)rooms.set(room.code,room);
 const token=randomBytes(32).toString('hex');
 sessions.set(token,{room:room.code,id,lastAction:0});
 room.disconnect(id);snapshot(room);
 return send(res,200,{token,state:room.view(id)});
}
const token=req.headers.authorization?.replace(/^Bearer /,''),s=sessions.get(token);if(!s)return send(res,401,{error:'참가 정보가 없습니다. 다시 입장하세요.'});const room=rooms.get(s.room);if(!room)return send(res,410,{error:'방이 종료되었습니다.'});if(room.p(s.id)?.left)return send(res,410,{error:'방에서 퇴장했습니다.'});
if(req.method==='GET'&&url.pathname==='/api/events'){room.connect(s.id);res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-cache, no-transform','connection':'keep-alive','x-accel-buffering':'no'});res.write(': connected\n\n');if(!streams.has(token))streams.set(token,new Set());let set=streams.get(token);if(set.size>=3){res.end();return}set.add(res);snapshot(room);req.on('close',()=>{set.delete(res);if(!set.size){streams.delete(token);room.disconnect(s.id);snapshot(room)}});return}
if(req.method==='GET'&&url.pathname==='/api/state')return send(res,200,room.view(s.id));if(req.method==='POST'&&url.pathname==='/api/action'){let d=await body(req);if(d.type==='chat'&&Date.now()-s.lastAction<700)throw new RuleError('채팅은 잠시 간격을 두고 보내주세요.');if(d.type==='chat')s.lastAction=Date.now();room.action(s.id,d.type,d);snapshot(room);return send(res,200,room.view(s.id))}return send(res,404,{error:'잘못된 경로입니다.'})}
if(req.method!=='GET'&&req.method!=='HEAD')return send(res,405,{error:'Method not allowed'});let target=url.pathname==='/'?'/online.html':url.pathname==='/preview'?'/index.html':decodeURIComponent(url.pathname);let file=path.resolve(root,'.'+target);if(!file.startsWith(root+path.sep))return send(res,403,{error:'Forbidden'});let info=await stat(file);if(!info.isFile())return send(res,404,{error:'Not found'});let type={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.webp':'image/webp','.ico':'image/x-icon'}[path.extname(file)]||'application/octet-stream';res.writeHead(200,{'content-type':type,'cache-control':type.startsWith('image')?'public,max-age=86400':'no-cache'});res.end(req.method==='HEAD'?undefined:await readFile(file));}catch(e){if(!res.headersSent)send(res,e instanceof RuleError?400:e.code==='ENOENT'?404:500,{error:e instanceof RuleError?e.message:'요청을 처리하지 못했습니다.'});else res.end()}});
const tick=setInterval(()=>{for(const room of rooms.values()){let rev=room.rev;room.tick();if(room.rev!==rev)snapshot(room);if(Date.now()-room.touched>3600000&&!room.alive().some(p=>p.connected)){rooms.delete(room.code);for(const [token,s] of sessions)if(s.room===room.code)sessions.delete(token)}}},250);tick.unref();const heartbeat=setInterval(()=>{for(const set of streams.values())for(const res of set)if(!res.writableEnded&&!res.destroyed)res.write(': heartbeat\n\n');for(const [key,r] of rates)if(Date.now()-r.at>60000)rates.delete(key)},10000);heartbeat.unref();server.on('close',()=>{clearInterval(tick);clearInterval(heartbeat);for(const set of streams.values())for(const res of set)res.end()});return {server,rooms,sessions};}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){const {server}=createApp();server.listen(Number(process.env.PORT)||Number(process.argv[process.argv.indexOf('--port')+1])||3000,'0.0.0.0',()=>console.log('WHO AM I server listening'));process.on('SIGTERM',()=>{server.close();setTimeout(()=>process.exit(0),1000).unref()})}
