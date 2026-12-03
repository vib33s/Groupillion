const {Redis}=require('@upstash/redis');const crypto=require('crypto');
const E=process.env,fk=(re,not)=>Object.keys(E).find(k=>re.test(k)&&!(not&&not.test(k))),RU=E.UPSTASH_REDIS_REST_URL||E.KV_REST_API_URL||E[fk(/REST_(API_)?URL$/)],RT=E.UPSTASH_REDIS_REST_TOKEN||E.KV_REST_API_TOKEN||E[fk(/REST_(API_)?TOKEN$/,/READ_ONLY/)];
const r=RU&&RT?new Redis({url:RU,token:RT}):null;
const sha=s=>crypto.createHash('sha256').update('kr'+s).digest('hex'),norm=s=>String(s||'').toLowerCase().replace(/[^a-z0-9 ]/g,'').trim(),sleep=ms=>new Promise(f=>setTimeout(f,ms));
const TL=30000,YN=["Do you prefer mountains to beaches?","Are you a night owl?","Do you cook most days?","Do you game every week?","Do you like spicy food?","Would you rather read than watch?"];
async function ai(p){const x=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'content-type':'application/json','x-api-key':process.env.ANTHROPIC_API_KEY,'anthropic-version':'2023-06-01'},body:JSON.stringify({model:process.env.AI_MODEL||'claude-sonnet-5-5',max_tokens:1500,messages:[{role:'user',content:p+'\nReturn only JSON, no prose.'}]})});const j=await x.json();if(!j.content)throw new Error('AI error: '+JSON.stringify(j.error||j));return JSON.parse(j.content.map(c=>c.text||'').join('').replace(/```json|```/g,'').trim())}
async function judge(q,text){const t=norm(text);let i=q.a.findIndex(a=>{const n=norm(a);return n===t||(t.length>2&&(n.includes(t)||t.includes(n)))});
 if(i<0&&t){try{const j=await ai(`Question: ${q.t}\nRanked answers (most niche first): ${JSON.stringify(q.a)}\nPlayer answer: ${text}\nIf the player answer means the same as a listed one return {"i":its index} else {"i":-1}.`);i=Number.isInteger(j.i)?j.i:-1}catch(e){}}
 const n=q.a.length;return{t:text,i,g:!t?0:i<0?5:Math.round(100*(n-i)/n)}}
async function finish(L){if(L.saved)return;L.saved=1;for(const[pid,p]of Object.entries(L.players)){const mine=Object.entries(L.res).filter(([k])=>k.slice(k.indexOf('|')+1)===pid).map(([k,v])=>`${L.qs[+k.split('|')[0]].t}: ${v.t} (${v.g}m)`).join('; ');const u=await r.get(pid);if(u){u.hist=((u.hist||'')+' | '+mine).slice(-700);await r.set(pid,u)}}}
async function advance(L){if(L.phase!=='play')return;const q=L.qs[L.cur],ids=Object.keys(L.players).filter(k=>k!==q.by);
 if(Date.now()>L.endsAt||ids.every(k=>L.res[L.cur+'|'+k])){L.cur++;if(L.cur>=L.qs.length){L.cur=L.qs.length-1;L.phase='results';await finish(L)}else L.endsAt=Date.now()+TL}}
const view=(L,me,code)=>({code,me,now:Date.now(),host:L.host,mode:L.mode,qsrc:L.qsrc,phase:L.phase,yq:L.yq,cur:L.cur,endsAt:L.endsAt,
 players:Object.fromEntries(Object.entries(L.players).map(([k,p])=>[k,{name:p.name,yn:!!p.yn}])),
 qs:L.qs.map(q=>({by:q.by,t:q.t,a:L.phase==='results'?q.a:undefined})),
 res:Object.fromEntries(Object.entries(L.res).map(([k,v])=>[k,L.phase==='results'?v:{g:v.g}]))});
module.exports=async(req,res)=>{
 try{if(!r)return res.status(500).json({e:'Redis is not connected. In Vercel: Storage > connect an Upstash Redis to this project, then redeploy.'});const b=(req.method==='POST'?req.body:req.query)||{},a=b.action;
  if(a==='login'){const n=String(b.name||'').trim().slice(0,20),p=String(b.pin||'');if(!n||p.length<4)return res.status(400).json({e:'Enter a name and a PIN of 4+ characters'});
   const k='u:'+n.toLowerCase();let u=await r.get(k);if(!u){u={n,h:sha(p),hist:''};await r.set(k,u)}else if(u.h!==sha(p))return res.status(401).json({e:'Wrong PIN for that name'});
   const t=crypto.randomUUID();await r.set('t:'+t,k,{ex:2592000});return res.json({t,name:u.n})}
  const me=await r.get('t:'+b.t);if(!me)return res.status(401).json({e:'login'});
  let code=String(b.code||'').toUpperCase();if(a==='create')code=Array.from({length:4},()=>'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.random()*24|0]).join('');
  let pre=null;if(a==='answer'){const L0=await r.get('l:'+code);if(L0&&L0.phase==='play'){const q=L0.qs[L0.cur];if(q&&q.by!==me)pre={cur:L0.cur,v:await judge(q,String(b.text||'').trim().slice(0,80))}}}
  const lk='k:'+code;let locked=false;for(let i=0;i<30&&!locked;i++){locked=await r.set(lk,1,{nx:true,px:20000});if(!locked){if(a==='state')break;await sleep(150)}}
  try{let L=await r.get('l:'+code);
   if(a==='create')L={host:me,mode:'human',qsrc:'players',phase:'lobby',yq:null,players:{},qs:[],cur:-1,endsAt:0,res:{},saved:0};
   if(!L)return res.status(404).json({e:'No lobby with that code'});
   if(!locked)return res.json(view(L,me,code));
   const u=await r.get(me);if(!L.players[me])L.players[me]={name:u.n,hist:u.hist||'',yn:null};
   const P=L.players,host=L.host===me;
   if(a==='opts'&&host&&L.phase==='lobby'){L.mode=b.mode==='ai'?'ai':'human';L.qsrc=b.qsrc==='ai'?'ai':'players'}
   if(a==='start'&&host&&L.phase==='lobby'){if(L.mode==='ai'){try{const y=await ai("Write 6 fun yes/no questions that profile a friend group's tastes and habits. JSON array of strings.");L.yq=y.slice(0,6).map(String)}catch(e){L.yq=YN}L.phase='profile'}else L.phase='write'}
   if(a==='profile'&&L.phase==='profile')P[me].yn=(b.yn||[]).slice(0,8).map(Number);
   if(a==='toWrite'&&host&&L.phase==='profile')L.phase='write';
   if(a==='addq'&&L.phase==='write'&&!(L.mode==='ai'&&L.qsrc==='ai')){const t=String(b.q||'').trim().slice(0,200),an=(b.a||[]).map(x=>String(x).trim().slice(0,60)).filter(Boolean).slice(0,6);if(t){L.qs=L.qs.filter(q=>q.by!==me);L.qs.push({by:me,t,a:L.mode==='human'?an:[]})}}
   if(a==='go'&&host&&L.phase==='write'){
    if(L.mode==='ai'){const ctx=Object.values(P).map(x=>`${x.name}: ${(x.yn||[]).map((v,i)=>(L.yq||YN)[i]+' '+(v?'Yes':'No')).join('; ')}. Past games: ${x.hist||'none'}`).join('\n');
     if(L.qsrc==='ai'){const it=await ai(`Friend group profiles:\n${ctx}\nWrite 3 fun questions with many possible answers, tailored to this group. For each give 6 answers ordered from most niche to most common. JSON: [{"t":"question","a":["..."]}]`);L.qs=it.slice(0,3).map(x=>({by:'ai',t:String(x.t),a:x.a.map(String)}))}
     else{if(!L.qs.length)throw new Error('No questions yet');const o=await ai(`Friend group profiles:\n${ctx}\nFor each question give 6 plausible answers ordered from most niche to most common for THIS group. Questions: ${JSON.stringify(L.qs.map(q=>q.t))}\nJSON: an array of arrays of strings.`);L.qs.forEach((q,i)=>q.a=o[i].map(String))}}
    else{if(!L.qs.length)throw new Error('No questions yet');if(L.qs.some(q=>q.a.length<3))throw new Error('Every question needs at least 3 answers')}
    L.phase='play';L.cur=0;L.endsAt=Date.now()+TL}
   if(a==='answer'&&pre&&L.phase==='play'&&L.cur===pre.cur&&!L.res[L.cur+'|'+me])L.res[L.cur+'|'+me]=pre.v;
   if(a==='rematch'&&host&&L.phase==='results'){await finish(L);for(const[k,p]of Object.entries(P)){const x=await r.get(k);p.hist=(x&&x.hist)||'';p.yn=null}Object.assign(L,{phase:'lobby',yq:null,qs:[],cur:-1,endsAt:0,res:{},saved:0})}
   await advance(L);await r.set('l:'+code,L,{ex:86400});return res.json(view(L,me,code));
  }finally{if(locked)await r.del(lk)}
 }catch(e){res.status(500).json({e:String(e.message||e)})}};
