/* RoutineOn: independent local-first PWA with opt-in user-scoped Supabase sync */
(() => {
'use strict';
const URL='https://rrjrtcpfluzahtaelwna.supabase.co';
const PUBLIC_KEY='sb_publishable_mKRYWFWh5Eb1R9FvW1ADVw_FIA8cYeW';
const KEY='routine-on-v1',PENDING_KEY='routine-on-pending-v1';
const fields=['gym','chore','study','vocab','game','sleep'];
const labels={gym:'헬스장',chore:'집안일',study:'Python',vocab:'말해보카',game:'게임',sleep:'수면'};
const machines=['레그프레스','체스트프레스','랫풀다운','시티드 로우'];
const $=id=>document.getElementById(id);
const pad=n=>String(n).padStart(2,'0');
const dateKey=d=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-');
const fromKey=key=>new Date(key+'T12:00:00');
const addDays=(key,n)=>{const d=fromKey(key);d.setDate(d.getDate()+n);return dateKey(d)};
const todayKey=()=>dateKey(new Date());
const clone=x=>JSON.parse(JSON.stringify(x));
const base=()=>({gym:{done:false,cardio:15,memo:'',exercises:machines.map(name=>({name,sets:2,reps:10,kg:''}))},chore:{done:false,text:''},study:{done:false,minutes:'',topic:''},vocab:{done:false,minutes:''},game:{done:false,start:'',end:''},sleep:{done:false,bed:'',wake:''}});
function load(){
try{const x=JSON.parse(localStorage.getItem(KEY)||'{}');return x&&x.records&&typeof x.records==='object'&&!Array.isArray(x.records)?x.records:{}}catch(_){return {}}
}
let records=load();
let pending=new Set();
try{const x=JSON.parse(localStorage.getItem(PENDING_KEY)||'[]');if(Array.isArray(x))pending=new Set(x.filter(y=>/^\d{4}-\d{2}-\d{2}$/.test(y)))}catch(_){}
let selected=todayKey(),weekBase=selected,deferredInstall=null;
const cloud={client:null,user:null,connected:false,loading:false,saving:false,unavailable:false,remote:new Map(),timer:null};
const equal=(a,b)=>stable(a)===stable(b);
function stable(x){if(Array.isArray(x))return '['+x.map(stable).join(',')+']';if(x&&typeof x==='object')return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+stable(x[k])).join(',')+'}';return JSON.stringify(x)}
function entry(day=selected){return records[day]||base()}
function saveLocal(){
try{localStorage.setItem(KEY,JSON.stringify({version:1,records}));localStorage.setItem(PENDING_KEY,JSON.stringify([...pending]));$('saveStatus').textContent=cloud.connected?'기기에 저장됨 · 클라우드 저장 대기 중':'이 기기에 자동 저장했어.';return true}catch(_){$('saveStatus').textContent='브라우저 저장 실패 · 저장 공간이나 권한을 확인해 줘.';return false}
}
function status(message,error=false){
$('cloudStatus').textContent=message;$('cloudStatus').classList.toggle('error',error);
$('saveStatus').textContent=cloud.connected?'기기 저장 · 클라우드 동기화 사용 중':'기기에 자동 저장 · 클라우드 '+(error?'확인 필요':'선택 사항');
}
function edit(section,field,value){
if(!records[selected])records[selected]=base();
if(!records[selected][section])records[selected][section]=base()[section];
records[selected][section][field]=value;
pending.add(selected);saveLocal();updateProgress();updateFeedback();schedulePush();
}
function plan(day){
const w=fromKey(day).getDay();return {gym:[0,1,4].includes(w),study:[3,5].includes(w),church:w===2}
}
function targets(day){const p=plan(day);return ['chore','vocab','game','sleep',...(p.gym?['gym']:[]),...(p.study?['study']:[])]}
function completion(day){const t=targets(day),r=entry(day);return {done:t.filter(k=>!!r[k]?.done).length,total:t.length}}
function minutes(time){
if(!/^\d{2}:\d{2}$/.test(time||''))return null;
const [h,m]=time.split(':').map(Number);return h<24&&m<60?h*60+m:null
}
function sleepSpan(bed,wake){
let a=minutes(bed),b=minutes(wake);if(a===null||b===null)return null;
if(a<720)a+=1440;
if(b<720)b+=1440;
if(b<=a)b+=1440;
const diff=b-a;return diff>0&&diff<=960?diff:null
}
function gameOnTime(t){const m=minutes(t);return m!==null&&m>=720&&m<=1380}
function updateProgress(){
const c=completion(selected),pct=Math.round(c.done/c.total*100);
$('progressRing').style.background='conic-gradient(var(--accent) 0% '+pct+'%,#445a4f '+pct+'% 100%)';
$('progressPercent').textContent=pct+'%';$('progressBar').style.width=pct+'%';
$('progressRatio').textContent=c.done+' / '+c.total+' 완료';
$('progressTitle').textContent=pct===100?'오늘의 목표 달성!':c.done?'좋아, '+c.done+'개 해냈어':'어제보다 한 가지 더';
$('progressText').textContent=pct===100?'오늘의 루틴을 잘 마무리했어.':c.done?'남은 일은 네 페이스대로.':'첫 번째 완료 표시부터 시작해 봐.';
}
function feedback(id,text,kind=''){$(id).textContent=text;$(id).className='feedback'+(kind?' '+kind:'')}
function updateFeedback(){
const r=entry();
if(r.game?.end)feedback('gameFeedback',gameOnTime(r.game.end)?'✓ 23시까지 게임을 마무리했어!':'23시 종료 목표를 넘겼어. 내일 다시 도전하자.',gameOnTime(r.game.end)?'good':'warn');
else feedback('gameFeedback','종료 시각을 기록하면 23시 목표를 확인해줄게.');
const n=sleepSpan(r.sleep?.bed,r.sleep?.wake);
if(n!==null)feedback('sleepFeedback','잠자리에 있었던 시간 약 '+Math.floor(n/60)+'시간 '+(n%60)+'분 · 실제 수면시간과 다를 수 있어.',n>=420?'good':'warn');
else feedback('sleepFeedback',r.sleep?.bed||r.sleep?.wake?'취침 시각과 다음 날 기상 시각을 모두 입력해 줘.':'두 시각을 기록하면 침대에 머문 시간을 계산해줄게.');
}
function setValue(id,value){$(id).value=value===undefined||value===null?'':value}
function renderMachines(){
const root=$('exerciseList');root.replaceChildren();
const data=entry().gym?.exercises||base().gym.exercises;
data.forEach((ex,i)=>{
const row=document.createElement('div');row.className='exercise-row';
for(const [field,label] of [['name','머신'],['sets','세트'],['reps','횟수'],['kg','kg']]){
const wrapper=document.createElement('label');wrapper.textContent=label;
const input=document.createElement('input');input.className='exercise-input';input.type=field==='name'?'text':'number';input.value=ex[field]??'';
if(field==='name')input.maxLength=50;else{input.min='0';input.max=field==='kg'?'500':'100';input.step=field==='kg'?'0.5':'1';input.inputMode='decimal'}
input.setAttribute('aria-label',(ex.name||'머신')+' '+label);
input.addEventListener('input',()=>{
if(!records[selected])records[selected]=base();
if(!Array.isArray(records[selected].gym.exercises))records[selected].gym.exercises=base().gym.exercises;
records[selected].gym.exercises[i][field]=field==='name'?input.value:(input.value===''?'':Math.max(0,Math.min(500,Number(input.value)||0)));
pending.add(selected);saveLocal();schedulePush();
});
wrapper.append(input);row.append(wrapper);
}
root.append(row);
});
}
function renderToday(){
const r=entry(),p=plan(selected);
$('dateInput').value=selected;
$('todayCaption').textContent=new Intl.DateTimeFormat('ko-KR',{month:'long',day:'numeric',weekday:'long'}).format(fromKey(selected))+' · 천천히 해도 괜찮아';
$('scheduleTag').textContent=p.gym?'헬스장 추천일':p.study?'Python 추천일':p.church?'교회 · 회복일':'자유롭게 조절하는 날';
$('gymSchedule').textContent=p.gym?'오늘의 주요 목표':'선택 운동';
$('studySchedule').textContent=p.study?'오늘의 주요 목표':'선택 공부';
for(const k of fields)$(k+'Done').checked=!!r[k]?.done;
for(const [id,val] of [
['cardioMinutes',r.gym?.cardio??15],['gymMemo',r.gym?.memo],['choreText',r.chore?.text],
['studyMinutes',r.study?.minutes],['studyTopic',r.study?.topic],['vocabMinutes',r.vocab?.minutes],
['gameStart',r.game?.start],['gameEnd',r.game?.end],['bedtime',r.sleep?.bed],['wakeTime',r.sleep?.wake]
])setValue(id,val);
renderMachines();updateProgress();updateFeedback();
}
function changeDate(offset){selected=addDays(selected,offset);weekBase=selected;renderToday()}
function show(view){
document.querySelectorAll('.view').forEach(el=>el.classList.toggle('hidden',el.id!=='view-'+view));
document.querySelectorAll('.bottom-nav button').forEach(b=>b.classList.toggle('active',b.dataset.view===view));
if(view==='today')renderToday();
if(view==='week')renderWeek();
if(view==='stats')renderStats();
if(view==='settings')showAccount();
window.scrollTo({top:0,behavior:'smooth'});
}
function monday(day){const d=fromKey(day);d.setDate(d.getDate()-((d.getDay()+6)%7));return dateKey(d)}
function renderWeek(){
const first=monday(weekBase),last=addDays(first,6);
$('weekRange').textContent=first.slice(5).replace('-','/')+' – '+last.slice(5).replace('-','/');
const container=$('weekCards');container.replaceChildren();
const totals=Object.fromEntries(fields.map(k=>[k,0]));
for(let i=0;i<7;i++){
const day=addDays(first,i),r=entry(day),c=completion(day);
for(const k of fields)if(r[k]?.done)totals[k]++;
const btn=document.createElement('button');btn.type='button';btn.className='week-day'+(day===selected?' active':'');
const weekday=document.createElement('span');weekday.textContent=['월','화','수','목','금','토','일'][i];
const num=document.createElement('strong');num.textContent=fromKey(day).getDate();
const dot=document.createElement('em');if(c.done)dot.className='hit';
const count=document.createElement('span');count.textContent=c.done+'/'+c.total;
btn.append(weekday,num,dot,count);btn.onclick=()=>{selected=day;weekBase=day;show('today')};
container.append(btn);
}
const summary=$('weekSummary');summary.replaceChildren();
for(const k of fields){
const div=document.createElement('div');div.className='summary-cell';
const a=document.createElement('span');a.textContent=labels[k];
const b=document.createElement('strong');b.textContent=totals[k]+'회';
div.append(a,b);summary.append(div);
}
}
function renderStats(){
const days=Array.from({length:14},(_,i)=>addDays(todayKey(),i-13));
const rs=days.map(day=>entry(day));
const total=k=>rs.filter(x=>x[k]?.done).length;
const minutesTotal=rs.reduce((n,x)=>n+(Number(x.study?.minutes)||0),0);
const endings=rs.filter(x=>x.game?.end);
const bedtime=rs.map(x=>sleepSpan(x.sleep?.bed,x.sleep?.wake)).filter(x=>x!==null);
const avg=bedtime.length?Math.round(bedtime.reduce((a,b)=>a+b,0)/bedtime.length):null;
const list=[['헬스장 방문',total('gym')+'회','최근 14일'],['Python 공부',minutesTotal+'분',total('study')+'일 완료'],['말해보카 공부',total('vocab')+'일','총 '+rs.reduce((n,x)=>n+(Number(x.vocab?.minutes)||0),0)+'분 기록'],['게임 23시 내 종료',endings.filter(x=>gameOnTime(x.game.end)).length+' / '+endings.length,'종료 시각 기록 기준'],['평균 잠자리 시간',avg===null?'기록 없음':Math.floor(avg/60)+'시간 '+(avg%60)+'분','실제 수면시간 아님']];
const cards=$('statsCards');cards.replaceChildren();
for(const [title,value,note] of list){
const div=document.createElement('div');div.className='stat-card';
for(const [tag,text] of [['span',title],['strong',value],['small',note]]){const el=document.createElement(tag);el.textContent=text;div.append(el)}
cards.append(div)
}
const bars=$('statsBars');bars.replaceChildren();
for(const day of days){
const p=completion(day),percent=Math.round(p.done/p.total*100);
const item=document.createElement('div');item.className='chart-item';
const bar=document.createElement('div');bar.className='bar'+(percent?' filled':'');bar.style.height=Math.max(3,percent)+'%';bar.title=day+' '+percent+'%';
const label=document.createElement('span');label.textContent=fromKey(day).getDate();item.append(bar,label);bars.append(item)
}
}
for(const k of fields)$(k+'Done').addEventListener('change',e=>edit(k,'done',e.target.checked));
for(const [id,part,field] of [
['cardioMinutes','gym','cardio'],['gymMemo','gym','memo'],['choreText','chore','text'],
['studyMinutes','study','minutes'],['studyTopic','study','topic'],['vocabMinutes','vocab','minutes'],['gameStart','game','start'],
['gameEnd','game','end'],['bedtime','sleep','bed'],['wakeTime','sleep','wake']
]){
$(id).addEventListener('input',e=>{
let v=e.target.value;
if(id==='cardioMinutes'||id==='studyMinutes'||id==='vocabMinutes')v=v===''?'':Math.max(0,Math.min(1440,Number(v)||0));
edit(part,field,v);
});
}
$('prevDate').onclick=()=>changeDate(-1);$('nextDate').onclick=()=>changeDate(1);
$('jumpToday').onclick=()=>{selected=todayKey();weekBase=selected;show('today')};
$('dateInput').addEventListener('change',e=>{if(/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)){selected=e.target.value;weekBase=selected;renderToday()}});
$('prevWeek').onclick=()=>{weekBase=addDays(weekBase,-7);renderWeek()};
$('nextWeek').onclick=()=>{weekBase=addDays(weekBase,7);renderWeek()};
document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>show(b.dataset.view)));
$('headerSettings').onclick=()=>show('settings');

function backup(){
const data=JSON.stringify({app:'RoutineOn',version:1,exportedAt:new Date().toISOString(),records},null,2);
const blob=new Blob([data],{type:'application/json'}),url=window.URL.createObjectURL(blob);
const a=document.createElement('a');a.href=url;a.download='routine-on-backup-'+todayKey()+'.json';
document.body.append(a);a.click();a.remove();setTimeout(()=>window.URL.revokeObjectURL(url),2000);
}
$('backup').onclick=()=>{backup();status('루틴 기록을 JSON으로 백업했어.')};
$('restoreButton').onclick=()=>$('restoreFile').click();
$('restoreFile').addEventListener('change',async e=>{
const file=e.target.files?.[0];e.target.value='';if(!file)return;
try{
if(file.size>3*1024*1024)throw Error('백업 파일은 3MB 이하여야 해.');
const obj=JSON.parse(await file.text());
if(obj.app!=='RoutineOn'||!obj.records||typeof obj.records!=='object'||Array.isArray(obj.records))throw Error('루틴온 백업 파일이 아니야.');
const items=Object.entries(obj.records);
if(items.some(([day,v])=>!/^\d{4}-\d{2}-\d{2}$/.test(day)||!v||typeof v!=='object'||Array.isArray(v)))throw Error('날짜별 기록 형식이 올바르지 않아.');
if(!window.confirm('이 기기 기록을 백업 파일로 교체할까? 교체 전 현재 기록을 자동 백업해.'))return;
backup();records=Object.fromEntries(items);pending=new Set(Object.keys(records));
cloud.connected=false;saveLocal();renderToday();showAccount();status('백업을 가져왔어. 클라우드를 사용했다면 다시 동기화 방향을 선택해 줘.');
}catch(e){status('가져오기 실패: '+e.message,true)}
});

async function fetchRemote(){
const found=new Map();let start=0;
while(true){
const {data,error}=await cloud.client.from('routine_entries').select('day,data,updated_at')
.eq('user_id',cloud.user.id).order('day',{ascending:true}).range(start,start+999);
if(error)throw error;
for(const row of data||[])found.set(row.day,{data:row.data,updated_at:row.updated_at});
if(!data||data.length<1000)break;
start+=1000;if(start>=10000)throw Error('기록이 너무 많아 전체 동기화에 실패했어.');
}
cloud.remote=found;
}
function equalCloud(){
const keys=Object.keys(records).sort(),other=[...cloud.remote.keys()].sort();
return equal(keys,other)&&keys.every(k=>equal(records[k],cloud.remote.get(k).data));
}
function showAccount(){
const signed=!!cloud.user;
$('loginForm').classList.toggle('hidden',signed);
$('accountPanel').classList.toggle('hidden',!signed);
$('accountEmail').textContent=signed?cloud.user.email||'로그인됨':'';
$('syncDecision').classList.toggle('hidden',!signed||cloud.connected||cloud.unavailable);
$('syncConnected').classList.toggle('hidden',!signed||!cloud.connected);
if(!signed||cloud.unavailable)return;
$('downloadCloud').classList.toggle('hidden',cloud.remote.size===0);
$('uploadCloud').textContent=cloud.remote.size?'기기 기록 우선으로 병합':'이 기기 기록 처음 업로드';
$('syncDecisionText').textContent=cloud.remote.size
?'클라우드에도 기록이 있어. 어느 기록을 기준으로 할지 선택해 줘.'
:'클라우드에 생활 기록이 아직 없어. 현재 기기의 기록을 첫 업로드할 수 있어.';
}
function persistPending(){try{localStorage.setItem(PENDING_KEY,JSON.stringify([...pending]))}catch(_){}}
async function sessionChanged(session){
if(!session?.user){
cloud.user=null;cloud.connected=false;cloud.remote.clear();cloud.unavailable=false;clearTimeout(cloud.timer);
showAccount();status('로그인 전 · 기록은 이 기기에 저장돼.');return;
}
if(cloud.user?.id===session.user.id&&(cloud.connected||cloud.loading))return;
cloud.loading=true;cloud.connected=false;cloud.unavailable=false;cloud.user=session.user;
status('계정과 클라우드 기록을 확인하고 있어…');showAccount();
try{
const {data:{user},error}=await cloud.client.auth.getUser();
if(error||!user)throw error||new Error('계정 확인 실패');
if(cloud.user?.id!==user.id)return;
cloud.user=user;await fetchRemote();
if(equalCloud()&&!pending.size){cloud.connected=true;status('✓ 클라우드 동기화 연결됨 · 자동 저장 중');}
else if(!cloud.remote.size&&!Object.keys(records).length){cloud.connected=true;status('✓ 새 계정이 연결됐어. 이제 기록하면 자동 저장돼.');}
else status('기기와 클라우드 기록을 비교해 줘. 선택 전까지 기기 기록은 보존돼.');
}catch(e){
cloud.unavailable=true;cloud.connected=false;
status('클라우드 조회 실패: '+e.message+'. 루틴용 SQL 설정을 확인해 줘. 로컬 기록은 유지돼.',true);
}finally{cloud.loading=false;showAccount()}
}
async function writeDay(day,data){
if(!cloud.user)throw Error('로그인이 필요해.');
const current=cloud.remote.get(day);
let result;
if(current){
result=await cloud.client.from('routine_entries').update({data})
.eq('user_id',cloud.user.id).eq('day',day).eq('updated_at',current.updated_at)
.select('updated_at').maybeSingle();
}else{
result=await cloud.client.from('routine_entries').insert({user_id:cloud.user.id,day,data}).select('updated_at').single();
}
if(result.error)throw result.error;
if(!result.data)throw Error(day+' 기록이 다른 기기에서 수정됐어. 먼저 비교해 줘.');
cloud.remote.set(day,{data,updated_at:result.data.updated_at});
}
function schedulePush(){
if(!cloud.connected||!cloud.user)return;
clearTimeout(cloud.timer);
cloud.timer=setTimeout(pushChanges,1100);
}
async function pushChanges(){
if(!cloud.connected||!cloud.user||cloud.saving||!pending.size)return;
if(!navigator.onLine){status('오프라인 · 기기에 저장했어. 다시 연결하면 동기화할게.');return}
cloud.saving=true;
try{
for(const day of [...pending]){
const snapshot=clone(records[day]||base());
await writeDay(day,snapshot);
if(equal(records[day],snapshot))pending.delete(day);
persistPending();
}
status('✓ 클라우드 저장 완료 · '+new Date().toLocaleTimeString('ko-KR'));
}catch(e){
cloud.connected=false;try{await fetchRemote()}catch(_){}
status('동기화 중단: '+e.message+'. 기기 기록은 보존돼. 충돌을 확인해 줘.',true);
showAccount();
}finally{
cloud.saving=false;
if(cloud.connected&&pending.size)schedulePush();
}
}
async function importCloud(){
if(!cloud.user||cloud.saving||cloud.unavailable)return;
if(Object.keys(records).length){
if(!window.confirm('클라우드 기록을 불러오면 기기 기록이 교체돼. 교체 전에 JSON 백업을 자동 다운로드할게. 계속할까?'))return;
backup();
}
records=Object.fromEntries([...cloud.remote].map(([day,value])=>[day,clone(value.data)]));
pending.clear();saveLocal();cloud.connected=true;
status('✓ 클라우드 기록을 가져왔어. 자동 동기화 연결됨.');
renderToday();showAccount();
}
async function uploadLocal(){
if(!cloud.user||cloud.saving||cloud.unavailable)return;
const conflicts=Object.keys(records).filter(day=>cloud.remote.has(day)&&!equal(records[day],cloud.remote.get(day).data));
if(conflicts.length&&!window.confirm('클라우드와 기록이 다른 날짜 '+conflicts.length+'개가 이 기기 내용으로 교체돼. 클라우드에만 있는 다른 날짜는 보존해. 계속할까?'))return;
cloud.saving=true;status('기기 기록을 클라우드에 올리고 있어…');
try{
for(const day of Object.keys(records).sort()){
const snapshot=clone(records[day]);
if(!cloud.remote.has(day)||!equal(snapshot,cloud.remote.get(day).data))await writeDay(day,snapshot);
if(equal(records[day],snapshot))pending.delete(day);
}
for(const [day,v] of cloud.remote)if(!(day in records))records[day]=clone(v.data);
saveLocal();cloud.connected=true;status('✓ 기기 기록 업로드 완료. 자동 동기화 연결됨.');
renderToday();showAccount();
}catch(e){
cloud.connected=false;try{await fetchRemote()}catch(_){}
status('업로드 중단: '+e.message+'. 기기 기록은 그대로 있어.',true);showAccount();
}finally{cloud.saving=false;if(cloud.connected&&pending.size)schedulePush()}
}
async function syncNow(){
if(!cloud.user||!cloud.connected||cloud.saving)return;
status('다른 기기의 최신 기록을 확인하고 있어…');
try{
const previous=new Map(cloud.remote);
await fetchRemote();
const changed=[...cloud.remote].some(([day,val])=>{
const old=previous.get(day);
if(pending.has(day))return !old||old.updated_at!==val.updated_at;
return !(day in records)||!equal(records[day],val.data);
})||[...previous].some(([day])=>!cloud.remote.has(day));
if(changed){
cloud.connected=false;
status('다른 기기에서 기록이 변경됐어. 어느 기록을 사용할지 확인해 줘.',true);showAccount();return;
}
for(const day of Object.keys(records))if(!cloud.remote.has(day)||!equal(records[day],cloud.remote.get(day).data))pending.add(day);
persistPending();
if(pending.size)await pushChanges();else status('✓ 모든 기록이 최신 상태야.');
}catch(e){cloud.connected=false;status('동기화 확인 실패: '+e.message,true);showAccount()}
}
$('downloadCloud').onclick=importCloud;
$('uploadCloud').onclick=uploadLocal;
$('syncNow').onclick=syncNow;
$('loginForm').addEventListener('submit',async e=>{
e.preventDefault();
if(!cloud.client){status('Supabase 라이브러리를 불러오지 못했어. 인터넷 연결을 확인해 줘.',true);return}
const email=$('email').value.trim(),password=$('password').value;
const btn=$('loginForm').querySelector('[type="submit"]');btn.disabled=true;
try{
const {error}=await cloud.client.auth.signInWithPassword({email,password});
if(error)throw error;
$('password').value='';status('로그인 성공 · 클라우드 기록 확인 중…');
}catch(e){status('로그인 실패: '+e.message,true)}finally{btn.disabled=false}
});
$('forgotPassword').onclick=async()=>{
if(!cloud.client){status('Supabase 연결이 준비되지 않았어.',true);return}
const email=$('email').value.trim();
if(!email){status('먼저 이메일 주소를 입력해 줘.',true);$('email').focus();return}
$('forgotPassword').disabled=true;
try{
const {error}=await cloud.client.auth.resetPasswordForEmail(email,{redirectTo:window.location.origin+window.location.pathname});
if(error)throw error;
status('입력한 이메일로 비밀번호 복구 메일을 요청했어. 메일함과 스팸함을 확인해 줘.');
}catch(e){status('복구 메일 요청 실패: '+e.message,true)}
finally{$('forgotPassword').disabled=false}
};
$('recoveryForm').addEventListener('submit',async e=>{
e.preventDefault();
if(!cloud.client){status('Supabase 연결을 확인해 줘.',true);return}
const password=$('newPassword').value;
if(password.length<8){status('새 비밀번호는 8자 이상 입력해 줘.',true);return}
const button=$('recoveryForm').querySelector('button');
button.disabled=true;
try{
const {error}=await cloud.client.auth.updateUser({password});
if(error)throw error;
$('newPassword').value='';
$('recoveryPanel').classList.add('hidden');
status('✓ 비밀번호가 변경됐어. 기존 계정으로 계속 사용할 수 있어.');
}catch(e){status('비밀번호 변경 실패: '+e.message,true)}
finally{button.disabled=false}
});
$('signup').onclick=async()=>{
if(!cloud.client){status('Supabase 라이브러리를 불러오지 못했어.',true);return}
const email=$('email').value.trim(),password=$('password').value;
if(!email||password.length<6){status('이메일과 6자 이상 비밀번호를 입력해 줘.',true);return}
$('signup').disabled=true;
try{
const {data,error}=await cloud.client.auth.signUp({email,password,options:{emailRedirectTo:window.location.origin+window.location.pathname}});
if(error)throw error;
status(data.session?'가입과 로그인 완료! 클라우드 기록을 확인 중…':'가입 요청 완료! 이메일 인증 후 로그인해 줘.');
$('password').value='';
}catch(e){status('회원가입 실패: '+e.message,true)}finally{$('signup').disabled=false}
};
$('signOut').onclick=async()=>{
if(cloud.saving){status('저장 진행 중이야. 완료 후 로그아웃해 줘.',true);return}
if(cloud.connected&&pending.size)await syncNow();
if(cloud.connected&&pending.size){status('아직 동기화되지 않은 기록이 있어. 백업을 다운로드한 뒤 로그아웃해 줘.',true);return}
try{
const {error}=await cloud.client.auth.signOut();
if(error)throw error;
status('로그아웃했어. 이 기기의 생활 기록은 남아 있어.');
}catch(e){status('로그아웃 실패: '+e.message,true)}
};
window.addEventListener('online',()=>{if(cloud.connected&&cloud.user)syncNow()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&cloud.connected&&cloud.user)syncNow()});
window.addEventListener('beforeinstallprompt',e=>{
e.preventDefault();deferredInstall=e;$('installApp').classList.remove('hidden');
});
$('installApp').onclick=async()=>{
if(!deferredInstall)return;
deferredInstall.prompt();
await deferredInstall.userChoice;
deferredInstall=null;$('installApp').classList.add('hidden');
};
if('serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(()=>{}));
try{
if(window.supabase?.createClient){
cloud.client=window.supabase.createClient(URL,PUBLIC_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,flowType:'pkce'}});
cloud.client.auth.onAuthStateChange((event,session)=>{
if(event==='PASSWORD_RECOVERY')setTimeout(()=>{show('settings');$('recoveryPanel').classList.remove('hidden');status('복구 링크 확인 완료. 아래에서 새로운 비밀번호를 설정해 줘.');},0);
if(['INITIAL_SESSION','SIGNED_IN','SIGNED_OUT','USER_UPDATED'].includes(event))setTimeout(()=>sessionChanged(session),0);
});
status('클라우드 연결 준비 완료. 계정을 로그인하면 기록을 가져올 수 있어.');
}else status('오프라인 모드 · 클라우드 라이브러리를 불러오지 못했어. 로컬 기록은 이용 가능해.');
}catch(e){status('클라우드 초기화 실패: '+e.message,true)}
renderToday();show('today');
})();
