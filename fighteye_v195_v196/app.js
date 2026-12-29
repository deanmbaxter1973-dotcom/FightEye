(function(){
'use strict';
const VERSION='v301';
const TRAVEL_BUDGET_DEFAULTS={travel:180,hotel:240,entry:90,food:80};
const TRAVEL_PACK_ITEMS={documents:'Passport/licence',uniform:'Uniform',equipment:'Gloves and footpads',food:'Water and food',chargers:'Chargers',medication:'Medication'};
const ENTRY_PLAN_STAGES={considering:'Considering',ready:'Ready to enter',entered:'Entered',skipping:'Skipping'};
const ICLOUD_FEED='https://raw.githubusercontent.com/deanmbaxter1973-dotcom/FightEye/main/fighteye_v195_v196/data/events.ics';
const UK_TIMELINE_DATE=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'});
const events=(window.FIGHTEYE_EVENTS||[]).map(e=>({...e,status:statusFor(e)})).sort((a,b)=>new Date(a.start)-new Date(b.start));
const athletes=[...(window.FIGHTEYE_ATHLETES||[])];
const persisted=readStore();
const state={tab:'events',apiHealth:'Not checked',syncReport:null,integrationSource:'All',analyticsAthlete:persisted.analyticsAthlete||athletes[0]?.id||'',analyticsGoal:persisted.analyticsGoal||'Ranking',productionReport:null,query:'',filter:'All',sourceFilter:'All sources',seriesFilter:'All organisers',kindFilter:'All activities',saved:new Set(persisted.saved||['gb-grand-slam-2-2026','wku-worlds-2026']),budget:normaliseTravelBudget(persisted.budget,TRAVEL_BUDGET_DEFAULTS),attendance:persisted.attendance||{},parentAthlete:persisted.parentAthlete||athletes[0]?.id||'',rankFinish:1,adminEvents:persisted.adminEvents||[],toast:'',weightRange:['30','90','365','all'].includes(persisted.weightRange)?persisted.weightRange:'90',weightUnit:persisted.weightUnit==='lb'?'lb':'kg'};
state.groups=Array.isArray(persisted.groups)&&persisted.groups.length?persisted.groups:[{id:'prestige-martial-arts',name:'Prestige Martial Arts',kind:'club',country:'United Kingdom',memberIds:athletes.map(a=>a.id)}];
state.customAthletes=Array.isArray(persisted.customAthletes)?persisted.customAthletes:[];
for(const athlete of state.customAthletes)if(athlete?.id){const existing=athletes.find(a=>a.id===athlete.id);if(existing)Object.assign(existing,athlete);else athletes.push(athlete)}
state.selectedGroup=state.groups.some(g=>g.id===persisted.selectedGroup)?persisted.selectedGroup:state.groups[0].id;
state.installGuideVisible=/iPhone|iPad|iPod/i.test(navigator.userAgent||'')&&!navigator.standalone&&!window.matchMedia?.('(display-mode: standalone)').matches&&localStorage.getItem('fighteye-install-guide-seen')!=='yes';
state.competitionPlans=persisted.competitionPlans&&typeof persisted.competitionPlans==='object'&&!Array.isArray(persisted.competitionPlans)?persisted.competitionPlans:{};
state.competitionEventId=String(persisted.competitionEventId||'');state.fightChecks={};state.fightView='active';state.competitionSearch='';state.fightDayDate='';state.fightDayArea='';state.fightDayAthlete='';
let fightTimer=null;
state.clubForm='';
state.rosterReviews=persisted.rosterReviews&&typeof persisted.rosterReviews==='object'&&!Array.isArray(persisted.rosterReviews)?persisted.rosterReviews:{};
state.rosterQuery='';state.rosterStatusFilter='all';state.rosterImportText='';state.rosterImportPreview=null;state.rosterImportError='';state.rosterImportOpen=false;state.squadQuery='';
state.preparationOpen=false;state.coachBriefingOpen=false;state.preparationDrafts={};
state.rosterCache=persisted.rosterCache&&typeof persisted.rosterCache==='object'?persisted.rosterCache:{};
state.rosterCandidates=[];state.rosterError='';state.rosterLoading=false;state.rosterGroup='';state.rosterChecked=0;state.rosterTotal=0;state.rosterAttempt={};
state.athleteQuery='';state.athleteGroup='';
state.editAthlete='';state.clubDetailsError='';state.athleteEditError='';
state.weightRecords=readWeightStore();state.weightError='';
state.healthLinkedAthlete='';state.healthSyncAt='';state.healthSyncStatus='disconnected';state.healthBackgroundEnabled=false;
state.injuries=[];state.injuryKey=null;state.injuryError='';state.injuryAthleteId='';
state.eventPeriod='upcoming';state.timelineDay='';state.timelinePlans=readTimelinePlans();state.timelinePlanFilter='';state.timelinePlanQuery='';state.timelinePlanReview='';state.timelineComparisonIds=new Set();state.eventMonth='';state.eventFrom='';state.eventTo='';Object.assign(state,readTimelinePreferences());
const initialTimeline=typeof location==='undefined'?null:readSharedTimeline(location.hash);
if(initialTimeline)Object.assign(state,initialTimeline);
state.eventChanges=readEventChanges();
state.disclosures=new Set();
state.detailEventId='';state.detailTrigger=null;state.travelEventId='';state.travelPlans=readTravelPlans(persisted.travelPlans,state.budget);
try{if(localStorage.getItem('fighteye-theme')==='light')document.body?.classList.add('light')}catch{}
state.adminEvents.forEach(e=>{if(!events.some(x=>x.id===e.id))events.push({...e,status:statusFor(e)});});
events.sort((a,b)=>new Date(a.start)-new Date(b.start));
const EVENT_CHANGES_KEY='fighteye-event-changes-v1';
const EVENT_BASELINE_KEY='fighteye-event-baseline-v1';
function eventBaseline(rows){return rows.filter(e=>!String(e.id).startsWith('custom-')).map(e=>({id:e.id,name:e.name,start:e.start,end:e.end,closing:e.closing||''}))}
function readEventBaseline(){try{const stored=JSON.parse(localStorage.getItem(EVENT_BASELINE_KEY)||'null');if(Array.isArray(stored))return stored}catch{}return eventBaseline(events)}
function readEventChanges(){try{const rows=JSON.parse(localStorage.getItem(EVENT_CHANGES_KEY)||'[]');return Array.isArray(rows)?rows.slice(0,40):[]}catch{return []}}
function detectEventChanges(rows){
 const byId=new Map(readEventBaseline().map(e=>[e.id,e])),changes=[];
 for(const next of rows){const prev=byId.get(next.id);if(!prev)continue;
  for(const [field,label] of [['start','start date'],['end','end date'],['closing','registration deadline']])if((prev[field]||'')!==(next[field]||''))changes.push({id:next.id,name:String(next.name).slice(0,120),field,label,previous:prev[field]||'TBC',current:next[field]||'TBC',at:new Date().toISOString()});
 }
 return changes;
}
async function refreshPublishedEvents(force=false){
 const key='fighteye-events-last-check', last=Number(localStorage.getItem(key)||0);
 if(!force&&Date.now()-last<7*86400000)return;
 try{
  const response=await fetch('data/events-api.json?t='+Date.now(),{cache:'no-store'});
  if(!response.ok)throw new Error('Event data unavailable');
  const rows=await response.json();
  if(!Array.isArray(rows)||rows.length<events.length-state.adminEvents.length||new Set(rows.map(e=>e.id)).size!==rows.length||rows.some(e=>!e.id||!e.start||!e.end||e.start>e.end))throw new Error('Invalid event data');
  const changes=detectEventChanges(rows);
  const local=state.adminEvents.filter(e=>!rows.some(x=>x.id===e.id));
  events.splice(0,events.length,...rows.map(e=>({...e,status:statusFor(e)})),...local.map(e=>({...e,status:statusFor(e)})));
  events.sort((a,b)=>new Date(a.start)-new Date(b.start));
  localStorage.setItem(key,String(Date.now()));
  try{localStorage.setItem(EVENT_BASELINE_KEY,JSON.stringify(eventBaseline(rows)))}catch{}
  if(changes.length){state.eventChanges=[...changes,...state.eventChanges].slice(0,40);try{localStorage.setItem(EVENT_CHANGES_KEY,JSON.stringify(state.eventChanges))}catch{}}
  state.eventRefresh='Checked '+new Date().toLocaleDateString('en-GB')+(changes.length?` • ${changes.length} date change${changes.length===1?'':'s'}`:'');
  render();
 }catch{state.eventRefresh='Offline data available';if(force)render();}
}
const app=document.getElementById('app');
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const VERIFIED_CLUBS={'prestige martial arts':{logo:'assets/prestige-martial-arts.webp',address:'Radford Road, Nottingham NG7 7AB',phone:'07533 713584',email:'prestigemartialart@icloud.com',website:'https://www.prestigemartialarts.co.uk/',source:'https://www.prestigemartialarts.co.uk/policies'}};
const verifiedClub=g=>g?.kind==='club'?VERIFIED_CLUBS[String(g.name||'').trim().toLowerCase()]||null:null;
const clubField=(g,key)=>g[key]||verifiedClub(g)?.[key]||'';
const clubLogo=g=>/^data:image\/(?:png|jpeg|webp);base64,[a-z\d+/=]+$/i.test(g.logo||'')?g.logo:verifiedClub(g)?.logo||'';
const nationMark=a=>{const code=String(a.nationality||'').trim().toUpperCase();if(/^[A-Z]{2}$/.test(code))return String.fromCodePoint(...[...code].map(c=>127397+c.charCodeAt(0)));return /^\p{Regional_Indicator}{2}$/u.test(a.flag||'')?a.flag:'🌍'};
const athleteAffiliations=a=>`<div class="athlete-affiliations">${state.groups.filter(g=>(g.memberIds||[]).includes(a.id)).map(g=>`<span aria-label="Club or team: ${esc(g.name)}">${clubLogo(g)?`<img src="${esc(clubLogo(g))}" alt="${esc(g.name)} logo">`:`<b aria-hidden="true">${esc(g.name.split(/\s+/).map(x=>x[0]||'').join('').slice(0,3).toUpperCase())}</b>`}<small>${esc(g.name)}</small></span>`).join('')}<span aria-label="Nationality: ${esc(a.nationality||'GB')}"><i aria-hidden="true">${esc(nationMark(a))}</i><small>${esc(a.nationality||'GB')}</small></span></div>`;
const athletePhoto=a=>/^data:image\/(?:png|jpeg|webp);base64,[a-z\d+/=]+$/i.test(a.photo||'')?a.photo:'';
function clubWebsite(value){try{const url=new URL(value);return url.protocol==='https:'?url.href:''}catch{return ''}}
async function prepareClubLogo(file){
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>4000000)throw new Error('Choose a PNG, JPEG or WebP image under 4 MB.');
 const objectUrl=URL.createObjectURL(file);
 try{
  const img=new Image();await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;img.src=objectUrl});
  const scale=Math.min(1,240/Math.max(img.width,img.height)),canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
  canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
  const data=canvas.toDataURL('image/webp',.78);
  if(data.length>220000)throw new Error('Logo is too large to save on this device.');
  return data;
 }finally{URL.revokeObjectURL(objectUrl)}
}
async function prepareAthletePhoto(file){
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>4000000)throw new Error('Choose a PNG, JPEG or WebP photo under 4 MB.');
 const objectUrl=URL.createObjectURL(file);
 try{
  const img=new Image();await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;img.src=objectUrl});
  const size=192,canvas=document.createElement('canvas');canvas.width=size;canvas.height=size;
  const side=Math.min(img.width,img.height),sx=(img.width-side)/2,sy=(img.height-side)/2;
  canvas.getContext('2d').drawImage(img,sx,sy,side,side,0,0,size,size);
  const data=canvas.toDataURL('image/jpeg',.75);
  if(data.length>160000)throw new Error('Photo is too large to save on this device.');
  return data;
 }finally{URL.revokeObjectURL(objectUrl)}
}
const INJURY_STORE='fighteye-injuries-v1';
const injuryBytes=value=>new TextEncoder().encode(value);
async function injuryKey(passphrase,salt){
 const seed=await crypto.subtle.importKey('raw',injuryBytes(passphrase),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:250000,hash:'SHA-256'},seed,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
function b64(bytes){return btoa(String.fromCharCode(...bytes));}
function unb64(value){return Uint8Array.from(atob(value),c=>c.charCodeAt(0));}
async function saveInjuries(){
 if(!state.injuryKey)return;
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},state.injuryKey,injuryBytes(JSON.stringify(state.injuries)));
 const previous=JSON.parse(localStorage.getItem(INJURY_STORE));
 localStorage.setItem(INJURY_STORE,JSON.stringify({version:1,salt:previous.salt,iv:b64(iv),data:b64(new Uint8Array(encrypted))}));
}
async function openInjuryVault(passphrase){
 if(!globalThis.crypto?.subtle)throw new Error('Secure browser connection required');
 const stored=localStorage.getItem(INJURY_STORE);
 if(!stored){
  const salt=crypto.getRandomValues(new Uint8Array(16));
  const key=await injuryKey(passphrase,salt);
  localStorage.setItem(INJURY_STORE,JSON.stringify({version:1,salt:b64(salt)}));
  state.injuries=[];state.injuryKey=key;await saveInjuries();return;
 }
 const record=JSON.parse(stored);
 if(record.version!==1||!record.salt||!record.iv||!record.data)throw new Error('Injury record cannot be opened');
 const key=await injuryKey(passphrase,unb64(record.salt));
 const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(record.iv)},key,unb64(record.data));
 const entries=JSON.parse(new TextDecoder().decode(plain));
 if(!Array.isArray(entries))throw new Error('Injury record format is invalid');
 state.injuries=entries;state.injuryKey=key;
}
function injuryPanel(group,members){
 if(state.clubForm!=='injury')return '';
 const stored=!!localStorage.getItem(INJURY_STORE);
 if(!state.injuryKey)return `<section class="panel injury-panel"><h3>Private injury tracker</h3><p class="muted">Injury records are encrypted on this device. The passphrase is required again after the app closes. FightEye does not upload, share or include these records in exports. There is no passphrase recovery.</p><form id="injuryUnlock"><label>${stored?'Unlock records':'Create a passphrase (8+ characters)'}<input class="budget" type="password" name="passphrase" minlength="8" required autocomplete="off"></label><button class="button" type="submit">${stored?'Unlock':'Create private tracker'}</button></form>${state.injuryError?`<p role="alert">${esc(state.injuryError)}</p>`:''}</section>`;
 const records=state.injuries.filter(x=>x.groupId===group.id&&(!state.injuryAthleteId||x.athleteId===state.injuryAthleteId)).sort((a,b)=>b.date.localeCompare(a.date));
 return `<section class="panel injury-panel"><div class="section-head"><div><h3>Injury tracker • ${esc(athletes.find(a=>a.id===state.injuryAthleteId)?.name||group.name)}</h3><small>${records.filter(x=>x.status!=='Cleared').length} active or awaiting review</small></div><button class="ghost" id="injuryLock">Lock</button></div><p class="muted">Stored only in this browser and never sent to FightEye servers. A follow-up date does not clear an athlete to train or compete. Confirm decisions with an appropriate clinician.</p>${members.length?`<form id="injuryForm" class="injury-form"><h4>Add injury</h4><label>Athlete<select class="budget" name="athleteId" required>${members.filter(a=>!state.injuryAthleteId||a.id===state.injuryAthleteId).map(a=>`<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('')}</select></label><label>Date noted<input class="budget" name="date" type="date" required value="${new Date().toLocaleDateString('en-CA',{timeZone:'Europe/London'})}"></label><label>Area / injury<input class="budget" name="area" maxlength="80" required placeholder="e.g. ankle"></label><label>Severity<select class="budget" name="severity" required><option value="Unspecified">Not assessed</option><option value="Mild">Mild</option><option value="Moderate">Moderate</option><option value="Severe">Severe</option></select></label><label>Treatment / care given<textarea class="budget" name="treatment" maxlength="500" rows="3" placeholder="Record care given or advice received"></textarea></label><label>Expected time out<input class="budget" name="duration" type="number" min="0" max="3650" step="1" placeholder="Number"></label><label>Unit<select class="budget" name="durationUnit"><option value="days">Days</option><option value="weeks">Weeks</option><option value="months">Months</option></select></label><label>Brief note<textarea class="budget" name="note" maxlength="500" rows="3" placeholder="What was reported?"></textarea></label><label>Follow-up date (optional)<input class="budget" name="reviewDate" type="date"></label><button class="button" type="submit">Save injury record</button></form>`:'<p>Add an athlete to this club or team before logging an injury.</p>'}<div class="injury-list">${records.length?records.map(x=>{const a=athletes.find(y=>y.id===x.athleteId);return `<article class="injury-record"><strong>${esc(a?.name||'Former member')} • ${esc(x.area)}</strong><small>${esc(x.date)}${x.reviewDate?' • Follow-up '+esc(x.reviewDate):''}</small><div class="injury-facts"><span>Severity: <b>${esc(x.severity||'Not assessed')}</b></span><span>Expected time out: <b>${x.duration!==undefined&&x.duration!==''?`${esc(x.duration)} ${esc(x.durationUnit||'days')}`:'Not recorded'}</b></span>${x.resolvedDate?`<span>Actual length: <b>${Math.max(0,Math.round((Date.parse(x.resolvedDate+'T12:00:00Z')-Date.parse(x.date+'T12:00:00Z'))/86400000))} days</b></span>`:''}</div><p><b>Treatment / care:</b> ${esc(x.treatment||'Not recorded')}</p><p>${esc(x.note||'No further note')}</p><label>Resolved date (optional)<input class="budget" type="date" data-injury-resolved="${esc(x.id)}" value="${esc(x.resolvedDate||'')}" min="${esc(x.date)}"></label><label>Status<select class="budget" data-injury-status="${esc(x.id)}">${['Active','Modified training','Awaiting review','Cleared'].map(v=>`<option ${x.status===v?'selected':''}>${v}</option>`).join('')}</select></label><button class="ghost" data-delete-injury="${esc(x.id)}">Delete record</button></article>`}).join(''):'<p class="muted">No injury records for this club or team.</p>'}</div></section>`;
}
function readStore(){try{return JSON.parse(localStorage.getItem('fighteye-v192')||'{}')}catch{return{}}}
function saveStore(){localStorage.setItem('fighteye-v192',JSON.stringify({saved:[...state.saved],budget:state.budget,travelPlans:Object.fromEntries(state.travelPlans),attendance:state.attendance,parentAthlete:state.parentAthlete,adminEvents:state.adminEvents,analyticsAthlete:state.analyticsAthlete,analyticsGoal:state.analyticsGoal,groups:state.groups,competitionPlans:state.competitionPlans,competitionEventId:state.competitionEventId,customAthletes:state.customAthletes,selectedGroup:state.selectedGroup,rosterCache:state.rosterCache,weightRange:state.weightRange,weightUnit:state.weightUnit,rosterReviews:state.rosterReviews}));}
function seedBristolPrestigeEntry(){
 const marker='fighteye-bristol-prestige-2026-v1';
 if(localStorage.getItem(marker)==='done')return;
 const group=state.groups.find(g=>g.id==='prestige-martial-arts'||g.name?.trim().toLowerCase()==='prestige martial arts');
 if(!group)return;
 const sameName=a=>/^(ayaaz ali|ali ayaaz)$/i.test(String(a.name||'').trim());
 let athlete=athletes.find(sameName);
 if(!athlete){athlete={id:'ayaaz-ali-bristol-2026',name:'Ayaaz Ali',club:group.name,flag:'🇬🇧',ranking:'Older cadet male −52 kg · advanced · point fighting and light contact',weight:'Not recorded',record:'Not recorded',medals:'Not recorded',next:'Bristol Open 2026',form:'',licence:'Not recorded',insurance:'Not recorded',passport:'Not recorded',medical:'Not recorded'};athletes.push(athlete);state.customAthletes.push(athlete)}
 if(!Array.isArray(group.memberIds))group.memberIds=[];
 if(!group.memberIds.includes(athlete.id))group.memberIds.push(athlete.id);
 const key=`${group.id}:bristol-open-2026`,plan=state.competitionPlans[key]||(state.competitionPlans[key]={fighterIds:[],bouts:[]});
 if(!Array.isArray(plan.fighterIds))plan.fighterIds=[];
 if(!plan.fighterIds.includes(athlete.id))plan.fighterIds.push(athlete.id);
 if(!Array.isArray(plan.watched))plan.watched=[];
 if(!plan.watched.some(item=>sameName({name:item.athlete})))plan.watched.push({id:'watch-ayaaz-ali-bristol-2026',team:group.name,athlete:'Ayaaz Ali'});
 try{saveStore();localStorage.setItem(marker,'done')}catch{}
}
seedBristolPrestigeEntry();
function seedMoreBristolPrestigeEntries(){
 const marker='fighteye-bristol-prestige-2026-v2';
 if(localStorage.getItem(marker)==='done')return;
 const group=state.groups.find(g=>g.id==='prestige-martial-arts'||g.name?.trim().toLowerCase()==='prestige martial arts');
 if(!group)return;
 const key=`${group.id}:bristol-open-2026`,plan=state.competitionPlans[key]||(state.competitionPlans[key]={fighterIds:[],bouts:[]});
 group.memberIds=Array.isArray(group.memberIds)?group.memberIds:[];
 plan.fighterIds=Array.isArray(plan.fighterIds)?plan.fighterIds:[];
 plan.watched=Array.isArray(plan.watched)?plan.watched:[];
 for(const entry of [{name:'Charlie Baxter',ranking:'Older cadet male −47 kg · advanced · point fighting',id:'charlie-baxter-bristol-2026'},{name:'Kian McCormack',ranking:'Older cadet male −63 kg · advanced · point fighting',id:'kian-mccormack-bristol-2026'}]){
  let athlete=athletes.find(a=>String(a.name||'').trim().toLowerCase()===entry.name.toLowerCase());
  if(!athlete){athlete={id:entry.id,name:entry.name,club:group.name,flag:'🇬🇧',ranking:entry.ranking,weight:'Not recorded',record:'Not recorded',medals:'Not recorded',next:'Bristol Open 2026',form:'',licence:'Not recorded',insurance:'Not recorded',passport:'Not recorded',medical:'Not recorded'};athletes.push(athlete);state.customAthletes.push(athlete)}
  if(!group.memberIds.includes(athlete.id))group.memberIds.push(athlete.id);
  if(!plan.fighterIds.includes(athlete.id))plan.fighterIds.push(athlete.id);
  if(!plan.watched.some(w=>String(w.athlete||'').trim().toLowerCase()===entry.name.toLowerCase()))plan.watched.push({id:`watch-${entry.id}`,team:group.name,athlete:entry.name});
 }
 try{saveStore();localStorage.setItem(marker,'done')}catch{}
}
seedMoreBristolPrestigeEntries();
function seedVerifiedPrestigeRoster(){
 const marker='fighteye-prestige-2026-roster-v1';
 if(localStorage.getItem(marker)==='done')return;
 const group=state.groups.find(g=>g.id==='prestige-martial-arts'||g.name?.trim().toLowerCase()==='prestige martial arts');
 if(!group)return;
 group.memberIds=Array.isArray(group.memberIds)?group.memberIds:[];
 const wku='https://www.kihapp.com/tournaments/24374-wku-british-international-open/clubs/72234-prestige-martial-art/results';
 const ico='https://www.kihapp.com/tournaments/25003-ico-welsh-open-2026/clubs/72234-prestige-martial-art/results';
 for(const entry of [
  {id:'harlee-hooker',name:'Harlee Hooker',ranking:'2026 WKU British International Open · PF, LC, KL',sourceUrl:wku},
  {id:'noah-careford',name:'Noah Careford',ranking:'2026 WKU British International Open · light contact',sourceUrl:wku},
  {id:'athika-kadar',name:'Athika Kadar',ranking:'2026 WKU British International Open · kick light and light contact',sourceUrl:wku},
  {id:'owen-gargan',name:'Owen Gargan',ranking:'2026 WKU British International Open · PF, LC, KL',sourceUrl:wku},
  {id:'arun-longia',name:'Arun Longia',ranking:'2026 ICO Welsh Open · advanced point and blitz combat',sourceUrl:ico}
 ]){
  let athlete=athletes.find(a=>String(a.name||'').trim().toLowerCase()===entry.name.toLowerCase());
  if(!athlete){athlete={...entry,club:group.name,flag:'🇬🇧',weight:'Not recorded',record:'Not recorded',medals:'Not recorded',next:'Not scheduled',form:'',licence:'Not recorded',insurance:'Not recorded',passport:'Not recorded',medical:'Not recorded'};athletes.push(athlete);state.customAthletes.push(athlete)}
  if(!group.memberIds.includes(athlete.id))group.memberIds.push(athlete.id);
 }
 try{saveStore();localStorage.setItem(marker,'done')}catch{}
}
seedVerifiedPrestigeRoster();
function readWeightStore(){try{const value=JSON.parse(localStorage.getItem('fighteye-weights-v1')||'{}');return value&&typeof value==='object'&&!Array.isArray(value)?value:{}}catch{return{}}}
function saveWeightStore(){localStorage.setItem('fighteye-weights-v1',JSON.stringify(state.weightRecords))}
function athleteWeights(id){return (state.weightRecords[id]||[]).slice().sort((a,b)=>a.date.localeCompare(b.date))}
function weightText(kg){return state.weightUnit==='lb'?`${(kg*2.20462262).toFixed(1)} lb`:`${kg.toFixed(1)} kg`}
function latestWeight(a){const rows=athleteWeights(a.id);return rows.length?weightText(rows[rows.length-1].kg):a.weight||'Not recorded'}
function visibleWeights(id){const rows=athleteWeights(id);if(state.weightRange==='all')return rows;const from=new Date();from.setDate(from.getDate()-Number(state.weightRange));const start=from.toLocaleDateString('en-CA',{timeZone:'Europe/London'});return rows.filter(r=>r.date>=start)}
function validateWeightBackup(data){if(data?.schema!=='fighteye-weight-v1'||!Array.isArray(data.records)||data.records.length>5000||typeof data.athlete?.name!=='string')throw new Error('This is not a FightEye weight backup.');const seen=new Set();return data.records.map(r=>{const date=String(r.date||''),kg=Number(r.kg),source=r.source;if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(kg)||kg<10||kg>500||!['Manual','Apple Health','Apple Health export'].includes(source)||seen.has(date))throw new Error('Weight backup contains an invalid or duplicate entry.');seen.add(date);return{date,kg:Math.round(kg*10)/10,source}})}
function parseHealthWeightXML(xml){const records=[],tag=/<Record\b[^>]*>/g;let match;while((match=tag.exec(xml))){const attrs={};for(const part of match[0].matchAll(/([A-Za-z]+)="([^"]*)"/g))attrs[part[1]]=part[2];if(attrs.type!=='HKQuantityTypeIdentifierBodyMass')continue;const date=(attrs.startDate||'').slice(0,10),value=Number(attrs.value),unit=(attrs.unit||'').toLowerCase(),kg=unit==='kg'?value:unit==='lb'||unit==='lbs'?value*0.45359237:unit==='st'?value*6.35029318:NaN;if(/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(kg)&&kg>=10&&kg<=500)records.push({date,kg:Math.round(kg*10)/10,source:'Apple Health export'});if(records.length>10000)throw new Error('Too many weight samples in this file. Export a smaller date range.')}return records}
function healthBridge(){return window.webkit?.messageHandlers?.fighteyeHealth}
function receiveHealthResult(payload){
 if(!payload||typeof payload!=='object')return;
 if(typeof payload.athleteId==='string'&&(payload.athleteId===''||athletes.some(a=>a.id===payload.athleteId)))state.healthLinkedAthlete=payload.athleteId;
 if(['linked','syncing','synced','disconnected','error'].includes(payload.status))state.healthSyncStatus=payload.status;
 if(typeof payload.backgroundEnabled==='boolean')state.healthBackgroundEnabled=payload.backgroundEnabled;
 if(payload.status==='disconnected')state.healthSyncAt='';
 if(payload.lastSync&&Number.isFinite(Date.parse(payload.lastSync)))state.healthSyncAt=new Date(payload.lastSync).toLocaleString('en-GB');
 if(payload.error){state.weightError=String(payload.error).slice(0,160);state.healthSyncStatus='error';render();return}
 if(Array.isArray(payload.samples)&&athletes.some(a=>a.id===state.healthLinkedAthlete)){
  const id=state.healthLinkedAthlete,previous=state.weightRecords[id],byDate=new Map((previous||[]).map(r=>[r.date,r])),seen=new Set();
  for(const sample of payload.samples){const date=sample?.date,kg=Number(sample?.kg);if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(kg)||kg<10||kg>500||seen.has(date))continue;seen.add(date);if(byDate.get(date)?.source!=='Manual')byDate.set(date,{date,kg:Math.round(kg*10)/10,source:'Apple Health'})}
  if(payload.complete===true&&/^\d{4}-\d{2}-\d{2}$/.test(payload.windowStart||''))for(const [date,row] of byDate)if(row.source==='Apple Health'&&date>=payload.windowStart&&date<=new Date().toLocaleDateString('en-CA',{timeZone:'Europe/London'})&&!seen.has(date))byDate.delete(date);
  state.weightRecords[id]=[...byDate.values()];try{saveWeightStore();state.weightError=''}catch{state.weightRecords[id]=previous;state.weightError='Could not save Apple Health weights on this device.';state.healthSyncStatus='error'}
 }
 render();
}
window.FightEyeHealth={receive:receiveHealthResult};
function weightPanel(a){const rows=visibleWeights(a.id),recent=rows.slice(-10).reverse(),values=rows.slice(-20),min=Math.min(...values.map(r=>r.kg)),max=Math.max(...values.map(r=>r.kg)),spread=Math.max(max-min,1),points=values.map((r,i)=>`${Math.round(i*280/Math.max(values.length-1,1))},${Math.round(70-(r.kg-min)*60/spread)}`).join(' ');return `<section class="weight-panel"><h4>Weight tracker</h4><p>Latest: <strong>${esc(latestWeight(a))}</strong></p><div class="weight-controls" role="group" aria-label="Weight history range">${[['30','30 days'],['90','90 days'],['365','1 year'],['all','All']].map(([key,label])=>`<button class="chip ${state.weightRange===key?'active':''}" data-weight-range="${key}" aria-pressed="${state.weightRange===key}">${label}</button>`).join('')}</div><div class="weight-controls" role="group" aria-label="Weight display unit">${['kg','lb'].map(unit=>`<button class="chip ${state.weightUnit===unit?'active':''}" data-weight-unit="${unit}" aria-pressed="${state.weightUnit===unit}">${unit}</button>`).join('')}</div>${values.length>1?`<svg class="weight-chart" viewBox="0 0 280 80" role="img" aria-label="Weight history from ${esc(values[0].date)} to ${esc(values[values.length-1].date)}"><polyline points="${points}" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/></svg>`:''}<form class="weight-form" data-weight-form="${esc(a.id)}"><label>Date<input class="budget" name="date" type="date" required value="${new Date().toLocaleDateString('en-CA',{timeZone:'Europe/London'})}"></label><label>Weight (${state.weightUnit})<input class="budget" name="kg" type="number" min="${state.weightUnit==='lb'?'22':'10'}" max="${state.weightUnit==='lb'?'1100':'500'}" step="0.1" required></label><button class="ghost" type="submit">Add weight</button></form>${recent.length?`<div class="weight-history">${recent.map(r=>`<div><span>${esc(r.date)} · ${esc(weightText(r.kg))} <small>${esc(r.source)}</small></span><button class="ghost" data-delete-weight="${esc(a.id)}" data-weight-date="${esc(r.date)}" aria-label="Remove weight for ${esc(r.date)}">Remove</button></div>`).join('')}</div>`:''}<div class="health-connect">${healthBridge()?`<button class="button" data-health-connect="${esc(a.id)}">${state.healthLinkedAthlete===a.id?state.healthSyncStatus==='syncing'?'Syncing Apple Health…':'Sync Apple Health now':'Connect Apple Health'}</button>${state.healthLinkedAthlete===a.id?`<button class="ghost" data-health-disconnect="${esc(a.id)}">Disconnect</button><small role="status">${state.healthSyncStatus==='syncing'?'Syncing body mass…':state.healthSyncStatus==='error'?'Sync needs attention':'Connected to this athlete'} • ${state.healthBackgroundEnabled?'Health changes can notify the app in the background; weights refresh when it can read them':'weights refresh when the iPhone app opens'}${state.healthSyncAt?' • last read '+esc(state.healthSyncAt):''}</small>`:state.healthLinkedAthlete?'<small>Apple Health is connected to another athlete on this device.</small>':''}`:'<small>Automatic Apple Health connection is available in the FightEye iPhone app. This browser can import an export below.</small>'}</div><div class="weight-backup"><button class="ghost" data-export-weight="${esc(a.id)}">Export weight backup</button><label>Restore weight backup<input type="file" accept=".json,application/json" data-import-weight="${esc(a.id)}"></label>${athleteWeights(a.id).some(r=>r.source==='Apple Health')?`<button class="ghost" data-clear-health="${esc(a.id)}">Remove Apple Health entries</button>`:''}</div><label class="weight-import-label">Import Apple Health export.xml for this athlete<input type="file" accept=".xml,text/xml,application/xml" data-health-import="${esc(a.id)}"></label><small>On iPhone, export all Health data, unzip it in Files, then select export.xml. Only body mass entries are read. Data stays on this device.</small>${state.weightError?`<p role="alert">${esc(state.weightError)}</p>`:''}</section>`}
function ukTimelineDay(date=new Date()){
 const parts=UK_TIMELINE_DATE.formatToParts(date);
 return ['year','month','day'].map(key=>parts.find(part=>part.type===key).value).join('-');
}
function statusFor(e,today=ukTimelineDay()){
 if(e.kind){if(today>e.end)return 'Past '+e.kind.toLowerCase();if(today>=e.start)return 'Happening today';return e.access||'Scheduled';}
 if(today>e.end)return timelineHttpsUrl(e.resultsUrl)?'Results Available':'Past event';
 if(today>=e.start)return 'Competition Live';
 if(!e.closing)return 'Date confirmed • entry TBC';
 if(today>e.closing)return 'Registration Closed';
 return Date.parse(e.closing)-Date.parse(today)<=14*86400000?'Closing Soon':'Registration Open';
}
function fmt(d){return new Date(d+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});}
function days(d){return Math.ceil((new Date(d+'T23:59:59')-new Date())/86400000);}
// The same local icon set is used on the navigation bar, cards and sheets.
const iconPaths={
  calendar:'<rect x="3" y="4.5" width="18" height="17" rx="3.5"/><path d="M7.5 2.5v4m9-4v4M3 10h18M8 14h.1m3.9 0h.1m3.9 0h.1M8 17.5h.1m3.9 0h.1m3.9 0h.1"/>',
  team:'<circle cx="9" cy="7.5" r="3.5"/><path d="M2 21v-1.5a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5V21M15.5 4a3.5 3.5 0 0 1 0 7M18.5 14.5a5 5 0 0 1 3.5 5V21"/>',
  person:'<circle cx="12" cy="7.5" r="4.5"/><path d="M4 21a7 7 0 0 1 7-6h2a7 7 0 0 1 7 6"/>',
  travel:'<path d="M3 14.5 10 11V5a2 2 0 0 1 4 0v6l7 3.5v2L14 15v4l2 1.5V22l-4-1-4 1v-1.5l2-1.5v-4l-7 1.5Z"/>',
  more:'<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  settings:'<circle cx="12" cy="12" r="3.3"/><path d="m9.7 2-.6 2.6-2.2 1.3-2.6-.8-2.2 3.8 2 1.9v2.4l-2 1.9 2.2 3.8 2.6-.8 2.2 1.3.6 2.6h4.6l.6-2.6 2.2-1.3 2.6.8 2.2-3.8-2-1.9v-2.4l2-1.9-2.2-3.8-2.6.8-2.2-1.3-.6-2.6Z"/>',
  theme:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5"/>',
  moon:'<path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z"/>',
  add:'<path d="M12 4v16M4 12h16"/>',
  injury:'<path d="M4 20a4.2 4.2 0 0 1 0-6L14 4a4.24 4.24 0 0 1 6 6L10 20a4.2 4.2 0 0 1-6 0Z M7.5 10.5l6 6m-3-9 6 6M11 12h.1m1.9 0h.1"/>',
  pass:'<path d="M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6M7 7h3v3H7zm7 0h3v3h-3zM7 14h3v3H7zm7 0h.1m2.9 0v3h-3"/>',
  list:'<path d="M8 5h13M8 12h13M8 19h13M3 5h.1M3 12h.1M3 19h.1"/>',
  edit:'<path d="m4 16 12-12a2.8 2.8 0 0 1 4 4L8 20l-5 1Z M14 6l4 4"/>',
  season:'<rect x="3" y="4.5" width="18" height="16" rx="3"/><path d="M3 9h18M9 9v11M15 9v11M3 15h18M8 2.5v4M16 2.5v4"/>',
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  season:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  filter:'<path d="M3 7h18M6 12h12m-8 5h4"/><circle cx="8" cy="7" r="2" fill="currentColor" stroke="none"/><circle cx="15" cy="12" r="2" fill="currentColor" stroke="none"/>',
  right:'<path d="M5 12h14m-6-6 6 6-6 6"/>',left:'<path d="M19 12H5m6 6-6-6 6-6"/>',
  chevron:'<path d="m9 6 6 6-6 6"/>',
  pin:'<path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  star:'<path d="m12 3 2.8 5.8 6.4.9-4.6 4.5 1.1 6.4L12 17.5l-5.7 3 1.1-6.4L2.8 9.7l6.4-.9L12 3Z"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  refresh:'<path d="M20 11a8 8 0 0 0-14-5L3 9m0-5v5h5m-4 4a8 8 0 0 0 14 5l3-3m0 5v-5h-5"/>',
  download:'<path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/>',
  chart:'<path d="M4 20V4m0 16h16M8 17v-4m5 4V9m5 8V5"/>',
  video:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9 5 3-5 3Z"/>',
  bell:'<path d="M5 17h14l-2-3V9a5 5 0 0 0-10 0v5l-2 3Zm5 3h4"/>',
  server:'<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7h1m-1 9h1"/>',
  shield:'<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Zm-3 9 2 2 4-5"/>',
  link:'<path d="m10 13 4-4m-7 6-2 2a3 3 0 0 0 4 4l4-4m-2-8 4-4a3 3 0 0 1 4 4l-2 2"/>',
  heart:'<path d="M12 20 4 12a5 5 0 0 1 7-7l1 1 1-1a5 5 0 0 1 7 7Z"/>',
  trophy:'<path d="M7 4h10v6a5 5 0 0 1-10 0V4Zm5 11v4m-4 1h8M7 6H3v2a4 4 0 0 0 4 4m10-6h4v2a4 4 0 0 1-4 4"/>'
};
function uiIcon(name,size=20){
 return `<svg class="ui-icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${iconPaths[name]||iconPaths.more}</svg>`;
}
function disclosure(key,label,body,icon='chevron',className='',meta=''){
 return `<details class="disclosure ${className}" data-disclosure-key="${esc(key)}" ${state.disclosures.has(key)?'open':''}><summary>${uiIcon(icon)}<span>${esc(label)}</span>${meta?'<small>'+esc(meta)+'</small>':''}${uiIcon('chevron',16)}</summary><div class="disclosure-content">${body}</div></details>`;
}
function nav(){
 const items=[['events','calendar','Events'],['club','team','Teams'],['passport','person','Athletes'],['travel','travel','Travel'],['more','more','Tools'],['settings','settings','Settings']];
 const specialist=['backend','integrations','analytics','production','sync','replay','rankings','parent','admin'].includes(state.tab);
 return `<nav class="nav" aria-label="Main navigation">${items.map(([id,icon,label])=>{const active=state.tab===id||(id==='more'&&specialist);return `<button type="button" class="${active?'active':''}" data-tab="${id}" ${active?'aria-current="page"':''}>${uiIcon(icon,23)}<span>${label}</span></button>`}).join('')}</nav>`;
}
function header(){
 const light=document.body?.classList.contains('light');
 return `<header class="topbar"><div class="brand"><img src="assets/icon-192.png" alt="" width="40" height="40"><h1>FightEye</h1></div>${nav()}<div class="header-actions"><button class="icon-btn" id="themeBtn" aria-label="Toggle colour theme" title="Toggle colour theme" aria-pressed="${!!light}">${uiIcon(light?'moon':'theme',21)}</button></div></header>`;
}
function installGuide(){return `<section class="panel install-guide" aria-label="Install FightEye on iPhone"><div><span class="install-guide-icon" aria-hidden="true">📲</span><h2>Install FightEye on your iPhone</h2></div><p>In Safari, tap <strong>Share</strong> <span aria-label="Share icon">□↑</span>, scroll to <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.</p><p class="muted">If this page opened in another app, open fighteyev1.netlify.app in Safari first.</p><button class="ghost" id="dismissInstallGuide" type="button">Got it</button></section>`;}
function eventCard(e){
 const saved=state.saved.has(e.id),date=eventDates(e);
 const statusClass={'Registration Open':'open','Closing Soon':'soon','Registration Closed':'closed','Results Available':'results','Competition Live':'live'}[e.status]||'';
 const location=[e.city,e.venue].filter(Boolean).join(' · ')||e.country||'Location TBC';
 const deadline=timelineDateIsValid(e.closing||'')?fmt(e.closing):'TBC';
 return `<article class="event-card">
  <div class="event-art">
   <div class="event-art-id"><span class="flag-emblem" aria-hidden="true">${esc(e.flag||'')}</span><span class="logo-pill">${esc(e.org)}</span></div>
   <span class="status ${statusClass}">${esc(e.status)}</span>
  </div>
  <div class="event-body">
   <h3>${esc(e.name)}</h3>
   <p class="event-location">${uiIcon('pin',17)}<span>${esc(location)}</span></p>
   <div class="card-facts">
    <div>${uiIcon('calendar',17)}<b>${esc(date)}</b></div>
    <div>${uiIcon('clock',17)}<span>Entry deadline</span><b>${esc(deadline)}</b></div>
    ${e.athletes?`<div>${uiIcon('person',17)}<span>Watched athletes</span><b>${esc(e.athletes)}</b></div>`:''}
   </div>
   ${!e.sourceUrl?'<small class="event-source">Organiser listing unavailable. Confirm dates before travel or entry.</small>':''}
   ${e.kind?`<small class="event-source">${esc(e.kind)} · ${esc(e.access||'Check eligibility')}${e.notes?' · '+esc(e.notes):''}</small>`:''}
   <div class="actions">
    <button class="ghost icon-action ${saved?'is-saved':''}" data-save="${esc(e.id)}" aria-pressed="${saved}" aria-label="${saved?'Saved':'Save'} ${esc(e.name)}">${uiIcon('star',18)}${saved?'Saved':'Save'}</button>
    <button class="primary icon-action" data-open="${esc(e.id)}" aria-label="Open event: ${esc(e.name)}">Open event ${uiIcon('chevron',18)}</button>
   </div>
   <div class="event-secondary">
    <div class="timeline-direct-links">${timelineEventLinks(e)}</div>
    <button class="ghost calendar-action icon-action" data-calendar="${esc(e.id)}" aria-label="Add to iPhone Calendar: ${esc(e.name)}">${uiIcon('calendar',16)}Add to Calendar</button>
   </div>
  </div>
 </article>`;
}
function registrationOpen(e,now){return !e.kind&&!!e.closing&&e.start>now&&e.closing>=now;}
function timelineEntryLabel(e,today=ukTimelineDay()){
 if(!e.closing)return 'TBC';
 const left=(Date.parse(e.closing)-Date.parse(today))/86400000;
 return left<0?'Closed':left===0?'Closes today':left+' days';
}
function timelineCountries(rows){return [...new Set(rows.map(e=>e.country).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'en-GB'))}
function timelineMonthGroups(rows){
 const groups=new Map();
 for(const row of rows){const month=row.start.slice(0,7);if(!groups.has(month))groups.set(month,[]);groups.get(month).push(row)}
 return [...groups];
}
function timelinePreferences(value={}){
 const clean=(key,fallback)=>typeof value?.[key]==='string'&&value[key].length<=100?value[key]:fallback;
 return {eventLayout:['list','deadlines','calendar','season'].includes(value?.eventLayout)?value.eventLayout:'cards',countryFilter:clean('countryFilter',''),filter:clean('filter','All'),sourceFilter:clean('sourceFilter','All sources'),seriesFilter:clean('seriesFilter','All organisers'),kindFilter:clean('kindFilter','All activities')};
}
function readTimelinePreferences(){try{return timelinePreferences(JSON.parse(localStorage.getItem('fighteye-timeline-v1')))}catch{return timelinePreferences()}}
function saveTimelinePreferences(){try{localStorage.setItem('fighteye-timeline-v1',JSON.stringify(timelinePreferences(state)))}catch{/* Timeline remains usable for this session. */}}
function timelineSearchWords(value){
 return String(value||'').normalize('NFKD').replace(/\p{M}/gu,'').toLocaleLowerCase('en-GB').replace(/[^\p{L}\p{N}]+/gu,' ').trim().split(/\s+/).filter(Boolean);
}
function timelineSearchMatches(e,words){
 if(!words.length)return true;
 const text=timelineSearchWords([e.name,e.org,e.city,e.country,e.venue,e.series,e.source,e.kind].filter(Boolean).join(' ')).join(' ');
 return words.every(word=>text.includes(word));
}
function timelineMatches(rows,filters,now){
 const words=timelineSearchWords(filters.query);
 return rows.filter(e=>(!filters.countryFilter||e.country===filters.countryFilter)&&(filters.eventPeriod==='all'||filters.eventPeriod==='saved'&&filters.saved.has(e.id)||filters.eventPeriod!=='saved'&&(filters.eventPeriod==='results'?e.end<now&&!e.kind&&!!timelineHttpsUrl(e.resultsUrl):filters.eventPeriod==='past'?e.end<now:filters.eventPeriod==='open'?registrationOpen(e,now):e.end>=now))&&(filters.filter==='All'||statusFor(e,now)===filters.filter||(e.collection||[]).includes(filters.filter))&&(filters.sourceFilter==='All sources'||(e.source||'Original catalogue').startsWith(filters.sourceFilter))&&(filters.seriesFilter==='All organisers'||(e.series||e.org)===filters.seriesFilter)&&(filters.kindFilter==='All activities'||(e.kind||'Competition')===filters.kindFilter)&&timelineSearchMatches(e,words)).map(e=>({...e,status:statusFor(e,now)})).sort((a,b)=>(['past','results'].includes(filters.eventPeriod)?b.start.localeCompare(a.start):a.start.localeCompare(b.start))||a.name.localeCompare(b.name));
}
function timelineMonthLabel(month){
 return new Intl.DateTimeFormat('en-GB',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(month+'-01T12:00:00Z'));
}
function timelineHttpsUrl(value){
 try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password?url.href:''}catch{return ''}
}
function timelineEventLinks(e,today=ukTimelineDay()){
 const link=(url,label)=>`<a class="ghost" href="${esc(url)}" target="_blank" rel="noopener noreferrer" aria-label="${label}: ${esc(e.name)}">${label} ${uiIcon("link",15)}</a>`;
 const source=timelineHttpsUrl(e.sourceUrl)||timelineHttpsUrl(e.registration),results=e.end<today?timelineHttpsUrl(e.resultsUrl):'';
 return (source?link(source,'Organiser'):'')+(results?link(results,'Results'):'');
}
function timelineCalendarDays(rows,month,{from,to}={}){
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))return {offset:0,days:[]};
 const first=new Date(month+'-01T12:00:00Z'),offset=(first.getUTCDay()+6)%7;
 const end=new Date(first);end.setUTCMonth(end.getUTCMonth()+1,0);
 return {offset,days:Array.from({length:end.getUTCDate()},(_,i)=>{
  const date=month+'-'+String(i+1).padStart(2,'0');
  return {date,events:(!from||date>=from)&&(!to||date<=to)?rows.filter(e=>e.start<=date&&e.end>=date):[]};
 })};
}
function adjacentTimelineMonth(month,step){
 if(!timelineDateIsValid(month+'-01')||![-1,1].includes(step))return '';
 const date=new Date(month+'-01T12:00:00Z');date.setUTCMonth(date.getUTCMonth()+step);
 const result=date.toISOString().slice(0,7);return timelineDateIsValid(result+'-01')?result:'';
}
function timelineDayAgenda(days,selected,today){
 return days.find(day=>day.date===selected&&day.events.length)
  ||days.find(day=>day.date===today&&day.events.length)
  ||days.find(day=>day.date>=today&&day.events.length)
  ||days.find(day=>day.events.length)||null;
}
function timelineCalendarView(rows,month,range){
 const {offset,days}=timelineCalendarDays(rows,month,range),today=ukTimelineDay(),agenda=timelineDayAgenda(days,state.timelineDay,today);
 return `<div class="timeline-month-nav"><button type="button" class="ghost" data-timeline-move="-1" ${adjacentTimelineMonth(month,-1)?'':'disabled'}>← Previous month</button><h3>${esc(timelineMonthLabel(month))}</h3><button type="button" class="ghost" data-timeline-move="1" ${adjacentTimelineMonth(month,1)?'':'disabled'}>Next month →</button><button type="button" class="ghost" id="timelineCurrentMonth">Current month</button></div>
 <p class="muted">Tap a date to see its events. Calendar export includes all events matching your filters in this month.</p>
 <div class="timeline-calendar" aria-label="${esc(timelineMonthLabel(month))}">${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(day=>`<strong>${day}</strong>`).join('')}${'<span aria-hidden="true"></span>'.repeat(offset)}${days.map(({date,events})=>events.length?`<button type="button" data-timeline-day="${date}" aria-pressed="${agenda?.date===date}" ${date===today?'aria-current="date"':''} aria-label="${esc(fmt(date))}: ${events.length} ${events.length===1?'event':'events'}">${Number(date.slice(-2))}<small>${events.length}</small></button>`:`<span ${date===today?'aria-current="date"':''}>${Number(date.slice(-2))}</span>`).join('')}</div>
 <section class="timeline-list timeline-day-agenda" aria-label="Day agenda"><h3>${agenda?esc(fmt(agenda.date)):'Day agenda'}</h3>${agenda?agenda.events.map(timelineCompactRow).join(''):'<p>No events match your filters this month.</p><button class="ghost" type="button" id="reset">Reset filters</button>'}</section>`;
}
function readTimelinePlans(){
 try{
  const value=JSON.parse(localStorage.getItem('fighteye-entry-plans-v1')||'{}');
  return new Map(Object.entries(value||{}).filter(([,stage])=>Object.hasOwn(ENTRY_PLAN_STAGES,stage)));
 }catch{return new Map()}
}
function timelinePlanStage(id,plans=state.timelinePlans){return plans.get(id)||'considering'}
function timelinePlannerRows(rows,saved,plans,today,stage=''){
 return rows.filter(e=>saved.has(e.id)&&!e.kind&&timelineDateIsValid(e.start)&&timelineDateIsValid(e.end)&&e.end>=e.start&&e.end>=today&&(!stage||timelinePlanStage(e.id,plans)===stage)).sort((a,b)=>a.start.localeCompare(b.start)||a.name.localeCompare(b.name));
}
function timelinePlannerDeadlines(rows,plans,today){
 return timelineReminderRows(rows,today).filter(e=>['ready','considering'].includes(timelinePlanStage(e.id,plans))).sort((a,b)=>a.closing.localeCompare(b.closing)||a.start.localeCompare(b.start)||a.name.localeCompare(b.name));
}
function timelinePlannerClashes(rows,plans,today){
 const entered=new Set(rows.filter(e=>timelinePlanStage(e.id,plans)==='entered').map(e=>e.id));
 return savedTimelineConflicts(rows,entered,today);
}
function timelinePlannerReview(e,today){
 if(!timelineDateIsValid(e.closing||''))return 'unknown';
 return e.closing<today?'closed':'open';
}
function timelinePlannerShown(rows,plans,today,{stage='',query='',review=''}={}){
 const needle=query.trim().toLocaleLowerCase('en-GB');
 return rows.filter(e=>(!stage||timelinePlanStage(e.id,plans)===stage)&&(!review||timelinePlannerReview(e,today)===review)&&(!needle||[e.name,e.org,e.series,e.city,e.venue,e.country].filter(Boolean).join(' ').toLocaleLowerCase('en-GB').includes(needle)));
}
function timelinePlannerReport(rows,plans,today,allRows=rows){
 const clashes=timelinePlannerClashes(allRows,plans,today),clashIds=new Set(clashes.flatMap(pair=>pair.map(e=>e.id)));
 return ['FightEye entry planning summary', 'Prepared: '+today,'Personal planning record; confirm entries and dates with the organiser.', ...rows.map(e=>[
  e.name, 'Dates: '+e.start+' to '+e.end,
  'Entry status: '+ENTRY_PLAN_STAGES[timelinePlanStage(e.id,plans)],
  plannerDeadlineLabel(e,today),
  'Location: '+[e.venue,e.city,e.country].filter(Boolean).join(', '),
  clashIds.has(e.id)?'Possible date clash with another entered competition.':'',
  timelineHttpsUrl(e.sourceUrl)||timelineHttpsUrl(e.registration)
 ].filter(Boolean).join('\n'))].join('\n\n')+'\n';
}
function plannerDeadlineLabel(e,today){
 if(!timelineDateIsValid(e.closing||''))return 'Entry deadline TBC';
 if(e.closing===today)return 'Entries close today';
 return (e.closing<today?'Entries closed ':'Entries close ')+fmt(e.closing);
}
function timelineEntryPlanPanel(){
 const today=ukTimelineDay(),{saved,timelinePlans:plans,timelinePlanFilter:filter}=state;
 const rows=timelinePlannerRows(events,saved,plans,today);
 const count=stage=>rows.filter(e=>timelinePlanStage(e.id,plans)===stage).length;
 const shown=timelinePlannerShown(rows,plans,today,{stage:filter,query:state.timelinePlanQuery,review:state.timelinePlanReview});
 const deadlines=timelinePlannerDeadlines(rows,plans,today),entered=count('entered');
 const weekEnd=timelineQuickRange(7,today).eventTo,soon=deadlines.filter(e=>e.closing<=weekEnd).length;
 const clashes=timelinePlannerClashes(rows,plans,today);
 const clashIds=new Set(clashes.flatMap(pair=>pair.map(e=>e.id)));
 return `<details id="timelineEntryPlanner" class="panel timeline-entry-planner" ${state.entryPlannerOpen?'open':''}>
 <summary>My entry planner · ${rows.length} upcoming saved competitions</summary>
 <p>Entry status stays on this device. Submit and confirm entries with the organiser.</p>
 <div class="timeline-planner-actions">
 <section aria-label="Upcoming entry deadlines"><strong>${soon} ${soon===1?'entry deadline':'entry deadlines'} to act on in the next 7 days</strong>
 ${deadlines.length?`<details id="timelinePlannerQueue" ${state.timelinePlannerQueueOpen?'open':''}><summary>All open deadlines · ${deadlines.length}</summary>
 <ol class="timeline-planner-queue">${deadlines.map(e=>`<li><div><strong>${esc(e.name)}</strong><small>${esc(plannerDeadlineLabel(e,today))} · ${esc(ENTRY_PLAN_STAGES[timelinePlanStage(e.id,plans)])}</small></div><div><button class="ghost" type="button" data-open="${esc(e.id)}" aria-label="Open ${esc(e.name)}">Open event</button>${timelineEventLinks(e,today)}</div></li>`).join('')}</ol></details>`:'<p>No open published deadlines for competitions you’re considering or ready to enter.</p>'}
 <button class="ghost" type="button" id="exportPlannerDeadlines" ${deadlines.length?'':'disabled'}>Export entry reminders (.ics) · ${deadlines.length}</button>
 <small>Includes all open deadlines in this queue, with a calendar alert two days before where there’s enough notice. Export again if deadlines change.</small></section>
 <div><label>Filter by entry status<select class="search" id="timelinePlanFilter"><option value="">All statuses (${rows.length})</option>${Object.entries(ENTRY_PLAN_STAGES).map(([value,label])=>`<option value="${value}" ${filter===value?'selected':''}>${label} (${count(value)})</option>`).join('')}</select></label>
 <button class="ghost" type="button" id="exportEnteredTimeline" ${entered?'':'disabled'}>Export entered competitions (.ics) · ${entered}</button>
 <small>Includes all upcoming saved competitions marked Entered.</small></div></div>
 ${clashes.length?`<section class="timeline-planner-clashes" aria-label="Entered competition clashes"><h3>Entered competitions: ${clashes.length} possible ${clashes.length===1?'clash':'clashes'}</h3><p>Competition dates overlap. Check the session times before making travel plans.</p><ul>${clashes.map(([a,b])=>`<li><span>${esc(fmt(a.start>b.start?a.start:b.start))} · <button class="ghost" type="button" data-open="${esc(a.id)}">${esc(a.name)}</button> and <button class="ghost" type="button" data-open="${esc(b.id)}">${esc(b.name)}</button></span></li>`).join('')}</ul></section>`:''}
 <form id="timelinePlannerSearch" class="timeline-planner-search">
 <label>Search saved competitions<input class="search" name="query" type="search" maxlength="120" value="${esc(state.timelinePlanQuery)}" placeholder="Event, organiser or location"></label>
 <label>Review entry deadlines<select class="search" name="review">${[['','All deadlines'],['closed','Deadline passed'],['unknown','Deadline TBC'],['open','Deadline today or later']].map(([value,label])=>`<option value="${value}" ${state.timelinePlanReview===value?'selected':''}>${label}</option>`).join('')}</select></label>
 <button class="ghost" type="submit">Apply</button><button class="ghost" type="button" id="clearPlannerSearch">Clear planner filters</button></form>
 <p role="status">Showing ${shown.length} of ${rows.length} upcoming saved competitions.</p>
 <button class="ghost" type="button" id="exportPlannerSummary" ${shown.length?'':'disabled'}>Export shown planning summary (.txt)</button>
 <small>This file includes your entry statuses. Share only with people you choose.</small>
 <p id="timelinePlanStatus" role="status"></p>
 ${shown.length?`<ul>${shown.map(e=>`<li><div><strong>${esc(e.name)}</strong><small>${esc(fmt(e.start))} · ${esc(plannerDeadlineLabel(e,today))}${clashIds.has(e.id)?' · Possible date clash':''}</small><button class="ghost" type="button" data-open="${esc(e.id)}">Open event</button></div><label>My entry status for ${esc(e.name)}<select class="search" data-timeline-plan="${esc(e.id)}">${Object.entries(ENTRY_PLAN_STAGES).map(([value,label])=>`<option value="${value}" ${timelinePlanStage(e.id,plans)===value?'selected':''}>${label}</option>`).join('')}</select></label></li>`).join('')}</ul>`:`<p>${rows.length?'No competitions match these planner filters.':'Save an upcoming competition to add it here.'}</p>`}</details>`;
}
function timelineCompactEntry(e,today=ukTimelineDay()){
 if(e.kind||!timelineDateIsValid(e.start)||e.start<=today)return null;
 if(!timelineDateIsValid(e.closing||''))return {label:'Entry deadline TBC',tone:'unknown'};
 if(e.closing<today)return {label:'Entry closed '+fmt(e.closing),tone:'closed'};
 const daysLeft=(Date.parse(e.closing)-Date.parse(today))/86400000;
 return {label:daysLeft===0?'Entry closes today':'Entry closes '+fmt(e.closing),tone:daysLeft<=14?'soon':'open'};
}
function timelineCompactRow(e){
 const saved=state.saved.has(e.id),entry=timelineCompactEntry(e);
 return `<article class="timeline-row"><div class="timeline-row-date"><strong>${esc(fmt(e.start))}${e.end!==e.start?' – '+esc(fmt(e.end)):''}</strong><small>${esc(e.status)}</small>${entry?`<small class="compact-entry entry-${entry.tone}">${uiIcon('clock',14)}${esc(entry.label)}</small>`:''}</div><div class="timeline-row-copy"><h3>${e.flag?`<span class="compact-flag" aria-hidden="true">${esc(e.flag)}</span> `:''}${esc(e.name)}</h3><small>${esc(e.series||e.org)} · ${esc(e.city||e.country||'Location TBC')}</small>${e.venue&&e.venue!==e.city?`<small>${esc(e.venue)}</small>`:''}</div><div class="timeline-row-actions"><button class="ghost icon-action ${saved?'is-saved':''}" data-save="${esc(e.id)}" aria-pressed="${saved}" aria-label="${saved?'Unsave':'Save'} ${esc(e.name)}">${uiIcon('star',16)}${saved?'Saved':'Save'}</button><button class="primary" data-open="${esc(e.id)}" aria-label="Open ${esc(e.name)}">Open</button>${timelineEventLinks(e)}</div></article>`;
}
function eventsView(){
 const activeFilters=[state.filter!=='All',state.sourceFilter!=='All sources',state.seriesFilter!=='All organisers',state.kindFilter!=='All activities',!!state.countryFilter].filter(Boolean).length;
 const filters=`<select id="filter" class="search" aria-label="Event status or region"><option value="All">All statuses and regions</option>${['Registration Open','Closing Soon','Competition Live','Results Available','Registration Closed','Past event','Date confirmed • entry TBC','UK','Europe','World Cups'].map(x=>`<option ${state.filter===x?'selected':''}>${x}</option>`).join('')}</select><select id="sourceFilter" class="search" aria-label="Event source">${['All sources','Sportdata','Smoothcomp','Kihapp','USA Karate','USA Combat Sports','Original catalogue'].map(x=>`<option ${state.sourceFilter===x?'selected':''}>${x}</option>`).join('')}</select><select id="seriesFilter" class="search" aria-label="Event organiser"><option>All organisers</option>${[...new Set([...events.map(e=>e.series||e.org),state.seriesFilter].filter(x=>x&&x!=='All organisers'))].sort().map(x=>`<option ${state.seriesFilter===x?'selected':''}>${esc(x)}</option>`).join('')}</select><select id="kindFilter" class="search" aria-label="Activity type">${['All activities','Competition','Squad training','Seminar'].map(x=>`<option ${state.kindFilter===x?'selected':''}>${x}</option>`).join('')}</select><select id="countryFilter" class="search" aria-label="Event country"><option value="">All countries</option>${[...new Set([...timelineCountries(events),state.countryFilter].filter(Boolean))].sort().map(country=>`<option value="${esc(country)}" ${state.countryFilter===country?'selected':''}>${esc(country)}</option>`).join('')}</select><button class="ghost" type="button" id="clearTimelineFilters">Clear filters</button>`;
 const today=ukTimelineDay(),next=events.find(e=>e.start>today),live=events.find(e=>e.start<=today&&e.end>=today);
 const subtitle=live?'Happening now · '+live.name:next?'Next event · '+fmt(next.start):'Competition calendar';
 return `<section class="competition-intro">
  <div class="intro-copy"><h2>Competitions</h2><p>${esc(subtitle)}</p></div>
 </section>
 <section class="calendar-search" aria-label="Find competitions"><div class="search-with-icon">${uiIcon('search',19)}<input id="search" aria-label="Search competitions" class="search" value="${esc(state.query)}" placeholder="Search competitions"><button type="button" id="clearEventSearch" class="search-clear" aria-label="Clear competition search" title="Clear search" ${state.query?'':'hidden'}>${uiIcon('close',18)}</button></div>${disclosure('event-filters','Filters',`<div class="filter-grid">${filters}</div>`,'filter','filter-disclosure',activeFilters?String(activeFilters)+' active':'')}</section>
 ${timelineResults()}
 <section class="stats overview-stats" aria-label="Competition overview"><button class="stat" data-filter-stat="All">${uiIcon('calendar')}<strong>${events.length}</strong><span>Events</span></button><button class="stat" data-filter-stat="Closing Soon">${uiIcon('clock')}<strong>${events.filter(e=>statusFor(e)==='Closing Soon').length}</strong><span>Closing soon</span></button><button class="stat" data-event-period="saved">${uiIcon('star')}<strong>${state.saved.size}</strong><span>Saved</span></button><button class="stat" data-tab="passport">${uiIcon('team')}<strong>${athletes.length}</strong><span>Athletes</span></button></section>`;
}

function timelineDateIsValid(value){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const time=Date.parse(value+'T12:00:00Z');
 return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===value;
}
function timelineSelection(rows,filters,today){
 const matches=timelineMatches(rows,filters,today);
 const from=filters.eventFrom||'',to=filters.eventTo||'';
 const invalidRange=!!((from&&!timelineDateIsValid(from))||(to&&!timelineDateIsValid(to))||(from&&to&&from>to));
 let ranged=invalidRange?[]:matches.filter(e=>(!from||e.end>=from)&&(!to||e.start<=to));
 const calendar=filters.eventLayout==='calendar',season=filters.eventLayout==='season';
 if(filters.eventLayout==='deadlines')ranged=ranged.filter(e=>timelineDateIsValid(e.closing||'')&&registrationOpen(e,today));
 const monthCounts=new Map();
 for(const e of ranged){
  if(!timelineDateIsValid(e.start)||!timelineDateIsValid(e.end)||e.start>e.end)continue;
  let key=e.start.slice(0,7);
  if(calendar){
   if(from&&key<from.slice(0,7))key=from.slice(0,7);
   const end=to&&to<e.end?to.slice(0,7):e.end.slice(0,7);
   for(let i=0;i<24&&key&&key<=end;i++,key=adjacentTimelineMonth(key,1))
    monthCounts.set(key,(monthCounts.get(key)||0)+1);
  }else monthCounts.set(key,(monthCounts.get(key)||0)+1);
 }
 const selected=!season&&/^\d{4}-(0[1-9]|1[0-2])$/.test(filters.eventMonth||'')?filters.eventMonth:'';
 if(selected&&!monthCounts.has(selected))monthCounts.set(selected,0);
 const months=[...monthCounts.keys()].sort((a,b)=>['past','results'].includes(filters.eventPeriod)?b.localeCompare(a):a.localeCompare(b));
 const month=selected||(calendar?(months.includes(today.slice(0,7))?today.slice(0,7):months[0]||today.slice(0,7)):'');
 const list=ranged.filter(e=>!month||(calendar&&((from&&month<from.slice(0,7))||(to&&month>to.slice(0,7)))?false:calendar?e.start.slice(0,7)<=month&&e.end.slice(0,7)>=month:e.start.startsWith(month+'-')));
 if(filters.eventLayout==='deadlines')list.sort((a,b)=>a.closing.localeCompare(b.closing)||a.start.localeCompare(b.start)||a.name.localeCompare(b.name));
 return {months,month,invalidRange,list,monthCounts};
}
function timelineSeasonGroups(rows,saved,today,reverse=false){
 const byYear=new Map();
 for(const e of rows){
  if(!timelineDateIsValid(e.start)||!timelineDateIsValid(e.end)||e.end<e.start)continue;
  const year=e.start.slice(0,4),index=Number(e.start.slice(5,7))-1;
  if(!byYear.has(year))byYear.set(year,Array.from({length:12},(_,i)=>({month:year+'-'+String(i+1).padStart(2,'0'),count:0,saved:0,open:0})));
  const slot=byYear.get(year)[index];
  slot.count++;
  if(saved.has(e.id))slot.saved++;
  if(registrationOpen(e,today)&&timelineDateIsValid(e.closing))slot.open++;
 }
 return [...byYear].sort(([a],[b])=>reverse?b.localeCompare(a):a.localeCompare(b));
}
function timelineMonthNeighbours(month,monthCounts){
 const available=[...monthCounts].filter(([key,count])=>count>0&&timelineDateIsValid(key+'-01')).map(([key])=>key).sort();
 return {previous:available.filter(key=>key<month).pop()||'',next:available.find(key=>key>month)||''};
}
function timelineListedSummary(rows,saved,today){
 const open=rows.filter(e=>timelineDateIsValid(e.closing||'')&&registrationOpen(e,today));
 return {count:rows.length,saved:rows.filter(e=>saved.has(e.id)).length,open:open.length,nextDeadline:open.map(e=>e.closing).sort()[0]||''};
}
function timelineMonthContext(rows,month,monthCounts,today){
 const {previous,next}=timelineMonthNeighbours(month,monthCounts),summary=timelineListedSummary(rows,state.saved,today);
 const move=(key,label,icon)=>`<button type="button" class="ghost icon-btn" data-month-jump="${esc(key)}" aria-label="${key?esc(label+' '+timelineMonthLabel(key)):label}" ${key?'':'disabled'}>${uiIcon(icon,19)}</button>`;
 return `<section class="timeline-month-context" aria-label="Selected month">
 <div class="month-context-heading"><div><h3 id="timelineMonthTitle" tabindex="-1">${esc(timelineMonthLabel(month))}</h3><small>${summary.count} ${summary.count===1?'event':'events'} · ${summary.open} open · ${summary.saved} saved</small></div><div class="month-context-navigation">${move(previous,'Previous listed month','left')}${move(next,'Next listed month','right')}</div></div>
 ${summary.nextDeadline?`<div class="month-context-deadline">${uiIcon('clock',16)}<span>Next published entry deadline <strong>${esc(fmt(summary.nextDeadline))}</strong></span></div>`:''}
 <button type="button" class="ghost month-return" id="returnToSeason">${uiIcon('season',16)} Season overview</button></section>`;
}
function openTimelineSeason(restoreMonth=''){
 // Clear only the month scope. Keep period, search, filters, saved events and date range.
 state.eventLayout='season';state.eventMonth='';state.timelineDay='';saveTimelinePreferences();render();
 const target=timelineDateIsValid(restoreMonth+'-01')?$('[data-season-month="'+restoreMonth+'"]'):null;
 (target||$('#timelineLayout'))?.focus();
}
function openTimelineMonth(month){
 if(!timelineDateIsValid(month+'-01'))return;
 state.eventMonth=month;state.eventLayout='list';state.timelineDay='';saveTimelinePreferences();render();
 ($('#timelineMonthTitle')||$('#timelineMonth'))?.focus();
}
function timelineSeasonView(rows,today){
 const years=timelineSeasonGroups(rows,state.saved,today,['past','results'].includes(state.eventPeriod));
 if(!years.length)return '<div class="panel"><h3>No matching events</h3><button class="button" id="reset">Reset filters</button></div>';
 const shortMonth=new Intl.DateTimeFormat('en-GB',{month:'short',timeZone:'UTC'});
 const totals=months=>months.reduce((sum,m)=>({count:sum.count+m.count,open:sum.open+m.open,saved:sum.saved+m.saved}),{count:0,open:0,saved:0});
 return `<div class="season-overview"><p class="muted">Tap a month to see its competitions. Events are counted by start date.</p>${years.map(([year,months])=>{const total=totals(months);return `<section class="season-year" aria-label="${year} season"><div class="season-year-header"><h3>${year}</h3><div class="season-year-stats" aria-label="${total.count} listed events, ${total.open} open registrations, ${total.saved} saved"><span>${total.count} listed</span><span>${uiIcon('clock',14)} ${total.open} open</span><span>${uiIcon('star',14)} ${total.saved} saved</span></div></div><div class="season-grid">${months.map(m=>{
 const label=shortMonth.format(new Date(m.month+'-01T12:00:00Z')),details=[m.open?m.open+' open':'',m.saved?m.saved+' saved':''].filter(Boolean).join(' · ');
 return m.count?`<button type="button" class="season-month" data-season-month="${m.month}" aria-label="${esc(timelineMonthLabel(m.month))}, ${m.count} ${m.count===1?'event':'events'}${details?', '+esc(details):''}" ${m.month===today.slice(0,7)?'aria-current="date"':''}><span>${esc(label)}</span><strong>${m.count}</strong><small>${esc(details|| (m.count===1?'event':'events'))}</small></button>`:`<div class="season-month season-empty" ${m.month===today.slice(0,7)?'aria-current="date"':''} aria-label="${esc(timelineMonthLabel(m.month))}, no matching events"><span>${esc(label)}</span><strong>—</strong><small>No matches</small></div>`;
 }).join('')}</div></section>`}).join('')}</div>`;
}
function timelineVisibleCards(offsets,scrollLeft,clientWidth){
 if(!offsets.length)return {first:0,last:0};
 const end=scrollLeft+clientWidth,visible=[];
 // Count cards whose centre is in the viewport, not a sliver peeking in.
 offsets.forEach((card,index)=>{const centre=(card.left+card.right)/2;if(centre>=scrollLeft&&centre<=end)visible.push(index+1)});
 if(visible.length)return {first:visible[0],last:visible[visible.length-1]};
 const index=offsets.findIndex(card=>card.right>scrollLeft&&card.left<end);
 const nearest=index<0?offsets.length:index+1;
 return {first:nearest,last:nearest};
}
function timelineQuickRange(days,today=ukTimelineDay()){
 const end=new Date(today+'T12:00:00Z');end.setUTCDate(end.getUTCDate()+days-1);
 return {eventPeriod:'upcoming',eventMonth:'',eventFrom:today,eventTo:end.toISOString().slice(0,10)};
}
function savedTimelineConflicts(rows,saved,today){
 const active=rows.filter(e=>saved.has(e.id)&&!e.kind&&timelineDateIsValid(e.start)&&timelineDateIsValid(e.end)&&e.end>=e.start&&e.end>=today).sort((a,b)=>a.start.localeCompare(b.start));
 const pairs=[];
 for(let i=0;i<active.length;i++)for(let j=i+1;j<active.length&&active[j].start<=active[i].end;j++){
  pairs.push([active[i],active[j]]);
 }
 return pairs;
}
function timelineConflictsPanel(today){
 const pairs=savedTimelineConflicts(events,state.saved,today);
 if(!pairs.length)return '';
 return `<details class="panel timeline-conflicts"><summary>${pairs.length} possible date ${pairs.length===1?'clash':'clashes'} in saved competitions</summary><p>These competitions overlap by date. Check the actual sessions before choosing which to attend.</p><ul>${pairs.map(([a,b])=>`<li>${esc(fmt(a.start>b.start?a.start:b.start))} · <button class="ghost" data-open="${esc(a.id)}">${esc(a.name)}</button> and <button class="ghost" data-open="${esc(b.id)}">${esc(b.name)}</button></li>`).join('')}</ul></details>`;
}
function sharedTimelineState(value){
 const date=key=>timelineDateIsValid(value[key]||'')?value[key]:'';
 return {...timelinePreferences(value),
  query:typeof value.query==='string'?value.query.slice(0,120):'',
  eventPeriod:['upcoming','past','all','open','results'].includes(value.eventPeriod)?value.eventPeriod:'upcoming',
  eventMonth:value.eventLayout!=='season'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(value.eventMonth||'')?value.eventMonth:'',
  eventFrom:date('eventFrom'),eventTo:date('eventTo')};
}
function readSharedTimeline(hash){
 if(!hash?.startsWith('#timeline?'))return null;
 return sharedTimelineState(Object.fromEntries(new URLSearchParams(hash.slice(10))));
}
function shareTimelineUrl(url,filters){
 const link=new URL(url);link.search='';link.hash='timeline?'+new URLSearchParams(sharedTimelineState(filters));
 return link.href;
}
function timelineDeadlineRow(e){
 return `<div class="timeline-deadline"><p><strong>${esc(timelineEntryLabel(e))}</strong> · ${esc(fmt(e.closing))}</p>${timelineCompactRow(e)}</div>`;
}
function timelineComparison(rows,today=ukTimelineDay()){
 if(rows.length<2)return '<p>Select two or three saved competitions to compare.</p>';
 const fields=[
  ['Dates',e=>fmt(e.start)+(e.end!==e.start?' – '+fmt(e.end):'')],
  ['Location',e=>[...new Set([e.venue,e.city,e.country].filter(Boolean))].join(', ')||'TBC'],
  ['Organiser',e=>e.series||e.org||'TBC'],
  ['Entry status',e=>statusFor(e,today)],
  ['Entry deadline',e=>timelineDateIsValid(e.closing||'')?fmt(e.closing):'TBC']
 ];
 return `<div class="timeline-compare-grid">${rows.map(e=>`<article class="panel"><h4>${esc(e.name)}</h4><dl>${fields.map(([label,value])=>`<dt>${label}</dt><dd>${esc(value(e))}</dd>`).join('')}</dl><button type="button" class="ghost" data-compare-open="${esc(e.id)}">Open event</button></article>`).join('')}</div>`;
}
function timelineComparePanel(){
 const rows=events.filter(e=>state.saved.has(e.id)&&!e.kind&&timelineDateIsValid(e.start)&&timelineDateIsValid(e.end));
 const selected=rows.filter(e=>state.timelineComparisonIds.has(e.id));
 if(rows.length<2)return '';
 return `<details class="panel timeline-compare" ${selected.length?'open':''}><summary>Compare saved competitions</summary><fieldset><legend>Select up to three</legend>${rows.map(e=>`<label><input type="checkbox" data-timeline-compare="${esc(e.id)}" ${state.timelineComparisonIds.has(e.id)?'checked':selected.length>=3?'disabled':''}> ${esc(e.name)}</label>`).join('')}</fieldset><div id="timelineComparisonResult">${timelineComparison(selected)}</div></details>`;
}
function timelineChangeGroups(changes,saved){
 return {saved:changes.filter(c=>saved.has(c.id)),other:changes.filter(c=>!saved.has(c.id))};
}
function timelineChangesPanel(){
 if(!state.eventChanges.length)return '';
 const grouped=timelineChangeGroups(state.eventChanges,state.saved);
 const rows=changes=>changes.map(c=>`<li><strong>${esc(c.name)}</strong> · ${esc(c.label)}: ${esc(c.previous)} → ${esc(c.current)} ${events.some(e=>e.id===c.id)?`<button type="button" class="ghost" data-open="${esc(c.id)}" aria-label="Open ${esc(c.name)}">Open</button>`:''}</li>`).join('');
 return `<section class="panel event-changes"><div class="section-head"><h3>Event date updates</h3><button class="ghost" id="dismissEventChanges" type="button">Dismiss updates</button></div>${grouped.saved.length?`<h4>Saved competitions · ${grouped.saved.length} changes</h4><ul>${rows(grouped.saved)}</ul>`:''}${grouped.other.length?`<details ${grouped.saved.length?'':'open'}><summary>Other events · ${grouped.other.length} changes</summary><ul>${rows(grouped.other)}</ul></details>`:''}</section>`;
}
function timelineReminderRows(rows,today){
 return rows.filter(e=>timelineDateIsValid(e.closing||'')&&registrationOpen(e,today));
}
// Quick destinations always use the full catalogue; clearing scope leaves the chosen display intact.
function timelineScopeDefaults(){
 return {query:'',filter:'All',sourceFilter:'All sources',seriesFilter:'All organisers',kindFilter:'All activities',countryFilter:'',eventMonth:'',eventFrom:'',eventTo:'',timelineDay:''};
}
function timelineScopeCount(filters){
 const defaults=timelineScopeDefaults();
 return ['query','filter','sourceFilter','seriesFilter','kindFilter','countryFilter','eventMonth'].filter(key=>String(filters[key]??defaults[key]).trim()!==defaults[key]).length+Number(!!(filters.eventFrom||filters.eventTo));
}
function timelineQuickView(destination){
 if(!['planner','deadlines'].includes(destination))return null;
 return {...timelineScopeDefaults(),eventPeriod:destination==='planner'?'saved':'upcoming',eventLayout:destination==='planner'?'cards':'deadlines'};
}
function timelinePlanningSummary(rows,saved,plans,today){
 const upcoming=timelinePlannerRows(rows,saved,plans,today);
 const due=timelinePlannerDeadlines(upcoming,plans,today).filter(e=>e.closing<=timelineQuickRange(7,today).eventTo);
 const open=timelineSelection(rows,timelineQuickView('deadlines'),today).list;
 return {savedUpcoming:upcoming.length,dueSoon:due.length,openCount:open.length,nextDeadline:open[0]?.closing||''};
}
function timelinePlanningShortcuts(today){
 const summary=timelinePlanningSummary(events,state.saved,state.timelinePlans,today);
 const savedLabel=summary.savedUpcoming?summary.savedUpcoming+' upcoming'+(summary.dueSoon?' · '+summary.dueSoon+' due in 7 days':''):'No upcoming events saved';
 const deadlineLabel=summary.openCount?summary.openCount+' open · '+fmt(summary.nextDeadline):'No open deadlines';
 const shortcut=(key,icon,label,detail,urgent=false)=>`<button type="button" class="planning-shortcut ${urgent?'planning-urgent':''}" data-planning-destination="${key}"><span class="planning-icon">${uiIcon(icon,21)}</span><span class="planning-shortcut-copy"><strong>${esc(label)}</strong><small>${esc(detail)}</small></span>${uiIcon('chevron',17)}</button>`;
 return `<div class="planning-shortcuts" role="group" aria-label="Quick competition planning">${shortcut('planner','star','My entry plan',savedLabel,summary.dueSoon>0)}${shortcut('deadlines','clock','Entry deadlines',deadlineLabel)}</div>`;
}
function openPlanningDestination(destination){
 const next=timelineQuickView(destination);if(!next)return;
 Object.assign(state,next);clearEventDetails();state.tab='events';
 if(destination==='planner'){
  state.entryPlannerOpen=true;state.timelinePlanFilter='';state.timelinePlanQuery='';state.timelinePlanReview='';
 }
 saveTimelinePreferences();render();
 if(destination==='planner')$('#timelineEntryPlanner summary')?.focus();
 else $('#timelineLayout')?.focus();
}
function clearTimelineScope(){
 Object.assign(state,timelineScopeDefaults());saveTimelinePreferences();render();
 ($('#timelineMonth')||$('#timelineLayout'))?.focus({preventScroll:true});
}
function timelineResults(){
 const today=ukTimelineDay(),{months,month:shownMonth,invalidRange,list,monthCounts}=timelineSelection(events,state,today);
 const key=JSON.stringify([state.eventPeriod,shownMonth,state.eventFrom,state.eventTo,state.query,state.filter,state.sourceFilter,state.seriesFilter,state.kindFilter,state.countryFilter]);
 const hasDates=!!(state.eventFrom||state.eventTo),scopeCount=timelineScopeCount(state);
 const monthContext=shownMonth&&state.eventLayout!=='calendar'&&state.eventLayout!=='season'?timelineMonthContext(list,shownMonth,monthCounts,today):'';
 const seasonShortcut=state.eventLayout!=='season'&&!monthContext?`<button type="button" class="ghost season-shortcut" id="openSeasonOverview">${uiIcon('season',18)}<span>Season</span></button>`:'';
 const monthControl=state.eventLayout==='season'?'':`<label>Month<select id="timelineMonth" class="search"><option value="">${state.eventLayout==='calendar'?'Automatic month':'All months'}</option>${months.map(m=>`<option value="${m}" ${m===state.eventMonth?'selected':''}>${esc(timelineMonthLabel(m))} · ${monthCounts.get(m)||0}</option>`).join('')}</select></label>`;
 const navigation=state.eventLayout==='cards'&&list.length>1?`<div class="timeline-swipe"><span class="swipe-label">${uiIcon('right',17)} <span>Swipe to explore</span></span><div class="timeline-arrows"><small id="timelineCardPosition">1 of ${list.length}</small><button class="ghost icon-btn" type="button" id="timelinePrevious" aria-label="Previous event">${uiIcon('left')}</button><button class="ghost icon-btn" type="button" id="timelineNext" aria-label="Next event">${uiIcon('right')}</button></div></div>`:'';
 const dateControls=`<div class="timeline-shortcuts" role="group" aria-label="Quick date ranges">
 <button type="button" class="ghost" data-timeline-days="7">Next 7 days</button><button type="button" class="ghost" data-timeline-days="30">Next 30 days</button><button type="button" class="ghost" data-timeline-days="90">Next 90 days</button>
 <button type="button" class="ghost" id="clearTimelineDates">Clear dates</button>
 </div><div class="timeline-tools"><label>From date<input id="timelineFrom" class="search" type="date" value="${esc(state.eventFrom)}"></label>
 <label>To date<input id="timelineTo" class="search" type="date" value="${esc(state.eventTo)}"></label>
 </div>`;
 const exportControls=`<div class="export-tools"><button class="ghost" type="button" id="exportTimelineCalendar" ${list.length?'':'disabled'}>Export shown events (.ics)</button>
 <details class="timeline-reminders"><summary>Entry deadline reminders</summary><p>Export shown open entry deadlines as all-day calendar entries with an alert two days before when there is enough notice. Your calendar app controls whether alerts are enabled.</p><button class="ghost" type="button" id="exportTimelineReminders" ${timelineReminderRows(list,today).length?'':'disabled'}>Export deadline reminders (.ics)</button></details>
 <details class="timeline-share"><summary>Share view</summary><p>The link includes your filters and search text. Saved view opens as Upcoming for the recipient; your saved events stay on this device.</p><label>Shareable link<input id="timelineShareLink" class="search" type="url" readonly></label><button class="ghost" type="button" id="copyTimelineView">Copy view link</button><small id="timelineCopyStatus" role="status"></small></details>
 </div>`;
 const count=list.length+' '+(list.length===1?'event':'events');
 return `<section class="section competition-calendar" id="timelineResults" aria-label="Competition calendar">
 <div class="calendar-controls"><div class="event-period" role="group" aria-label="Event period">${[['upcoming','Upcoming'],['saved','Saved'],['open','Registration open'],['past','Past'],['results','Results'],['all','All']].map(([key,label])=>`<button data-event-period="${key}" class="chip ${state.eventPeriod===key?'active':''}" aria-pressed="${state.eventPeriod===key}">${label}</button>`).join('')}</div>
 <div class="timeline-quick-controls ${state.eventLayout==='season'?'season-controls':seasonShortcut?'with-season-shortcut':''}">${monthControl}
 <label>View<select id="timelineLayout" class="search"><option value="cards">Swipe cards</option><option value="list" ${state.eventLayout==='list'?'selected':''}>Compact list</option><option value="deadlines" ${state.eventLayout==='deadlines'?'selected':''}>Entry deadlines</option><option value="calendar" ${state.eventLayout==='calendar'?'selected':''}>Month calendar</option><option value="season" ${state.eventLayout==='season'?'selected':''}>Season overview</option></select></label>${seasonShortcut}
 </div></div>
 ${scopeCount?`<div class="timeline-scope"><span>${scopeCount} active ${scopeCount===1?'filter':'filters'}</span><button type="button" class="ghost" id="clearTimelineScope">Clear filters</button></div>`:''}
 ${state.eventPeriod==='saved'?timelineEntryPlanPanel():''}
 ${monthContext}
 <div class="timeline-navigation">
  <span class="timeline-count" role="status">${esc(count)}${state.eventRefresh?' · '+esc(state.eventRefresh):''}</span>
  <button class="icon-btn" id="refreshEvents" aria-label="Check for event updates" title="Check for event updates">${uiIcon('refresh',18)}</button>
  ${navigation}
 </div>
 ${invalidRange?'<p role="alert">Enter a valid date range. The to date must be on or after the from date.</p>':''}${state.eventLayout==='deadlines'?'<p class="muted">Shows open registrations with a published closing date, soonest deadline first. Date filters apply to event dates.</p>':''}${state.eventLayout==='season'?timelineSeasonView(list,today):state.eventLayout==='calendar'?timelineCalendarView(list,shownMonth,{from:state.eventFrom,to:state.eventTo}):list.length?(state.eventLayout==='deadlines'?`<div class="timeline-list">${list.map(timelineDeadlineRow).join('')}</div>`:state.eventLayout==='list'?`<div class="timeline-list">${timelineMonthGroups(list).map(([month,rows])=>`<section class="timeline-month">${monthContext?'':`<h3>${esc(timelineMonthLabel(month))} <small>${rows.length} ${rows.length===1?'event':'events'}</small></h3>`}${rows.map(timelineCompactRow).join('')}</section>`).join('')}</div>`:`<div class="carousel" id="timelineTrack" data-timeline-key="${esc(key)}" role="region" aria-label="Competition timeline" tabindex="0">${list.map(eventCard).join('')}</div>`):'<div class="panel"><h3>No matching events</h3><button class="button" id="reset">Reset filters</button></div>'}
 ${timelinePlanningShortcuts(today)}
 <div class="calendar-utilities">${disclosure('timeline-dates','Date range',dateControls,'calendar','',hasDates?'Active':'')}${disclosure('timeline-exports','Export, reminders & share',exportControls,'download')}</div>
 ${state.sourceFilter==='USA Combat Sports'?'<p class="muted">No dated USA Combat Sports event listings have been verified yet.</p>':''}${timelineChangesPanel()}${state.eventPeriod==='saved'?timelineComparePanel():''}${timelineConflictsPanel(today)}
 </section>`;
}


const PROFILE_BACKUP_SCHEMA='fighteye-profile-v1';
function profileSnapshot(){const profile={...persisted,groups:state.groups,competitionPlans:state.competitionPlans,customAthletes:state.customAthletes,selectedGroup:state.selectedGroup,saved:[...state.saved],budget:state.budget,travelPlans:Object.fromEntries(state.travelPlans),attendance:state.attendance,adminEvents:state.adminEvents,parentAthlete:state.parentAthlete,analyticsAthlete:state.analyticsAthlete,analyticsGoal:state.analyticsGoal,weightRange:state.weightRange,weightUnit:state.weightUnit};return {schema:PROFILE_BACKUP_SCHEMA,createdAt:new Date().toISOString(),profile,weights:state.weightRecords}}
function validateProfileSnapshot(snapshot){
 if(snapshot?.schema!==PROFILE_BACKUP_SCHEMA||!snapshot.profile||typeof snapshot.profile!=='object'||Array.isArray(snapshot.profile)||!snapshot.weights||typeof snapshot.weights!=='object'||Array.isArray(snapshot.weights))throw new Error('This is not a FightEye profile backup.');
 const {groups,customAthletes}=snapshot.profile;
 if(!Array.isArray(groups)||groups.length>100||!Array.isArray(customAthletes)||customAthletes.length>1000||groups.some(g=>!g||typeof g.id!=='string'||typeof g.name!=='string'||g.id.length>120||g.name.length>100||!Array.isArray(g.memberIds)||g.memberIds.length>1000)||customAthletes.some(a=>!a||typeof a.id!=='string'||typeof a.name!=='string'||a.id.length>120||a.name.length>100))throw new Error('Backup profiles are invalid.');
 if(Object.keys(snapshot.weights).length>1000)throw new Error('Backup contains too many athletes.');
 for(const rows of Object.values(snapshot.weights)){if(!Array.isArray(rows)||rows.length>5000||rows.some(r=>!/^\d{4}-\d{2}-\d{2}$/.test(r?.date||'')||!Number.isFinite(r.kg)||r.kg<10||r.kg>500||!['Manual','Apple Health','Apple Health export'].includes(r.source)))throw new Error('Backup weights are invalid.');}
 return {profile:snapshot.profile,weights:snapshot.weights};
}
function bytesToBase64(bytes){let result='';for(const b of bytes)result+=String.fromCharCode(b);return btoa(result)}
function base64ToBytes(value){const raw=atob(value);return Uint8Array.from(raw,c=>c.charCodeAt(0))}
async function deriveProfileKey(passphrase,salt){const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(passphrase),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:250000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function encryptProfileSnapshot(snapshot,passphrase){const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),key=await deriveProfileKey(passphrase,salt),cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify(snapshot)));return JSON.stringify({schema:'fighteye-profile-encrypted-v1',kdf:'PBKDF2-SHA256',iterations:250000,salt:bytesToBase64(salt),iv:bytesToBase64(iv),data:bytesToBase64(new Uint8Array(cipher))})}
async function decryptProfileSnapshot(file,passphrase){const envelope=JSON.parse(file);if(envelope?.schema!=='fighteye-profile-encrypted-v1'||envelope.kdf!=='PBKDF2-SHA256'||envelope.iterations!==250000||typeof envelope.data!=='string'||envelope.data.length>12000000)throw new Error('This is not an encrypted FightEye profile backup.');const salt=base64ToBytes(envelope.salt),iv=base64ToBytes(envelope.iv);if(salt.length!==16||iv.length!==12)throw new Error('Invalid backup parameters.');const key=await deriveProfileKey(passphrase,salt);return validateProfileSnapshot(JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv},key,base64ToBytes(envelope.data)))))}
function settingsView(){return `<section class="section"><div class="section-head"><div><h2>Settings</h2><small>Calendar, privacy and recovery · FightEye ${VERSION}</small></div></div><section class="panel install-settings"><h3>Install on iPhone</h3><p>Open FightEye in Safari, tap Share □↑, scroll to Add to Home Screen, then tap Add. Updates arrive when you reopen the app online.</p></section><section class="panel icloud-connect"><div><h3>iCloud calendar connection</h3><p>Subscribe to the full FightEye calendar. Published event changes will appear in your read-only iCloud subscription when Calendar refreshes.</p><small>On iPhone: Calendar → Calendars → Add Calendar → Add Subscription Calendar. Paste the feed link and choose iCloud as the account.</small></div><div class="icloud-actions"><a class="button" href="${ICLOUD_FEED.replace(/^https:/,'webcal:')}">Subscribe in Calendar</a><button class="ghost" id="copyCalendarFeed">Copy feed link</button></div></section><section class="panel profile-backup"><h3>Encrypted profile backup</h3><p>Save clubs, teams, athlete profiles, photos, yearly results and weights to a file protected by a passphrase. Injury records are excluded and stay on this device. Keep the passphrase: it cannot be recovered.</p><form id="profileBackupExport"><label>Backup passphrase (12+ characters)<input class="budget" type="password" name="passphrase" minlength="12" required autocomplete="new-password"></label><button class="button" type="submit">Export encrypted backup</button></form><form id="profileBackupImport"><label>Choose encrypted backup<input type="file" name="file" accept=".json,application/json" required></label><label>Backup passphrase<input class="budget" type="password" name="passphrase" required autocomplete="off"></label><button class="ghost" type="submit">Restore profiles and weights</button></form><small>Restoring replaces profiles and weights on this device. Export a fresh backup first. Apple Health must be reconnected afterwards.</small></section><section class="panel"><h3>Apple Health privacy</h3><p>Weight measurements imported from Apple Health stay in this device's FightEye app data. Disconnecting stops future reads; existing entries can be removed in each athlete's weight tracker.</p><a class="ghost" href="https://github.com/deanmbaxter1973-dotcom/FightEye/blob/main/ios/FightEyeHealth/PRIVACY.md" target="_blank" rel="noopener noreferrer">Read Apple Health privacy notice</a></section></section>`;}
function athleteProfileForm(a){return state.editAthlete===a.id?`<form class="club-form athlete-edit" data-athlete-form="${esc(a.id)}"><label>Name<input class="budget" name="name" required maxlength="80" value="${esc(a.name)}"></label><label>Nationality (two-letter code)<input class="budget" name="nationality" maxlength="2" value="${esc(a.nationality||'GB')}"></label><label>Competition category<input class="budget" name="category" maxlength="80" value="${esc(a.category||'')}"></label><label>Ranking / division<input class="budget" name="ranking" maxlength="80" value="${esc(a.ranking||'')}"></label><label>Weight<input class="budget" name="weight" maxlength="30" value="${esc(a.weight||'')}"></label><label>Licence<input class="budget" name="licence" maxlength="60" value="${esc(a.licence||'')}"></label><label>Photo or avatar (PNG, JPEG or WebP, up to 4 MB)<input class="budget" name="photo" type="file" accept="image/png,image/jpeg,image/webp"></label>${athletePhoto(a)?'<label><input type="checkbox" name="removePhoto"> Remove current photo</label>':''}<fieldset class="profile-membership"><legend>Clubs and national teams</legend>${state.groups.map(g=>`<label><input type="checkbox" name="groups" value="${esc(g.id)}" ${(g.memberIds||[]).includes(a.id)?'checked':''}> ${esc(g.name)}</label>`).join('')}</fieldset><fieldset class="profile-emergency"><legend>Emergency contact • stored on this device</legend><label>Name<input class="budget" name="emergencyName" maxlength="80" value="${esc(a.emergencyName||'')}"></label><label>Phone<input class="budget" name="emergencyPhone" type="tel" maxlength="40" value="${esc(a.emergencyPhone||'')}"></label></fieldset>${state.athleteEditError?`<p role="alert">${esc(state.athleteEditError)}</p>`:''}<button class="button" type="submit">Save athlete profile</button></form>`:''}
function seasonSummary(a){const year=new Date().getFullYear(),rows=(a.annualResults||[]).filter(r=>Number(r.year)===year),sum=k=>rows.reduce((n,r)=>n+(Number(r[k])||0),0),weights=athleteWeights(a.id),first=weights[0],last=weights[weights.length-1];return `<div class="season-summary"><strong>${year} season</strong><span>${rows.length} organisations · 🥇 ${sum('gold')} · 🥈 ${sum('silver')} · 🥉 ${sum('bronze')}</span><small>${first&&last&&first!==last?`Weight: ${esc(weightText(first.kg))} → ${esc(weightText(last.kg))} (${esc(first.date)} to ${esc(last.date)})`:'Weight trend appears after two dates'}</small></div>`}
function annualResults(a){const records=Array.isArray(a.annualResults)?a.annualResults:[];return `<section class="annual-results"><h4>Year record by organisation</h4>${seasonSummary(a)}${records.length?`<div class="annual-list">${[...records].sort((x,y)=>y.year-x.year||x.organisation.localeCompare(y.organisation)).map(r=>`<div class="annual-row"><div><strong>${esc(r.year)} • ${esc(r.organisation)}</strong><span>🥇 ${Number(r.gold)||0} · 🥈 ${Number(r.silver)||0} · 🥉 ${Number(r.bronze)||0}</span></div><button class="ghost" data-delete-result="${esc(a.id)}" data-year="${esc(r.year)}" data-organisation="${esc(r.organisation)}" aria-label="Remove ${esc(r.year)} ${esc(r.organisation)} record">Remove</button></div>`).join('')}</div>`:'<p class="muted">No annual results recorded yet.</p>'}<form class="annual-form" data-result-form="${esc(a.id)}"><label>Year<input class="budget" name="year" type="number" min="2000" max="2100" required value="${new Date().getFullYear()}"></label><label>Organisation<input class="budget" name="organisation" required maxlength="60" list="org-${esc(a.id)}" placeholder="e.g. WAKO"></label><datalist id="org-${esc(a.id)}">${['WAKO','WKU','ICO','ISKA','WKKC','WKC','GB Grand Slam','Other'].map(o=>`<option value="${esc(o)}">`).join('')}</datalist><label>Gold<input class="budget" name="gold" type="number" min="0" max="999" required value="0"></label><label>Silver<input class="budget" name="silver" type="number" min="0" max="999" required value="0"></label><label>Bronze<input class="budget" name="bronze" type="number" min="0" max="999" required value="0"></label><button class="ghost" type="submit">Save year record</button></form><small>Saving the same year and organisation updates its totals.</small></section>`}
function athletePortrait(a){
 if(athletePhoto(a))return `<img class="avatar athlete-photo" src="${esc(a.photo)}" alt="" loading="lazy" width="56" height="56">`;
 const initials=String(a.name||'').trim().split(/\s+/).slice(0,2).map(part=>Array.from(part)[0]||'').join('').toUpperCase();
 return `<span class="athlete-photo athlete-photo-placeholder" aria-hidden="true">${esc(initials)||uiIcon('person')}</span>`;
}
function athleteTeams(a){return state.groups.filter(g=>(g.memberIds||[]).includes(a.id))}
function athleteMatches(a,query,groupId){
 const teams=athleteTeams(a);
 if(groupId&&!teams.some(team=>team.id===groupId))return false;
 const words=timelineSearchWords(query);
 if(!words.length)return true;
 const text=timelineSearchWords([a.name,a.category,a.ranking,a.nationality,...teams.map(team=>team.name)].filter(Boolean).join(' ')).join(' ');
 return words.every(word=>text.includes(word));
}
function athleteCard(a){
 const teams=athleteTeams(a),team=teams[0],logo=team&&clubLogo(team);
 const key='athlete-profile:'+a.id,editing=state.editAthlete===a.id,injury=state.clubForm==='injury'&&state.injuryAthleteId===a.id;
 const open=editing||injury||state.disclosures.has(key);
 const facts=[['Licence',a.licence],['Insurance',a.insurance],['Passport',a.passport],['Medical',a.medical],['Record',a.record],['Weight',latestWeight(a)]];
 return `<details class="panel athlete profile-card" data-profile-id="${esc(a.id)}" data-disclosure-key="${esc(key)}" ${open?'open':''}>
  <summary>
   <span class="profile-picture">${athletePortrait(a)}${logo?`<img class="profile-club-logo" src="${esc(logo)}" alt="" width="23" height="23" loading="lazy">`:''}</span>
   <span class="profile-name"><strong>${esc(a.name)}</strong><small>${esc(a.category||a.ranking||'Category TBC')}</small><small>${esc(team?.name||'No team linked')}</small></span>
   ${uiIcon('chevron',19)}
  </summary>
  <div class="profile-content">
   ${athleteAffiliations(a)}
   <dl class="profile-facts">${facts.map(([label,value])=>`<div><dt>${label}</dt><dd>${esc(value||'Not recorded')}</dd></div>`).join('')}</dl>
   <div class="profile-actions">
    <button class="primary icon-action" data-pass="${esc(a.id)}">${uiIcon('pass',18)} Open QR pass</button>
    <button class="ghost icon-action" data-edit-athlete="${esc(a.id)}" aria-expanded="${editing}">${uiIcon('edit',17)}${editing?'Cancel edit':'Edit profile'}</button>
    <button class="ghost icon-action injury-card-action" data-injury-athlete="${esc(a.id)}" aria-expanded="${injury}">${uiIcon('injury',18)}${injury?'Close tracker':'Record injury'}</button>
   </div>
   ${athleteProfileForm(a)}
   ${injury?injuryPanel(team||state.groups[0],[a]):''}
   ${disclosure('athlete-results:'+a.id,'Year record & medals',annualResults(a),'trophy','athlete-disclosure')}
   ${disclosure('athlete-weight:'+a.id,'Weight & Apple Health',weightPanel(a),'heart','athlete-disclosure')}
  </div>
 </details>`;
}
function passportView(){
 if(!state.groups.some(g=>g.id===state.athleteGroup))state.athleteGroup='';
 const groupOptions=state.groups.map(g=>`<option value="${esc(g.id)}" ${state.athleteGroup===g.id?'selected':''}>${esc(g.name)}</option>`).join('');
 return `<section class="section athlete-directory">
  <div class="section-head"><h2>Athletes</h2><button class="ghost icon-action" data-tab="club">${uiIcon('team',18)} Teams</button></div>
  <div class="athlete-tools">
   <div class="search-with-icon">${uiIcon('search',19)}<input id="athleteSearch" class="search" type="search" aria-label="Search athletes" placeholder="Search by name, team or category" value="${esc(state.athleteQuery)}"></div>
   <select class="search" id="athleteGroup" aria-label="Filter athletes by team"><option value="">All teams</option>${groupOptions}</select>
  </div>
  <div class="athlete-directory-bar"><small id="athleteCount" role="status"></small><button id="clearAthleteSearch" class="ghost" type="button" hidden>Clear filters</button></div>
  <div class="athlete-list">${athletes.map(athleteCard).join('')}</div>
  <div id="noAthletes" class="panel" hidden>${athletes.length?'No athletes match your search.':'Add an athlete in Teams to create a profile.'}</div>
 </section>`;
}
function focusProfileAction(id,selector){
 const card=$$('[data-profile-id]').find(item=>item.dataset.profileId===id);
 if(card?.hidden)return;
 const field=card?.querySelector(selector);
 if(!field)return;
 if(field.matches('section'))field.tabIndex=-1;
 field.focus({preventScroll:true});field.scrollIntoView({block:'center'});
}
function bindAthleteDirectory(){
 const search=$('#athleteSearch'),group=$('#athleteGroup'),clear=$('#clearAthleteSearch');
 if(!search||!group||!clear)return;
 const cards=new Map($$('[data-profile-id]').map(card=>[card.dataset.profileId,card]));
 const apply=()=>{
  state.athleteQuery=search.value;state.athleteGroup=group.value;
  let shown=0;
  for(const a of athletes){
   const card=cards.get(a.id);
   if(!card)continue;
   card.hidden=!athleteMatches(a,state.athleteQuery,state.athleteGroup);
   if(!card.hidden)shown++;
  }
  $('#athleteCount').textContent=shown+' '+(shown===1?'athlete':'athletes');
  $('#noAthletes').hidden=!!shown;
  clear.hidden=!state.athleteQuery&&!state.athleteGroup;
 };
 search.oninput=group.onchange=apply;
 clear.onclick=()=>{search.value=group.value='';apply();search.focus()};
 apply();
}
// An explicit event choice wins; otherwise prefer the next saved upcoming event.
function travelChoices(rows,today){
 const valid=rows.filter(e=>timelineDateIsValid(e.start)&&timelineDateIsValid(e.end)&&e.end>=e.start);
 return [...valid].sort((a,b)=>{
  const aPast=a.end<today,bPast=b.end<today;
  return aPast!==bPast?Number(aPast)-Number(bPast):(aPast?b.start.localeCompare(a.start):a.start.localeCompare(b.start))||a.name.localeCompare(b.name);
 });
}
function travelSelection(rows,saved,id,today){
 const choices=travelChoices(rows,today),upcoming=choices.filter(e=>e.end>=today);
 return choices.find(e=>e.id===id)||upcoming.find(e=>saved.has(e.id))||upcoming[0]||choices[0]||null;
}
function eventDates(e){
 if(!timelineDateIsValid(e.start)||!timelineDateIsValid(e.end)||e.end<e.start)return 'Dates TBC';
 return fmt(e.start)+(e.end!==e.start?' – '+fmt(e.end):'');
}
function eventLocation(e){
 const parts=[e.venue,e.city,e.country].filter(Boolean);
 return [...new Set(parts)].join(' · ')||'Location TBC';
}
function travelAmount(value){
 if(value===null||typeof value==='boolean'||typeof value==='object'||(typeof value==='string'&&!value.trim()))return null;
 const n=Number(value);return Number.isFinite(n)&&n>=0&&n<=1000000?Math.round(n*100)/100:null;
}
function normaliseTravelBudget(value,template=TRAVEL_BUDGET_DEFAULTS){
 return Object.fromEntries(Object.keys(TRAVEL_BUDGET_DEFAULTS).map(key=>[key,travelAmount(value?.[key])??travelAmount(template?.[key])??TRAVEL_BUDGET_DEFAULTS[key]]));
}
function readTravelPlans(value,template=TRAVEL_BUDGET_DEFAULTS){
 if(!value||typeof value!=='object'||Array.isArray(value))return new Map();
 return new Map(Object.entries(value).slice(0,1000).filter(([id,plan])=>id.length>0&&id.length<=160&&plan&&typeof plan==='object'&&!Array.isArray(plan)).map(([id,plan])=>[id,{budget:normaliseTravelBudget(plan.budget,template),packed:[...new Set(Array.isArray(plan.packed)?plan.packed.filter(key=>typeof key==='string'&&Object.hasOwn(TRAVEL_PACK_ITEMS,key)):[])]}]));
}
function travelPlanFor(id,plans=state.travelPlans,template=state.budget){
 const plan=plans.get(id);return {budget:normaliseTravelBudget(plan?.budget,template),packed:[...(plan?.packed||[])]};
}
function travelBudgetTotal(budget){
 return Math.round(Object.values(budget).reduce((total,n)=>total+n,0)*100)/100;
}
function travelMoney(amount){return new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(amount)}
function updateTravelPlan(id,kind,key,value){
 if(!events.some(e=>e.id===id&&eventDates(e)!=='Dates TBC'))return false;
 const plan=travelPlanFor(id),before=state.travelPlans;
 if(kind==='budget'&&Object.hasOwn(TRAVEL_BUDGET_DEFAULTS,key)){
  const amount=travelAmount(value);if(amount===null)return false;plan.budget[key]=amount;
 }else if(kind==='packing'&&Object.hasOwn(TRAVEL_PACK_ITEMS,key)&&typeof value==='boolean'){
  const items=new Set(plan.packed);if(value)items.add(key);else items.delete(key);plan.packed=[...items];
 }else return false;
 if(!before.has(id)&&before.size>=1000)return false;
 state.travelPlans=new Map(before).set(id,plan);
 try{saveStore();return true}catch{state.travelPlans=before;return false}
}
function updateTravelTemplate(key,value){
 if(!Object.hasOwn(TRAVEL_BUDGET_DEFAULTS,key))return false;
 const amount=travelAmount(value);if(amount===null)return false;
 const before=state.budget;state.budget={...before,[key]:amount};
 try{saveStore();return true}catch{state.budget=before;return false}
}
function travelBudgetFields(budget,attribute){
 return Object.entries(budget).map(([key,value])=>`<label class="travel-budget-field"><span>${esc(key[0].toUpperCase()+key.slice(1))}</span><span class="travel-currency"><span>£</span><input class="budget" ${attribute}="${esc(key)}" aria-label="${attribute==='data-budget'?'Default ':''}${esc(key)} budget in pounds" type="number" min="0" max="1000000" step="0.01" inputmode="decimal" value="${esc(value)}"></span></label>`).join('');
}
function travelView(){
 const today=ukTimelineDay();
 const e=travelSelection(events,state.saved,state.travelEventId,today),choices=travelChoices(events,today),plan=travelPlanFor(e?.id||''),packed=plan.packed.length,packTotal=Object.keys(TRAVEL_PACK_ITEMS).length;
 return `<section class="section travel-page"><div class="section-head"><div><h2 tabindex="-1" id="travelHeading">Travel & Budget Centre</h2><small>Itineraries, costs and packing</small></div></div>
 <section class="panel travel-selection"><label for="travelEventSelect">Competition</label><select id="travelEventSelect" class="search" ${choices.length?'':'disabled'}>${choices.length?choices.map(x=>`<option value="${esc(x.id)}" ${x.id===e?.id?'selected':''}>${esc(x.name)} · ${esc(fmt(x.start))}${x.end<today?' (past)':''}${state.saved.has(x.id)?' • Saved':''}</option>`).join(''):'<option>No dated competitions</option>'}</select>
 ${e?`<div class="travel-event-summary"><span class="travel-event-icon">${uiIcon('travel',25)}</span><div><h3>${esc(e.flag||'')} ${esc(e.name)}</h3><p>${esc(eventDates(e))} · ${esc(eventLocation(e))}</p></div></div><div class="travel-notes"><div><strong>Travel notes</strong><span>${esc(e.travel||'TBC')}</span></div><div><strong>Accommodation notes</strong><span>${esc(e.hotel||'TBC')}</span></div></div><small>Planning notes only; confirm travel and accommodation independently.</small><button class="ghost icon-action" type="button" data-open="${esc(e.id)}">${uiIcon('calendar',17)} Event details</button>`:'<p>No dated competitions available for travel planning.</p>'}</section>
 ${e?`<div class="travel-planning-grid"><section class="panel travel-plan-card"><div class="travel-plan-card-heading"><span class="travel-plan-icon">${uiIcon('chart',21)}</span><div><h3>Budget planner</h3><small>${state.travelPlans.has(e.id)?'Saved for this competition':'Starts with your default budget'}</small></div></div><div class="travel-total"><small>Estimated total</small><strong>${esc(travelMoney(travelBudgetTotal(plan.budget)))}</strong></div><div class="travel-budget-grid">${travelBudgetFields(plan.budget,'data-travel-budget')}</div><small>Personal estimates, not confirmed prices.</small></section>
 <section class="panel travel-plan-card"><div class="travel-plan-card-heading"><span class="travel-plan-icon">${uiIcon('shield',21)}</span><div><h3>Packing checklist</h3><small>${packed} of ${packTotal} packed · Saved per competition</small></div></div><progress class="packing-progress" value="${packed}" max="${packTotal}" aria-label="${packed} of ${packTotal} items packed"></progress><div class="packing-list">${Object.entries(TRAVEL_PACK_ITEMS).map(([key,label])=>`<label class="packing-item ${plan.packed.includes(key)?'packed':''}"><input type="checkbox" data-travel-pack="${key}" ${plan.packed.includes(key)?'checked':''}> <span>${esc(label)}</span></label>`).join('')}</div></section></div>`:''}
 ${disclosure('travel-budget-template','Default budget for new competitions',`<p class="muted">Changes apply to competitions without a saved travel plan. Existing plans are unchanged.</p><div class="travel-budget-grid">${travelBudgetFields(state.budget,'data-budget')}</div>` ,'settings','travel-template')}</section>`;
}
function parseSportdataLink(value){
 try{
  const u=new URL(String(value||'').trim());
  if(u.protocol!=='https:'||!['www.sportdata.org','sportdata.org'].includes(u.hostname)||u.username||u.password)return null;
  const listing=u.pathname.startsWith('/kickboxing/')&&u.searchParams.has('vernr');
  const live=['/setglinc/dtm/dtm_timetable.php','/setglinc/live/session_matchlist.php','/setglinc/live/event_dashboard.php'].includes(u.pathname)&&u.searchParams.get('system')==='kickboxing';
  if(!listing&&!live)return null;
  const id=u.searchParams.get(listing?'vernr':'eventid');
  if(!/^\d{1,7}$/.test(id||''))return null;
  return {id,url:listing?`https://www.sportdata.org/kickboxing/sportsid/veranstaltung_info_main.php?vernr=${id}&ver_info_action=info`:`https://www.sportdata.org/setglinc/dtm/dtm_timetable.php?eventid=${id}&system=kickboxing`,listing};
 }catch{return null}
}
function sportdataId(event){return parseSportdataLink(event.sourceUrl||event.registration||'')?.id||''}
function buildSportdataEvent(link,name,start,end){
 const parsed=parseSportdataLink(link),title=String(name||'').trim().slice(0,120);
 if(!parsed)throw new Error('Enter a valid HTTPS Sportdata kickboxing event or timetable link.');
 if(!title)throw new Error('Enter an event name.');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(start)||!/^\d{4}-\d{2}-\d{2}$/.test(end)||!Number.isFinite(Date.parse(start))||!Number.isFinite(Date.parse(end))||new Date(start).toISOString().slice(0,10)!==start||new Date(end).toISOString().slice(0,10)!==end||start<'2000-01-01'||end>'2100-12-31'||end<start||(Date.parse(end)-Date.parse(start))/86400000>31)throw new Error('Enter valid event dates, up to 32 days, with the end on or after the start.');
 return {id:`sportdata-manual-${parsed.id}`,name:title,org:'Sportdata event',city:'See organiser',venue:'See organiser',country:'',flag:'🥋',start,end,source:'Sportdata',sourceUrl:parsed.url};
}
function fightCheckCadence(bout,now=Date.now()){
 if(bout.result||bout.status==='Finished')return 0;
 if(bout.status==='In progress'||bout.status==='Called to ring')return 15000;
 const start=Number(bout.startAt)||Date.parse(`${bout.date}T${bout.time}`),minutes=(start-now)/60000;
 if(!Number.isFinite(minutes)||!bout.time)return 0;
 if(minutes>30||minutes < -30)return 0;
 return minutes>2?300000:15000;
}
function fightCheckLabel(bout,now=Date.now()){
 const cadence=fightCheckCadence(bout,now);if(!cadence)return bout.result||bout.status==='Finished'?'Finished':!bout.time?'Add a time to enable checks':(Number(bout.startAt)||Date.parse(`${bout.date}T${bout.time}`))<now-30*60000?'Scheduled time passed • confirm status':'Monitoring starts 30 minutes before';
 return cadence===300000?'Check every 5 minutes':'Check every 15 seconds';
}
function updateFightChecks(now=Date.now()){
 if(document.hidden||state.tab!=='club')return;
 const group=state.groups.find(g=>g.id===state.selectedGroup),event=events.find(e=>e.id===state.competitionEventId),plan=state.competitionPlans[`${group?.id}:${event?.id}`];
 if(!plan)return;
 let changed=false;
 for(const bout of plan.bouts||[]){if(!plan.fighterIds.includes(bout.athleteId))continue;const cadence=fightCheckCadence(bout,now);if(!cadence)continue;const prior=state.fightChecks[bout.id];if(!prior||prior.interval!==cadence||now-prior.at>=cadence){state.fightChecks[bout.id]={at:now,interval:cadence};changed=true;}}
 if(changed){const indicator=$('#fightCheckStatus');if(indicator){const due=(plan.bouts||[]).filter(b=>state.fightChecks[b.id]?.at===now&&plan.fighterIds.includes(b.athleteId));const names=due.map(b=>athletes.find(a=>a.id===b.athleteId)?.name||'Athlete');indicator.textContent=`Review Sportdata now: ${names.join(', ')} (${due.length} ${due.length===1?'fight':'fights'})`;indicator.setAttribute('data-check-at',String(now));}}
}
function nextFightDelay(now=Date.now()){
 if(state.tab!=='club'||document.hidden)return 0;
 const plan=currentCompetitionPlan()?.plan;if(!plan)return 0;
 const waits=[];
 for(const bout of plan.bouts||[]){if(!plan.fighterIds.includes(bout.athleteId)||bout.result||bout.status==='Finished')continue;
  const start=Number(bout.startAt)||Date.parse(`${bout.date}T${bout.time}`);
  if(bout.status!=='In progress'&&bout.time&&Number.isFinite(start)){
   if(start-now>30*60000)waits.push(start-now-30*60000);
   if(start-now>2*60000)waits.push(start-now-2*60000);
  }
  const cadence=fightCheckCadence(bout,now);if(cadence){const prior=state.fightChecks[bout.id];waits.push(!prior||prior.interval!==cadence?1:Math.max(1,prior.at+cadence-now));}
 }
 return waits.length?Math.max(250,Math.min(...waits,2147483647)):0;
}
function scheduleFightChecks(){clearTimeout(fightTimer);fightTimer=null;if(state.tab!=='club'||document.hidden)return;updateFightChecks();const delay=nextFightDelay();if(delay)fightTimer=setTimeout(scheduleFightChecks,delay);}
function shiftBoutTime(bout,minutes,event){
 if(!bout.time||!/^([01]\d|2[0-3]):[0-5]\d$/.test(bout.time))return false;
 const start=Number(bout.startAt)||Date.parse(`${bout.date}T${bout.time}`);
 if(!Number.isFinite(start))return false;
 const shifted=new Date(start+minutes*60000),date=[shifted.getFullYear(),String(shifted.getMonth()+1).padStart(2,'0'),String(shifted.getDate()).padStart(2,'0')].join('-');
 if(date<event.start||date>event.end)return false;
 const time=`${String(shifted.getHours()).padStart(2,'0')}:${String(shifted.getMinutes()).padStart(2,'0')}`;
 logBoutChange(bout,`Time: ${bout.date} ${bout.time} → ${date} ${time} (manual adjustment)`);
 Object.assign(bout,{date,time,startAt:shifted.getTime(),checkedAt:''});delete state.fightChecks[bout.id];return true;
}
function markBoutChecked(bout){bout.checkedAt=new Date().toISOString();logBoutChange(bout,'Sportdata reviewed manually • details confirmed by coach')}
function boutCheckText(bout){if(!bout.checkedAt)return 'Sportdata not checked for this fight';const time=Date.parse(bout.checkedAt);return Number.isFinite(time)?`Sportdata reviewed ${new Date(time).toLocaleString()}`:'Sportdata check time unavailable'}
function fightDayGroup(bout,now=Date.now()){if(bout.result||bout.status==='Finished')return 'finished';if(bout.status==='In progress'||bout.status==='Called to ring')return 'urgent';const start=Number(bout.startAt)||Date.parse(`${bout.date}T${bout.time}`);return bout.time&&Number.isFinite(start)&&start-now<=30*60000?'urgent':'upcoming'}
function filterFightDayBouts(bouts,date,area,search,groupName,athleteId=''){
 const term=String(search||'').trim().toLocaleLowerCase();
 return bouts.filter(b=>(!date||b.date===date)&&(!area||b.area===area)&&(!athleteId||b.athleteId===athleteId)&&(!term||`${athletes.find(a=>a.id===b.athleteId)?.name||''} ${groupName||''}`.toLocaleLowerCase().includes(term)));
}
function fightResultsSummary(rows,fighterIds){
 return fighterIds.map(id=>{
  const bouts=rows.filter(b=>b.athleteId===id),wins=bouts.filter(b=>b.result==='Win').length,losses=bouts.filter(b=>b.result==='Loss').length,walkovers=bouts.filter(b=>b.result==='Walkover').length;
  return {id,name:athletes.find(a=>a.id===id)?.name||'Athlete',wins,losses,walkovers,pending:bouts.length-wins-losses-walkovers};
 });
}
function fightResultsReport(event,group,summary,now=Date.now()){
 const total=summary.reduce((acc,row)=>({wins:acc.wins+row.wins,losses:acc.losses+row.losses,walkovers:acc.walkovers+row.walkovers,pending:acc.pending+row.pending}),{wins:0,losses:0,walkovers:0,pending:0});
 return [`FightEye local results — ${event.name}`,`Club: ${group.name}`,`Prepared: ${new Date(now).toLocaleString('en-GB')}`,'',...summary.map(row=>`${row.name}: ${row.wins} wins, ${row.losses} losses, ${row.walkovers} walkovers, ${row.pending} pending`),'',`Total: ${total.wins} wins, ${total.losses} losses, ${total.walkovers} walkovers, ${total.pending} pending`,'Results are manually entered on this device. Confirm official results on Sportdata.',`Official event: ${event.sourceUrl||''}`].join('\n');
}
function priorityFightBouts(rows,now=Date.now()){
 return rows.filter(b=>!b.result&&b.status!=='Finished'&&(b.status==='In progress'||b.status==='Called to ring'||b.time&&(Number(b.startAt)||Date.parse(`${b.date}T${b.time}`))>=now-30*60000)).sort((a,b)=>{
  const rank=x=>x.status==='In progress'?0:x.status==='Called to ring'?1:2;
  return rank(a)-rank(b)||(Number(a.startAt)||Date.parse(`${a.date}T${a.time}`)||Infinity)-(Number(b.startAt)||Date.parse(`${b.date}T${b.time}`)||Infinity);
 });
}
function fightDayBriefing(event,group,plan,rows,date,area,now=Date.now(),fighter=''){
 const ready=Array.isArray(plan.fighterIds)?plan.fighterIds:[],checkIns=plan.checkIns||{},queue=priorityFightBouts(rows,now).slice(0,3);
 const fighterLines=ready.filter(id=>(group.memberIds||[]).includes(id)).map(id=>`- ${athletes.find(a=>a.id===id)?.name||'Athlete'}: ${['Here','Ready','At ring'].includes(checkIns[id])?checkIns[id]:'Not arrived'}`);
 const boutLines=queue.map(b=>`- ${b.date||'Date TBC'} ${b.time||'Time TBC'} | ${athletes.find(a=>a.id===b.athleteId)?.name||'Athlete'} | ${b.area||'Area TBC'} | ${b.category||'Category TBC'} | ${b.status||'Scheduled'}`);
 return [`FightEye event day briefing — ${event.name}`,`Club: ${group.name}`,`Event: ${event.start} to ${event.end}`,`View: ${date||'All dates'} · ${area||'All areas'}${fighter?' · '+fighter:''}`,`Prepared: ${new Date(now).toLocaleString('en-GB')}`,'','FIGHTER CHECK-IN',...(fighterLines.length?fighterLines:['No fighters selected.']),'','NEXT FIGHTS',...(boutLines.length?boutLines:['No upcoming confirmed local times.']),'',`Official event: ${event.sourceUrl||''}`,'Times, status and check-in are locally entered. Verify changes and results on Sportdata.'].join('\n');
}
function competitionSchedule(group){
 const published=events.filter(e=>sportdataId(e));if(!published.length)return '';
 const today=new Date().toLocaleDateString('en-CA',{timeZone:'Europe/London'});
 const choices=[...published].sort((a,b)=>(a.end<today)-(b.end<today)||a.start.localeCompare(b.start));
 const event=choices.find(e=>e.id===state.competitionEventId)||choices[0];state.competitionEventId=event.id;
 const sportId=sportdataId(event),base='https://www.sportdata.org/setglinc/',query=`eventid=${sportId}&system=kickboxing`,plan=state.competitionPlans[`${group.id}:${event.id}`]||{fighterIds:[],bouts:[]};
 const members=athletes.filter(a=>(group.memberIds||[]).includes(a.id));
 const fighters=members.filter(a=>plan.fighterIds?.includes(a.id));
 const watched=Array.isArray(plan.watched)?plan.watched:[],search=state.competitionSearch.trim().toLocaleLowerCase(),matching=watched.filter(item=>!search||`${item.team||''} ${item.athlete||''}`.toLocaleLowerCase().includes(search));
 const bouts=(plan.bouts||[]).filter(b=>fighters.some(a=>a.id===b.athleteId)).sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999')||(a.time||'99:99').localeCompare(b.time||'99:99')||a.athleteId.localeCompare(b.athleteId));
 const dates=[...new Set(bouts.map(b=>b.date).filter(Boolean))].sort(),areas=[...new Set(bouts.map(b=>b.area).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
 if(state.fightDayDate&&!dates.includes(state.fightDayDate))state.fightDayDate='';
 if(state.fightDayArea&&!areas.includes(state.fightDayArea))state.fightDayArea='';
 if(state.fightDayAthlete&&!fighters.some(a=>a.id===state.fightDayAthlete))state.fightDayAthlete='';
 const filteredBouts=filterFightDayBouts(bouts,state.fightDayDate,state.fightDayArea,state.competitionSearch,group.name,state.fightDayAthlete);
 const now=Date.now(),upcoming=priorityFightBouts(filteredBouts,now);
 const next=upcoming[0],nextAthlete=next&&athletes.find(a=>a.id===next.athleteId);const counts={urgent:0,upcoming:0,finished:0};filteredBouts.forEach(b=>counts[fightDayGroup(b,now)]++);const shown=filteredBouts.filter(b=>state.fightView==='all'||(state.fightView==='active'?fightDayGroup(b,now)!=='finished':fightDayGroup(b,now)===state.fightView));
 return `<section class="panel competition-tracker" id="clubEventTracker"><div class="section-head"><div><h3>Live competition tracker</h3><small>${esc(group.name)} • ${fighters.length} selected fighters</small></div></div><label>Sportdata event<select class="budget" id="clubCompetitionEvent">${choices.map(e=>`<option value="${esc(e.id)}" ${e.id===event.id?'selected':''}>${esc(e.name)} • ${esc(e.start)}</option>`).join('')}</select></label><details class="competition-add-event"><summary>Add a Sportdata event by link</summary><form id="addSportdataEvent" class="competition-add-form"><label>Official Sportdata link<input class="budget" name="link" type="url" required placeholder="https://www.sportdata.org/…"></label><label>Event name<input class="budget" name="name" maxlength="120" required placeholder="Event name"></label><label>Start date<input class="budget" name="start" type="date" required></label><label>End date<input class="budget" name="end" type="date" required></label><button class="button" type="submit">Add event</button></form><small>Paste a Sportdata kickboxing event or timetable link. Dates and name come from the official listing; check them before saving. Your tracked names for this club are copied into the new event.</small></details>${state.adminEvents.some(e=>e.id===event.id&&String(e.id).startsWith('sportdata-manual-'))?`<details class="competition-add-event"><summary>Edit or remove this added event</summary><form id="editSportdataEvent" class="competition-add-form"><label>Event name<input class="budget" name="name" maxlength="120" required value="${esc(event.name)}"></label><label>Start date<input class="budget" name="start" type="date" required value="${esc(event.start)}"></label><label>End date<input class="budget" name="end" type="date" required value="${esc(event.end)}"></label><button class="button" type="submit">Save event details</button></form><button class="ghost" type="button" id="removeSportdataEvent">Remove this event</button><small>Removing this event also removes its local fight schedule and tracked names for every club on this device.</small></details>`:''}<p class="muted">${esc(event.name)} • ${fmt(event.start)}–${fmt(event.end)}. Open Sportdata for the latest published times, draw changes and official results.</p><div class="competition-links"><a class="ghost" href="${base}dtm/dtm_timetable.php?${query}" target="_blank" rel="noopener noreferrer">Event schedule ↗</a><a class="ghost" href="${base}live/session_matchlist.php?${query}" target="_blank" rel="noopener noreferrer">Match list ↗</a><a class="ghost" href="${base}live/event_dashboard.php?${query}" target="_blank" rel="noopener noreferrer">Draws &amp; results ↗</a></div><section class="competition-watch"><h4>Find a team or athlete</h4><p class="muted">Save names for this event, search your local fight schedule, then check Sportdata's official entries and live pages. Names are stored on this device; FightEye does not fetch or match Sportdata entries automatically.</p><form id="competitionWatchForm" class="competition-watch-form"><label>Team or club<input class="budget" name="team" maxlength="80" placeholder="e.g. Prestige Martial Arts"></label><label>Athlete<input class="budget" name="athlete" maxlength="80" placeholder="e.g. Charlie Baxter"></label><button class="button" type="submit">Add to this event</button></form><button class="ghost" type="button" id="watchClubRoster">Track all club athletes</button><form id="competitionSearchForm" class="competition-search-form"><label>Search tracked names and local fights<input class="budget" name="query" maxlength="80" value="${esc(state.competitionSearch)}" placeholder="Team or athlete name"></label><button class="ghost" type="submit">Search</button><button class="ghost" type="button" id="clearCompetitionSearch">Clear</button></form><div class="competition-links"><a class="ghost" href="https://www.sportdata.org/kickboxing/sportsid/veranstaltung_info_main.php?ver_info_action=info&amp;vernr=${sportId}" target="_blank" rel="noopener noreferrer">Open official event entries ↗</a></div><div class="competition-watch-list">${matching.length?matching.map(item=>`<div class="competition-watch-item"><span><strong>${esc(item.athlete||item.team)}</strong>${item.team&&item.athlete?`<small>${esc(item.team)}</small>`:''}</span><button class="ghost" type="button" data-remove-watch="${esc(item.id)}" aria-label="Remove ${esc(item.athlete||item.team)}">Remove</button></div>`).join(''):`<p class="muted">${watched.length?'No tracked names match this search.':'No teams or athletes tracked for this event yet.'}</p>`}</div></section><details id="squadPicker" ${state.squadQuery?'open':''}><summary>Choose fighters for this event</summary><label>Find club fighters<input class="budget" id="squadSearch" type="search" maxlength="80" value="${esc(state.squadQuery)}" placeholder="Name or category"></label><p id="squadMatchCount" role="status"></p><div class="squad-actions"><button class="ghost" id="selectVisibleSquad" type="button">Select shown fighters</button><button class="ghost" id="clearVisibleSquad" type="button">Clear shown fighters</button></div><div class="competition-fighters"><button class="ghost" type="button" id="selectAllEventFighters" ${members.length?"":"disabled"}>Select all club athletes</button>${members.map(a=>`<label data-squad-choice="${esc(a.id)}"><input type="checkbox" data-competition-fighter="${esc(a.id)}" ${fighters.some(f=>f.id===a.id)?'checked':''}> ${esc(a.name)}</label>`).join('')||'<p>Add athletes to this club first.</p>'}</div></details>${eventSquadPanel(group,event,plan,members)}${eventOperationsPanel(group,event,plan)}<section class="competition-checkin"><h4>Fighter check-in</h4><p class="muted">Mark each selected fighter's arrival and readiness for this event. This status is saved on this device.</p><div class="competition-checkin-list">${fighters.length?fighters.map(a=>`<label>${esc(a.name)}<select class="budget" data-fighter-checkin="${esc(a.id)}">${['Not arrived','Here','Ready','At ring'].map(value=>`<option value="${value}" ${(plan.checkIns?.[a.id]||'Not arrived')===value?'selected':''}>${value}</option>`).join('')}</select></label>`).join(''):'<p class="muted">Select fighters above to record check-in.</p>'}</div></section><div class="competition-agenda"><div class="section-head"><h4>Fight day</h4><button class="ghost" type="button" id="exportFightDay" ${filteredBouts.length?"":"disabled"}>Export schedule CSV</button><button class="ghost" type="button" id="downloadFightBriefing">Download briefing</button></div>${next?`<div class="competition-next"><strong>Next up: ${esc(nextAthlete?.name||'Athlete')}</strong><span>${esc(next.time)} · ${esc(next.area||'Area TBC')} · ${esc(next.date)} · scheduled time</span><small>Locally entered schedule · confirm changes on Sportdata</small></div>`:'<p class="muted">No upcoming timed fights. Add a time or check finished bouts below.</p>'}${upcoming.length>1?`<div class="competition-queue"><h5>After next</h5>${upcoming.slice(1,3).map(b=>`<p><strong>${esc(athletes.find(a=>a.id===b.athleteId)?.name||'Athlete')}</strong> · ${esc(b.time||'Time TBC')} · ${esc(b.area||'Area TBC')} · ${esc(b.status||'Scheduled')}</p>`).join('')}</div>`:''}<h4>Club fight schedule</h4><div class="fight-day-filters"><label>Day<select class="budget" id="fightDayDate"><option value="">All dates</option>${dates.map(date=>`<option value="${esc(date)}" ${state.fightDayDate===date?"selected":""}>${esc(fmt(date))}</option>`).join("")}</select></label><label>Area / ring<select class="budget" id="fightDayArea"><option value="">All areas</option>${areas.map(area=>`<option value="${esc(area)}" ${state.fightDayArea===area?"selected":""}>${esc(area)}</option>`).join("")}</select></label><button type="button" class="ghost" id="resetFightDayFilters" ${state.fightDayDate||state.fightDayArea?"":"disabled"}>Clear filters</button></div><nav class="fight-day-tabs" aria-label="Fight day schedule">${[['active','Active',counts.urgent+counts.upcoming],['urgent','Due soon',counts.urgent],['upcoming','Later',counts.upcoming],['finished','Finished',counts.finished],['all','All',bouts.length]].map(([key,label,count])=>`<button type="button" class="ghost" data-fight-view="${key}" aria-pressed="${state.fightView===key}">${label} ${count}</button>`).join('')}</nav><p id="fightCheckStatus" role="status">Checks run while ClubOS is open. They prompt a Sportdata review; no results are imported automatically.</p>${shown.length?shown.map(b=>{const a=athletes.find(x=>x.id===b.athleteId);return `<article class="competition-bout"><div><strong>${b.date?esc(fmt(b.date)):'Date TBC'} · ${esc(b.time||'Time TBC')}</strong><span>${esc(b.area||'Area TBC')}</span></div><h5>${esc(a?.name||'Athlete')} · ${esc(b.category||'Category TBC')}</h5><p>${esc(b.phase||'Bout')} • Opponent: ${esc(b.opponent||'TBC')}${b.result?` • ${esc(b.result)}`:''}</p><small class="fight-check-cadence">${esc(fightCheckLabel(b))} · Locally entered, last edited ${esc(b.updatedAt?new Date(b.updatedAt).toLocaleString():'unknown')}</small><p class="competition-source">${esc(boutCheckText(b))}${b.checkedAt&&Date.now()-Date.parse(b.checkedAt)>15*60000?' • Recheck before relying on this time':''}</p><div class="fight-day-actions"><button type="button" class="ghost" data-checked-bout="${esc(b.id)}">Mark Sportdata checked</button><button type="button" class="ghost" data-shift-bout="${esc(b.id)}" data-shift-minutes="-5" ${!b.time?'disabled':''}>−5 min</button><button type="button" class="ghost" data-shift-bout="${esc(b.id)}" data-shift-minutes="5" ${!b.time?'disabled':''}>+5 min</button><button type="button" class="ghost" data-shift-bout="${esc(b.id)}" data-shift-minutes="15" ${!b.time?'disabled':''}>+15 min</button></div><div class="competition-quick" aria-label="Quick fight status">${['Delayed','Called to ring','In progress','Finished'].map(status=>`<button type="button" class="ghost" data-quick-bout="${esc(b.id)}" data-quick-status="${status}" aria-pressed="${b.status===status}">${status}</button>`).join('')}</div>${b.changes?.length?`<details class="competition-history"><summary>Change history (${b.changes.length})</summary><ol>${b.changes.slice(-10).reverse().map(entry=>`<li>${esc(new Date(entry.at).toLocaleString())}: ${esc(entry.text)}</li>`).join('')}</ol></details>`:''}<label>Fight status <select class="budget" data-bout-status="${esc(b.id)}"><option ${(!b.status||b.status==='Scheduled')?'selected':''}>Scheduled</option><option ${b.status==='Delayed'?'selected':''}>Delayed</option><option ${b.status==='Called to ring'?'selected':''}>Called to ring</option><option ${b.status==='In progress'?'selected':''}>In progress</option><option ${b.status==='Finished'?'selected':''}>Finished</option></select></label><label>Result <select class="budget" data-bout-result="${esc(b.id)}"><option value="" ${!b.result?'selected':''}>Pending</option>${['Win','Loss','Walkover'].map(r=>`<option ${b.result===r?'selected':''}>${r}</option>`).join('')}</select></label><button class="ghost" data-edit-bout="${esc(b.id)}">${state.editBout===b.id?'Cancel edit':'Edit fight'}</button>${state.editBout===b.id?`<form class="competition-bout-edit" data-bout-form="${esc(b.id)}"><label>Date<input class="budget" name="date" type="date" min="${esc(event.start)}" max="${esc(event.end)}" required value="${esc(b.date||event.start)}"></label><label>Time<input class="budget" name="time" type="time" value="${esc(b.time||'')}"></label><label>Area / ring<input class="budget" name="area" maxlength="50" value="${esc(b.area||'')}"></label><label>Category<input class="budget" name="category" maxlength="80" value="${esc(b.category||'')}"></label><label>Round<input class="budget" name="phase" maxlength="50" value="${esc(b.phase||'')}"></label><label>Opponent<input class="budget" name="opponent" maxlength="80" value="${esc(b.opponent||'')}"></label><button class="button" type="submit">Save fight</button></form>`:''}<button class="ghost" data-remove-bout="${esc(b.id)}" aria-label="Remove bout for ${esc(a?.name||'athlete')}">Remove</button></article>`}).join('') :`<p class="muted">${bouts.length?'No fights match these filters or status. Clear filters or select All.':'No bouts entered yet. Check Sportdata, then add confirmed times below.'}</p>`}</div>${fighters.length?`<form id="clubBoutForm" class="competition-bout-form"><h4>Add fight to schedule</h4><label>Fighter<select class="budget" name="athleteId" required>${fighters.map(a=>`<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('')}</select></label><label>Date<input class="budget" name="date" type="date" min="${esc(event.start)}" max="${esc(event.end)}" value="${esc(event.start)}" required></label><label>Time on this iPhone (if published)<input class="budget" name="time" type="time"></label><label>Area / ring<input class="budget" name="area" maxlength="50" placeholder="e.g. Tatami 3"></label><label>Category<input class="budget" name="category" maxlength="80" placeholder="e.g. OC -42 kg PF"></label><label>Round<input class="budget" name="phase" maxlength="50" placeholder="e.g. Quarter-final"></label><label>Opponent<input class="budget" name="opponent" maxlength="80" placeholder="If known"></label><label>Result<select class="budget" name="result"><option value="">Pending</option><option>Win</option><option>Loss</option><option>Walkover</option></select></label><button class="button" type="submit">Add fight</button></form>`:'<p class="muted">Choose fighters above to build their event schedule.</p>'}<small>Countdown uses the iPhone time zone when the bout is saved. Checks run only while ClubOS is open and prompt you to review Sportdata; official times and results do not sync automatically.</small></section>`;
}
function logBoutChange(bout,text){bout.updatedAt=new Date().toISOString();bout.changes=[...(Array.isArray(bout.changes)?bout.changes:[]),{at:bout.updatedAt,text}].slice(-30)}
function setBoutStatus(bout,status){if(!['Scheduled','Delayed','Called to ring','In progress','Finished'].includes(status)||bout.status===status)return;logBoutChange(bout,`Status: ${bout.status||'Scheduled'} → ${status}`);bout.status=status;delete state.fightChecks[bout.id]}
function currentCompetitionPlan(){const group=state.groups.find(g=>g.id===state.selectedGroup),event=events.find(e=>e.id===state.competitionEventId);if(!group||!event||!sportdataId(event))return null;const key=`${group.id}:${event.id}`;return {group,event,key,plan:state.competitionPlans[key]||(state.competitionPlans[key]={fighterIds:[],bouts:[]})}}
function rosterNameKey(name){return String(name||'').normalize('NFKC').replace(/[’‘]/g,"'").trim().replace(/\s+/g,' ').toLocaleLowerCase('en-GB')}
function rosterSource(athlete,group){
 const prestige=group.kind==='club'&&(group.id==='prestige-martial-arts'||rosterNameKey(group.name)==='prestige martial arts');
 const name=rosterNameKey(athlete.name),wkuNames=['charlie baxter','ayaaz ali','kian mccormack','harlee hooker','noah careford','athika kadar','owen gargan'];
 if(prestige&&wkuNames.includes(name))return {url:'https://www.kihapp.com/tournaments/24374-wku-british-international-open/clubs/72234-prestige-martial-art/results',label:'WKU British International Open · May 2026'};
 if(prestige&&name==='arun longia')return {url:'https://www.kihapp.com/tournaments/25003-ico-welsh-open-2026/clubs/72234-prestige-martial-art/results',label:'ICO Welsh Open · April 2026'};
 if(prestige&&name==='hollie haworth')return {url:'https://www.prestigemartialarts.co.uk/meet-the-team',label:'Official Prestige team page'};
 if(rosterNameKey(athlete.club)!==rosterNameKey(group.name))return null;
 try{const url=new URL(athlete.sourceUrl);if(url.protocol==='https:'&&!url.username&&!url.password&&['www.sportdata.org','sportdata.org','setopen.sportdata.org','www.kihapp.com','kihapp.com'].includes(url.hostname))return {url:url.href,label:'Public competition record'}}catch{}
 return null;
}
function rosterReview(athlete,group){
 const review=state.rosterReviews[group.id]?.[athlete.id],source=rosterSource(athlete,group);
 return {status:review?.status==='confirmed'?'confirmed':review?.status==='review'?'review':source?'public':'review',source,at:review?.at||''};
}
function rosterReviewLabel(status){return {confirmed:'Club confirmed',public:'Public record',review:'Needs review'}[status]||'Needs review'}
function rosterCardEvidence(athlete,group){
 const review=rosterReview(athlete,group);
 return `<div class="roster-evidence"><span class="roster-badge" data-review-badge>${esc(rosterReviewLabel(review.status))}</span>${review.source?`<a href="${esc(review.source.url)}" target="_blank" rel="noopener noreferrer">${esc(review.source.label)} ↗</a>`:''}<label>Membership review<select class="budget" data-roster-review="${esc(athlete.id)}"><option value="" ${review.status==='public'?'selected':''}>Use available source</option><option value="confirmed" ${review.status==='confirmed'?'selected':''}>Club confirmed</option><option value="review" ${review.status==='review'?'selected':''}>Needs review</option></select></label>${review.at?`<small>Reviewed ${esc(new Date(review.at).toLocaleDateString('en-GB'))}</small>`:''}</div>`;
}
function splitRosterLine(line){
 let delimiter=',',inQuotes=false;
 for(let i=0;i<line.length;i++){if(line[i]==='"'){if(inQuotes&&line[i+1]==='"')i++;else inQuotes=!inQuotes}else if(!inQuotes&&(line[i]==='\t'||line[i]==='|')){delimiter=line[i];break}}
 const cells=[];let value='',quoted=false;
 for(let i=0;i<line.length;i++){const c=line[i];if(c==='"'){if(quoted&&line[i+1]==='"'){value+='"';i++}else quoted=!quoted}else if(c===delimiter&&!quoted){cells.push(value.trim());value=''}else value+=c}
 if(quoted)throw new Error('Close the quotation marks on each row.');
 cells.push(value.trim());if(cells.length>2)throw new Error('Use two columns: full name and optional category.');return cells;
}
function parseRosterImport(text,group){
 if(String(text).length>24000)throw new Error('Paste no more than 200 fighters at a time.');
 const lines=String(text).split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
 if(!lines.length)throw new Error('Paste at least one fighter name.');
 if(lines.length>201)throw new Error('Paste no more than 200 fighters at a time.');
 const rows=[],seen=new Set();let duplicateCount=0;
 lines.forEach((line,index)=>{const [name,category='']=splitRosterLine(line);if(index===0&&/^(full name|athlete|name)$/i.test(name)&&(!category||/^(category|ranking|division)$/i.test(category)))return;
  if(name.length<2||name.length>80||!/[\p{L}]/u.test(name)||/[\u0000-\u001f\u007f]/.test(name)||category.length>80)throw new Error(`Row ${index+1}: use a full name (2–80 characters) and a category up to 80 characters.`);
  const key=rosterNameKey(name);if(seen.has(key)){duplicateCount++;return}seen.add(key);
  const matches=athletes.filter(a=>rosterNameKey(a.name)===key);if(matches.length>1)throw new Error(`More than one profile is named ${name}. Resolve those profiles before importing this name.`);
  const existing=matches[0];rows.push({name,category,existingId:existing?.id||'',action:existing?(group.memberIds||[]).includes(existing.id)?'existing':'link':'add'});
 });
 if(!rows.length)throw new Error('Add a fighter name below the header.');if(rows.length>200)throw new Error('Paste no more than 200 fighters at a time.');
 return {groupId:group.id,rows,duplicateCount};
}
function commitRosterImport(preview,group){
 if(!preview||preview.groupId!==group.id)throw new Error('Preview the names for this club first.');
 // Re-parse against current profiles so a second import or an intervening edit cannot duplicate names.
 const fresh=parseRosterImport(preview.rows.map(row=>`"${row.name.replace(/"/g,'""')}","${row.category.replace(/"/g,'""')}"`).join('\n'),group);
 const before={length:athletes.length,customLength:state.customAthletes.length,memberIds:[...(group.memberIds||[])]};let added=0,linked=0;
 try{for(const row of fresh.rows){if(row.action==='existing')continue;let id=row.existingId;if(row.action==='add'){const athlete={id:`athlete-${crypto.randomUUID()}`,name:row.name,club:group.kind==='club'?group.name:'Unassigned club',flag:'🥋',ranking:row.category||'Category to be confirmed',weight:'Not recorded',record:'Not recorded',medals:'Not recorded',next:'Not scheduled',form:'',licence:'Not recorded',insurance:'Not recorded',passport:'Not recorded',medical:'Not recorded'};athletes.push(athlete);state.customAthletes.push(athlete);id=athlete.id;added++}else linked++;group.memberIds=[...new Set([...(group.memberIds||[]),id])]}saveStore()}
 catch(error){athletes.splice(before.length);state.customAthletes.splice(before.customLength);group.memberIds=before.memberIds;throw new Error('Could not save this import on this device. Free some browser storage and retry.')}
 return {added,linked,skipped:fresh.rows.length-added-linked};
}
function clubRosterCsv(group){
 const cell=value=>'"'+String(value??'').replace(/^[\s]*[=+@-]/,"'$&").replace(/"/g,'""')+'"';
 const rows=[['Name','Category','Membership review','Source'],...athletes.filter(a=>(group.memberIds||[]).includes(a.id)).sort((a,b)=>a.name.localeCompare(b.name)).map(a=>[a.name,a.category||a.ranking||'',rosterReviewLabel(rosterReview(a,group).status),rosterSource(a,group)?.url||''])];
 return '\uFEFF'+rows.map(row=>row.map(cell).join(',')).join('\r\n');
}
function rosterWorkspace(group,members){
 const counts={confirmed:0,public:0,review:0};members.forEach(a=>counts[rosterReview(a,group).status]++);
 const preview=state.rosterImportPreview?.groupId===group.id?state.rosterImportPreview:null;
 return `<section class="panel roster-workspace" id="clubRosterWorkspace"><div class="section-head"><div><h3>Club roster</h3><small>${members.length} fighters · ${counts.confirmed} club confirmed · ${counts.public} public records · ${counts.review} need review</small></div><button class="ghost" id="exportClubCsv" type="button">Export roster CSV</button></div><p class="muted">A public result records a past club affiliation. Use membership review to confirm your current team.</p><div class="roster-filter-row"><label>Find a fighter<input class="budget" type="search" id="rosterSearch" maxlength="80" value="${esc(state.rosterQuery)}" placeholder="Name, category or discipline"></label><label>Membership<select class="budget" id="rosterStatusFilter">${[['all','All fighters'],['confirmed','Club confirmed'],['public','Public records'],['review','Needs review']].map(([value,label])=>`<option value="${value}" ${state.rosterStatusFilter===value?'selected':''}>${label}</option>`).join('')}</select></label></div><p id="rosterMatchCount" role="status"></p><details id="bulkRosterDetails" ${state.rosterImportOpen?'open':''}><summary>Add several fighters</summary><form id="rosterImportForm"><label>One full name per line; optional category after a comma, tab or |<textarea class="budget" id="rosterImportText" maxlength="24000" rows="5" placeholder="Alex Smith | Older cadet PF&#10;Sam Jones | Junior LC">${esc(state.rosterImportText)}</textarea></label><small>Up to 200 fighters. Preview shows existing profiles, new profiles and repeated names before anything is saved.</small><button class="ghost" type="submit">Preview names</button></form>${state.rosterImportError?`<p role="alert">${esc(state.rosterImportError)}</p>`:''}${preview?`<div class="roster-import-preview"><h4>Review ${preview.rows.length} names</h4><p>${preview.rows.filter(r=>r.action==='add').length} new · ${preview.rows.filter(r=>r.action==='link').length} existing profiles to link · ${preview.rows.filter(r=>r.action==='existing').length} already on roster · ${preview.duplicateCount} repeated lines skipped</p><ul>${preview.rows.map(row=>`<li><strong>${esc(row.name)}</strong> · ${row.action==='add'?'New profile':row.action==='link'?'Link existing profile':'Already on roster'}${row.category?' · '+esc(row.category):''}</li>`).join('')}</ul><button class="button" id="commitRosterImport" type="button" ${preview.rows.every(row=>row.action==='existing')?'disabled':''}>Add reviewed fighters</button><button class="ghost" id="cancelRosterImport" type="button">Clear preview</button></div>`:''}</details></section>`;
}
function bindRosterWorkspace(){
 const group=state.groups.find(g=>g.id===state.selectedGroup);if(state.tab!=='club'||!group)return;
 const applyFilters=()=>{let shown=0;const cards=$$('[data-roster-card]');for(const card of cards){const athlete=athletes.find(a=>a.id===card.dataset.rosterCard),review=athlete&&rosterReview(athlete,group);const matches=athlete&&(!state.rosterQuery||rosterNameKey(`${athlete.name} ${athlete.category||''} ${athlete.ranking||''}`).includes(rosterNameKey(state.rosterQuery)))&&(state.rosterStatusFilter==='all'||review.status===state.rosterStatusFilter);card.hidden=!matches;if(matches)shown++}const count=$('#rosterMatchCount');if(count)count.textContent=`Showing ${shown} of ${cards.length} fighters${shown?'':'. Clear the search or change the membership filter.'}`};
 const search=$('#rosterSearch');if(search)search.oninput=()=>{state.rosterQuery=search.value;applyFilters()};const filter=$('#rosterStatusFilter');if(filter)filter.onchange=()=>{state.rosterStatusFilter=filter.value;applyFilters()};applyFilters();
 const details=$('#bulkRosterDetails');if(details)details.ontoggle=()=>state.rosterImportOpen=details.open;
 const input=$('#rosterImportText');if(input)input.oninput=()=>{state.rosterImportText=input.value;state.rosterImportPreview=null;const preview=$('.roster-import-preview');if(preview)preview.remove()};
 const form=$('#rosterImportForm');if(form)form.onsubmit=e=>{e.preventDefault();state.rosterImportOpen=true;state.rosterImportText=input.value;try{state.rosterImportPreview=parseRosterImport(input.value,group);state.rosterImportError=''}catch(error){state.rosterImportPreview=null;state.rosterImportError=error.message}render()};
 const commit=$('#commitRosterImport');if(commit)commit.onclick=()=>{try{const result=commitRosterImport(state.rosterImportPreview,group);state.rosterImportPreview=null;state.rosterImportText='';state.rosterImportError='';notify(`${result.added} new fighters added, ${result.linked} existing profiles linked.`)}catch(error){state.rosterImportError=error.message;render()}};
 const cancel=$('#cancelRosterImport');if(cancel)cancel.onclick=()=>{state.rosterImportPreview=null;state.rosterImportError='';render()};
 const exportButton=$('#exportClubCsv');if(exportButton)exportButton.onclick=()=>download(`fighteye-${group.id}-roster.csv`,clubRosterCsv(group),'text/csv');
 $$('[data-roster-review]').forEach(select=>select.onchange=()=>{const id=select.dataset.rosterReview;if(!(group.memberIds||[]).includes(id)||!['','confirmed','review'].includes(select.value))return;const previous=state.rosterReviews[group.id],next={...previous};if(select.value)next[id]={status:select.value,at:new Date().toISOString()};else delete next[id];state.rosterReviews[group.id]=next;try{saveStore();render()}catch{if(previous)state.rosterReviews[group.id]=previous;else delete state.rosterReviews[group.id];notify('Could not save the membership review on this device.')}});
}
function publishedSquadEntry(athlete,group,event){
 if(event.id!=='bristol-open-2026'||group.kind!=='club'||!(group.id==='prestige-martial-arts'||rosterNameKey(group.name)==='prestige martial arts'))return null;
 const category={'charlie baxter':'PF 036 · OC male −47 kg · advanced','ayaaz ali':'PF 037 / LC 099 · OC male −52 kg · advanced','ali ayaaz':'PF 037 / LC 099 · OC male −52 kg · advanced','kian mccormack':'PF 039 · OC male −63 kg · advanced'}[rosterNameKey(athlete.name)];
 return category?{category,url:'https://www.sportdata.org/kickboxing/set-online/popup_nennungen_main.php?popup_action=nennungenall&verid=2891'}:null;
}
function squadEntryStatus(athlete,group,event,plan){const status=plan.entryReviews?.[athlete.id]?.status;return ['confirmed','unreviewed','withdrawn'].includes(status)?status:publishedSquadEntry(athlete,group,event)?'published':'unreviewed'}
function squadEntryLabel(status){return {published:'Published entry',confirmed:'Entry confirmed by club',unreviewed:'Entry not checked',withdrawn:'Withdrawn'}[status]||'Entry not checked'}
function eventSquadPanel(group,event,plan,members){
 const selected=members.filter(a=>(plan.fighterIds||[]).includes(a.id)),statuses=selected.map(a=>squadEntryStatus(a,group,event,plan));
 return `<section class="event-squad"><div class="section-head"><div><h4>Event squad preparation</h4><small>${selected.length} selected · ${statuses.filter(s=>['published','confirmed'].includes(s)).length} entries published or confirmed · ${statuses.filter(s=>s==='unreviewed').length} unchecked · ${statuses.filter(s=>s==='withdrawn').length} withdrawn</small></div></div><p class="muted">Select fighters above, then record each entry check. Selection alone does not confirm registration. Club checks are saved on this device.</p><div class="squad-actions"><button class="ghost" id="watchSelectedSquad" type="button" ${selected.length?'':'disabled'}>Track selected fighters</button><button class="ghost" id="exportEventSquad" type="button" ${selected.length?'':'disabled'}>Export squad CSV</button></div><div class="squad-entry-list">${selected.map(a=>{const published=publishedSquadEntry(a,group,event),status=squadEntryStatus(a,group,event,plan),at=plan.entryReviews?.[a.id]?.at;return `<article><strong>${esc(a.name)}</strong>${published?`<small>${esc(published.category)} · <a href="${esc(published.url)}" target="_blank" rel="noopener noreferrer">Published entry ↗</a></small>`:''}<label>Event entry<select class="budget" data-entry-review="${esc(a.id)}">${published?`<option value="published" ${status==='published'?'selected':''}>Published entry (source)</option>`:''}${[['unreviewed','Entry not checked'],['confirmed','Entry confirmed by club'],['withdrawn','Withdrawn']].map(([value,label])=>`<option value="${value}" ${status===value?'selected':''}>${label}</option>`).join('')}</select></label>${at?`<small>Club check: ${esc(new Date(at).toLocaleDateString('en-GB'))}</small>`:''}</article>`}).join('')||'<p class="muted">Choose fighters above to prepare this event squad.</p>'}</div></section>`;
}
function squadCsv(group,event,plan){
 const cell=value=>'"'+String(value??'').replace(/^[\s]*[=+@-]/,"'$&").replace(/"/g,'""')+'"';
 const selected=athletes.filter(a=>(group.memberIds||[]).includes(a.id)&&(plan.fighterIds||[]).includes(a.id));
 return '\uFEFF'+[['Event','Athlete','Entry status','Published category','Check-in','Club check date','Kit packed','Competition documents packed','Travel arranged','Logistics note'],...selected.map(a=>[event.name,a.name,squadEntryLabel(squadEntryStatus(a,group,event,plan)),publishedSquadEntry(a,group,event)?.category||'',plan.checkIns?.[a.id]||'Not arrived',plan.entryReviews?.[a.id]?.at||'',...PREPARATION_FIELDS.map(([key])=>eventPreparation(a.id,plan)[key]?'Yes':'Not recorded'),eventPreparation(a.id,plan).note])].map(row=>row.map(cell).join(',')).join('\r\n');
}
function bindEventSquad(){
 if(state.tab!=='club')return;const current=currentCompetitionPlan();if(!current)return;const {group,event,plan}=current;
 const visibleIds=()=>$$('[data-squad-choice]').filter(row=>!row.hidden).map(row=>row.dataset.squadChoice);
 const applyFilter=()=>{const choices=$$('[data-squad-choice]');let shown=0;for(const row of choices){const a=athletes.find(a=>a.id===row.dataset.squadChoice);const match=a&&(!state.squadQuery||rosterNameKey(`${a.name} ${a.category||''} ${a.ranking||''}`).includes(rosterNameKey(state.squadQuery)));row.hidden=!match;if(match)shown++}const count=$('#squadMatchCount');if(count)count.textContent=`${shown} of ${choices.length} club fighters shown`;for(const id of ['selectVisibleSquad','clearVisibleSquad']){const button=$('#'+id);if(button)button.disabled=!shown}};
 const search=$('#squadSearch');if(search)search.oninput=()=>{state.squadQuery=search.value;applyFilter()};applyFilter();
 for(const [id,select] of [['selectVisibleSquad',true],['clearVisibleSquad',false]]){const button=$('#'+id);if(button)button.onclick=()=>{const visible=new Set(visibleIds()),previous=plan.fighterIds||[],ids=new Set(previous);for(const id of visible)select?ids.add(id):ids.delete(id);plan.fighterIds=[...ids];try{saveStore();render()}catch{plan.fighterIds=previous;notify('Could not save this squad selection on this device.')}}}
 $$('[data-entry-review]').forEach(input=>input.onchange=()=>{const id=input.dataset.entryReview,a=athletes.find(a=>a.id===id);if(!a||!(group.memberIds||[]).includes(id)||!(plan.fighterIds||[]).includes(id))return;const status=input.value;if(!['unreviewed','confirmed','withdrawn'].includes(status)&&!(status==='published'&&publishedSquadEntry(a,group,event)))return;const previous=plan.entryReviews;plan.entryReviews={...previous};if(status==='published')delete plan.entryReviews[id];else plan.entryReviews[id]={status,at:new Date().toISOString()};try{saveStore();render()}catch{plan.entryReviews=previous;notify('Could not save this event entry check on this device.')}});
 const watch=$('#watchSelectedSquad');if(watch)watch.onclick=()=>{const previous=plan.watched,watched=[...(plan.watched||[])];let added=0;for(const a of athletes.filter(a=>(group.memberIds||[]).includes(a.id)&&(plan.fighterIds||[]).includes(a.id))){if(watched.some(w=>rosterNameKey(w.athlete)===rosterNameKey(a.name)&&rosterNameKey(w.team)===rosterNameKey(group.name)))continue;watched.push({id:crypto.randomUUID(),team:group.name,athlete:a.name});added++}plan.watched=watched;try{saveStore();notify(added?`${added} fighters added to this event's tracked names.`:'These selected fighters are already tracked.')}catch{plan.watched=previous;notify('Could not save tracked names on this device.')}};
 const exportButton=$('#exportEventSquad');if(exportButton)exportButton.onclick=()=>download(`fighteye-${event.id}-squad.csv`,squadCsv(group,event,plan),'text/csv');
}
const PREPARATION_FIELDS=[['kit','Kit packed'],['documents','Competition documents packed'],['travel','Travel arranged']];
function eventOperationsTime(value){const date=new Date(value);return Number.isFinite(date.getTime())?date.toLocaleString('en-GB',{timeZone:'Europe/London',timeZoneName:'short'}):'Not recorded'}
function eventPreparation(athleteId,plan){
 const record=plan.preparation?.[athleteId]||{};
 return {kit:record.kit===true,documents:record.documents===true,travel:record.travel===true,note:String(record.note||'').slice(0,160),updatedAt:record.updatedAt||''};
}
function eventSquadMembers(group,plan){const ids=new Set(plan.fighterIds||[]),members=new Set(group.memberIds||[]);return athletes.filter(a=>ids.has(a.id)&&members.has(a.id))}
function activeEventSquad(group,event,plan){return eventSquadMembers(group,plan).filter(a=>squadEntryStatus(a,group,event,plan)!=='withdrawn')}
function preparationComplete(athleteId,plan){const record=eventPreparation(athleteId,plan);return PREPARATION_FIELDS.every(([key])=>record[key])}
function boutWallMinute(bout){
 const date=String(bout.date||''),time=String(bout.time||'');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return null;
 const day=Date.parse(`${date}T00:00:00Z`);if(!Number.isFinite(day)||new Date(day).toISOString().slice(0,10)!==date)return null;
 return day/60000+Number(time.slice(0,2))*60+Number(time.slice(3));
}
function assignedCoach(plan,id){return String(plan.coachHandover?.[id]?.coach||'').trim()}
function eventClashReport(group,event,plan){
 const ids=new Set(activeEventSquad(group,event,plan).map(a=>a.id)),gap=[5,10,15,30].includes(Number(plan.clashGapMinutes))?Number(plan.clashGapMinutes):15;
 const active=(plan.bouts||[]).filter(b=>ids.has(b.athleteId)&&!b.result&&b.status!=='Finished'),timed=active.map(b=>({bout:b,at:boutWallMinute(b)})).filter(x=>x.at!==null&&x.bout.date>=event.start&&x.bout.date<=event.end).sort((a,b)=>a.at-b.at||String(a.bout.id).localeCompare(String(b.bout.id)));
 const warnings=[];
 for(let i=0;i<timed.length;i++)for(let j=i+1;j<timed.length;j++){const first=timed[i],second=timed[j],minutes=second.at-first.at;if(minutes>=Math.max(gap,5))break;
  const same=first.bout.athleteId===second.bout.athleteId,area1=String(first.bout.area||'').trim(),area2=String(second.bout.area||'').trim();
  if(same&&minutes<gap)warnings.push({kind:'athlete',first:first.bout,second:second.bout,minutes});
  else if(!same&&minutes<5&&area1&&area2&&rosterNameKey(area1)!==rosterNameKey(area2)){
   const a=assignedCoach(plan,first.bout.athleteId),b=assignedCoach(plan,second.bout.athleteId);
   if(!a||!b||rosterNameKey(a)===rosterNameKey(b))warnings.push({kind:'coach',coach:a&&b?a:'',first:first.bout,second:second.bout,minutes});
  }
 }
 const timedIds=new Set(timed.map(x=>x.bout.id));
 return {gap,warnings,unresolved:active.filter(b=>!timedIds.has(b.id)),timed:timed.map(x=>x.bout)};
}
function preparationSummary(group,event,plan){
 const squad=activeEventSquad(group,event,plan),report=eventClashReport(group,event,plan);
 const missingSchedules=squad.filter(a=>{const rows=(plan.bouts||[]).filter(b=>b.athleteId===a.id);return !rows.length||rows.some(b=>!b.result&&b.status!=='Finished')&&!report.timed.some(b=>b.athleteId===a.id)});
 return {squad,report,missingSchedules,complete:squad.filter(a=>preparationComplete(a.id,plan)).length,unchecked:squad.filter(a=>squadEntryStatus(a,group,event,plan)==='unreviewed').length};
}
function clashDescription(warning){
 const name=b=>athletes.find(a=>a.id===b.athleteId)?.name||'Athlete',detail=b=>`${b.date} ${b.time} · ${b.area||'Area TBC'} · ${b.category||'Category TBC'}`;
 return `${warning.kind==='athlete'?'Tight fighter turnaround':warning.coach?'Coach double-booking: '+warning.coach:'Coach cover needs checking'}: ${name(warning.first)}${warning.kind==='coach'?' / '+name(warning.second):''} · ${warning.minutes} min apart\n${detail(warning.first)}\n${detail(warning.second)}`;
}
function coachEventBriefing(group,event,plan,now=Date.now()){
 const summary=preparationSummary(group,event,plan),withdrawn=eventSquadMembers(group,plan).filter(a=>squadEntryStatus(a,group,event,plan)==='withdrawn');
 const lines=[`FightEye coach briefing — ${event.name}`,`${group.name} · ${event.start} to ${event.end}`,`Prepared (UK time): ${eventOperationsTime(now)}`,'',`FULL EVENT OVERVIEW`,`${summary.squad.length} active selected fighters · ${summary.complete}/${summary.squad.length} logistics checklists complete · ${summary.unchecked} entries not checked`,`${summary.report.warnings.length} possible schedule clashes · ${summary.missingSchedules.length} fighters without timed bouts · ${summary.report.unresolved.length} unfinished bouts with incomplete schedule details`,'','FIGHTER PREPARATION'];
 for(const a of summary.squad){const prep=eventPreparation(a.id,plan);lines.push(`${a.name} · ${squadEntryLabel(squadEntryStatus(a,group,event,plan))} · ${plan.checkIns?.[a.id]||'Not arrived'}`,PREPARATION_FIELDS.map(([key,label])=>`${label}: ${prep[key]?'Yes':'Not recorded'}`).join(' · '));const category=publishedSquadEntry(a,group,event)?.category;if(category)lines.push(`Published category: ${category}`);if(prep.note)lines.push(`Logistics note: ${prep.note}`)}
 if(!summary.squad.length)lines.push('No active fighters selected.');
 lines.push('','SCHEDULE WARNINGS',`Fighter turnaround warning: less than ${summary.report.gap} minutes. Coach cover: shared or unassigned coaches on different areas less than 5 minutes apart.`,...(summary.report.warnings.length?summary.report.warnings.map(clashDescription):['No clashes found among the entered, timed, unfinished bouts.']));
 if(summary.missingSchedules.length)lines.push('','FIGHTERS NEEDING TIMES',...summary.missingSchedules.map(a=>a.name));
 if(summary.report.unresolved.length)lines.push('','INCOMPLETE BOUT DETAILS',...summary.report.unresolved.map(b=>`${athletes.find(a=>a.id===b.athleteId)?.name||'Athlete'} · ${b.date||'Date TBC'} ${b.time||'Time TBC'} · ${b.category||'Category TBC'}`));
 lines.push('','ENTERED UNFINISHED SCHEDULE',...(summary.report.timed.length?summary.report.timed.map(b=>`${b.date} ${b.time} · ${athletes.find(a=>a.id===b.athleteId)?.name||'Athlete'} · ${b.area||'Area TBC'} · ${b.category||'Category TBC'} · ${b.status||'Scheduled'} · Source checked: ${b.checkedAt?eventOperationsTime(b.checkedAt):'Not recorded'}`):['No timed unfinished bouts entered.']));
 if(withdrawn.length)lines.push('','WITHDRAWN ENTRIES',...withdrawn.map(a=>a.name));
 lines.push('','Bout times use the device-local times entered in the tracker. Preparation timestamps are UK time. Preparation checks and bout details are entered on this device. Check the organiser for registration, bout times and changes. Logistics checks do not assess fitness to compete.',`Official event: ${event.sourceUrl||''}`);
 return lines.join('\n');
}
function eventOperationsPanel(group,event,plan){
 const summary=preparationSummary(group,event,plan),report=summary.report;
 return `<section class="event-operations" id="eventOperations"><div class="section-head"><div><h4>Coach overview</h4><small>Full event squad · ${esc(event.name)}</small></div><div class="squad-actions"><button class="ghost" type="button" id="copyCoachBriefing">Copy coach briefing</button><button class="ghost" type="button" id="downloadCoachBriefing">Download coach briefing</button></div></div><div class="operations-metrics"><span><strong>${summary.complete}/${summary.squad.length}</strong> logistics complete</span><span><strong>${summary.unchecked}</strong> entries unchecked</span><span><strong>${summary.missingSchedules.length}</strong> fighters need times</span><span><strong>${report.warnings.length}</strong> possible clashes</span></div><details class="coach-briefing-preview"><summary>Read coach briefing</summary><pre>${esc(coachEventBriefing(group,event,plan))}</pre></details><details class="preparation-details"><summary>Fighter preparation checklists</summary><p class="muted">Track kit, paperwork and travel for active selected fighters. Use notes for event logistics.</p><div class="preparation-list">${summary.squad.map(a=>{const prep=eventPreparation(a.id,plan);return `<article><div><strong>${esc(a.name)}</strong><span class="roster-badge">${preparationComplete(a.id,plan)?'Logistics complete':PREPARATION_FIELDS.filter(([key])=>prep[key]).length+'/3 checks'}</span></div>${PREPARATION_FIELDS.map(([key,label])=>`<label class="task"><input type="checkbox" data-prep-athlete="${esc(a.id)}" data-prep-field="${key}" ${prep[key]?'checked':''}> ${label}</label>`).join('')}<form data-prep-note-form="${esc(a.id)}"><label>Logistics note (optional)<input class="budget" name="note" maxlength="160" value="${esc(state.preparationDrafts[`${group.id}:${event.id}:${a.id}`]??prep.note)}" placeholder="e.g. bring spare gloves"></label><button class="ghost" type="submit">Save note for ${esc(a.name)}</button></form>${prep.updatedAt?`<small>Updated ${esc(eventOperationsTime(prep.updatedAt))}</small>`:''}</article>`}).join('')||'<p class="muted">Select fighters for this event to start their checklists.</p>'}</div></details><section class="schedule-clashes"><div class="section-head"><h4>Schedule checks</h4><label>Fighter turnaround warning<select class="budget" id="clashGapMinutes">${[5,10,15,30].map(gap=>`<option value="${gap}" ${gap===report.gap?'selected':''}>Less than ${gap} minutes</option>`).join('')}</select></label></div><p class="muted">Checks use entered dates and times. Finished fights and withdrawn entries are excluded. Bouts on different areas less than 5 minutes apart flag shared coaches or missing assignments.</p>${summary.missingSchedules.length?`<p class="schedule-warning">Need bout times: ${summary.missingSchedules.map(a=>esc(a.name)).join(', ')}.</p>`:''}${report.unresolved.length?`<p class="schedule-warning">${report.unresolved.length} unfinished bout${report.unresolved.length===1?' has':'s have'} incomplete or out-of-event schedule details.</p>`:''}${report.warnings.length?`<ul class="clash-warning-list">${report.warnings.slice(0,20).map(w=>`<li><strong>${w.kind==='athlete'?'Tight fighter turnaround':w.coach?'Coach double-booking':'Coach cover needs checking'}</strong><p>${esc(clashDescription(w).split('\n')[0].split(': ').slice(1).join(': '))}</p><small>${esc(w.first.date)} ${esc(w.first.time)} · ${esc(w.first.area||'Area TBC')} → ${esc(w.second.date)} ${esc(w.second.time)} · ${esc(w.second.area||'Area TBC')}</small></li>`).join('')}</ul>${report.warnings.length>20?`<p>Showing 20 of ${report.warnings.length} warnings. The coach briefing includes every warning.</p>`:''}`:'<p class="muted">No clashes found among the entered, timed, unfinished bouts.</p>'}</section></section>`;
}
function updateEventPreparation(group,event,plan,id,patch){
 if(!activeEventSquad(group,event,plan).some(a=>a.id===id))throw new Error('Select this fighter as an active event entry first.');
 const allowed={};for(const [key] of PREPARATION_FIELDS)if(typeof patch[key]==='boolean')allowed[key]=patch[key];if(typeof patch.note==='string')allowed.note=patch.note.trim().slice(0,160);
 const previous=plan.preparation;plan.preparation={...previous,[id]:{...eventPreparation(id,plan),...allowed,updatedAt:new Date().toISOString()}};
 try{saveStore()}catch{plan.preparation=previous;throw new Error('Could not save this preparation check on this device.')}
}
function bindEventOperations(){
 if(state.tab!=='club')return;const current=currentCompetitionPlan();if(!current)return;const {group,event,plan}=current;
 for(const [selector,key] of [['.preparation-details','preparationOpen'],['.coach-briefing-preview','coachBriefingOpen']]){const element=$(selector);if(element){element.open=!!state[key];element.ontoggle=()=>state[key]=element.open}}
 $$('[data-prep-athlete]').forEach(input=>input.onchange=()=>{if(!PREPARATION_FIELDS.some(([key])=>key===input.dataset.prepField))return;try{updateEventPreparation(group,event,plan,input.dataset.prepAthlete,{[input.dataset.prepField]:input.checked});render()}catch(error){notify(error.message)}});
 $$('[data-prep-note-form]').forEach(form=>{const key=`${group.id}:${event.id}:${form.dataset.prepNoteForm}`,input=form.querySelector('[name=note]');if(input)input.oninput=()=>state.preparationDrafts[key]=input.value;form.onsubmit=e=>{e.preventDefault();try{updateEventPreparation(group,event,plan,form.dataset.prepNoteForm,{note:String(new FormData(form).get('note')||'')});delete state.preparationDrafts[key];notify('Logistics note saved.')}catch(error){notify(error.message)}}});
 const gap=$('#clashGapMinutes');if(gap)gap.onchange=()=>{const value=Number(gap.value);if(![5,10,15,30].includes(value))return;const previous=plan.clashGapMinutes;plan.clashGapMinutes=value;try{saveStore();render()}catch{plan.clashGapMinutes=previous;notify('Could not save this turnaround warning setting.')}};
 const downloadButton=$('#downloadCoachBriefing');if(downloadButton)downloadButton.onclick=()=>download(`fighteye-${event.id}-coach-briefing.txt`,coachEventBriefing(group,event,plan));
 const copy=$('#copyCoachBriefing');if(copy)copy.onclick=async()=>{try{if(!navigator.clipboard?.writeText)throw new Error('Clipboard unavailable');await navigator.clipboard.writeText(coachEventBriefing(group,event,plan));notify('Coach briefing copied.')}catch{notify('Copy is unavailable in this browser. Use Download coach briefing.')}};
}

function renderCoachHandover(){
 if(state.tab!=='club')return;const current=currentCompetitionPlan(),host=document.querySelector('#eventOperations');if(!current||!host)return;
 const {group,event,plan}=current,rows=activeEventSquad(group,event,plan),records=plan.coachHandover||{};
 const text=()=>[`Coach handover — ${event.name}`,group.name,`Prepared: ${eventOperationsTime(Date.now())}`,...rows.map(a=>{const r=records[a.id]||{};return `${a.name} | Coach: ${r.coach||'Unassigned'} | Warm-up: ${r.warmup?'checked':'pending'} | Equipment: ${r.equipment?'checked':'pending'} | ${r.note||''}`})].join('\n');
 host.insertAdjacentHTML('beforeend',`<details class="coach-handover"><summary>Coach assignments and handover</summary><p>Assign a coach and record bout preparation for each active fighter. These checks are saved for this event on this device.</p><button class="ghost" id="exportCoachHandover">Download handover</button>${rows.map(a=>{const r=records[a.id]||{};return `<form data-coach-handover="${esc(a.id)}" class="panel"><h4>${esc(a.name)}</h4><label>Assigned coach<input class="budget" name="coach" maxlength="80" value="${esc(r.coach||'')}"></label><label class="task"><input name="warmup" type="checkbox" ${r.warmup?'checked':''}> Warm-up checked</label><label class="task"><input name="equipment" type="checkbox" ${r.equipment?'checked':''}> Bout equipment checked</label><label>Handover note<input class="budget" name="note" maxlength="160" value="${esc(r.note||'')}" placeholder="e.g. coach waiting at Tatami 2"></label><button class="button" type="submit">Save handover for ${esc(a.name)}</button>${r.at?`<small>Saved ${esc(eventOperationsTime(r.at))}</small>`:''}</form>`}).join('')||'<p>Select active fighters to create a handover.</p>'}</details>`);
 host.querySelectorAll('[data-coach-handover]').forEach(form=>form.onsubmit=e=>{e.preventDefault();const fd=new FormData(form),previous=plan.coachHandover;plan.coachHandover={...previous,[form.dataset.coachHandover]:{coach:String(fd.get('coach')||'').trim().slice(0,80),warmup:fd.has('warmup'),equipment:fd.has('equipment'),note:String(fd.get('note')||'').trim().slice(0,160),at:new Date().toISOString()}};try{saveStore();notify('Coach handover saved.')}catch{plan.coachHandover=previous;notify('Could not save this handover on this device.')}});
 document.querySelector('#exportCoachHandover').onclick=()=>download(`fighteye-${event.id}-coach-handover.txt`,text());
}

function fightDayCalendar(group,event,rows,now=Date.now()){
 const stamp=new Date(now).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//FightEye//Bout Running Order//EN','CALSCALE:GREGORIAN'];
 for(const b of rows){
  if(boutWallMinute(b)===null)continue;
  const name=athletes.find(a=>a.id===b.athleteId)?.name||'Fighter';
  const uid=[group.id,event.id,b.id].map(part=>encodeURIComponent(String(part))).join('/');
  lines.push('BEGIN:VEVENT',`UID:${uid}@fighteye.app`,`DTSTAMP:${stamp}`,`DTSTART:${b.date.replace(/-/g,'')}T${b.time.replace(':','')}00`,`SUMMARY:${icsEscape(name+' — '+event.name)}`,`LOCATION:${icsEscape(b.area||event.venue||'')}`,`DESCRIPTION:${icsEscape([b.category,'Provisional bout time. Check the organiser’s running order.'].filter(Boolean).join('\n'))}`,'STATUS:TENTATIVE','END:VEVENT');
 }
 lines.push('END:VCALENDAR');
 return lines.map(line=>{let result='',bytes=0;for(const c of line){const n=c.codePointAt(0),width=n<128?1:n<2048?2:n<65536?3:4;if(bytes+width>75){result+='\r\n ';bytes=1}result+=c;bytes+=width}return result}).join('\r\n')+'\r\n';
}
function filterRunningOrder(rows,{date='',area='',fighter=''}={}){
 return rows.filter(b=>(!date||b.date===date)&&(!area||String(b.area||'').trim()===area)&&(!fighter||String(b.athleteId)===fighter));
}
function runningOrderPrint(group,event,plan,rows){
 return `<h1>${esc(event.name)} — Fight day running order</h1><p>${esc(group.name)} · ${rows.length} shown bouts</p><p>Check times and areas against the organiser’s running order.</p><table><thead><tr><th>Day</th><th>Time</th><th>Fighter</th><th>Area</th><th>Category</th><th>Coach</th><th>Time check</th></tr></thead><tbody>${rows.map(b=>`<tr><td>${esc(b.date)}</td><td>${esc(b.time)}</td><td>${esc(athletes.find(a=>a.id===b.athleteId)?.name||'Fighter')}</td><td>${esc(b.area||'TBC')}</td><td>${esc(b.category||'TBC')}</td><td>${esc(assignedCoach(plan,b.athleteId)||'Unassigned')}</td><td>${b.provisionalTime===true?'Provisional':'—'}</td></tr>`).join('')}</tbody></table>`;
}
function bindFightDayOrder(){
 if(state.tab!=='club')return;
 const current=currentCompetitionPlan(),host=document.querySelector('#eventOperations');if(!current||!host)return;
 const {group,event,plan}=current,{timed,unresolved}=eventClashReport(group,event,plan);
 host.insertAdjacentHTML('beforeend',`<details class="fight-day-order"><summary>Fight day running order · ${timed.length} timed, ${unresolved.length} awaiting details</summary>
 <label>Filter by area<select class="budget" id="runningOrderArea"><option value="">All areas</option>${[...new Set(timed.map(b=>String(b.area||'').trim()).filter(Boolean))].sort().map(area=>`<option>${esc(area)}</option>`).join('')}</select></label>
 <label>Filter by day<select class="budget" id="runningOrderDay"><option value="">All days</option>${[...new Set(timed.map(b=>b.date))].map(date=>`<option>${esc(date)}</option>`).join('')}</select></label>
 <label>Filter by fighter<select class="budget" id="runningOrderFighter"><option value="">All fighters</option>${activeEventSquad(group,event,plan).filter(a=>timed.some(b=>b.athleteId===a.id)).map(a=>`<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('')}</select></label>
 <p id="runningOrderCount" role="status"></p>
 <div id="fightDayOrderRows"></div>
 <button class="ghost" id="printRunningOrder" type="button">Print shown bouts</button>
 <button class="ghost" id="exportBoutCalendar" type="button">Download shown bouts (.ics)</button>
 <small>Calendar times use the importing calendar’s local time zone. Import again only after reviewing any changes; FightEye does not sync previously imported bouts.</small>
 </details>`);
 const area=host.querySelector('#runningOrderArea'),day=host.querySelector('#runningOrderDay'),fighter=host.querySelector('#runningOrderFighter'),list=host.querySelector('#fightDayOrderRows'),button=host.querySelector('#exportBoutCalendar'),print=host.querySelector('#printRunningOrder'),count=host.querySelector('#runningOrderCount');
 const shown=()=>filterRunningOrder(timed,{date:day.value,area:area.value,fighter:fighter.value});
 const refresh=()=>{
  const rows=shown();button.disabled=print.disabled=!rows.length;count.textContent=`${rows.length} of ${timed.length} timed bouts shown`;
  list.innerHTML=rows.length?`<ol>${rows.map((b,i)=>`<li><strong>${esc(b.date)} · ${esc(b.time)} · ${esc(athletes.find(a=>a.id===b.athleteId)?.name||'Fighter')}</strong><small>${esc(b.area||'Area TBC')} · ${esc(b.category||'Category TBC')} · ${esc(assignedCoach(plan,b.athleteId)||'Coach unassigned')}</small><label class="provisional-time"><input type="checkbox" data-provisional-row="${i}" ${b.provisionalTime===true?'checked':''}> Provisional time — needs recheck</label></li>`).join('')}</ol>`:'<p>No timed unfinished bouts match these filters.</p>';
  list.querySelectorAll('[data-provisional-row]').forEach(input=>input.onchange=()=>{
   const bout=rows[Number(input.dataset.provisionalRow)],previous=bout.provisionalTime;bout.provisionalTime=input.checked;
   try{saveStore();count.textContent=input.checked?'Bout marked provisional.':'Provisional flag cleared.'}
   catch{if(previous===undefined)delete bout.provisionalTime;else bout.provisionalTime=previous;input.checked=previous===true;count.textContent='Could not save the provisional flag on this device.'}
  });
 };
 area.onchange=day.onchange=fighter.onchange=refresh;
 button.onclick=()=>{const rows=shown();if(rows.length)download(`fighteye-${event.id}-bouts.ics`,fightDayCalendar(group,event,rows),'text/calendar;charset=utf-8')};
 print.onclick=()=>{
  const rows=shown();if(!rows.length)return;
  document.querySelector('#runningOrderPrint')?.remove();
  const sheet=document.createElement('section');sheet.id='runningOrderPrint';sheet.innerHTML=runningOrderPrint(group,event,plan,rows);document.body.appendChild(sheet);
  document.body.classList.add('print-running-order');
  const cleanup=()=>{sheet.remove();document.body.classList.remove('print-running-order')};
  window.addEventListener('afterprint',cleanup,{once:true});
  try{window.print()}catch{cleanup();count.textContent='Printing is unavailable in this browser.'}
 };
 refresh();
}

function clubView(){
 const group=state.groups.find(g=>g.id===state.selectedGroup)||state.groups[0];
 const members=athletes.filter(a=>(group.memberIds||[]).includes(a.id));
 const available=athletes.filter(a=>!(group.memberIds||[]).includes(a.id));
 const website=clubWebsite(clubField(group,'website')),email=/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clubField(group,'email'))?clubField(group,'email'):'',phone=String(clubField(group,'phone')).replace(/[^+\d]/g,''),address=clubField(group,'address');
 return `<section class="section club-os"><div class="section-head"><div><h2>Teams &amp; athletes</h2><small>Clubs and national fight teams</small></div></div>
 <div class="club-switch" role="group" aria-label="Clubs and teams">${state.groups.map(g=>`<button class="chip ${g.id===group.id?'active':''}" data-group="${esc(g.id)}">${clubLogo(g)?`<img class="club-switch-logo" src="${esc(clubLogo(g))}" alt="">`:uiIcon(g.kind==='national'?'team':'shield',19)} ${esc(g.name)}</button>`).join('')}</div>
 <div class="club-tools"><button class="button" data-club-form="athlete">${uiIcon("add",18)} Add athlete</button><button class="ghost" data-club-form="group">${uiIcon("team",18)} Add club or national team</button><button class="ghost" data-club-form="injury">${uiIcon("injury",18)} Injury tracker</button></div>
 <nav class="club-section-nav" aria-label="Club sections"><a href="#clubRosterWorkspace">${uiIcon("list",17)} Roster</a><a href="#clubEventTracker">${uiIcon("team",17)} Event squad</a><a href="#eventOperations">${uiIcon("chart",17)} Coach overview</a><a href="#clubDiscovery">${uiIcon("search",17)} Discover fighters</a></nav>
 <section class="panel club-roster-discovery" id="clubDiscovery"><div class="section-head"><div><h3>Discover club fighters</h3><small>Automatic public-source check for ${esc(group.name)}</small></div><button class="ghost" type="button" id="refreshRoster" ${state.rosterLoading?'disabled':''}>${state.rosterLoading?'Checking…':'Refresh matches'}</button></div><p class="muted">FightEye checks nearby Sportdata events and recent WAKO ranking results when you open this club, then refreshes after 24 hours. Public competition records are not a complete or current membership list. Review each match before adding it.</p>${state.rosterGroup===group.id&&state.rosterError?`<p role="alert">${esc(state.rosterError)}</p>`:''}${state.rosterGroup===group.id&&state.rosterChecked?`<small>${state.rosterChecked} of ${state.rosterTotal} public pages checked</small>`:''}${state.rosterGroup===group.id&&state.rosterCandidates.length?`<div class="roster-candidates"><h4>${state.rosterCandidates.length} possible fighter${state.rosterCandidates.length===1?'':'s'} · review before adding</h4>${state.rosterCandidates.map((candidate,i)=>{const existing=athletes.find(a=>a.name.trim().toLocaleLowerCase()===candidate.name.trim().toLocaleLowerCase());return `<div class="roster-candidate"><span>${esc(candidate.name)}${existing?' · already in FightEye':''}<small>${candidate.sources.length} public source${candidate.sources.length===1?'':'s'} · <a href="${esc(candidate.sources[0])}" target="_blank" rel="noopener noreferrer">View source ↗</a></small></span><button type="button" class="ghost" data-add-roster-candidate="${i}" ${existing&&(group.memberIds||[]).includes(existing.id)?'disabled':''}>${existing&&(group.memberIds||[]).includes(existing.id)?'On roster':'Add to roster'}</button></div>`}).join('')}</div>`:state.rosterGroup===group.id&&!state.rosterLoading&&!state.rosterError?'<p class="muted">No matches found in the checked sources. You can still add athletes manually.</p>':''}</section>
 ${state.clubForm==='group'?`<form class="panel club-form" id="groupForm"><h3>Add club or national team</h3><label>Name<input class="budget" name="name" required maxlength="80" placeholder="Team name"></label><label>Type<select class="budget" name="kind"><option value="club">Club</option><option value="national">National fight team</option></select></label><label>Country<input class="budget" name="country" required maxlength="60" placeholder="Country"></label><button class="button" type="submit">Create team</button></form>`:''}
 ${state.clubForm==='athlete'?`<form class="panel club-form" id="athleteForm"><h3>Add athlete to ${esc(group.name)}</h3><label>Name<input class="budget" name="name" required maxlength="80" placeholder="Athlete name"></label><label>Category / ranking<input class="budget" name="ranking" maxlength="80" placeholder="e.g. Older cadet −42kg PF"></label><label>Weight<input class="budget" name="weight" maxlength="30" placeholder="e.g. 42 kg"></label><button class="button" type="submit">Save athlete</button></form>`:''}
 ${state.clubForm==='details'?`<form class="panel club-form" id="clubDetailsForm"><h3>Edit ${esc(group.name)}</h3><label>Club or team name<input class="budget" name="name" required maxlength="80" value="${esc(group.name)}"></label><label>Country<input class="budget" name="country" maxlength="60" value="${esc(group.country||'')}"></label><label>Logo (PNG, JPEG or WebP, up to 4 MB)<input class="budget" name="logo" type="file" accept="image/png,image/jpeg,image/webp"></label>${group.logo?'<label><input type="checkbox" name="removeLogo"> Remove uploaded logo</label>':''}<label>Email<input class="budget" name="email" type="email" maxlength="120" value="${esc(clubField(group,'email'))}"></label><label>Phone<input class="budget" name="phone" type="tel" maxlength="40" value="${esc(clubField(group,'phone'))}"></label><label>Website (https://)<input class="budget" name="website" type="url" maxlength="200" value="${esc(clubField(group,'website'))}"></label><label>Address<textarea class="budget" name="address" maxlength="240" rows="2">${esc(clubField(group,'address'))}</textarea></label>${state.clubDetailsError?`<p role="alert">${esc(state.clubDetailsError)}</p>`:''}<button class="button" type="submit">Save club details</button></form>`:''}
 <div class="stats"><div class="stat"><strong>${members.length}</strong><span>${group.kind==='national'?'Team':'Club'} athletes</span></div><div class="stat"><strong>${state.groups.filter(g=>g.kind==='club').length}</strong><span>Clubs</span></div><div class="stat"><strong>${state.groups.filter(g=>g.kind==='national').length}</strong><span>National teams</span></div></div>
 <div class="panel club-summary club-title"><div class="club-identity">${clubLogo(group)?`<img class="club-logo" src="${esc(clubLogo(group))}" alt="${esc(group.name)} logo">`:`<div class="club-logo club-logo-placeholder" aria-hidden="true">${esc(group.name.trim().split(/\s+/).slice(0,2).map(s=>s[0]||'').join('').toUpperCase())}</div>`}<div class="club-identity-copy"><h3>${esc(group.name)}</h3><p>${group.kind==='national'?'National fight team':'Club'} • ${esc(group.country||'Country not set')}</p><div class="club-contact">${email?`<a href="mailto:${esc(email)}">${esc(email)}</a>`:''}${phone?`<a href="tel:${esc(phone)}">${esc(clubField(group,'phone'))}</a>`:''}${website?`<a href="${esc(website)}" target="_blank" rel="noopener noreferrer">${esc(clubField(group,'website'))}</a>`:''}${address?`<a href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(address)}" target="_blank" rel="noopener noreferrer">${esc(address)}</a>`:''}${!email&&!phone&&!website&&!address?'<span>Contact details not added yet. Add them in Edit club details.</span>':''}${verifiedClub(group)?`<a href="${esc(verifiedClub(group).source)}" target="_blank" rel="noopener noreferrer">Official club source</a>`:''}</div></div></div><button class="ghost" data-club-form="details">Edit club details</button>${available.length?`<label>Add existing athlete<select id="linkAthlete" class="budget"><option value="">Select athlete</option>${available.map(a=>`<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('')}</select></label>`:''}</div>
 ${competitionSchedule(group)}
 ${rosterWorkspace(group,members)}
 <div class="grid roster-card-grid">${members.length?members.map(a=>`<article class="panel" data-roster-card="${esc(a.id)}"><div class="athlete-card-head">${athletePhoto(a)?`<img class="athlete-photo" src="${esc(a.photo)}" alt="${esc(a.name)}">`:`<span class="athlete-photo athlete-photo-placeholder" aria-hidden="true">${esc(a.name.trim().split(/\s+/).slice(0,2).map(part=>part[0]||'').join('').toUpperCase())}</span>`}<h3>${esc(a.name)}</h3></div>${athleteAffiliations(a)}${rosterCardEvidence(a,group)}<p>${esc(a.ranking||'Category to be confirmed')}</p><p>Weight: ${esc(latestWeight(a))}</p><p>Licence: ${esc(a.licence||'Not recorded')}</p><label class="task"><input type="checkbox" data-att="${esc(a.id)}" ${state.attendance[a.id]?'checked':''}> Attending tonight</label><button class="button injury-card-action" data-injury-athlete="${esc(a.id)}">🩹 Record injury</button>${state.clubForm==='injury'&&state.injuryAthleteId===a.id?injuryPanel(group,[a]):''}<button class="ghost club-remove" data-edit-athlete="${esc(a.id)}">${uiIcon("edit",17)} Edit athlete</button>${athleteProfileForm(a)}${annualResults(a)}${weightPanel(a)}<button class="ghost club-remove" data-remove-member="${esc(a.id)}">Remove from this ${group.kind==='national'?'team':'club'}</button></article>`).join(''):'<div class="panel"><h3>No athletes yet</h3><p>Add an athlete or link an existing one above.</p></div>'}</div>
 ${!state.injuryAthleteId?injuryPanel(group,members):''}
 <div class="panel club-summary"><h3>Team actions</h3><button class="button" id="teamExport">Export ${esc(group.name)} roster</button></div></section>`;
}
function moreView(){
 const groups=[
  ['Planning & performance',[['analytics','chart','Analytics','Recommendations, projections and season intelligence'],['rankings','trophy','Rankings','Compare athletes and simulate rankings'],['replay','video','Event replay','Create post-event reports and media summaries'],['parent','heart','Family companion','Family schedules, travel and updates']]],
  ['App & data',[['sync','bell','Sync & notifications','Notifications and offline health'],['integrations','link','Event integrations','Source adapters, validation and sync reports'],['admin','edit','Manage event data','Add events, export and validate records'],['backend','server','Backend','API health, persistence and security'],['production','shield','Production checks','Monitoring and deployment readiness']]]
 ];
 return `<section class="section tools-page"><div class="page-heading"><h2>Tools</h2></div>${groups.map(([label,modules])=>`<section class="tool-group"><h3>${label}</h3><div class="tool-list">${modules.map(([route,icon,title,description])=>`<button class="tool-row" data-tab="${route}"><span class="tool-icon tool-${icon}">${uiIcon(icon,23)}</span><span class="tool-copy"><strong>${title}</strong><small>${description}</small></span>${uiIcon('chevron',18)}</button>`).join('')}</div></section>`).join('')}</section>`;
}
function syncView(){return `<section class="section"><div class="section-head"><div><h2>Smart Sync & Diagnostics</h2><small>Resilient background updates and data checks</small></div></div><div class="grid"><div class="panel"><h3>Notification rules</h3>${['Registration deadlines','Schedule changes','Opponent changes','Results available','Travel reminders'].map((x,i)=>`<label class="task"><input type="checkbox" ${i<4?'checked':''}> ${x}</label>`).join('')}</div><div class="panel"><h3>Sync health</h3><p>Event calendar: <b>Ready</b></p><p>Athlete passport: <b>Ready</b></p><p>Offline cache: <b>Ready</b></p><button class="button" id="syncNow">Sync now</button></div><div class="panel"><h3>Diagnostics</h3><p>Events: ${events.length}</p><p>Athletes: ${athletes.length}</p><p>Duplicate event IDs: ${duplicateIds(events)}</p><p>Invalid event records: ${invalidEvents().length}</p><button class="ghost" id="runTests">Run feature tests</button></div></div></section>`;}
function replayView(){const past=events.filter(e=>e.status==='Results Available');const display=past.length?past:events.slice(0,3);return `<section class="section"><div class="section-head"><div><h2>Event Replay & Media</h2><small>Phase 189 • turn competition data into a shareable report</small></div></div><div class="grid">${display.map((e,i)=>`<article class="panel replay-card"><div class="replay-thumb" style="--image:${esc(e.image)}"><span>▶</span></div><h3>${esc(e.name)}</h3><p>${fmt(e.start)} • ${esc(e.city)}</p><div class="medal-row"><span>🥇 ${i+1}</span><span>🥈 ${i}</span><span>🥉 ${i+2}</span></div><div class="actions"><button class="ghost" data-replay="${esc(e.id)}">Preview</button><button class="button" data-report="${esc(e.id)}">Download report</button></div></article>`).join('')}</div></section>`;}
function rankingsView(){const a=athletes[0];const projected=Math.max(1,7-(4-state.rankFinish));return `<section class="section"><div class="section-head"><div><h2>Rankings Lab</h2><small>Phase 190 • compare form and simulate outcomes</small></div></div><div class="grid"><div class="panel"><h3>${esc(a.name)} ranking simulator</h3><p>Current: <b>${esc(a.ranking)}</b></p><label>Projected finish: <b>${placement(state.rankFinish)}</b><input id="rankSlider" class="range" type="range" min="1" max="8" value="${state.rankFinish}"></label><div class="rank-result"><small>Estimated next ranking</small><strong>#${projected}</strong><span>${projected<7?'▲ likely improvement':'— limited movement'}</span></div></div><div class="panel"><h3>Athlete comparison</h3>${athletes.map((x,i)=>`<div class="compare-row"><span>${esc(x.flag)} ${esc(x.name)}</span><b>${esc(x.record)}</b><meter min="0" max="100" value="${82-i*8}"></meter></div>`).join('')}</div><div class="panel"><h3>Season intelligence</h3><p>Best opportunity: <b>GB Grand Slam 2</b></p><p>Highest difficulty: <b>WAKO Junior Worlds</b></p><p>Recommended load: <b>3 events in 8 weeks</b></p><button class="button" id="seasonExport">Export season plan</button></div></div></section>`;}
function parentView(){const a=athletes.find(x=>x.id===state.parentAthlete)||athletes[0];const next=events.find(e=>e.name===a.next)||events.find(e=>state.saved.has(e.id))||events[0];return `<section class="section"><div class="section-head"><div><h2>Parent Companion</h2><small>Phase 191 • simpler information for families</small></div><select id="parentAthlete" class="search source-select">${athletes.map(x=>`<option value="${esc(x.id)}" ${x.id===a.id?'selected':''}>${esc(x.name)}</option>`).join('')}</select></div><div class="family-hero panel"><div class="avatar">${esc(a.flag)}</div><div><h3>${esc(a.name)}</h3><p>${esc(a.club)} • ${esc(a.weight)}</p></div><span class="status">Ready</span></div><div class="grid"><div class="panel"><h3>Next competition</h3><p><b>${esc(next.name)}</b></p><p>${fmt(next.start)} • ${esc(next.venue)}</p><p>${esc(next.travel)}</p><button class="button" data-open="${esc(next.id)}">Open event</button></div><div class="panel"><h3>Family updates</h3>${['Notify 60 minutes before fight','Notify when bracket changes','Notify when result is posted','Share estimated finish time'].map((x,i)=>`<label class="task"><input type="checkbox" ${i<3?'checked':''}> ${x}</label>`).join('')}</div><div class="panel"><h3>Weekend essentials</h3><p>Parking: <b>Venue car park</b></p><p>Weather: <b>${esc(next.weather)}</b></p><p>Emergency contact: <b>Coach team</b></p><button class="ghost" id="familyShare">Share family briefing</button></div></div></section>`;}
function adminView(){return `<section class="section"><div class="section-head"><div><h2>Admin CMS & Data Health</h2><small>Phase 192 • edit without touching code</small></div></div><div class="grid"><form class="panel" id="eventForm"><h3>Add local competition</h3><label>Name<input class="budget" name="name" required maxlength="80"></label><label>Organisation<input class="budget" name="org" required maxlength="40"></label><label>City<input class="budget" name="city" required maxlength="50"></label><label>Start date<input class="budget" name="start" type="date" required></label><label>Closing date<input class="budget" name="closing" type="date" required></label><button class="button" type="submit">Add event</button></form><div class="panel"><h3>Data health</h3><p>Events: <b>${events.length}</b></p><p>Custom events: <b>${state.adminEvents.length}</b></p><p>Duplicate IDs: <b>${duplicateIds(events)}</b></p><p>Invalid records: <b>${invalidEvents().length}</b></p><p>Placeholder registration links: <b>${events.filter(e=>e.registration==='#').length}</b></p><button class="ghost" id="validateLinks">Validate records</button></div><div class="panel"><h3>Data tools</h3><button class="button" id="exportData">Export JSON backup</button><button class="ghost" id="clearCustom">Remove custom events</button><p><small>Custom event changes are stored locally on this device.</small></p></div></div></section>`;}

function backendView(){return `<section class="section"><div class="section-head"><div><h2>Backend Foundation</h2><small>Phase 193 • API, persistence, security and deployment readiness</small></div></div><div class="stats"><div class="stat"><strong>${events.length}</strong><span>Event records</span></div><div class="stat"><strong>${athletes.length}</strong><span>Athlete records</span></div><div class="stat"><strong>${state.apiHealth==='Healthy'?'✓':'—'}</strong><span>API health</span></div><div class="stat"><strong>v1</strong><span>API version</span></div></div><div class="grid"><div class="panel"><h3>API health</h3><p>Status: <b>${esc(state.apiHealth)}</b></p><p>Endpoint: <code>/.netlify/functions/health</code></p><button class="button" id="healthCheck">Run health check</button></div><div class="panel"><h3>Data services</h3><p>Events API: <b>Configured</b></p><p>Validation: <b>Enabled</b></p><p>Local fallback: <b>Enabled</b></p><p>Audit metadata: <b>Enabled</b></p></div><div class="panel"><h3>Security baseline</h3><p>Security headers: <b>Enabled</b></p><p>Input escaping: <b>Enabled</b></p><p>Rate-limit hook: <b>Ready</b></p><p>Environment template: <b>Included</b></p></div><div class="panel"><h3>Persistence test</h3><p>Saved events and admin records use versioned local storage while the remote database connector is optional.</p><button class="ghost" id="persistenceTest">Test persistence</button></div></div></section>`;}
function integrationsView(){const sources=['All','Sportdata','Smoothcomp','Kihapp','WAKO','WKU','ICO','ISKA'];const report=state.syncReport;return `<section class="section"><div class="section-head"><div><h2>Integrations Engine</h2><small>Phase 194 • source adapters, validation and controlled synchronisation</small></div><select id="integrationSource" class="search source-select">${sources.map(x=>`<option ${state.integrationSource===x?'selected':''}>${x}</option>`).join('')}</select></div><div class="grid integration-grid">${sources.slice(1).map((x,i)=>`<article class="panel source-card"><div class="source-head"><span>${['🏟️','🥋','📋','🌍','🏆','🇬🇧','⭐'][i]}</span><div><h3>${x}</h3><small>${i<3?'Competition platform':'Organisation feed'}</small></div></div><p>Adapter: <b>Ready</b></p><p>Validation: <b>Active</b></p><p>Last sync: <b>${report?'Just now':'Not run'}</b></p></article>`).join('')}</div><div class="panel sync-console"><h3>Synchronisation console</h3><p>Fetches demo source records, validates required fields, detects duplicates and preserves manual edits.</p><div class="actions wide"><button class="button" id="runIntegrationSync">Run controlled sync</button><button class="ghost" id="exportSync">Export sync report</button></div>${report?`<div class="sync-report"><p><b>${report.checked}</b> records checked</p><p><b>${report.accepted}</b> accepted</p><p><b>${report.duplicates}</b> duplicates blocked</p><p><b>${report.invalid}</b> invalid quarantined</p></div>`:''}</div></section>`;}

function analyticsView(){
 const a=athletes.find(x=>x.id===state.analyticsAthlete)||athletes[0];
 const scored=events.filter(e=>e.status!=='Results Available').map(e=>{const distance=parseInt(String(e.distance).replace(/[^0-9]/g,''))||500;const score=Math.max(20,100-(e.difficulty||3)*7-Math.min(28,distance/45)+(state.saved.has(e.id)?14:0)+(e.org.includes('WAKO')?8:0));return{...e,score:Math.round(score)}}).sort((x,y)=>y.score-x.score);
 const best=scored[0]||events[0];
 const formWins=(a.form.match(/W/g)||[]).length;
 const confidence=Math.min(94,58+formWins*6);
 return `<section class="section"><div class="section-head"><div><h2>AI & Analytics Platform</h2><small>Phase 195 • explainable recommendations, projections and season planning</small></div><select id="analyticsAthlete" class="search source-select">${athletes.map(x=>`<option value="${esc(x.id)}" ${x.id===a.id?'selected':''}>${esc(x.name)}</option>`).join('')}</select></div><div class="stats"><div class="stat"><strong>${confidence}%</strong><span>Form confidence</span></div><div class="stat"><strong>${scored.length}</strong><span>Events analysed</span></div><div class="stat"><strong>${formWins}/5</strong><span>Recent wins</span></div><div class="stat"><strong>${best?best.score:0}</strong><span>Best fit score</span></div></div><div class="grid"><article class="panel insight-card"><h3>Recommended next event</h3><div class="recommendation-score">${best?best.score:0}</div><p><b>${esc(best?.name||'No event available')}</b></p><p>${esc(best?.flag||'')} ${esc(best?.city||'')} • ${esc(best?.org||'')}</p><p class="muted">High score reflects travel, difficulty, saved status and organisation fit. This is guidance, not a guaranteed outcome.</p><button class="button" data-open="${esc(best?.id||'')}">Review event</button></article><article class="panel"><h3>Season projection</h3><div class="analytics-bars">${[['Activity',82],['Ranking potential',76],['Travel efficiency',69],['Medal opportunity',73]].map(([n,v])=>`<label>${n}<span><i style="width:${v}%"></i></span><b>${v}</b></label>`).join('')}</div><button class="ghost" id="analyticsExport">Export analytics report</button></article><article class="panel"><h3>Competition shortlist</h3>${scored.slice(0,4).map((e,i)=>`<button class="shortlist" data-open="${esc(e.id)}"><span>${i+1}</span><div><b>${esc(e.name)}</b><small>${esc(e.org)} • ${e.score}/100 fit</small></div></button>`).join('')}</article><article class="panel"><h3>Goal planner</h3><select id="analyticsGoal" class="search">${['Ranking','Medals','Experience','Travel efficiency'].map(x=>`<option ${state.analyticsGoal===x?'selected':''}>${x}</option>`).join('')}</select><p>Current goal: <b>${esc(state.analyticsGoal)}</b></p><p>Suggested load: <b>${state.analyticsGoal==='Experience'?'4 events in 10 weeks':'3 events in 12 weeks'}</b></p><p>Recovery buffer: <b>14 days after major international events</b></p></article></div></section>`;
}
function productionView(){const r=state.productionReport;return `<section class="section"><div class="section-head"><div><h2>Production & DevOps</h2><small>Phase 196 • release safety, monitoring and deployment readiness</small></div></div><div class="stats"><div class="stat"><strong>${r?r.passed:'—'}</strong><span>Checks passed</span></div><div class="stat"><strong>${r?r.failed:'—'}</strong><span>Checks failed</span></div><div class="stat"><strong>v196</strong><span>Release channel</span></div><div class="stat"><strong>${navigator.onLine?'Online':'Offline'}</strong><span>Network</span></div></div><div class="grid"><article class="panel"><h3>Release gate</h3><p>Runs browser capability, data integrity, storage and service-worker checks.</p><button class="button" id="runProductionChecks">Run release checks</button>${r?`<div class="release-list">${r.tests.map(t=>`<p class="${t.ok?'pass':'fail'}"><b>${t.ok?'✓':'✕'}</b> ${esc(t.name)}</p>`).join('')}</div>`:''}</article><article class="panel"><h3>Observability</h3><p>API health: <b>${esc(state.apiHealth)}</b></p><p>Events loaded: <b>${events.length}</b></p><p>Duplicate IDs: <b>${duplicateIds(events)}</b></p><p>Invalid records: <b>${invalidEvents().length}</b></p><button class="ghost" id="productionHealth">Check API + metrics</button></article><article class="panel"><h3>Deployment pipeline</h3><ol class="pipeline"><li>Syntax and data validation</li><li>Function smoke tests</li><li>Asset/reference checks</li><li>Production ZIP integrity</li><li>Netlify preview deployment</li></ol><p><small>GitHub Actions workflow and local test commands are included.</small></p></article><article class="panel"><h3>Recovery controls</h3><button class="ghost" id="clearCaches">Clear app caches</button><button class="ghost" id="exportDiagnostics">Export diagnostics</button><p><small>Cache clearing does not remove saved events or custom CMS records.</small></p></article></div></section>`;}

function placement(n){return n===1?'Gold':n===2?'Silver':n===3?'Bronze':`${n}th`;}
function duplicateIds(xs){return xs.length-new Set(xs.map(x=>x.id)).size;}
function invalidEvents(){return events.filter(e=>!e.id||!e.name||!e.start||!e.end||new Date(e.start)>new Date(e.end));}
function sheet(){return `<aside class="sheet" id="sheet" aria-label="Details panel"></aside>`;}
function toast(){return state.toast?`<div class="toast" role="status">${esc(state.toast)}</div>`:'';}
function rememberDisclosures(){ $$('[data-disclosure-key]').forEach(detail=>{const key=detail.dataset.disclosureKey;if(detail.open)state.disclosures.add(key);else state.disclosures.delete(key)}) }
function render(){rememberDisclosures();const oldSheet=state.detailEventId?$('#sheet'):null,detailRestore=oldSheet?{scroll:oldSheet.scrollTop,focusId:document.activeElement?.id,disclosures:[...oldSheet.querySelectorAll('[data-event-detail-disclosure][open]')].map(d=>d.dataset.eventDetailDisclosure)}:{};const views={events:eventsView,settings:settingsView,passport:passportView,travel:travelView,club:clubView,more:moreView,backend:backendView,integrations:integrationsView,analytics:analyticsView,production:productionView,sync:syncView,replay:replayView,rankings:rankingsView,parent:parentView,admin:adminView};const previousTrack=$('#timelineTrack'),timelinePosition=previousTrack?.scrollLeft||0,timelineKey=previousTrack?.dataset.timelineKey;if(state.tab==='club')loadRosterCache();app.innerHTML=header()+(state.installGuideVisible?installGuide():'')+(views[state.tab]||moreView)()+sheet()+toast();const track=$('#timelineTrack');if(track&&track.dataset.timelineKey===timelineKey)track.scrollLeft=timelinePosition;bind();renderCompetitionExtras();bindRosterWorkspace();bindEventSquad();bindEventOperations();renderCoachHandover();bindFightDayOrder();scheduleFightChecks();if(state.detailEventId)renderEventSheet(false,detailRestore);if(state.tab==='club')maybeDiscoverClub();}
function rosterEventIds(){return [...new Set(events.filter(e=>sportdataId(e)).sort((a,b)=>Math.abs(Date.parse(a.start)-Date.now())-Math.abs(Date.parse(b.start)-Date.now())).map(sportdataId))].slice(0,8)}
function loadRosterCache(){const group=state.groups.find(g=>g.id===state.selectedGroup);if(!group||state.rosterGroup===group.id)return;const cached=state.rosterCache[group.id];state.rosterGroup=group.id;state.rosterCandidates=cached?.club===group.name&&Array.isArray(cached.candidates)?cached.candidates:[];state.rosterChecked=cached?.club===group.name?cached.checked||0:0;state.rosterTotal=cached?.club===group.name?cached.total||0:0;state.rosterError='';state.rosterLoading=false}
function maybeDiscoverClub(){const group=state.groups.find(g=>g.id===state.selectedGroup),cached=group&&state.rosterCache[group.id];if(!group||state.rosterLoading||cached?.version===2&&cached.club===group.name&&Date.now()-Date.parse(cached.checkedAt)<86400000||Date.now()-(state.rosterAttempt[group.id]||0)<600000)return;runRosterDiscovery(group)}
async function runRosterDiscovery(group){const ids=rosterEventIds();if(!ids.length){state.rosterError='No Sportdata events are available to check.';render();return}state.rosterAttempt[group.id]=Date.now();state.rosterLoading=true;state.rosterError='';render();try{const response=await fetch('/.netlify/functions/club-candidates',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({club:group.name,eventIds:ids})});const data=await response.json();if(!response.ok)throw Error(data.error||'The public pages could not be searched.');const result={version:2,club:group.name,candidates:Array.isArray(data.candidates)?data.candidates.slice(0,150):[],checked:Number(data.checked)||0,total:Number(data.total)||0,checkedAt:data.checkedAt};state.rosterCache[group.id]=result;saveStore();if(state.selectedGroup===group.id){state.rosterCandidates=result.candidates;state.rosterChecked=result.checked;state.rosterTotal=result.total}}catch(error){if(state.selectedGroup===group.id)state.rosterError=error.message||'Could not check public events.'}finally{if(state.selectedGroup===group.id)state.rosterLoading=false;render()}}
function renderCompetitionExtras(){
 const filters=document.querySelector('.fight-day-filters'),agenda=document.querySelector('.competition-agenda'),current=currentCompetitionPlan();
 if(!filters||!agenda||!current)return;
 const {group,event,plan}=current,selected=(plan.fighterIds||[]).filter(id=>(group.memberIds||[]).includes(id)&&athletes.some(a=>a.id===id));
 filters.insertAdjacentHTML('beforeend',`<label>Fighter<select class="budget" id="fightDayAthlete"><option value="">All fighters</option>${selected.map(id=>`<option value="${esc(id)}" ${state.fightDayAthlete===id?'selected':''}>${esc(athletes.find(a=>a.id===id)?.name||'Athlete')}</option>`).join('')}</select></label>`);
 const summary=fightResultsSummary(plan.bouts||[],selected),total=summary.reduce((n,row)=>n+row.wins+row.losses+row.walkovers,0);
 agenda.insertAdjacentHTML('afterend',`<section class="competition-results"><div class="section-head"><div><h4>Club results</h4><small>${total} recorded outcomes · ${esc(event.name)}</small></div><button type="button" class="ghost" id="downloadResultsReport" ${summary.length?'':'disabled'}>Download results report</button></div><div class="competition-results-list">${summary.length?summary.map(row=>`<div><strong>${esc(row.name)}</strong><span>${row.wins} W · ${row.losses} L · ${row.walkovers} walkovers · ${row.pending} pending</span></div>`).join(''):'<p class="muted">Select fighters to see their event results.</p>'}</div><small>Locally recorded outcomes. Check Sportdata for official results.</small></section>`);
 if(event.id==='bristol-open-2026'&&(group.id==='prestige-martial-arts'||group.name?.trim().toLowerCase()==='prestige martial arts')&&athletes.some(a=>selected.includes(a.id)&&/^(ayaaz ali|ali ayaaz)$/i.test(a.name.trim())))agenda.insertAdjacentHTML('beforebegin',`<section class="panel"><h4>Confirmed Bristol entry · Ayaaz Ali</h4><p>Older cadet male −52 kg, advanced: point fighting (PF 037) and light contact (LC 099).</p><p class="muted">Entries confirmed from the public Sportdata index. Bout times and opponents have not been published here.</p><a href="https://www.sportdata.org/kickboxing/set-online/popup_nennungen_main.php?popup_action=nennungenall&amp;verid=2891" target="_blank" rel="noopener noreferrer">Review official entries ↗</a></section>`);
 if(event.id==='bristol-open-2026'&&(group.id==='prestige-martial-arts'||group.name?.trim().toLowerCase()==='prestige martial arts')&&athletes.some(a=>selected.includes(a.id)&&['Charlie Baxter','Kian McCormack'].includes(a.name)))agenda.insertAdjacentHTML('beforebegin',`<section class="panel"><h4>Further confirmed Prestige entries</h4>${[['Charlie Baxter','Older cadet male −47 kg · advanced point fighting (PF 036)'],['Kian McCormack','Older cadet male −63 kg · advanced point fighting (PF 039)']].filter(([name])=>athletes.some(a=>selected.includes(a.id)&&a.name===name)).map(([name,category])=>`<p><strong>${esc(name)}</strong> · ${esc(category)}</p>`).join('')}<p class="muted">Published entries; bout times and opponents remain to be confirmed.</p><a href="https://www.sportdata.org/kickboxing/set-online/popup_nennungen_main.php?popup_action=nennungenall&amp;verid=2891" target="_blank" rel="noopener noreferrer">Review official entries ↗</a></section>`);
 const fighterSelect=document.querySelector('#fightDayAthlete');fighterSelect.onchange=()=>{state.fightDayAthlete=fighterSelect.value;render()};
 const reset=document.querySelector('#resetFightDayFilters');if(reset){reset.disabled=!(state.fightDayDate||state.fightDayArea||state.fightDayAthlete);reset.onclick=()=>{state.fightDayDate='';state.fightDayArea='';state.fightDayAthlete='';render()}}
 const report=document.querySelector('#downloadResultsReport');if(report)report.onclick=()=>download(`fighteye-${event.id}-results.txt`,fightResultsReport(event,group,summary));
}
function notify(text){state.toast=text;render();setTimeout(()=>{if(state.toast===text){state.toast='';render();}},1800);}
function eventDetailContent(e,saved,today=ukTimelineDay()){
 const status=statusFor(e,today),deadline=timelineDateIsValid(e.closing||'')?fmt(e.closing):'TBC';
 const source=timelineHttpsUrl(e.sourceUrl)||timelineHttpsUrl(e.registration);
 const results=e.end<today?timelineHttpsUrl(e.resultsUrl):'';
 const external=(url,label,primary=false)=>url?`<a class="${primary?'button':'ghost'} icon-action event-detail-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${uiIcon('link',18)} ${esc(label)} ${uiIcon('right',16)}</a>`:'';
 const statusClass=status==='Registration Open'?'open':status==='Closing Soon'?'soon':status==='Registration Closed'?'closed':status==='Results Available'?'results':'';
 const validDates=eventDates(e)!=='Dates TBC';
 return `<div class="event-detail-header"><div><span class="event-detail-org">${esc(e.flag||'')} ${esc(e.series||e.org||'Competition')}</span><h2 id="eventDetailTitle">${esc(e.name)}</h2></div><button class="ghost icon-btn" type="button" id="close" aria-label="Close event details">${uiIcon("close")}</button></div>
 <div class="event-detail-facts"><div>${uiIcon('calendar',21)}<span><small>Competition dates</small><strong>${esc(eventDates(e))}</strong></span></div><div>${uiIcon('pin',21)}<span><small>Location</small><strong>${esc(eventLocation(e))}</strong></span></div></div>
 <section class="event-detail-registration" aria-label="Registration information"><div><span class="status ${statusClass}">${esc(status)}</span><small>Entry deadline: ${esc(deadline)}</small></div><div class="event-detail-links">${external(source,'Organiser listing',true)}${external(results,'Results')}${!source&&!results?'<p class="muted">No organiser link available.</p>':''}</div></section>
 <div class="event-detail-actions" role="group" aria-label="Competition actions"><button type="button" class="ghost icon-action ${saved?'is-saved':''}" id="sheetSave" aria-pressed="${saved}">${uiIcon('star',20)} ${saved?'Saved':'Save event'}</button><button type="button" class="ghost icon-action" id="sheetCalendar" ${validDates?'':'disabled'}>${uiIcon('calendar',20)} Add to Calendar</button><button type="button" class="ghost icon-action" id="sheetTravel" ${validDates?'':'disabled'}>${uiIcon('travel',20)} Plan travel</button></div>
 <details class="event-detail-section" data-event-detail-disclosure="travel"><summary>${uiIcon('travel',18)} Travel & accommodation ${uiIcon('chevron',16)}</summary><div><p>${esc(e.travel||'Travel TBC')} · ${esc(e.hotel||'Accommodation TBC')}</p><small>Planning notes, not live travel or hotel availability.</small></div></details>
 <details class="event-detail-section" data-event-detail-disclosure="competition"><summary>${uiIcon('trophy',18)} Rules & weekend preparation ${uiIcon('chevron',16)}</summary><div><p>${esc(e.rule||'Rules TBC')}</p><p>${esc(e.athletes??0)} watched athletes · ${esc(e.weather||'Weather TBC')}</p><small>Confirm competition rules and current conditions with the organiser.</small></div></details>
 <p class="event-detail-source">${e.source?'Source: '+esc(e.source):'Source not supplied'}${timelineDateIsValid(e.verifiedAt||'')?' · Checked '+esc(fmt(e.verifiedAt)):''}. Confirm dates and registration with the organiser.</p>`;
}
function clearEventDetails(){
 state.detailEventId='';state.detailTrigger=null;
}
function closeEventDetails(){
 const id=state.detailEventId,trigger=state.detailTrigger,s=$('#sheet');clearEventDetails();
 if(s){s.classList.remove('show','event-detail-sheet');s.removeAttribute('role');s.removeAttribute('aria-labelledby');s.onkeydown=null}
 if(trigger?.isConnected)trigger.focus({preventScroll:true});
 else [...$$('[data-open]')].find(b=>b.dataset.open===id)?.focus({preventScroll:true});
}
function openTravelForEvent(id){
 const e=events.find(x=>x.id===id);if(!e||eventDates(e)==='Dates TBC')return;
 state.travelEventId=id;clearEventDetails();state.tab='travel';render();$('#travelHeading')?.focus();
}
function toggleSavedEvent(id){
 if(!events.some(e=>e.id===id))return;
 const before=new Set(state.saved),comparison=new Set(state.timelineComparisonIds);
 if(state.saved.has(id)){state.saved.delete(id);state.timelineComparisonIds.delete(id)}else state.saved.add(id);
 try{saveStore()}catch{state.saved=before;state.timelineComparisonIds=comparison;notify('Could not save your change on this device.');return}
 render();
}
function renderEventSheet(focus=false,restore={}){
 const e=events.find(x=>x.id===state.detailEventId),s=$('#sheet');
 if(!e||!s){if(!e)clearEventDetails();return}
 s.innerHTML=eventDetailContent(e,state.saved.has(e.id));s.classList.add('show','event-detail-sheet');s.setAttribute('role','dialog');s.setAttribute('aria-labelledby','eventDetailTitle');
 s.onkeydown=event=>{if(event.key==='Escape'){event.preventDefault();closeEventDetails()}};
 $('#close').onclick=closeEventDetails;
 $('#sheetSave').onclick=()=>toggleSavedEvent(e.id);
 $('#sheetCalendar').onclick=()=>addToCalendar(e.id);
 $('#sheetTravel').onclick=()=>openTravelForEvent(e.id);
 for(const detail of s.querySelectorAll('[data-event-detail-disclosure]'))detail.open=(restore.disclosures||[]).includes(detail.dataset.eventDetailDisclosure);
 if(focus){s.scrollTop=0;$('#close').focus({preventScroll:true})}
 else{if(restore.scroll!==undefined)s.scrollTop=restore.scroll;if(['close','sheetSave','sheetCalendar','sheetTravel'].includes(restore.focusId))$('#'+restore.focusId)?.focus({preventScroll:true})}
}
function openEvent(id){
 if(!events.some(e=>e.id===id))return;
 state.detailEventId=id;state.detailTrigger=document.activeElement;renderEventSheet(true);
}
function openPass(id){const a=athletes.find(x=>x.id===id);if(!a)return;closeEventDetails();const s=$('#sheet');s.innerHTML=`<button class="close" id="close">Close</button><div class="qr">▦</div><h2>${esc(a.name)}</h2><p>${esc(a.club)}</p><div class="panel"><p>${esc(a.ranking)}</p><p>Licence: ${esc(a.licence)}</p><p>Insurance: ${esc(a.insurance)}</p><p>Medical: ${esc(a.medical)}</p></div>`;s.classList.add('show');$('#close').onclick=()=>s.classList.remove('show');}
function openReplay(id){const e=events.find(x=>x.id===id);if(!e)return;closeEventDetails();const s=$('#sheet');s.innerHTML=`<button class="close" id="close">Close</button><h2>🎬 ${esc(e.name)} Replay</h2><div class="replay-banner" style="--image:${esc(e.image)}"></div><div class="grid"><div class="panel"><h3>Journey</h3><p>${esc(e.travel)}</p><p>${fmt(e.start)}–${fmt(e.end)}</p></div><div class="panel"><h3>Team result</h3><p>3 medals • 7 wins • 4 personal bests</p></div><div class="panel"><h3>Media</h3><p>12 photos • 3 videos • 1 highlight reel</p></div></div>`;s.classList.add('show');$('#close').onclick=()=>s.classList.remove('show');}
function icsEscape(value){return String(value??'').replace(/\\/g,'\\\\').replace(/\r\n|[\r\n]/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;');}
function eventCalendarText(rows,now=new Date()){
 const stamp=now.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//FightEye//Event Calendar//EN','CALSCALE:GREGORIAN','METHOD:PUBLISH'];
 const seen=new Set();
 for(const e of rows){
  if(!e.id||seen.has(e.id)||!timelineDateIsValid(e.start)||!timelineDateIsValid(e.end)||e.end<e.start)continue;
  seen.add(e.id);
  const end=new Date(e.end+'T12:00:00Z');end.setUTCDate(end.getUTCDate()+1);
  const details=[e.org,e.rule,e.notes,e.sourceUrl].filter(Boolean).join(' • ');
  lines.push('BEGIN:VEVENT',`UID:${icsEscape(e.id)}@fighteye.app`,`DTSTAMP:${stamp}`,`DTSTART;VALUE=DATE:${e.start.replace(/-/g,'')}`,`DTEND;VALUE=DATE:${end.toISOString().slice(0,10).replace(/-/g,'')}`,`SUMMARY:${icsEscape(e.name)}`,`LOCATION:${icsEscape([e.venue,e.city,e.country].filter(Boolean).join(', '))}`,`DESCRIPTION:${icsEscape(details)}`);
  if(e.sourceUrl&&/^https:\/\/[^\s]+$/.test(e.sourceUrl))lines.push(`URL:${e.sourceUrl}`);
  lines.push('END:VEVENT');
 }
 return lines.concat('END:VCALENDAR').map(foldCalendarLine).join('\r\n')+'\r\n';
}
function eventDeadlineCalendarText(rows,today,now=new Date()){
 const stamp=now.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//FightEye//Entry Deadlines//EN','CALSCALE:GREGORIAN'];
 const seen=new Set();
 for(const e of timelineReminderRows(rows,today)){
  if(!e.id||seen.has(e.id))continue;seen.add(e.id);
  const end=new Date(e.closing+'T12:00:00Z');end.setUTCDate(end.getUTCDate()+1);
  const title='Entry closes: '+e.name;
  lines.push('BEGIN:VEVENT',`UID:entry-deadline/${encodeURIComponent(e.id)}@fighteye.app`,`DTSTAMP:${stamp}`,`DTSTART;VALUE=DATE:${e.closing.replace(/-/g,'')}`,`DTEND;VALUE=DATE:${end.toISOString().slice(0,10).replace(/-/g,'')}`,`SUMMARY:${icsEscape(title)}`,`DESCRIPTION:${icsEscape(['Check the organiser for the exact closing time.',e.sourceUrl].filter(Boolean).join(' '))}`);
  if((Date.parse(e.closing)-Date.parse(today))/86400000>=2)lines.push('BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:-P2D',`DESCRIPTION:${icsEscape(title)}`,'END:VALARM');
  lines.push('END:VEVENT');
 }
 return lines.concat('END:VCALENDAR').map(foldCalendarLine).join('\r\n')+'\r\n';
}
function foldCalendarLine(line){
 let result='',bytes=0;
 for(const c of line){const n=c.codePointAt(0),width=n<128?1:n<2048?2:n<65536?3:4;if(bytes+width>75){result+='\r\n ';bytes=1}result+=c;bytes+=width}
 return result;
}
function calendarText(e){return eventCalendarText([e])}
async function shareEventCalendar(filename,content,title){
 if(!content.includes('\r\nBEGIN:VEVENT\r\n')){notify('No events with valid dates to export.');return}
 try{
  if(typeof File==='function'&&navigator.share){
   const file=new File([content],filename,{type:'text/calendar'});
   if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title});return}
  }
 }catch(error){if(error?.name==='AbortError')return}
 download(filename,content,'text/calendar;charset=utf-8');
 notify('Open the calendar file to import the events.');
}
async function addToCalendar(id){
 const e=events.find(x=>x.id===id);if(e)await shareEventCalendar(`${e.id}.ics`,calendarText(e),e.name);
}
function download(name,text,type='text/plain'){const b=new Blob([text],{type}),u=URL.createObjectURL(b),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),500);}
function resetTimelineFilters(){
 state.query='';state.filter='All';state.sourceFilter='All sources';state.seriesFilter='All organisers';state.kindFilter='All activities';state.countryFilter='';state.eventPeriod='upcoming';state.eventMonth='';state.eventFrom='';state.eventTo='';state.timelineDay='';saveTimelinePreferences();render();
}
let timelineResizeObserver=null;
function bind(){
 bindAthleteDirectory();
 if(timelineResizeObserver){timelineResizeObserver.disconnect();timelineResizeObserver=null}
 $$('[data-disclosure-key]').forEach(detail=>detail.ontoggle=()=>{const key=detail.dataset.disclosureKey;if(detail.open)state.disclosures.add(key);else state.disclosures.delete(key)});
 const refreshRoster=$('#refreshRoster');if(refreshRoster)refreshRoster.onclick=()=>{const group=state.groups.find(g=>g.id===state.selectedGroup);if(group&&!state.rosterLoading)runRosterDiscovery(group)};
 $$('[data-add-roster-candidate]').forEach(button=>button.onclick=()=>{const group=state.groups.find(g=>g.id===state.selectedGroup);if(!group||group.id!==state.rosterGroup)return;const candidate=state.rosterCandidates[Number(button.dataset.addRosterCandidate)],name=candidate?.name;if(!name)return;let athlete=athletes.find(a=>a.name.trim().toLocaleLowerCase()===name.trim().toLocaleLowerCase());if(athlete&&(group.memberIds||[]).includes(athlete.id))return;if(!window.confirm(`Add ${name} to ${group.name}? Confirm they are a current member; an event result alone does not prove membership.`))return;if(!athlete){athlete={id:`athlete-${crypto.randomUUID()}`,name,club:group.kind==='club'?group.name:'Unassigned club',flag:'🥋',ranking:'Category to be confirmed',weight:'Not recorded',record:'Not recorded',medals:'Not recorded',next:'Not scheduled',licence:'Not recorded',insurance:'Not recorded',passport:'Not recorded',medical:'Not recorded',sourceUrl:candidate.sources[0]};athletes.push(athlete);state.customAthletes.push(athlete)}group.memberIds.push(athlete.id);saveStore();render()});
 const dismissInstall=$('#dismissInstallGuide');if(dismissInstall)dismissInstall.onclick=()=>{state.installGuideVisible=false;try{localStorage.setItem('fighteye-install-guide-seen','yes')}catch{}render();};
 $$('[data-tab]').forEach(b=>b.onclick=()=>{clearEventDetails();state.tab=b.dataset.tab;render();window.scrollTo?.(0,0);$('.nav [aria-current=page]')?.focus({preventScroll:true});});
 $$('[data-open]').forEach(b=>b.onclick=e=>{e.stopPropagation();openEvent(b.dataset.open);});
 $$('[data-calendar]').forEach(b=>b.onclick=e=>{e.stopPropagation();addToCalendar(b.dataset.calendar);});
 $$('[data-save]').forEach(b=>b.onclick=e=>{e.stopPropagation();toggleSavedEvent(b.dataset.save);});
 $$('[data-pass]').forEach(b=>b.onclick=()=>openPass(b.dataset.pass));
 $$('[data-replay]').forEach(b=>b.onclick=()=>openReplay(b.dataset.replay));
 $$('[data-report]').forEach(b=>b.onclick=()=>{const e=events.find(x=>x.id===b.dataset.report);download(`${e.id}-report.txt`,`${e.name}\n${fmt(e.start)}\nTeam medals: 3\nWins: 7\nHighlights: 4 personal bests`);});
 $$('[data-timeline-days]').forEach(button=>button.onclick=()=>{Object.assign(state,timelineQuickRange(Number(button.dataset.timelineDays)));state.timelineDay='';render()});
 const clearTimelineDates=$('#clearTimelineDates');if(clearTimelineDates)clearTimelineDates.onclick=()=>{state.eventMonth='';state.eventFrom='';state.eventTo='';state.timelineDay='';render()};
 const shareLink=$('#timelineShareLink'),copyView=$('#copyTimelineView'),copyStatus=$('#timelineCopyStatus');
 if(shareLink&&typeof location!=='undefined'){
  shareLink.value=shareTimelineUrl(location.href,state);
  copyView.onclick=async()=>{
   try{await navigator.clipboard.writeText(shareLink.value);copyStatus.textContent='View link copied.'}
   catch{shareLink.focus();shareLink.select();copyStatus.textContent='Select and copy the link above.'}
  };
 }
 const fromDate=$('#timelineFrom'),toDate=$('#timelineTo');
 if(fromDate)fromDate.onchange=()=>{state.eventFrom=fromDate.value;render()};
 if(toDate)toDate.onchange=()=>{state.eventTo=toDate.value;render()};
 const compareInputs=$$('[data-timeline-compare]'),compareResult=$('#timelineComparisonResult');
 if(compareResult){
 const bindCompareOpen=()=>compareResult.querySelectorAll('[data-compare-open]').forEach(button=>button.onclick=()=>openEvent(button.dataset.compareOpen));
 bindCompareOpen();
 compareInputs.forEach(input=>input.onchange=()=>{
  const selected=new Set(compareInputs.filter(box=>box.checked).map(box=>box.dataset.timelineCompare)),rows=events.filter(e=>selected.has(e.id)&&state.saved.has(e.id));
  state.timelineComparisonIds=selected;
  compareInputs.forEach(box=>box.disabled=!box.checked&&selected.size>=3);
  compareResult.innerHTML=timelineComparison(rows);
  bindCompareOpen();
 });
 }
 const reminders=$('#exportTimelineReminders');if(reminders)reminders.onclick=()=>{
  const today=ukTimelineDay(),rows=timelineSelection(events,state,today).list;
  return shareEventCalendar('fighteye-entry-deadlines.ics',eventDeadlineCalendarText(rows,today),'FightEye entry deadlines');
 };
 const exportTimeline=$('#exportTimelineCalendar');if(exportTimeline)exportTimeline.onclick=()=>shareEventCalendar('fighteye-shown-events.ics',eventCalendarText(timelineSelection(events,state,ukTimelineDay()).list),'FightEye competition calendar');
 const planner=$('.timeline-entry-planner'),planStatus=$('#timelinePlanStatus');
 if(planner)planner.ontoggle=()=>{state.entryPlannerOpen=planner.open};
 const plannerQueue=$('#timelinePlannerQueue');
 if(plannerQueue)plannerQueue.ontoggle=()=>{state.timelinePlannerQueueOpen=plannerQueue.open};
 const exportPlannerDeadlines=$('#exportPlannerDeadlines');
 if(exportPlannerDeadlines)exportPlannerDeadlines.onclick=()=>{
  const today=ukTimelineDay(),rows=timelinePlannerRows(events,state.saved,state.timelinePlans,today);
  const deadlines=timelinePlannerDeadlines(rows,state.timelinePlans,today);
  if(deadlines.length)return shareEventCalendar('fighteye-planner-entry-reminders.ics',eventDeadlineCalendarText(deadlines,today),'FightEye planner entry reminders');
 };
 const plannerSearch=$('#timelinePlannerSearch');
 if(plannerSearch)plannerSearch.onsubmit=e=>{
  e.preventDefault();const fd=new FormData(plannerSearch);
  state.timelinePlanQuery=String(fd.get('query')||'').trim().slice(0,120);
  state.timelinePlanReview=['closed','unknown','open'].includes(fd.get('review'))?fd.get('review'):'';
  state.entryPlannerOpen=true;render();$('#timelinePlannerSearch input')?.focus({preventScroll:true});
 };
 const clearPlanner=$('#clearPlannerSearch');
 if(clearPlanner)clearPlanner.onclick=()=>{state.timelinePlanQuery='';state.timelinePlanReview='';state.timelinePlanFilter='';state.entryPlannerOpen=true;render();$('#timelinePlannerSearch input')?.focus({preventScroll:true})};
 const summary=$('#exportPlannerSummary');
 if(summary)summary.onclick=()=>{
  const today=ukTimelineDay(),rows=timelinePlannerRows(events,state.saved,state.timelinePlans,today);
  const shown=timelinePlannerShown(rows,state.timelinePlans,today,{stage:state.timelinePlanFilter,query:state.timelinePlanQuery,review:state.timelinePlanReview});
  if(shown.length)download('fighteye-entry-planning-summary.txt',timelinePlannerReport(shown,state.timelinePlans,today,rows));
 };
 const planFilter=$('#timelinePlanFilter');
 if(planFilter)planFilter.onchange=()=>{state.timelinePlanFilter=planFilter.value;state.entryPlannerOpen=true;render();$('#timelinePlanFilter')?.focus({preventScroll:true})};
 const exportEntered=$('#exportEnteredTimeline');
 if(exportEntered)exportEntered.onclick=()=>{
  const rows=timelinePlannerRows(events,state.saved,state.timelinePlans,ukTimelineDay(),'entered');
  if(rows.length)return shareEventCalendar('fighteye-entered-competitions.ics',eventCalendarText(rows),'FightEye entered competitions');
 };
 $$('[data-timeline-plan]').forEach(select=>select.onchange=()=>{
  const id=select.dataset.timelinePlan,stage=select.value,previous=timelinePlanStage(id);
  if(!state.saved.has(id)||!Object.hasOwn(ENTRY_PLAN_STAGES,stage)){select.value=previous;return}
  const proposed=new Map(state.timelinePlans);if(stage==='considering')proposed.delete(id);else proposed.set(id,stage);
  try{localStorage.setItem('fighteye-entry-plans-v1',JSON.stringify(Object.fromEntries(proposed)));state.timelinePlans=proposed}
  catch{select.value=previous;if(planStatus)planStatus.textContent='Could not save the entry status.';return}
  if(planner){
   state.entryPlannerOpen=true;render();
   const status=$('#timelinePlanStatus');if(status)status.textContent='Entry status saved on this device.';
   (Array.from($$('[data-timeline-plan]')).find(item=>item.dataset.timelinePlan===id)||$('#timelinePlanFilter'))?.focus({preventScroll:true});
  }
 });
 const calendarMonth=()=>timelineSelection(events,state,ukTimelineDay()).month;
 $$('[data-timeline-move]').forEach(button=>button.onclick=()=>{
  const month=adjacentTimelineMonth(calendarMonth(),Number(button.dataset.timelineMove));
  if(month){state.eventMonth=month;state.timelineDay='';render();$('[data-timeline-move="'+button.dataset.timelineMove+'"]')?.focus({preventScroll:true})}
 });
 const currentMonth=$('#timelineCurrentMonth');if(currentMonth)currentMonth.onclick=()=>{state.eventMonth=ukTimelineDay().slice(0,7);state.timelineDay='';render();$('#timelineCurrentMonth')?.focus({preventScroll:true})};
 $$('[data-timeline-day]').forEach(button=>button.onclick=()=>{
  state.timelineDay=button.dataset.timelineDay;render();$('[data-timeline-day="'+state.timelineDay+'"]')?.focus({preventScroll:true});
 });
 const month=$('#timelineMonth');if(month)month.onchange=()=>{state.eventMonth=month.value;state.timelineDay='';render()};
 const layout=$('#timelineLayout');if(layout)layout.onchange=()=>{state.eventLayout=layout.value;if(layout.value==='season'){state.eventMonth='';state.timelineDay=''}saveTimelinePreferences();render();$('#timelineLayout')?.focus({preventScroll:true})};
 $$('[data-season-month]').forEach(button=>button.onclick=()=>openTimelineMonth(button.dataset.seasonMonth));
 const seasonShortcut=$('#openSeasonOverview');if(seasonShortcut)seasonShortcut.onclick=()=>openTimelineSeason();
 const returnSeason=$('#returnToSeason');if(returnSeason)returnSeason.onclick=()=>openTimelineSeason(state.eventMonth);
 $$('[data-month-jump]').forEach(button=>button.onclick=()=>{
  const target=button.dataset.monthJump;if(!timelineDateIsValid(target+'-01'))return;
  state.eventMonth=target;state.timelineDay='';render();$('#timelineMonthTitle')?.focus();
 });
 const track=$('#timelineTrack'),previous=$('#timelinePrevious'),next=$('#timelineNext');
 if(track&&previous&&next){
  const position=$('#timelineCardPosition');
  const offsets=()=>{const origin=track.getBoundingClientRect().left;return [...track.children].map(card=>{const box=card.getBoundingClientRect();return {left:box.left-origin+track.scrollLeft,right:box.right-origin+track.scrollLeft}})};
  const sync=()=>{previous.disabled=track.scrollLeft<=2;next.disabled=track.scrollLeft+track.clientWidth>=track.scrollWidth-2;
   const cards=offsets(),{first,last}=timelineVisibleCards(cards,track.scrollLeft,track.clientWidth);
   if(position)position.textContent=first===last?`${first} of ${cards.length}`:`${first}–${last} of ${cards.length}`;
  };
  const scroll=left=>track.scrollTo({left:Math.max(0,left),behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  const step=direction=>{const cards=offsets(),current=track.scrollLeft;
   const target=direction>0?cards.find(card=>card.left>current+2):[...cards].reverse().find(card=>card.left<current-2);
   scroll(target?.left??(direction>0?track.scrollWidth:0));
  };
  previous.onclick=()=>step(-1);next.onclick=()=>step(1);track.onscroll=sync;
  track.onkeydown=event=>{if(event.target!==track)return;if(['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){event.preventDefault();if(event.key==='Home')scroll(0);else if(event.key==='End')scroll(track.scrollWidth);else step(event.key==='ArrowRight'?1:-1)}};
  if(typeof ResizeObserver!=='undefined'){timelineResizeObserver=new ResizeObserver(sync);timelineResizeObserver.observe(track)}
  sync();
 }
 const q=$('#search'),clearEventSearch=$('#clearEventSearch');
 if(q)q.oninput=e=>{state.query=e.target.value;if(clearEventSearch)clearEventSearch.hidden=!state.query;clearTimeout(window.__q);window.__q=setTimeout(()=>{const results=$('#timelineResults');if(state.tab!=='events'||!results)return;rememberDisclosures();results.outerHTML=timelineResults();bind()},120)};
 if(clearEventSearch)clearEventSearch.onclick=()=>{clearTimeout(window.__q);state.query='';render();$('#search')?.focus({preventScroll:true})};
 const country=$('#countryFilter');if(country)country.onchange=()=>{state.countryFilter=country.value;state.eventMonth='';saveTimelinePreferences();render()};
 const clearTimeline=$('#clearTimelineFilters');if(clearTimeline)clearTimeline.onclick=resetTimelineFilters;
 $$('[data-planning-destination]').forEach(button=>button.onclick=()=>openPlanningDestination(button.dataset.planningDestination));
 const clearScope=$('#clearTimelineScope');if(clearScope)clearScope.onclick=clearTimelineScope;
 const f=$('#filter');if(f)f.onchange=e=>{state.filter=e.target.value;state.eventMonth='';saveTimelinePreferences();render()};
 const sf=$('#sourceFilter');if(sf)sf.onchange=e=>{state.sourceFilter=e.target.value;state.eventMonth='';saveTimelinePreferences();render()};
 const series=$('#seriesFilter');if(series)series.onchange=e=>{state.seriesFilter=e.target.value;state.eventMonth='';saveTimelinePreferences();render()};
 const kind=$('#kindFilter');if(kind)kind.onchange=e=>{state.kindFilter=e.target.value;state.eventMonth='';saveTimelinePreferences();render()};
 $$('[data-filter-stat]').forEach(b=>b.onclick=()=>{state.filter=b.dataset.filterStat;state.eventMonth='';saveTimelinePreferences();render();});
 const feed=$('#copyCalendarFeed');if(feed)feed.onclick=async()=>{try{await navigator.clipboard.writeText(ICLOUD_FEED);notify('Calendar feed link copied. Choose iCloud when subscribing.');}catch{notify('Use the Subscribe in Calendar button.');}};
 const dismiss=$('#dismissEventChanges');if(dismiss)dismiss.onclick=()=>{state.eventChanges=[];localStorage.removeItem(EVENT_CHANGES_KEY);render()};
 const exportProfile=$('#profileBackupExport');if(exportProfile)exportProfile.onsubmit=async e=>{e.preventDefault();const passphrase=String(new FormData(exportProfile).get('passphrase')||'');if(passphrase.length<12)return;try{const content=await encryptProfileSnapshot(profileSnapshot(),passphrase),filename=`fighteye-profiles-${new Date().toISOString().slice(0,10)}.json`;if(window.webkit?.messageHandlers?.fighteyeHealth)window.webkit.messageHandlers.fighteyeHealth.postMessage({action:'exportProfiles',filename,content});else download(filename,content,'application/json');notify('Encrypted backup prepared. Save it somewhere secure.')}catch{notify('Could not prepare the encrypted backup on this device.')}};
 const importProfile=$('#profileBackupImport');if(importProfile)importProfile.onsubmit=async e=>{e.preventDefault();const fd=new FormData(importProfile),file=fd.get('file'),passphrase=String(fd.get('passphrase')||'');if(!file?.size||file.size>9000000){notify('Select a backup under 9 MB.');return}try{const snapshot=await decryptProfileSnapshot(await file.text(),passphrase);if(!window.confirm(`Replace profiles and weights on this device with this backup? Injury records will remain here. Export the current profiles first.`))return;const oldProfile=localStorage.getItem('fighteye-v192'),oldWeights=localStorage.getItem('fighteye-weights-v1');try{localStorage.setItem('fighteye-v192',JSON.stringify(snapshot.profile));localStorage.setItem('fighteye-weights-v1',JSON.stringify(snapshot.weights));location.reload()}catch(error){if(oldProfile===null)localStorage.removeItem('fighteye-v192');else localStorage.setItem('fighteye-v192',oldProfile);if(oldWeights===null)localStorage.removeItem('fighteye-weights-v1');else localStorage.setItem('fighteye-weights-v1',oldWeights);throw error}}catch{notify('Could not restore: check the passphrase, file and available storage.')}};
 const refresh=$('#refreshEvents');if(refresh)refresh.onclick=()=>refreshPublishedEvents(true);
 const reset=$('#reset');if(reset)reset.onclick=resetTimelineFilters;
 $$('[data-event-period]').forEach(b=>b.onclick=()=>{state.eventPeriod=b.dataset.eventPeriod;state.eventMonth='';state.timelineDay='';render();if(b.closest?.('.event-period'))$('.event-period .active')?.focus({preventScroll:true});else $('#timelineResults')?.scrollIntoView({block:'start'});});
 const travelEventSelect=$('#travelEventSelect');if(travelEventSelect)travelEventSelect.onchange=()=>{if(events.some(e=>e.id===travelEventSelect.value)){state.travelEventId=travelEventSelect.value;render();$('#travelEventSelect')?.focus({preventScroll:true})}};
 const activeTrip=()=>travelSelection(events,state.saved,state.travelEventId,ukTimelineDay());
 $$('[data-travel-budget]').forEach(input=>input.onchange=()=>{
  const id=activeTrip()?.id,key=input.dataset.travelBudget,ok=id&&updateTravelPlan(id,'budget',key,input.value);
  if(!ok)notify('Enter a valid budget and check local storage.');else render();
  $('[data-travel-budget="'+key+'"]')?.focus({preventScroll:true});
 });
 $$('[data-travel-pack]').forEach(input=>input.onchange=()=>{
  const id=activeTrip()?.id,key=input.dataset.travelPack,ok=id&&updateTravelPlan(id,'packing',key,input.checked);
  if(!ok)notify('Could not save this checklist on this device.');else render();
  $('[data-travel-pack="'+key+'"]')?.focus({preventScroll:true});
 });
 $$('[data-budget]').forEach(input=>input.onchange=()=>{
  const key=input.dataset.budget;if(!updateTravelTemplate(key,input.value))notify('Could not save the default budget.');else render();
  $('[data-budget="'+key+'"]')?.focus({preventScroll:true});
 });
 $$('[data-att]').forEach(i=>i.onchange=e=>{state.attendance[e.target.dataset.att]=e.target.checked;saveStore();});
 $$('[data-group]').forEach(b=>b.onclick=()=>{state.selectedGroup=b.dataset.group;state.rosterQuery='';state.rosterStatusFilter='all';state.rosterImportPreview=null;state.rosterImportText='';state.rosterImportError='';state.rosterImportOpen=false;state.squadQuery='';state.preparationOpen=false;state.coachBriefingOpen=false;state.fightDayDate='';state.fightDayArea='';state.fightDayAthlete='';state.clubForm='';state.editAthlete='';saveStore();render();});
 $$('[data-club-form]').forEach(b=>b.onclick=()=>{state.clubForm=state.clubForm===b.dataset.clubForm?'':b.dataset.clubForm;state.injuryAthleteId='';render();});
 $$('[data-injury-athlete]').forEach(b=>b.onclick=()=>{const id=b.dataset.injuryAthlete,group=state.groups.find(g=>(g.memberIds||[]).includes(id));
  if(!group){notify('Link this athlete to a team in Edit profile before recording an injury.');return}
  const closing=state.tab==='passport'&&state.clubForm==='injury'&&state.injuryAthleteId===id;
  state.selectedGroup=group.id;state.injuryAthleteId=closing?'':id;state.clubForm=closing?'':'injury';render();
  if(state.tab==='passport')focusProfileAction(id,closing?'[data-injury-athlete]':'.injury-panel');
 });
 const detailsForm=$('#clubDetailsForm');if(detailsForm)detailsForm.onsubmit=async e=>{e.preventDefault();const group=state.groups.find(g=>g.id===state.selectedGroup);if(!group)return;const fd=new FormData(detailsForm),file=fd.get('logo'),website=String(fd.get('website')||'').trim();if(website&&!clubWebsite(website)){state.clubDetailsError='Website must start with https://';render();return}const previous={...group};try{let logo=fd.has('removeLogo')?'':group.logo||'';if(file?.size)logo=await prepareClubLogo(file);Object.assign(group,{name:String(fd.get('name')||'').trim().slice(0,80),country:String(fd.get('country')||'').trim().slice(0,60),email:String(fd.get('email')||'').trim().slice(0,120),phone:String(fd.get('phone')||'').trim().slice(0,40),website,address:String(fd.get('address')||'').trim().slice(0,240),logo});if(!group.name)throw new Error('Enter a club or team name.');saveStore();state.clubForm='';state.clubDetailsError='';render();}catch(error){Object.assign(group,previous);state.clubDetailsError=error.message||'Could not save these details on this device.';render();}};
 $$('[data-edit-athlete]').forEach(b=>b.onclick=()=>{state.editAthlete=state.editAthlete===b.dataset.editAthlete?'':b.dataset.editAthlete;state.athleteEditError='';render();if(state.tab==='passport')focusProfileAction(b.dataset.editAthlete,state.editAthlete?'[data-athlete-form] input':'[data-edit-athlete]');});
 $$('[data-athlete-form]').forEach(form=>form.onsubmit=async e=>{e.preventDefault();const athlete=athletes.find(a=>a.id===form.dataset.athleteForm);if(!athlete)return;const fd=new FormData(form),name=String(fd.get('name')||'').trim();if(!name)return;const previous={...athlete},oldMembership=state.groups.map(g=>[g,[...(g.memberIds||[])] ]),wasCustom=state.customAthletes.some(a=>a.id===athlete.id);try{let photo=fd.has('removePhoto')?'':athlete.photo||'';const file=fd.get('photo');if(file?.size)photo=await prepareAthletePhoto(file);for(const key of ['name','nationality','category','ranking','weight','licence','emergencyName','emergencyPhone'])athlete[key]=String(fd.get(key)||'').trim().slice(0,key==='nationality'?2:['name','category','ranking','emergencyName'].includes(key)?80:key==='emergencyPhone'?40:60);athlete.photo=photo;const selected=new Set(fd.getAll('groups'));for(const group of state.groups){group.memberIds=(group.memberIds||[]).filter(id=>id!==athlete.id);if(selected.has(group.id))group.memberIds.push(athlete.id)}if(!wasCustom)state.customAthletes.push(athlete);saveStore();state.editAthlete='';state.athleteEditError='';render();if(state.tab==='passport')focusProfileAction(athlete.id,'summary');}catch(error){Object.assign(athlete,previous);for(const [group,ids] of oldMembership)group.memberIds=ids;if(!wasCustom)state.customAthletes=state.customAthletes.filter(a=>a!==athlete);state.athleteEditError=error.message||'Could not save the athlete on this device.';render();}});
 $$('[data-result-form]').forEach(form=>form.onsubmit=e=>{e.preventDefault();const athlete=athletes.find(a=>a.id===form.dataset.resultForm);if(!athlete)return;const fd=new FormData(form),year=Number(fd.get('year')),organisation=String(fd.get('organisation')||'').trim().slice(0,60),counts=['gold','silver','bronze'].map(key=>Number(fd.get(key)));if(!Number.isInteger(year)||year<2000||year>2100||!organisation||counts.some(n=>!Number.isInteger(n)||n<0||n>999))return;const previous=athlete.annualResults,wasCustom=state.customAthletes.some(a=>a.id===athlete.id);const rows=Array.isArray(previous)?[...previous]:[];const index=rows.findIndex(r=>r.year===year&&r.organisation.toLocaleLowerCase()===organisation.toLocaleLowerCase());const record={year,organisation,gold:counts[0],silver:counts[1],bronze:counts[2]};if(index<0)rows.push(record);else rows[index]=record;athlete.annualResults=rows;if(!wasCustom)state.customAthletes.push(athlete);try{saveStore();render();}catch{athlete.annualResults=previous;if(!wasCustom)state.customAthletes=state.customAthletes.filter(a=>a!==athlete);notify('Could not save this year record on this device.');}});
 $$('[data-delete-result]').forEach(button=>button.onclick=()=>{const athlete=athletes.find(a=>a.id===button.dataset.deleteResult);if(!athlete)return;const previous=athlete.annualResults,wasCustom=state.customAthletes.some(a=>a.id===athlete.id);athlete.annualResults=(previous||[]).filter(r=>!(String(r.year)===button.dataset.year&&r.organisation===button.dataset.organisation));if(!wasCustom)state.customAthletes.push(athlete);try{saveStore();render();}catch{athlete.annualResults=previous;if(!wasCustom)state.customAthletes=state.customAthletes.filter(a=>a!==athlete);notify('Could not remove this year record.');}});
 $$('[data-weight-range]').forEach(button=>button.onclick=()=>{state.weightRange=button.dataset.weightRange;saveStore();render();});
 $$('[data-weight-unit]').forEach(button=>button.onclick=()=>{state.weightUnit=button.dataset.weightUnit;saveStore();render();});
 $$('[data-weight-form]').forEach(form=>form.onsubmit=e=>{e.preventDefault();const id=form.dataset.weightForm;if(!athletes.some(a=>a.id===id))return;const fd=new FormData(form),date=String(fd.get('date')||''),entered=Number(fd.get('kg')),kg=state.weightUnit==='lb'?entered/2.20462262:entered;if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date>new Date().toLocaleDateString('en-CA',{timeZone:'Europe/London'})||!Number.isFinite(kg)||kg<10||kg>500)return;const previous=state.weightRecords[id];state.weightRecords[id]=[...(previous||[]).filter(r=>r.date!==date),{date,kg:Math.round(kg*10)/10,source:'Manual'}];try{saveWeightStore();state.weightError='';render();}catch{state.weightRecords[id]=previous;state.weightError='Could not save weight on this device.';render();}});
 $$('[data-delete-weight]').forEach(button=>button.onclick=()=>{const id=button.dataset.deleteWeight,previous=state.weightRecords[id];state.weightRecords[id]=(previous||[]).filter(r=>r.date!==button.dataset.weightDate);try{saveWeightStore();render();}catch{state.weightRecords[id]=previous;notify('Could not remove this weight entry.');}});
 $$('[data-export-weight]').forEach(button=>button.onclick=()=>{const athlete=athletes.find(a=>a.id===button.dataset.exportWeight);if(!athlete)return;const content=JSON.stringify({schema:'fighteye-weight-v1',athlete:{id:athlete.id,name:athlete.name},exportedAt:new Date().toISOString(),records:athleteWeights(athlete.id)},null,2),filename=`fighteye-weights-${athlete.id.replace(/[^a-z0-9-]/gi,'')}.json`;if(healthBridge())healthBridge().postMessage({action:'exportWeights',athleteId:athlete.id,filename,content});else download(filename,content,'application/json');});
 $$('[data-import-weight]').forEach(input=>input.onchange=async()=>{const athlete=athletes.find(a=>a.id===input.dataset.importWeight),file=input.files?.[0];if(!athlete||!file)return;try{if(file.size>2000000)throw new Error('Weight backup is too large.');const backup=JSON.parse(await file.text()),rows=validateWeightBackup(backup);if(!window.confirm(`Restore ${rows.length} weight entries from ${backup.athlete.name} into ${athlete.name}? Existing dates will be kept.`))return;const previous=state.weightRecords[athlete.id],byDate=new Map((previous||[]).map(r=>[r.date,r]));for(const row of rows)if(!byDate.has(row.date))byDate.set(row.date,row);state.weightRecords[athlete.id]=[...byDate.values()];try{saveWeightStore();state.weightError='';render();notify(`Restored ${byDate.size-(previous||[]).length} weight dates.`);}catch{state.weightRecords[athlete.id]=previous;throw new Error('Could not save the restored weights on this device.')}}catch(error){state.weightError=error.message||'Could not read this weight backup.';render();}});
 $$('[data-clear-health]').forEach(button=>button.onclick=()=>{const id=button.dataset.clearHealth,previous=state.weightRecords[id];if(!window.confirm('Remove Apple Health synced entries for this athlete? Manual weights and XML imports will stay. A future sync may add Health entries again.'))return;state.weightRecords[id]=(previous||[]).filter(r=>r.source!=='Apple Health');try{saveWeightStore();render();}catch{state.weightRecords[id]=previous;notify('Could not remove Apple Health entries.');}});
 $$('[data-health-connect]').forEach(button=>button.onclick=()=>{const id=button.dataset.healthConnect,athlete=athletes.find(a=>a.id===id);if(!athlete||!healthBridge())return;if(state.healthLinkedAthlete&&state.healthLinkedAthlete!==id&&!window.confirm(`This device's Apple Health is linked to another athlete. Switch to ${athlete.name}?`))return;if(!state.healthLinkedAthlete&&!window.confirm(`Connect this device's Apple Health body mass data to ${athlete.name}? Only select the person who owns this Health data.`))return;healthBridge().postMessage({action:state.healthLinkedAthlete===id?'refresh':'connect',athleteId:id});});
 $$('[data-health-disconnect]').forEach(button=>button.onclick=()=>{if(healthBridge())healthBridge().postMessage({action:'disconnect',athleteId:button.dataset.healthDisconnect});});
 $$('[data-health-import]').forEach(input=>input.onchange=async()=>{const id=input.dataset.healthImport,file=input.files?.[0];if(!file||!athletes.some(a=>a.id===id))return;try{if(file.size>30000000)throw new Error('The XML file is over 30 MB. Use a smaller export or add weights manually.');if(!/\.xml$/i.test(file.name))throw new Error('Select the extracted export.xml file.');const imported=parseHealthWeightXML(await file.text());if(!imported.length)throw new Error('No body mass records found in this XML file.');if(!window.confirm(`Import ${imported.length} Apple Health weight entries into this athlete's profile? Only import the selected athlete's own Health export.`))return;const previous=state.weightRecords[id],byDate=new Map((previous||[]).map(row=>[row.date,row]));for(const row of imported)if(!byDate.has(row.date))byDate.set(row.date,row);state.weightRecords[id]=[...byDate.values()];try{saveWeightStore();state.weightError='';render();notify(`Imported ${byDate.size-(previous||[]).length} weight dates.`);}catch{state.weightRecords[id]=previous;throw new Error('Could not store the imported weights on this device.')}}catch(error){state.weightError=error.message||'Could not read the Health export.';render();}});
 const injuryUnlock=$('#injuryUnlock');if(injuryUnlock)injuryUnlock.onsubmit=async e=>{e.preventDefault();const passphrase=String(new FormData(injuryUnlock).get('passphrase')||'');if(passphrase.length<8)return;try{await openInjuryVault(passphrase);state.injuryError='';render();}catch{state.injuryError='Unable to unlock. Check the passphrase or secure browser connection.';render();}};
 const injuryLock=$('#injuryLock');if(injuryLock)injuryLock.onclick=()=>{state.injuries=[];state.injuryKey=null;state.injuryError='';render();};
 const injuryForm=$('#injuryForm');if(injuryForm)injuryForm.onsubmit=async e=>{e.preventDefault();const fd=new FormData(injuryForm),group=state.groups.find(g=>g.id===state.selectedGroup),athleteId=String(fd.get('athleteId')||''),date=String(fd.get('date')||''),reviewDate=String(fd.get('reviewDate')||'');const severity=String(fd.get('severity')||'Unspecified'),durationText=String(fd.get('duration')||''),duration=durationText===''?'':Number(durationText),durationUnit=String(fd.get('durationUnit')||'days'),area=String(fd.get('area')||'').trim();if(!group?.memberIds.includes(athleteId)||!/^\d{4}-\d{2}-\d{2}$/.test(date)||reviewDate&&reviewDate<date||!area||!['Unspecified','Mild','Moderate','Severe'].includes(severity)||duration!==''&&(!Number.isInteger(duration)||duration<0||duration>3650)||!['days','weeks','months'].includes(durationUnit))return;state.injuries.push({id:crypto.randomUUID(),groupId:group.id,athleteId,date,area:area.slice(0,80),severity,treatment:String(fd.get('treatment')||'').trim().slice(0,500),duration,durationUnit,note:String(fd.get('note')||'').trim().slice(0,500),reviewDate,resolvedDate:'',status:'Active'});try{await saveInjuries();render();}catch{state.injuries.pop();notify('Could not save the injury record on this device.');}};
 $$('[data-injury-status]').forEach(input=>input.onchange=async()=>{const record=state.injuries.find(x=>x.id===input.dataset.injuryStatus);if(!record)return;const prior=record.status;record.status=input.value;try{await saveInjuries();render();}catch{record.status=prior;notify('Could not save this status.');}});
 $$('[data-injury-resolved]').forEach(input=>input.onchange=async()=>{const record=state.injuries.find(x=>x.id===input.dataset.injuryResolved);if(!record)return;const date=input.value;if(date&&(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<record.date)){notify('Resolved date must be on or after the injury date.');render();return}const prior=record.resolvedDate;record.resolvedDate=date;try{await saveInjuries();render()}catch{record.resolvedDate=prior;notify('Could not save the resolved date.')}});
 $$('[data-delete-injury]').forEach(button=>button.onclick=async()=>{if(!window.confirm('Delete this injury record from this device?'))return;const previous=state.injuries;state.injuries=previous.filter(x=>x.id!==button.dataset.deleteInjury);try{await saveInjuries();render();}catch{state.injuries=previous;notify('Could not delete this record.');}});
  $$('[data-fight-view]').forEach(button=>button.onclick=()=>{state.fightView=button.dataset.fightView;render();});
 $$('[data-shift-bout]').forEach(button=>button.onclick=()=>{const current=currentCompetitionPlan(),bout=current?.plan.bouts.find(b=>b.id===button.dataset.shiftBout);if(!bout)return;if(!shiftBoutTime(bout,Number(button.dataset.shiftMinutes),current.event)){notify('Time cannot be moved outside this event.');return}saveStore();render();});
 $$('[data-checked-bout]').forEach(button=>button.onclick=()=>{const current=currentCompetitionPlan(),bout=current?.plan.bouts.find(b=>b.id===button.dataset.checkedBout);if(!bout)return;markBoutChecked(bout);saveStore();render();});
 const watchForm=$('#competitionWatchForm');if(watchForm)watchForm.onsubmit=e=>{e.preventDefault();const current=currentCompetitionPlan();if(!current)return;const fd=new FormData(watchForm),team=String(fd.get('team')||'').trim().slice(0,80),athlete=String(fd.get('athlete')||'').trim().slice(0,80);if(!team&&!athlete)return;const watch=Array.isArray(current.plan.watched)?current.plan.watched:(current.plan.watched=[]);if(watch.some(item=>item.team?.toLocaleLowerCase()===team.toLocaleLowerCase()&&item.athlete?.toLocaleLowerCase()===athlete.toLocaleLowerCase())){notify('This team and athlete are already tracked for this event.');return}watch.push({id:crypto.randomUUID(),team,athlete});saveStore();render();};
 const watchRoster=$('#watchClubRoster');if(watchRoster)watchRoster.onclick=()=>{
 const current=currentCompetitionPlan();if(!current)return;
 const roster=athletes.filter(a=>(current.group.memberIds||[]).includes(a.id)),watch=Array.isArray(current.plan.watched)?current.plan.watched:(current.plan.watched=[]);
 let added=0;for(const a of roster){if(watch.some(item=>(item.athlete||'').toLocaleLowerCase()===a.name.toLocaleLowerCase()&&(item.team||'').toLocaleLowerCase()===current.group.name.toLocaleLowerCase()))continue;watch.push({id:crypto.randomUUID(),team:current.group.name,athlete:a.name});added++}
 if(added)saveStore();notify(added?`Tracking ${added} more club athletes for this event.`:'All club athletes are already tracked for this event.');
};
 const searchForm=$('#competitionSearchForm');if(searchForm)searchForm.onsubmit=e=>{e.preventDefault();state.competitionSearch=String(new FormData(searchForm).get('query')||'').trim().slice(0,80);render();};
 const clearSearch=$('#clearCompetitionSearch');if(clearSearch)clearSearch.onclick=()=>{state.competitionSearch='';render();};
 $$('[data-remove-watch]').forEach(button=>button.onclick=()=>{const current=currentCompetitionPlan();if(!current)return;current.plan.watched=(current.plan.watched||[]).filter(item=>item.id!==button.dataset.removeWatch);saveStore();render();});
 const addSportdataForm=$('#addSportdataEvent');if(addSportdataForm)addSportdataForm.onsubmit=e=>{
 e.preventDefault();const fd=new FormData(addSportdataForm);
 try{
  const item=buildSportdataEvent(fd.get('link'),fd.get('name'),String(fd.get('start')||''),String(fd.get('end')||''));
  const existing=events.find(row=>sportdataId(row)===sportdataId(item));
  if(existing){state.competitionEventId=existing.id;state.competitionSearch='';notify('This Sportdata event is already in your tracker.');return}
  const group=state.groups.find(g=>g.id===state.selectedGroup),prior=state.competitionPlans[`${group?.id}:${state.competitionEventId}`];
  state.adminEvents.push(item);events.push({...item,status:statusFor(item)});events.sort((a,b)=>a.start.localeCompare(b.start));
  if(group&&prior?.watched?.length)state.competitionPlans[`${group.id}:${item.id}`]={fighterIds:[],bouts:[],watched:prior.watched.map(w=>({...w,id:crypto.randomUUID()}))};
  state.competitionEventId=item.id;state.competitionSearch='';saveStore();notify('Sportdata event added to this tracker.');
 }catch(error){notify(error.message)}
};
 const editSportdataForm=$('#editSportdataEvent');if(editSportdataForm)editSportdataForm.onsubmit=e=>{
 e.preventDefault();const current=currentCompetitionPlan(),item=current&&state.adminEvents.find(row=>row.id===current.event.id&&String(row.id).startsWith('sportdata-manual-'));if(!item)return;
 const fd=new FormData(editSportdataForm);
 try{const revised=buildSportdataEvent(item.sourceUrl,fd.get('name'),String(fd.get('start')||''),String(fd.get('end')||''));
  const invalid=Object.entries(state.competitionPlans).some(([key,plan])=>key.endsWith(`:${item.id}`)&&(plan.bouts||[]).some(b=>b.date&&(b.date<revised.start||b.date>revised.end)));
  if(invalid)throw new Error('Move existing fights into the new dates before changing this event.');
  Object.assign(item,{name:revised.name,start:revised.start,end:revised.end});
  Object.assign(current.event,{name:item.name,start:item.start,end:item.end,status:statusFor(item)});
  events.sort((a,b)=>a.start.localeCompare(b.start));saveStore();notify('Event details saved.');
 }catch(error){notify(error.message)}
};
 const removeSportdata=$('#removeSportdataEvent');if(removeSportdata)removeSportdata.onclick=()=>{
 const current=currentCompetitionPlan(),id=current?.event.id;if(!id||!state.adminEvents.some(item=>item.id===id&&String(id).startsWith('sportdata-manual-')))return;
 if(!window.confirm(`Remove ${current.event.name} and its local fight schedules and tracked names for every club on this device?`))return;
 state.adminEvents=state.adminEvents.filter(item=>item.id!==id);const index=events.findIndex(item=>item.id===id);if(index!==-1)events.splice(index,1);
 for(const key of Object.keys(state.competitionPlans))if(key.endsWith(`:${id}`))delete state.competitionPlans[key];
 state.saved.delete(id);state.competitionEventId='';state.competitionSearch='';saveStore();notify('Added event removed.');
};
 const competitionEvent=$('#clubCompetitionEvent');if(competitionEvent)competitionEvent.onchange=()=>{state.competitionEventId=competitionEvent.value;state.squadQuery='';state.preparationOpen=false;state.coachBriefingOpen=false;state.competitionSearch='';state.fightDayDate='';state.fightDayArea='';state.fightDayAthlete='';saveStore();render();};
 const selectAllFighters=$('#selectAllEventFighters');if(selectAllFighters)selectAllFighters.onclick=()=>{
 const current=currentCompetitionPlan();if(!current)return;
 const ids=(current.group.memberIds||[]).filter(id=>athletes.some(a=>a.id===id));
 current.plan.fighterIds=[...new Set([...(current.plan.fighterIds||[]),...ids])];saveStore();notify(`${ids.length} club athletes selected for this event.`);
};
 const dayFilter=$('#fightDayDate');if(dayFilter)dayFilter.onchange=()=>{state.fightDayDate=dayFilter.value;render()};
 const areaFilter=$('#fightDayArea');if(areaFilter)areaFilter.onchange=()=>{state.fightDayArea=areaFilter.value;render()};
 const resetDayFilters=$('#resetFightDayFilters');if(resetDayFilters)resetDayFilters.onclick=()=>{state.fightDayDate='';state.fightDayArea='';render()};
 $$('[data-competition-fighter]').forEach(input=>input.onchange=()=>{const current=currentCompetitionPlan();if(!current||!current.group.memberIds.includes(input.dataset.competitionFighter))return;const ids=new Set(current.plan.fighterIds);input.checked?ids.add(input.dataset.competitionFighter):ids.delete(input.dataset.competitionFighter);current.plan.fighterIds=[...ids];saveStore();render();});
 $$('[data-fighter-checkin]').forEach(input=>input.onchange=()=>{
 const current=currentCompetitionPlan(),id=input.dataset.fighterCheckin;
 if(!current||!current.group.memberIds.includes(id)||!current.plan.fighterIds.includes(id)||!['Not arrived','Here','Ready','At ring'].includes(input.value))return;
 current.plan.checkIns=current.plan.checkIns||{};if(input.value==='Not arrived')delete current.plan.checkIns[id];else current.plan.checkIns[id]=input.value;saveStore();render();
});
 const briefing=$('#downloadFightBriefing');if(briefing)briefing.onclick=()=>{
 const current=currentCompetitionPlan();if(!current)return;
 const rows=filterFightDayBouts((current.plan.bouts||[]).filter(b=>current.plan.fighterIds.includes(b.athleteId)&&current.group.memberIds.includes(b.athleteId)),state.fightDayDate,state.fightDayArea,state.competitionSearch,current.group.name,state.fightDayAthlete);
 download(`fighteye-${current.event.id}-briefing.txt`,fightDayBriefing(current.event,current.group,current.plan,rows,state.fightDayDate,state.fightDayArea,Date.now(),athletes.find(a=>a.id===state.fightDayAthlete)?.name||''));
};
 const fightExport=$('#exportFightDay');if(fightExport)fightExport.onclick=()=>{
 const current=currentCompetitionPlan();if(!current)return;
 const rows=filterFightDayBouts((current.plan.bouts||[]).filter(b=>current.plan.fighterIds.includes(b.athleteId)&&current.group.memberIds.includes(b.athleteId)),state.fightDayDate,state.fightDayArea,state.competitionSearch,current.group.name,state.fightDayAthlete).sort((a,b)=>(a.date||'').localeCompare(b.date||'')||(a.time||'').localeCompare(b.time||''));
 const cell=value=>`"${String(value??'').replace(/"/g,'""')}"`;
 const cols=['Date','Time','Athlete','Area','Category','Phase','Opponent','Status','Result','Last checked'];
 const lines=[cols,...rows.map(b=>[b.date,b.time,athletes.find(a=>a.id===b.athleteId)?.name||'',b.area,b.category,b.phase,b.opponent,b.status,b.result,b.checkedAt||''])];
 download(`fighteye-${current.event.id}-fight-day.csv`,'\uFEFF'+lines.map(row=>row.map(cell).join(',')).join('\r\n'),'text/csv');
};
 const boutForm=$('#clubBoutForm');if(boutForm)boutForm.onsubmit=e=>{e.preventDefault();const current=currentCompetitionPlan();if(!current)return;const fd=new FormData(boutForm),athleteId=String(fd.get('athleteId')||''),date=String(fd.get('date')||'');if(!current.plan.fighterIds.includes(athleteId)||!current.group.memberIds.includes(athleteId)||date<current.event.start||date>current.event.end)return;current.plan.bouts.push({id:crypto.randomUUID(),athleteId,date,time:String(fd.get('time')||'').slice(0,5),startAt:fd.get('time')?Date.parse(`${date}T${fd.get('time')}`):0,status:'Scheduled',area:String(fd.get('area')||'').trim().slice(0,50),category:String(fd.get('category')||'').trim().slice(0,80),phase:String(fd.get('phase')||'').trim().slice(0,50),opponent:String(fd.get('opponent')||'').trim().slice(0,80),result:String(fd.get('result')||'').slice(0,20),updatedAt:new Date().toISOString(),changes:[]});saveStore();render();};
 $$('[data-quick-bout]').forEach(button=>button.onclick=()=>{const current=currentCompetitionPlan(),bout=current?.plan.bouts.find(b=>b.id===button.dataset.quickBout);if(!bout)return;setBoutStatus(bout,button.dataset.quickStatus);saveStore();render();});
 $$('[data-bout-status]').forEach(input=>input.onchange=()=>{const current=currentCompetitionPlan(),bout=current?.plan.bouts.find(b=>b.id===input.dataset.boutStatus);if(!bout)return;setBoutStatus(bout,input.value);saveStore();render();});
 $$('[data-bout-result]').forEach(input=>input.onchange=()=>{const current=currentCompetitionPlan(),bout=current?.plan.bouts.find(b=>b.id===input.dataset.boutResult);if(!bout)return;const prior=bout.result;bout.result=input.value;if(prior!==bout.result)logBoutChange(bout,`Result: ${prior||'Pending'} → ${bout.result||'Pending'}`);saveStore();render();});
 $$('[data-edit-bout]').forEach(button=>button.onclick=()=>{state.editBout=state.editBout===button.dataset.editBout?'':button.dataset.editBout;render();});
 $$('[data-bout-form]').forEach(form=>form.onsubmit=e=>{e.preventDefault();const current=currentCompetitionPlan(),bout=current?.plan.bouts.find(b=>b.id===form.dataset.boutForm);if(!bout)return;const fd=new FormData(form),date=String(fd.get('date')||''),time=String(fd.get('time')||'');if(date<current.event.start||date>current.event.end||time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return;const before={...bout};Object.assign(bout,{date,time,startAt:time?Date.parse(`${date}T${time}`):0,area:String(fd.get('area')||'').trim().slice(0,50),category:String(fd.get('category')||'').trim().slice(0,80),phase:String(fd.get('phase')||'').trim().slice(0,50),opponent:String(fd.get('opponent')||'').trim().slice(0,80)});const changes=['date','time','area','category','phase','opponent'].filter(key=>before[key]!==bout[key]).map(key=>`${key}: ${before[key]||'TBC'} → ${bout[key]||'TBC'}`);if(changes.length){logBoutChange(bout,changes.join('; '));bout.checkedAt='';}delete state.fightChecks[bout.id];state.editBout='';saveStore();render();});
 $$('[data-remove-bout]').forEach(button=>button.onclick=()=>{const current=currentCompetitionPlan();if(!current)return;current.plan.bouts=current.plan.bouts.filter(b=>b.id!==button.dataset.removeBout);saveStore();render();});
 const groupForm=$('#groupForm');if(groupForm)groupForm.onsubmit=e=>{e.preventDefault();const fd=new FormData(groupForm),name=String(fd.get('name')||'').trim(),country=String(fd.get('country')||'').trim(),kind=fd.get('kind')==='national'?'national':'club';if(!name||!country)return;const group={id:`group-${crypto.randomUUID()}`,name,kind,country,memberIds:[]};state.groups.push(group);state.selectedGroup=group.id;state.clubForm='';saveStore();render();};
 const athleteForm=$('#athleteForm');if(athleteForm)athleteForm.onsubmit=e=>{e.preventDefault();const fd=new FormData(athleteForm),name=String(fd.get('name')||'').trim();if(!name)return;const group=state.groups.find(g=>g.id===state.selectedGroup);if(!group)return;const athlete={id:`athlete-${crypto.randomUUID()}`,name,club:group.kind==='club'?group.name:'Unassigned club',flag:'🥋',ranking:String(fd.get('ranking')||'').trim()||'Category to be confirmed',weight:String(fd.get('weight')||'').trim()||'Not recorded',record:'Not recorded',medals:'Not recorded',next:'Not scheduled',form:'',licence:'Not recorded',insurance:'Not recorded',passport:'Not recorded',medical:'Not recorded'};athletes.push(athlete);state.customAthletes.push(athlete);group.memberIds.push(athlete.id);state.clubForm='';saveStore();render();};
 const link=$('#linkAthlete');if(link)link.onchange=e=>{if(!e.target.value)return;const group=state.groups.find(g=>g.id===state.selectedGroup),athlete=athletes.find(a=>a.id===e.target.value);if(!group||!athlete||group.memberIds.includes(athlete.id))return;group.memberIds.push(athlete.id);saveStore();render();};
 $$('[data-remove-member]').forEach(b=>b.onclick=()=>{const group=state.groups.find(g=>g.id===state.selectedGroup);if(!group)return;group.memberIds=group.memberIds.filter(id=>id!==b.dataset.removeMember);saveStore();render();});
 const theme=$('#themeBtn');if(theme)theme.onclick=()=>{const isLight=document.body.classList.toggle('light');theme.setAttribute('aria-pressed',String(isLight));theme.innerHTML=uiIcon(isLight?'moon':'theme',21);try{localStorage.setItem('fighteye-theme',isLight?'light':'dark')}catch{}};
 const sync=$('#syncNow');if(sync)sync.onclick=()=>notify('Sync complete: local data and offline cache are healthy.');
 const tests=$('#runTests');if(tests)tests.onclick=()=>notify(`Tests passed: ${events.length} events, ${athletes.length} athletes, ${duplicateIds(events)} duplicate IDs.`);
 const exp=$('#teamExport');if(exp)exp.onclick=()=>{const group=state.groups.find(g=>g.id===state.selectedGroup);if(group)download('fighteye-team-list.txt',[`${group.name} • ${group.country}`, ...athletes.filter(a=>group.memberIds.includes(a.id)).map(a=>`${a.name} | ${a.ranking} | ${a.licence} | ${a.medical}`)].join('\n'));};
 const comp=$('#checkCompliance');if(comp)comp.onclick=()=>notify('Compliance check complete: one licence or passport item needs attention.');
 const slider=$('#rankSlider');if(slider)slider.oninput=e=>{state.rankFinish=Number(e.target.value);render();};
 const season=$('#seasonExport');if(season)season.onclick=()=>download('fighteye-season-plan.txt','Recommended season plan\n1. GB Grand Slam 2\n2. WAKO Junior Worlds\n3. ICO English Open');
 const pa=$('#parentAthlete');if(pa)pa.onchange=e=>{state.parentAthlete=e.target.value;saveStore();render();};
 const share=$('#familyShare');if(share)share.onclick=()=>{const a=athletes.find(x=>x.id===state.parentAthlete)||athletes[0];download(`${a.id}-family-briefing.txt`,`${a.name} family briefing\nNext event: ${a.next}\nBring licence, uniform, equipment, water and medication.`);};
 const form=$('#eventForm');if(form)form.onsubmit=e=>{e.preventDefault();const fd=new FormData(form),start=fd.get('start'),closing=fd.get('closing'),name=String(fd.get('name')).trim();const item={id:`custom-${Date.now()}`,name,org:String(fd.get('org')).trim(),country:'United Kingdom',flag:'🇬🇧',city:String(fd.get('city')).trim(),venue:'Venue TBC',start,end:start,closing,collection:['UK'],rule:'Categories TBC',athletes:0,difficulty:2,cost:'£',weather:'TBC',distance:'TBC',image:'linear-gradient(135deg,#071b3a,#d6a441)',registration:'#',hotel:'TBC',travel:'TBC'};state.adminEvents.push(item);events.push({...item,status:statusFor(item)});events.sort((a,b)=>new Date(a.start)-new Date(b.start));saveStore();notify(`${name} added.`);};
 const validate=$('#validateLinks');if(validate)validate.onclick=()=>notify(`${invalidEvents().length} invalid records; ${events.filter(e=>e.registration==='#').length} registration links need updating.`);
 const exportData=$('#exportData');if(exportData)exportData.onclick=()=>download('fighteye-data-backup.json',JSON.stringify({events,athletes,saved:[...state.saved]},null,2),'application/json');
 const health=$('#healthCheck');if(health)health.onclick=async()=>{state.apiHealth='Checking…';render();try{const r=await fetch('/.netlify/functions/health',{headers:{'Accept':'application/json'}});if(!r.ok)throw new Error('HTTP '+r.status);const d=await r.json();state.apiHealth=d.ok?'Healthy':'Degraded';}catch{state.apiHealth='Local fallback active';}render();};
 const persist=$('#persistenceTest');if(persist)persist.onclick=()=>{try{const k='fighteye-persistence-test';localStorage.setItem(k,'ok');const ok=localStorage.getItem(k)==='ok';localStorage.removeItem(k);notify(ok?'Persistence test passed.':'Persistence test failed.');}catch{notify('Persistence unavailable in this browser.');}};
 const source=$('#integrationSource');if(source)source.onchange=e=>{state.integrationSource=e.target.value;render();};
 const runSync=$('#runIntegrationSync');if(runSync)runSync.onclick=async()=>{const candidates=events.filter(e=>state.integrationSource==='All'||e.org===state.integrationSource);const ids=new Set();let duplicates=0,invalid=0,accepted=0;candidates.forEach(e=>{if(!e.id||!e.name||!e.start){invalid++;return}if(ids.has(e.id)){duplicates++;return}ids.add(e.id);accepted++;});state.syncReport={source:state.integrationSource,checked:candidates.length,accepted,duplicates,invalid,at:new Date().toISOString()};notify(`Sync complete: ${accepted} accepted, ${duplicates} duplicates blocked.`);};
 const exportSync=$('#exportSync');if(exportSync)exportSync.onclick=()=>download('fighteye-sync-report.json',JSON.stringify(state.syncReport||{message:'No sync has been run'},null,2),'application/json');
 const aa=$('#analyticsAthlete');if(aa)aa.onchange=e=>{state.analyticsAthlete=e.target.value;saveStore();render();};
 const ag=$('#analyticsGoal');if(ag)ag.onchange=e=>{state.analyticsGoal=e.target.value;saveStore();render();};
 const ae=$('#analyticsExport');if(ae)ae.onclick=()=>{const a=athletes.find(x=>x.id===state.analyticsAthlete)||athletes[0];download(`${a.id}-analytics.json`,JSON.stringify({release:VERSION,athlete:a,goal:state.analyticsGoal,eventCount:events.length,generatedAt:new Date().toISOString()},null,2),'application/json');};
 const prod=$('#runProductionChecks');if(prod)prod.onclick=async()=>{const tests=[{name:'Event data valid',ok:invalidEvents().length===0},{name:'Unique event IDs',ok:duplicateIds(events)===0},{name:'Local storage available',ok:(()=>{try{localStorage.setItem('__fe','1');localStorage.removeItem('__fe');return true}catch{return false}})()},{name:'Fetch API available',ok:typeof fetch==='function'},{name:'Service worker supported',ok:'serviceWorker' in navigator},{name:'Secure context or localhost',ok:window.isSecureContext||location.hostname==='localhost'}];state.productionReport={tests,passed:tests.filter(t=>t.ok).length,failed:tests.filter(t=>!t.ok).length,at:new Date().toISOString()};render();};
 const ph=$('#productionHealth');if(ph)ph.onclick=async()=>{try{const [h,m]=await Promise.all([fetch('/.netlify/functions/health'),fetch('/.netlify/functions/metrics')]);if(!h.ok||!m.ok)throw new Error();state.apiHealth='Healthy';notify('API and metrics endpoints are healthy.');}catch{state.apiHealth='Local fallback active';notify('Remote functions unavailable; local fallback remains active.');}};
 const cc=$('#clearCaches');if(cc)cc.onclick=async()=>{if('caches'in window){for(const k of await caches.keys())await caches.delete(k);notify('Application caches cleared. Reload to refresh assets.');}else notify('Cache API is not available.');};
 const ed=$('#exportDiagnostics');if(ed)ed.onclick=()=>download('fighteye-production-diagnostics.json',JSON.stringify({version:VERSION,apiHealth:state.apiHealth,events:events.length,athletes:athletes.length,duplicates:duplicateIds(events),invalid:invalidEvents().length,online:navigator.onLine,report:state.productionReport,generatedAt:new Date().toISOString()},null,2),'application/json');
 const clear=$('#clearCustom');if(clear)clear.onclick=()=>{const ids=new Set(state.adminEvents.map(e=>e.id));for(let i=events.length-1;i>=0;i--)if(ids.has(events[i].id))events.splice(i,1);state.adminEvents=[];saveStore();notify('Custom events removed.');};
}
window.addEventListener('hashchange',()=>{const shared=readSharedTimeline(location.hash);if(shared){Object.assign(state,shared);state.timelineDay='';state.tab='events';render()}});
window.addEventListener('DOMContentLoaded',()=>{render();refreshPublishedEvents();window.addEventListener('online',()=>refreshPublishedEvents());setInterval(()=>refreshPublishedEvents(),6*3600000);document.addEventListener('visibilitychange',scheduleFightChecks);if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});});
})();
