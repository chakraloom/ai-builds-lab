import assert from 'node:assert/strict';
import http from 'node:http';
const base=process.env.CHESS_TEST_URL||'http://127.0.0.1:38471';
let passed=0;
async function check(name,fn){await fn();passed++;console.log('PASS',name);}
async function post(path,data){const res=await fetch(base+'/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});return {status:res.status,body:await res.json()};}
async function stream(room,seat){const abort=new AbortController(),res=await fetch(`${base}/api/events?room=${room}&seat=${seat}`,{signal:abort.signal}),reader=res.body.getReader();assert.equal(res.status,200);let buffer='';return {abort,async next(revision){const timeout=setTimeout(()=>abort.abort(),5000);try{while(true){let end;while((end=buffer.indexOf('\n\n'))!==-1){const msg=buffer.slice(0,end);buffer=buffer.slice(end+2);if(msg.startsWith('data: ')){const d=JSON.parse(msg.slice(6));if(d.revision>=revision)return d;}}const {value,done}=await reader.read();if(done)throw Error('Stream ended');buffer+=new TextDecoder().decode(value);}}finally{clearTimeout(timeout);}}};}
await check('Health and local host',async()=>assert.deepEqual(await (await fetch(base+'/api/health')).json(),{ok:true,name:'Checkmate Theatre',host:'127.0.0.1'}));
await check('All runtime assets served locally',async()=>{for(const name of ['','styles.css','app.js','engine.js','ai.js','pieces.js']){const r=await fetch(base+'/'+name);assert.equal(r.status,200);assert((await r.text()).length>100);}});
await check('Host and origin checks',async()=>{const status=await new Promise((resolve,reject)=>{const req=http.get(base+'/api/health',{headers:{Host:'example.com'}},res=>{res.resume();resolve(res.statusCode);});req.on('error',reject);});assert.equal(status,403);assert.equal((await fetch(base+'/api/rooms',{method:'POST',headers:{Origin:'https://example.com'}})).status,403);});
await check('Private files are not served',async()=>{assert.equal((await fetch(base+'/server.mjs')).status,404);assert.equal((await fetch(base+'/package.json')).status,404);});
let r;
await check('Create independent seat invitation',async()=>{const created=await post('rooms',{});assert.equal(created.status,201);r=created.body;assert.notEqual(r.seat,r.invite);assert.equal(r.state.history.length,0);});
await check('Invalid seat rejected',async()=>assert.equal((await post('move',{room:r.room,seat:'bad',revision:0,move:{from:12,to:28}})).status,403));
const w=await stream(r.room,r.seat),b=await stream(r.room,r.invite);
try{
 await check('Both SSE seats connect',async()=>{const state=await b.next(0);assert(state.online.w&&state.online.b);});
 await check('Wrong player cannot move',async()=>assert.equal((await post('move',{room:r.room,seat:r.invite,revision:0,move:{from:52,to:36}})).status,409));
 await check('Illegal moves rejected',async()=>assert.equal((await post('move',{room:r.room,seat:r.seat,revision:0,move:{from:12,to:36}})).status,400));
 await check('White move broadcasts identically to both seats',async()=>{assert.equal((await post('move',{room:r.room,seat:r.seat,revision:0,move:{from:12,to:28}})).status,200);const [a,c]=await Promise.all([w.next(1),b.next(1)]);assert.deepEqual(a.state,c.state);assert.equal(a.state.history[0].san,'e4');});
 await check('Stale revision rejected',async()=>assert.equal((await post('move',{room:r.room,seat:r.invite,revision:0,move:{from:51,to:35}})).status,409));
 await check('Black response and capture synchronize',async()=>{assert.equal((await post('move',{room:r.room,seat:r.invite,revision:1,move:{from:51,to:35}})).status,200);assert.equal((await post('move',{room:r.room,seat:r.seat,revision:2,move:{from:28,to:35}})).status,200);const [a,c]=await Promise.all([w.next(3),b.next(3)]);assert.deepEqual(a.state,c.state);assert.equal(a.state.history[2].san,'exd5');assert.equal(a.state.board[35],'P');});
 await check('Reconnecting seat recovers current board',async()=>{const reconnected=await stream(r.room,r.invite);try{assert.equal((await reconnected.next(3)).state.history.length,3);}finally{reconnected.abort.abort();}});
 await check('Resignation synchronizes the final result',async()=>{assert.equal((await post('resign',{room:r.room,seat:r.invite,revision:3})).status,200);const [a,c]=await Promise.all([w.next(4),b.next(4)]);assert.deepEqual(a.state.result,c.state.result);assert.deepEqual(a.state.result,{winner:'w',reason:'Resignation'});});
 await check('Moves after result rejected',async()=>assert.equal((await post('move',{room:r.room,seat:r.invite,revision:4,move:{from:52,to:36}})).status,409));
}finally{w.abort.abort();b.abort.abort();}
await check('Invalid room and malformed JSON handled',async()=>{assert.equal((await post('move',{room:'missing'})).status,404);assert.equal((await fetch(base+'/api/rooms',{method:'POST',body:'{oops'})).status,400);});
console.log(`\n${passed} local server and multiplayer tests passed.`);
