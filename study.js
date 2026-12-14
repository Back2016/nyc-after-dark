 'use strict';
const $=id=>document.getElementById(id),key='nyc-after-dark-study-v1';
const version='2026-12-13-area-xy';
let rows=[],tasks=[],index=0,started=0,clock,participant='';
try{rows=JSON.parse(localStorage.getItem(key)||'[]');}catch{}
function save(){
 try{localStorage.setItem(key,JSON.stringify(rows));$('saved').textContent=rows.length+' recorded responses stored locally.';}
 catch{$('saved').textContent='Browser storage unavailable; download before closing.';}
 $('download').disabled=!rows.length;
}
function finish(stopped=false){$('trial').hidden=true;$('finish').hidden=false;$('home-link').hidden=false;$('home-label').hidden=true;$('finish-heading').textContent=stopped?'Session stopped — feedback welcome':'Session complete';}
function taskURL(t,cell=t.cell){return 'index.html?'+new URLSearchParams({...t.filter,cell,mode:t.mode,locX:t.locations?.X||'',locY:t.locations?.Y||''});}
function enableStart(){if(!started){$('start').disabled=false;$('timer').textContent='Interface opened. Wait for data to load, then press Start timer.';}}
function showTask(){
 const t=tasks[index];if(!t){finish();return;}
 $('progress').textContent=`Task ${index+1} of ${tasks.length} · Set ${t.set}`;
 $('condition').textContent=t.mode==='baseline'?'Count map and nightly table':'Linked dashboard';
 $('question').textContent=t.prompt;$('launch').href=taskURL(t);$('launch').onclick=enableStart;
 const links=$('study-locations');links.replaceChildren();
 for(const [label,id] of Object.entries(t.locations||{})){
  const a=document.createElement('a');a.href=taskURL(t,id);a.target='after-dark-study';a.textContent='Open Area '+label;a.setAttribute('aria-label','Open Area '+label+' (grid ID '+id+')');a.onclick=enableStart;links.append(a);
 }
 $('answer').value='';$('assistance').value='none';$('record').disabled=true;$('start').disabled=true;
 $('timer').textContent='Step 1: Open the task interface and wait for it to load. Step 2: Start timer.';started=0;
}
save();
if(rows.length){$('finish').hidden=false;$('finish-heading').textContent='Recovered responses — download before restarting';$('ease').value=rows.at(-1).ease||'';$('feedback').value=rows.at(-1).feedback||'';}
$('begin').onclick=async()=>{
 participant=$('participant').value.trim().toUpperCase();
 if(!/^P\d{2,3}$/.test(participant)||!$('consent').checked){$('setup-status').textContent='Use an anonymous P01-style code and confirm consent.';return;}
 if(rows.length){$('setup-status').textContent='Download and erase the existing local responses before starting a new session.';return;}
 try{
  const response=await fetch('data/study-tasks.json');if(!response.ok)throw Error('Tasks unavailable');
  const sets=await response.json(),group=((Number(participant.slice(1))-1)%4+4)%4;
  const orders=[['baseline','A','dashboard','B'],['dashboard','A','baseline','B'],['baseline','B','dashboard','A'],['dashboard','B','baseline','A']],order=orders[group];
  tasks=[...sets[order[1]].map(t=>({...t,mode:order[0],set:order[1]})),...sets[order[3]].map(t=>({...t,mode:order[2],set:order[3]}))];
  $('setup').hidden=true;$('trial').hidden=false;$('finish').hidden=true;$('home-link').hidden=true;$('home-label').hidden=false;showTask();
 }catch(e){$('setup-status').textContent=e.message;}
};
$('start').onclick=()=>{started=Date.now();$('start').disabled=true;$('record').disabled=false;clock=setInterval(()=>{const elapsed=(Date.now()-started)/1000;$('timer').textContent=Math.min(120,Math.floor(elapsed))+' / 120 seconds';if(elapsed>=120)record('timeout');},250);};
function record(status='answered'){
 if(!tasks[index]||(!started&&status==='answered'))return;
 clearInterval(clock);const t=tasks[index],seconds=started?Math.min(120,(Date.now()-started)/1000).toFixed(2):'';
 rows.push({participant,sequence:index+1,task:t.id,set:t.set,interface:t.mode,seconds,timeout:status==='timeout',answer:$('answer').value.trim(),assistance:$('assistance').value,task_status:status,interface_version:version,session_status:status==='stopped'?'stopped':'in_progress'});
 started=0;save();index++;
 if(status==='stopped'){rows.forEach(r=>r.session_status='stopped');save();finish(true);}
 else{if(index===tasks.length){rows.forEach(r=>r.session_status='complete');save();}showTask();}
}
$('record').onclick=()=>record();$('unable').onclick=()=>record('unable');$('stop').onclick=()=>record('stopped');
function saveFeedback(){rows.forEach(r=>{r.ease=$('ease').value;r.feedback=$('feedback').value;});save();}
$('ease').onchange=saveFeedback;$('feedback').oninput=saveFeedback;
$('download').onclick=()=>{
 saveFeedback();const fields=['participant','sequence','task','set','interface','seconds','timeout','answer','assistance','ease','feedback','task_status','interface_version','session_status'];
 const quote=s=>'"'+String(s??'').replaceAll('"','""')+'"',csv=[fields.join(','),...rows.map(r=>fields.map(k=>quote(r[k])).join(','))].join('\r\n');
 const u=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=u;a.download=(participant||rows[0]?.participant||'anonymous')+'-nyc-study.csv';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);
};
$('erase').onclick=()=>{if(confirm('Erase locally stored study responses? Download them first if needed.')){clearInterval(clock);localStorage.removeItem(key);location.reload();}};
