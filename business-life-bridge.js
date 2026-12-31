/* MP Studio -> Life Game: only totals. No CRM data or credentials leave this origin until you open Life Game. */
(function(){
'use strict';
const DEST='https://life-os-ahmed.sacredapron128.chatgpt.site';
const PROTOCOL='mp-studio-life/v1';
let target=null, ready=false, lastAck='', pending=null, timer=null;
// Random identifier for THIS CRM browser only; never export Life Game credentials.
function installId(){try{const key='mp_studio_lg_instance_v1';let v=localStorage.getItem(key);if(!/^[a-f0-9]{64}$/.test(v||'')){v=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');localStorage.setItem(key,v);}return localStorage.getItem(key)===v?v:null;}catch{return null;}}
const sourceId=installId();
const status=t=>{const el=document.getElementById('life-game-sync-status');if(el)el.textContent=t;};
function isAlive(){try{return target&&!target.closed;}catch{return false;}}
function post(message){if(!isAlive())return false;target.postMessage({protocol:PROTOCOL,...message},DEST);return true;}
function records(){const raw=localStorage.getItem('mp_studio_os_v2');if(!raw)return null;let state;try{state=JSON.parse(raw);}catch{return null;}if(!Array.isArray(state.orders)||!Array.isArray(state.expenses))return null;
 const month=new Date();const period=(d)=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
 const months=Array.from({length:12},(_,i)=>period(new Date(month.getFullYear(),month.getMonth()-i,1)));
 return {rows:months.map(period=>{const snap=MPStudioLifeSnapshot.snapshot(state,period);if(!snap)return null;const {schema,asOf,period:_period,...data}=snap;return {source:'design',period,data};}).filter(Boolean),demo:state._demo===true};
}
function sync(){if(!ready||!isAlive())return;try{if(pending)return;if(!sourceId){status('Не удалось создать идентификатор браузера CRM');return;}const snapshot=records();if(!snapshot){status('Нет сохранённых данных для передачи');return;}const {rows,demo}=snapshot;const digest=JSON.stringify(snapshot);if(digest===lastAck)return;const id=crypto.randomUUID();pending={id,digest,sentAt:Date.now()};post({type:'records',id,records:rows,sourceId,demo});status(demo?'Демонстрационная база: Life Game не запишет её':'Обновляю данные Life Game…');}catch{pending=null;status('Ошибка передачи, повторю автоматически');}}
function queue(){clearTimeout(timer);timer=setTimeout(sync,350);}
window.addEventListener('message',e=>{if(e.origin!==DEST||e.source!==target||e.data?.protocol!==PROTOCOL)return;const m=e.data;if(m.type==='ready'){ready=true;status('Life Game подключён');queue();}else if(m.type==='stored'&&pending?.id===m.id){lastAck=pending.digest;pending=null;status('Показатели обновлены: '+new Date().toLocaleTimeString('ru-RU'));queue();}else if(m.type==='pending-confirmation'&&pending?.id===m.id){status('Проверь источник и подтверди его в Life Game — пока ничего не записано');}else if(m.type==='error'&&pending?.id===m.id){pending=null;status('Сбой передачи, повторю автоматически');}});
window.addEventListener('storage',e=>{if(e.key==='mp_studio_os_v2')queue()});
// All normal CRM edits use saveState. Preserve its return value and exception behavior.
if(typeof window.saveState==='function'){const original=window.saveState;window.saveState=function(...args){const result=original.apply(this,args);queue();return result;};}
window.connectLifeGame=function(){target=window.open(DEST+'/?crm_link=1','life-game-mp-studio');ready=false;lastAck='';pending=null;if(!target){status('Разреши открытие вкладки Life Game');return;}status('Ожидаю Life Game…');post({type:'hello'});};
if(new URLSearchParams(location.search).get('lg_pair')==='1'&&window.opener){target=window.opener;status('Ожидаю Life Game…');post({type:'hello'});}
setInterval(()=>{if(!isAlive()){if(target){ready=false;pending=null;target=null;status('Открой Life Game для продолжения синхронизации');}return;}if(!ready){post({type:'hello'});return;}if(pending&&Date.now()-pending.sentAt>15000)pending=null;sync();},10000);
})();
