/* RoutineOn: independent local-first PWA with opt-in user-scoped Supabase sync */
(() => {
'use strict';
const URL='https://rrjrtcpfluzahtaelwna.supabase.co';
const PUBLIC_KEY='sb_publishable_mKRYWFWh5Eb1R9FvW1ADVw_FIA8cYeW';
const KEY='routine-on-v1',PENDING_KEY='routine-on-pending-v1',THEME_KEY='routine-on-theme';
const fields=['gym','chore','study','vocab','game','sleep'];
const labels={gym:'헬스장',chore:'집안일',study:'Python',vocab:'말해보카',game:'게임',sleep:'수면'};
/* 0=Sunday ... 6=Saturday. Sets and reps are gentle return-to-training targets, not 1RM prescriptions. */
const workoutPresets={
  0:{title:'어깨 + 하체 B',short:'어깨·하체 B',note:'가벼운 스쿼트는 자세가 안정적일 때만. 어깨 프레스는 무리하지 말고, 몸 상태에 따라 레그프레스로 대체해.',items:[
    ['스쿼트 (가벼운 자세 연습)',2,8],['레그 컬',2,12],['숄더프레스 머신',2,10],['사이드 레터럴 레이즈',2,12],['리버스 펙덱 (어깨 후면)',2,12]
  ]},
  1:{title:'가슴 + 삼두 A',short:'가슴·삼두 A',note:'벤치프레스를 먼저 수행하고, 펙덱은 가슴 마무리 운동으로 사용해. 모든 세트에서 3회 정도 여유를 남겨.',items:[
    ['벤치프레스',2,8],['인클라인 덤벨 프레스',2,10],['펙덱 플라이 (가슴 모으는 머신)',2,12],['케이블 로프 푸시다운 (삼두)',2,12]
  ]},
  2:{title:'등 + 이두 A',short:'등·이두 A',note:'어시스트 풀업은 보조 무게를 충분히 써도 좋아. 수직 당기기와 수평 당기기를 나눠 실시해.',items:[
    ['어시스트 풀업',2,8],['랫풀다운',2,10],['시티드 로우',2,10],['덤벨 컬',2,12]
  ]},
  3:{title:'어깨 + 하체 A',short:'어깨·하체 A',note:'레그프레스와 레그 컬로 하체를 먼저 준비하고, 숄더프레스는 목요일 가슴 운동에 지장 없게 가볍게.',items:[
    ['레그프레스',2,10],['레그 컬',2,12],['덤벨 숄더프레스',2,10],['사이드 레터럴 레이즈',2,12],['리버스 펙덱 (어깨 후면)',2,12]
  ]},
  4:{title:'가슴 + 삼두 B',short:'가슴·삼두 B',note:'머신과 덤벨을 번갈아 사용해. 전날 어깨가 피곤하면 프레스 중량이나 세트를 줄여.',items:[
    ['체스트 프레스 머신',2,10],['덤벨 벤치프레스',2,10],['펙덱 플라이 (가슴 모으는 머신)',2,12],['케이블 로프 푸시다운 (삼두)',2,12]
  ]},
  5:{title:'등 + 이두 B',short:'등·이두 B',note:'롱풀은 앉아서 케이블을 당기는 로우 동작이야. 시티드 로우와 비슷해서 서로 다른 요일에 배치했어.',items:[
    ['랫풀다운',2,10],['롱풀 (시티드 케이블 로우)',2,10],['어시스트 풀업',2,8],['해머 컬',2,12]
  ]}
};
/* Prioritize the current three-day Mon/Wed/Fri routine; off-day plans are optional. */
const workoutForDay=day=>{
  const w=fromKey(day).getDay(),map={0:0,1:1,2:5,3:2,4:4,5:3};
  return workoutPresets[map[w]]||null;
};
const presetExercises=day=>(workoutForDay(day)?.items||[]).map(([name,sets,reps])=>({name,sets,reps,kg:''}));
const $=id=>document.getElementById(id);
const pad=n=>String(n).padStart(2,'0');
const dateKey=d=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-');
const fromKey=key=>new Date(key+'T12:00:00');
const addDays=(key,n)=>{const d=fromKey(key);d.setDate(d.getDate()+n);return dateKey(d)};
const todayKey=()=>dateKey(new Date());
const clone=x=>JSON.parse(JSON.stringify(x));
const base=(day=todayKey())=>({gym:{done:false,cardio:15,memo:'',exercises:presetExercises(day)},chore:{done:false,text:''},study:{done:false,minutes:'',topic:''},vocab:{done:false,minutes:''},game:{done:false,start:'',end:''},sleep:{done:false,bed:'',wake:''},body:{weight:'',muscle:'',fatMass:'',fatPct:'',waist:'',memo:''}});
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
function entry(day=selected){return records[day]||base(day)}
function saveLocal(){
try{localStorage.setItem(KEY,JSON.stringify({version:1,records}));localStorage.setItem(PENDING_KEY,JSON.stringify([...pending]));$('saveStatus').textContent=cloud.connected?'기기에 저장됨 · 클라우드 저장 대기 중':'이 기기에 자동 저장했어.';return true}catch(_){$('saveStatus').textContent='브라우저 저장 실패 · 저장 공간이나 권한을 확인해 줘.';return false}
}
function status(message,error=false){
$('cloudStatus').textContent=message;$('cloudStatus').classList.toggle('error',error);
$('saveStatus').textContent=cloud.connected?'기기 저장 · 클라우드 동기화 사용 중':'기기에 자동 저장 · 클라우드 '+(error?'확인 필요':'선택 사항');
}
function edit(section,field,value){
if(!records[selected])records[selected]=base(selected);
if(!records[selected][section])records[selected][section]=base(selected)[section];
records[selected][section][field]=value;
pending.add(selected);saveLocal();updateProgress();updateFeedback();schedulePush();
}
function plan(day){
const w=fromKey(day).getDay();return {gym:[1,3,5].includes(w),study:w>=1&&w<=5,church:w===0}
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
$('progressRing').style.background='conic-gradient(var(--accent) 0% '+pct+'%,var(--progress-track) '+pct+'% 100%)';
$('progressPercent').textContent=pct+'%';$('progressBar').style.width=pct+'%';
$('progressRatio').textContent=c.done+' / '+c.total+' 완료';
$('progressTitle').textContent=pct===100?'오늘의 목표 달성!':c.done?'좋아, '+c.done+'개 해냈어':'어제보다 한 가지 더';
$('progressText').textContent=pct===100?'오늘의 루틴을 잘 마무리했어.':c.done?'남은 일은 네 페이스대로.':'첫 번째 완료 표시부터 시작해 봐.';
refreshLauncher();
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
function saveExerciseList(list){
  if(!records[selected])records[selected]=base(selected);
  if(!records[selected].gym)records[selected].gym=base(selected).gym;
  records[selected].gym.exercises=list;
  pending.add(selected);saveLocal();schedulePush();refreshLauncher();
}
function activeExercises(){
  const saved=records[selected]?.gym?.exercises;
  return Array.isArray(saved)?saved:presetExercises(selected);
}
function renderMachines(){
  const root=$('exerciseList');root.replaceChildren();
  const preset=workoutForDay(selected),saved=records[selected]?.gym?.exercises,data=activeExercises();
  $('workoutPlanNote').textContent=preset
    ?preset.note+' · 복귀 첫 2주는 종목당 2세트, 2~4회 여유를 남기고 진행해.'
    :'오늘은 쉬어도 좋아. 운동했다면 종목을 직접 추가해서 기록해.';
  $('workoutPlanCaption').textContent=Array.isArray(saved)
    ?'이 날짜의 실제 운동 기록이야. 원하는 종목을 추가·수정할 수 있어.'
    :'추천 운동이 미리 채워져 있어. 필요 없는 종목은 지워도 돼.';
  $('exerciseCount').textContent=data.length+'종목';
  $('exerciseEmpty').classList.toggle('hidden',data.length!==0);
  $('applyWorkoutPreset').classList.toggle('hidden',!preset);
  $('gymDetails').querySelector('summary').textContent=preset?'웨이트 운동 기록 · '+preset.short:'웨이트 운동 기록 · 직접 추가';
  data.forEach((ex,i)=>{
    const card=document.createElement('div');card.className='exercise-card';
    const head=document.createElement('div');head.className='exercise-card-head';
    const number=document.createElement('span');number.className='exercise-number';number.textContent='EXERCISE '+String(i+1).padStart(2,'0');
    const remove=document.createElement('button');remove.type='button';remove.className='exercise-remove';
    remove.textContent='삭제';remove.setAttribute('aria-label',(ex.name||'운동')+' 삭제');
    remove.onclick=()=>{
      const list=activeExercises(),target=list[i];if(!target)return;
      const hasData=target.kg!==''&&target.kg!==null&&target.kg!==undefined;
      if(hasData&&!window.confirm('기록한 중량이 있는 "'+(target.name||'이 종목')+'"을 삭제할까?'))return;
      saveExerciseList(list.filter((_,idx)=>idx!==i));renderMachines();
    };
    head.append(number,remove);
    const nameLabel=document.createElement('label');nameLabel.className='exercise-name-label';
    nameLabel.textContent='운동 종목';
    const nameInput=document.createElement('input');nameInput.className='exercise-input exercise-name';nameInput.type='text';
    nameInput.maxLength=60;nameInput.placeholder='예: 덤벨 벤치프레스';nameInput.value=ex.name??'';
    nameInput.setAttribute('aria-label','운동 '+(i+1)+' 종목 이름');
    nameInput.addEventListener('input',()=>{const list=activeExercises();if(!list[i])return;list[i].name=nameInput.value;saveExerciseList(list)});
    nameLabel.append(nameInput);
    const values=document.createElement('div');values.className='exercise-values';
    for(const [field,label,unit] of [['sets','세트','세트'],['reps','횟수','회'],['kg','중량','kg']]){
      const wrapper=document.createElement('label');wrapper.textContent=label;
      const input=document.createElement('input');input.className='exercise-input';
      input.type='number';input.min='0';input.max=field==='kg'?'500':'100';
      input.step=field==='kg'?'0.5':'1';input.inputMode='decimal';input.placeholder=field==='kg'?'선택':'0';
      input.value=ex[field]??'';input.setAttribute('aria-label',(ex.name||'운동 '+(i+1))+' '+label+' '+unit);
      input.addEventListener('input',()=>{
        if(input.value!==''&&!input.validity.valid)return;
        const list=activeExercises();if(!list[i])return;
        list[i][field]=input.value===''?'':Number(input.value);saveExerciseList(list);
      });
      wrapper.append(input);values.append(wrapper);
    }
    card.append(head,nameLabel,values);root.append(card);
  });
}
$('addExercise').addEventListener('click',()=>{
  const list=activeExercises().map(ex=>({...ex}));
  list.push({name:'',sets:2,reps:10,kg:''});
  saveExerciseList(list);renderMachines();$('gymDetails').open=true;
  const input=$('exerciseList').lastElementChild?.querySelector('.exercise-name');
  if(input){input.focus();input.scrollIntoView({block:'nearest',behavior:'smooth'});}
});
$('applyWorkoutPreset').addEventListener('click',()=>{
const preset=workoutForDay(selected);if(!preset)return;
if(Array.isArray(records[selected]?.gym?.exercises)&&records[selected].gym.exercises.length){
if(!window.confirm('이 날짜에 저장된 운동 종목·세트·횟수·중량을 추천 루틴으로 바꿀까? 다른 생활 기록은 유지돼.'))return;
}
if(!records[selected])records[selected]=base(selected);
if(!records[selected].gym)records[selected].gym=base(selected).gym;
records[selected].gym.exercises=presetExercises(selected);
pending.add(selected);saveLocal();schedulePush();renderMachines();
$('gymDetails').open=true;
});
/* Optional InBody entries coexist with the existing day JSON and sync unchanged. */
const bodyFields=[['weight','체중','kg'],['muscle','골격근량','kg'],['fatMass','체지방량','kg'],['fatPct','체지방률','%'],['waist','허리둘레','cm']];
const bodyNumber=v=>v!==''&&v!==null&&v!==undefined&&Number.isFinite(Number(v))?Number(v):null;
function measuredDays(){
  return Object.entries(records).filter(([day,r])=>/^\d{4}-\d{2}-\d{2}$/.test(day)&&
    r&&r.body&&bodyFields.some(([field])=>bodyNumber(r.body[field])!==null))
    .map(([day,r])=>({day,body:r.body})).sort((a,b)=>a.day.localeCompare(b.day));
}
const bodyFormat=(v,suffix='')=>bodyNumber(v)===null?'—':bodyNumber(v).toLocaleString('ko-KR',{maximumFractionDigits:1})+suffix;
function renderBodyStatus(){
  const days=measuredDays(),now=days.find(x=>x.day===selected),prev=days.filter(x=>x.day<selected).pop();
  $('bodyRecordStatus').textContent=now?'✓ 이 날짜의 인바디 기록이 저장돼 있어.':'이 날짜에는 아직 인바디 기록이 없어.';
  const latest=days.filter(x=>x.day<=selected).pop()||days.at(-1);
  $('bodyLatest').textContent=latest
    ?'최근 기록 '+latest.day+' · 체중 '+bodyFormat(latest.body.weight,'kg')+' · 골격근량 '+bodyFormat(latest.body.muscle,'kg')+' · 체지방률 '+bodyFormat(latest.body.fatPct,'%')
    :'첫 인바디를 기록해 봐. 측정일을 선택하면 과거 기록도 추가할 수 있어.';
  if(now&&prev&&bodyNumber(now.body.weight)!==null&&bodyNumber(prev.body.weight)!==null){
    const delta=bodyNumber(now.body.weight)-bodyNumber(prev.body.weight);
    $('bodyDelta').textContent='이전 측정('+prev.day+')보다 체중 '+(delta>0?'+':'')+delta.toFixed(1)+'kg';
  }else $('bodyDelta').textContent='';
}
function renderBodyInputs(){
  const data=entry().body||{};
  for(const [field] of bodyFields)setValue('body-'+field,data[field]);
  setValue('body-memo',data.memo);
  renderBodyStatus();
}
function renderBodyHistory(){
  const all=measuredDays(),latest=all.at(-1),prev=all.at(-2);
  const cards=$('bodySummaryCards');cards.replaceChildren();
  for(const [field,label,unit] of [['weight','체중','kg'],['muscle','골격근량','kg'],['fatPct','체지방률','%']]){
    const card=document.createElement('div');card.className='body-summary-card';
    const labelEl=document.createElement('span');labelEl.textContent=label;
    const value=document.createElement('strong');value.textContent=latest?bodyFormat(latest.body[field],unit):'—';
    const detail=document.createElement('small');
    if(prev&&latest&&bodyNumber(latest.body[field])!==null&&bodyNumber(prev.body[field])!==null){
      const d=bodyNumber(latest.body[field])-bodyNumber(prev.body[field]);
      detail.textContent='직전 대비 '+(d>0?'+':'')+d.toFixed(1)+unit;
    }else detail.textContent=latest?latest.day:'첫 기록을 남겨 봐';
    card.append(labelEl,value,detail);cards.append(card);
  }
  const root=$('bodyHistory');root.replaceChildren();
  $('bodyHistoryCount').textContent=all.length+'회 측정';
  if(!all.length){const empty=document.createElement('p');empty.className='tiny-note';empty.textContent='아직 등록한 인바디가 없어. 오늘 화면에서 측정한 날짜로 이동해 기록해 봐.';root.append(empty);return;}
  all.slice().reverse().slice(0,12).forEach(({day,body})=>{
    const item=document.createElement('button');item.type='button';item.className='body-history-row';
    const left=document.createElement('span');left.className='body-history-date';left.textContent=day;
    const right=document.createElement('span');right.className='body-history-numbers';
    right.textContent='체중 '+bodyFormat(body.weight,'kg')+' · 근육 '+bodyFormat(body.muscle,'kg')+' · 체지방률 '+bodyFormat(body.fatPct,'%');
    item.append(left,right);
    item.onclick=()=>{selected=day;weekBase=day;show('today');setCardExpanded($('bodyCard'),true);$('bodyCard').scrollIntoView({block:'start',behavior:'smooth'})};
    root.append(item);
  });
}
for(const [field] of bodyFields){
  $('body-'+field).addEventListener('input',e=>{
    const input=e.target;
    if(input.value!==''&&!input.validity.valid){$('bodyRecordStatus').textContent='수치 범위를 확인해 줘.';return;}
    edit('body',field,input.value===''?'':Number(input.value));renderBodyStatus();
  });
}
$('body-memo').addEventListener('input',e=>edit('body','memo',e.target.value));
/* Daily routine accordion: keep all tasks visible as compact headers and
   expand only the section being edited. Checkbox taps never toggle the panel. */
function setCardExpanded(card,expanded){
  if(!card)return;
  if(expanded){
    document.querySelectorAll('#view-today .task-card').forEach(other=>{
      if(other!==card)setCardExpanded(other,false);
    });
  }
  const panel=card.querySelector('.task-body');
  const button=card.querySelector('.task-collapse-btn');
  if(!panel||!button)return;
  panel.hidden=!expanded;
  card.classList.toggle('expanded',expanded);
  button.setAttribute('aria-expanded',String(expanded));
  const title=card.querySelector('.task-title h3')?.textContent||'메뉴';
  button.setAttribute('aria-label',title+(expanded?' 접기':' 펼치기'));
  refreshLauncher();
}
function setupCollapsibleCards(){
  document.querySelectorAll('#view-today .task-card').forEach((card,i)=>{
    const head=card.querySelector('.task-head');
    const panel=card.querySelector('.task-body');
    if(!head||!panel)return;
    if(!panel.id)panel.id='routine-panel-'+(i+1);
    const button=document.createElement('button');
    button.type='button';
    button.className='task-collapse-btn';
    button.textContent='⌄';
    button.setAttribute('aria-controls',panel.id);
    head.insertBefore(button,head.querySelector('.switch-check'));
    button.addEventListener('click',event=>{
      event.stopPropagation();
      setCardExpanded(card,panel.hidden);
    });
    head.addEventListener('click',event=>{
      if(event.target.closest('button,input,label,a'))return;
      setCardExpanded(card,panel.hidden);
    });
    setCardExpanded(card,false);
  });
}

/* Navigation-first routine launcher: icons stay visible, one record panel opens. */
function refreshLauncher(){
  let selectedName='';
  document.querySelectorAll('#routineLauncher .routine-tile').forEach(tile=>{
    const card=$(tile.getAttribute('aria-controls'));
    const active=!!card?.classList.contains('expanded');
    const done=tile.dataset.section==='body'
      ?measuredDays().some(item=>item.day===selected)
      :!!entry()[tile.dataset.section]?.done;
    tile.classList.toggle('selected',active);
    tile.classList.toggle('completed',done);
    tile.setAttribute('aria-expanded',String(active));
    tile.setAttribute('aria-pressed',String(active));
    const name=tile.querySelector('.routine-tile-name')?.textContent||'메뉴';
    tile.setAttribute('aria-label',name+(active?' 기록 닫기':' 기록 열기')+(done?' · 완료':''));
    if(active)selectedName=name;
  });
  const heading=document.querySelector('#view-today .monthly-heading');
  if(heading)heading.classList.toggle('hidden',!$('bodyCard').classList.contains('expanded'));
  $('routineLauncherHelp').textContent=selectedName
    ?selectedName+' 기록이 열렸어. 다른 아이콘을 눌러 전환할 수 있어.'
    :'아이콘을 누르면 기록 메뉴가 펼쳐져.';
}
function setupLauncher(){
  $('view-today').classList.add('launcher-ready');
  document.querySelectorAll('#routineLauncher .routine-tile').forEach(tile=>{
    tile.addEventListener('click',()=>{
      const card=$(tile.getAttribute('aria-controls'));
      if(!card)return;
      const willOpen=!card.classList.contains('expanded');
      setCardExpanded(card,willOpen);
      if(willOpen){
        const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
        card.scrollIntoView({block:'nearest',behavior:reduced?'auto':'smooth'});
      }
    });
  });
  refreshLauncher();
}
function applyTheme(theme,storePreference=true){
  const mode=theme==='dark'?'dark':'light';
  document.documentElement.setAttribute('data-theme',mode);
  const button=$('themeToggle');
  button.textContent=mode==='dark'?'☀':'☾';
  const description=mode==='dark'?'라이트 모드 켜기':'다크 모드 켜기';
  button.setAttribute('aria-label',description);
  button.setAttribute('title',description);
  button.setAttribute('aria-pressed',String(mode==='dark'));
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content',mode==='dark'?'#17232B':'#F6F8FB');
  if(storePreference)try{localStorage.setItem(THEME_KEY,mode)}catch(_){}
}
function setupTheme(){
  let chosen='light';
  try{chosen=localStorage.getItem(THEME_KEY)||'light'}catch(_){}
  applyTheme(chosen,false);
  $('themeToggle').addEventListener('click',()=>{
    applyTheme(document.documentElement.getAttribute('data-theme')==='dark'?'light':'dark');
  });
}

/* A dedicated project and personal-goal planner.
   Optional plans[] entries are kept in the existing date-keyed record JSON.
   This is compatible with original RoutineOn local and cloud backups. */
const planCategories={project:'프로젝트',content:'콘텐츠',study:'공부',personal:'개인 생활',other:'기타'};
const planStatuses={todo:'할 일',doing:'진행 중',done:'완료'};
let editingPlan=null,calendarMonth=selected.slice(0,7);
const validDay=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(fromKey(s).getTime())&&dateKey(fromKey(s))===s;
function allPersonalPlans(){
  const list=[];
  for(const [day,r] of Object.entries(records)){
    if(!validDay(day)||!Array.isArray(r?.plans))continue;
    for(const item of r.plans){
      if(item&&typeof item==='object'&&typeof item.title==='string'&&item.title.trim())
        list.push({day,item});
    }
  }
  return list;
}
function planSort(a,b){
  const ad=a.item.status==='done',bd=b.item.status==='done';
  if(ad!==bd)return ad?1:-1;
  const da=a.item.scheduled||a.item.due||'9999-12-31';
  const db=b.item.scheduled||b.item.due||'9999-12-31';
  if(da!==db)return da.localeCompare(db);
  if(!ad){const aDoing=a.item.status==='doing',bDoing=b.item.status==='doing';if(aDoing!==bDoing)return aDoing?-1:1;}
  return String(b.item.createdAt||b.day).localeCompare(String(a.item.createdAt||a.day));
}
function planCollection(){return allPersonalPlans().sort(planSort)}
function plansForDate(day){return planCollection().filter(({item})=>item.scheduled===day||item.due===day)}
function planNewId(){return 'plan-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,11)}
function persistPlan(day,update){
  if(!records[day])records[day]=base(day);
  if(!Array.isArray(records[day].plans))records[day].plans=[];
  update(records[day].plans);
  pending.add(day);saveLocal();schedulePush();
  renderPlanPreview();
  if(!$('view-plans').classList.contains('hidden'))renderPlanList();
  if(!$('view-week').classList.contains('hidden'))renderCalendar();
}
function addPersonalPlan({title,note='',scheduled='',due='',category='project'}){
  const clean=String(title||'').trim().slice(0,100);
  if(!clean)return false;
  const when=validDay(scheduled)?scheduled:'';
  const deadline=validDay(due)?due:'';
  const day=when||todayKey();
  const now=new Date().toISOString();
  persistPlan(day,plans=>plans.push({
    id:planNewId(),title:clean,note:String(note||'').trim().slice(0,500),
    scheduled:when,due:deadline,
    category:planCategories[category]?category:'other',
    status:'todo',createdAt:now,updatedAt:now
  }));
  return true;
}
function changePersonalPlan(day,id,changes){
  persistPlan(day,plans=>{
    const item=plans.find(x=>x&&x.id===id);
    if(item)Object.assign(item,changes,{updatedAt:new Date().toISOString()});
  });
}
function resetPlanForm(){
  editingPlan=null;
  $('planForm').reset();
  $('planDate').value=selected;
  $('planSubmit').textContent='+ 계획 추가';
  $('planCancelEdit').classList.add('hidden');
  $('planFormHeading').textContent='새 계획 추가';
}
function beginPlanEdit(ref){
  editingPlan={day:ref.day,id:ref.item.id};
  show('plans');
  $('planTitle').value=ref.item.title||'';
  $('planNote').value=ref.item.note||'';
  $('planDate').value=ref.item.scheduled||'';
  $('planDue').value=ref.item.due||'';
  $('planCategory').value=planCategories[ref.item.category]?ref.item.category:'other';
  $('planSubmit').textContent='변경 사항 저장';
  $('planCancelEdit').classList.remove('hidden');
  $('planFormHeading').textContent='계획 수정';
  $('planFormFeedback').textContent='이 계획의 이름, 날짜, 메모를 수정할 수 있어.';
  $('planTitle').focus();
  $('planForm').scrollIntoView({block:'center',behavior:'smooth'});
}
function labelPlanDeadline(due){
  if(!validDay(due))return '';
  if(due<todayKey())return '마감 지남 · '+due;
  if(due===todayKey())return '오늘 마감';
  return '마감 '+due;
}
function makePlanEntry(ref,small=false){
  const {day,item}=ref;
  const row=document.createElement('article');row.className='personal-plan-row'+(item.status==='done'?' is-done':'');
  const main=document.createElement('div');main.className='personal-plan-main';
  const label=document.createElement('strong');label.className='personal-plan-title';label.textContent=item.title;
  const meta=document.createElement('div');meta.className='personal-plan-meta';
  const values=[planCategories[item.category]||'기타',item.scheduled?'실행 '+item.scheduled:'날짜 미정',labelPlanDeadline(item.due)].filter(Boolean);
  values.forEach(value=>{const x=document.createElement('span');x.textContent=value;meta.append(x)});
  main.append(label,meta);
  if(item.note&&!small){const note=document.createElement('p');note.className='personal-plan-note';note.textContent=item.note;main.append(note)}
  const actions=document.createElement('div');actions.className='personal-plan-actions';
  const state=document.createElement('select');state.className='plan-status-select';state.setAttribute('aria-label',item.title+' 진행 상태');
  for(const [key,name] of Object.entries(planStatuses)){
    const opt=document.createElement('option');opt.value=key;opt.textContent=name;state.append(opt);
  }
  state.value=planStatuses[item.status]?item.status:'todo';
  state.addEventListener('change',()=>{
    changePersonalPlan(day,item.id,{status:state.value,completedAt:state.value==='done'?new Date().toISOString():''});
  });
  const edit=document.createElement('button');edit.type='button';edit.className='plan-edit-btn';edit.textContent='수정';edit.setAttribute('aria-label',item.title+' 수정');
  edit.addEventListener('click',()=>beginPlanEdit(ref));
  actions.append(state,edit);
  if(!small){
    const del=document.createElement('button');del.type='button';del.className='plan-delete-btn';del.textContent='삭제';del.setAttribute('aria-label',item.title+' 삭제');
    del.addEventListener('click',()=>{
      if(!window.confirm('"'+item.title+'" 계획을 삭제할까? 삭제 후에는 이 계획을 복구할 수 없어.'))return;
      persistPlan(day,plans=>{const i=plans.findIndex(x=>x.id===item.id);if(i!==-1)plans.splice(i,1)});
      if(editingPlan?.id===item.id)resetPlanForm();
    });
    actions.append(del);
  }
  row.append(main,actions);
  return row;
}
function renderPlanList(){
  const items=planCollection(),done=items.filter(x=>x.item.status==='done').length;
  $('planStats').textContent='전체 '+items.length+'개 · 진행 중 '+(items.length-done)+'개 · 완료 '+done+'개';
  const filter=$('planFilter').value||'active';
  const shown=items.filter(x=>filter==='all'||(filter==='done'?x.item.status==='done':x.item.status!=='done'));
  const root=$('planList');root.replaceChildren();
  if(!shown.length){
    const p=document.createElement('p');p.className='plan-empty';
    p.textContent=items.length?'이 상태에 해당하는 계획이 없어.':'아직 등록한 계획이 없어. 블로그 글이나 홈페이지 제작처럼 자유롭게 추가해 봐.';
    root.append(p);
  }
  for(const ref of shown)root.append(makePlanEntry(ref));
}
function renderPlanPreview(){
  const all=planCollection(),inProgress=all.filter(x=>x.item.status!=='done');
  const chosen=plansForDate(selected),visible=chosen.length?chosen:inProgress;
  $('quickPlanCount').textContent=inProgress.length+'개 진행 중';
  const root=$('quickPlanPreview');root.replaceChildren();
  if(!visible.length){
    const p=document.createElement('p');p.className='plan-preview-empty';p.textContent='아직 등록한 계획이 없어. 첫 계획을 추가해 봐!';
    root.append(p);
  }else{
    const heading=document.createElement('div');heading.className='plan-preview-caption';heading.textContent=chosen.length?'이 날짜에 등록된 계획':'진행 중인 계획';
    root.append(heading);
    for(const ref of visible.slice(0,3)){
      const item=document.createElement('button');item.type='button';item.className='plan-preview-item'+(ref.item.status==='done'?' is-done':'');
      const left=document.createElement('span');left.textContent=ref.item.title;
      const right=document.createElement('small');right.textContent=ref.item.status==='done'?'완료':ref.item.status==='doing'?'진행 중':ref.item.scheduled||'할 일';
      item.append(left,right);
      item.addEventListener('click',()=>beginPlanEdit(ref));
      root.append(item);
    }
  }
}
function renderCalendar(){
  const first=calendarMonth+'-01';
  const firstDate=fromKey(first);
  const year=firstDate.getFullYear(),month=firstDate.getMonth();
  $('monthTitle').textContent=new Intl.DateTimeFormat('ko-KR',{year:'numeric',month:'long'}).format(firstDate);
  const offset=(firstDate.getDay()+6)%7;
  const daysInMonth=new Date(year,month+1,0).getDate();
  const length=offset+daysInMonth>35?42:35;
  const root=$('calendarGrid');root.replaceChildren();
  for(let i=0;i<length;i++){
    const day=addDays(first,i-offset),date=fromKey(day);
    const btn=document.createElement('button');btn.type='button';
    btn.className='calendar-day'+(date.getMonth()!==month?' outside':'')+(day===selected?' selected':'')+(day===todayKey()?' today':'');
    btn.setAttribute('aria-pressed',String(day===selected));
    btn.setAttribute('aria-label',new Intl.DateTimeFormat('ko-KR',{year:'numeric',month:'long',day:'numeric',weekday:'long'}).format(date));
    const num=document.createElement('span');num.className='calendar-day-number';num.textContent=date.getDate();
    const dots=document.createElement('span');dots.className='calendar-day-dots';
    const types=[];
    if(plansForDate(day).length)types.push('plan');
    if(plan(day).gym)types.push('workout');
    if(fields.some(key=>!!records[day]?.[key]?.done))types.push('done');
    for(const kind of types){const dot=document.createElement('i');dot.className='calendar-dot '+kind;dot.setAttribute('aria-hidden','true');dots.append(dot)}
    btn.append(num,dots);
    btn.addEventListener('click',()=>{
      selected=day;weekBase=day;calendarMonth=day.slice(0,7);
      renderCalendar();renderWeek();
    });
    root.append(btn);
  }
  $('calendarSelectedTitle').textContent=new Intl.DateTimeFormat('ko-KR',{month:'long',day:'numeric',weekday:'long'}).format(fromKey(selected));
  const routineRoot=$('calendarRoutineList');routineRoot.replaceChildren();
  const planned=targets(selected);
  const shown=fields.filter(k=>planned.includes(k)||!!entry(selected)[k]?.done);
  $('calendarRoutineCount').textContent=shown.filter(k=>entry(selected)[k]?.done).length+' / '+shown.length+' 완료';
  for(const key of shown){
    const row=document.createElement('div');row.className='calendar-routine-row';
    const mark=document.createElement('span');mark.className='calendar-routine-mark'+(entry(selected)[key]?.done?' done':'');mark.textContent=entry(selected)[key]?.done?'✓':'○';
    const main=document.createElement('div');main.className='calendar-routine-info';
    const name=document.createElement('strong');name.textContent=labels[key];
    const detail=document.createElement('small');
    const r=entry(selected)[key];
    const information={
      gym:r?.memo||((workoutForDay(selected)?.short)||'선택 운동'),
      chore:r?.text||'일상 정리',
      study:r?.topic||(plan(selected).study?'점심 30분 학습':'자유 학습'),
      vocab:r?.minutes?String(r.minutes)+'분 기록':'단어 공부',
      game:r?.end?'종료 '+r.end:'여가 시간 기록',
      sleep:r?.bed?'취침 '+r.bed:'수면 기록'
    };
    detail.textContent=information[key]||'';
    main.append(name,detail);row.append(mark,main);routineRoot.append(row);
  }
  const planRoot=$('calendarPlanList');planRoot.replaceChildren();
  const dayPlans=plansForDate(selected);
  if(!dayPlans.length){
    const p=document.createElement('p');p.className='calendar-empty';p.textContent='이 날짜에 등록된 계획이 없어.';planRoot.append(p);
  }else{
    for(const ref of dayPlans)planRoot.append(makePlanEntry(ref,true));
  }
}
function setupPlanner(){
  $('quickPlanForm').addEventListener('submit',event=>{
    event.preventDefault();
    const value=$('quickPlanTitle').value.trim();
    if(!value){$('quickPlanFeedback').textContent='계획 이름을 입력해 줘.';return}
    addPersonalPlan({title:value,scheduled:selected,category:'personal'});
    $('quickPlanTitle').value='';
    $('quickPlanFeedback').textContent='✓ '+selected+'에 계획을 추가했어.';
  });
  $('openPlans').onclick=()=>show('plans');
  $('planForm').addEventListener('submit',event=>{
    event.preventDefault();
    const title=$('planTitle').value.trim();
    if(!title){$('planFormFeedback').textContent='계획 이름을 입력해 줘.';return}
    const changes={title:title.slice(0,100),note:$('planNote').value.trim().slice(0,500),
      scheduled:validDay($('planDate').value)?$('planDate').value:'',
      due:validDay($('planDue').value)?$('planDue').value:'',
      category:planCategories[$('planCategory').value]?$('planCategory').value:'other'};
    if(editingPlan)changePersonalPlan(editingPlan.day,editingPlan.id,changes);
    else addPersonalPlan(changes);
    resetPlanForm();
    $('planFormFeedback').textContent='✓ 계획이 저장됐어.';
  });
  $('planCancelEdit').onclick=()=>{
    resetPlanForm();$('planFormFeedback').textContent='수정을 취소했어.';
  };
  $('planFilter').addEventListener('change',renderPlanList);
  $('prevMonth').onclick=()=>{
    const d=fromKey(calendarMonth+'-01');d.setMonth(d.getMonth()-1);
    calendarMonth=dateKey(d).slice(0,7);selected=calendarMonth+'-01';weekBase=selected;renderCalendar();renderWeek();
  };
  $('nextMonth').onclick=()=>{
    const d=fromKey(calendarMonth+'-01');d.setMonth(d.getMonth()+1);
    calendarMonth=dateKey(d).slice(0,7);selected=calendarMonth+'-01';weekBase=selected;renderCalendar();renderWeek();
  };
  $('calendarToToday').onclick=()=>{weekBase=selected;show('today')};
  $('calendarAddPlan').onclick=()=>{
    show('plans');resetPlanForm();$('planDate').value=selected;
    $('planTitle').focus();
  };
  resetPlanForm();
  renderPlanPreview();
}
function renderToday(){
const r=entry(),p=plan(selected),preset=workoutForDay(selected);
$('dateInput').value=selected;
$('todayCaption').textContent=new Intl.DateTimeFormat('ko-KR',{month:'long',day:'numeric',weekday:'long'}).format(fromKey(selected))+' · 천천히 해도 괜찮아';
$('scheduleTag').textContent=preset?(preset.short+(p.study?' · Python도 추천':p.church?' · 교회 일정 고려':'')):'회복 · 자유 일정';
$('gymSchedule').textContent=p.gym?'기본 운동일 · 약 40~50분':'선택 운동 · 종목 자유 기록';
$('gymTitle').textContent=preset?preset.title:'휴식 · 회복';
$('gymSubtitle').textContent=preset?'준비운동 5~10분 + 추천 '+preset.items.length+'종목 · 유산소는 선택':'가벼운 걷기와 스트레칭 또는 충분한 휴식';
$('studySchedule').textContent=p.study?'점심 Python 30분 추천':'선택 공부';
for(const k of fields)$(k+'Done').checked=!!r[k]?.done;
for(const [id,val] of [
['cardioMinutes',r.gym?.cardio??15],['gymMemo',r.gym?.memo],['choreText',r.chore?.text],
['studyMinutes',r.study?.minutes],['studyTopic',r.study?.topic],['vocabMinutes',r.vocab?.minutes],
['gameStart',r.game?.start],['gameEnd',r.game?.end],['bedtime',r.sleep?.bed],['wakeTime',r.sleep?.wake]
])setValue(id,val);
renderMachines();renderBodyInputs();updateProgress();updateFeedback();renderPlanPreview();
}
function changeDate(offset){selected=addDays(selected,offset);weekBase=selected;renderToday()}
function show(view){
document.querySelectorAll('.view').forEach(el=>el.classList.toggle('hidden',el.id!=='view-'+view));
document.querySelectorAll('.bottom-nav button').forEach(b=>b.classList.toggle('active',b.dataset.view===view));
if(view==='today')renderToday();
if(view==='week'){renderCalendar();renderWeek()}
if(view==='plans')renderPlanList();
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
renderBodyHistory();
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
const snapshot=clone(records[day]||base(day));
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
setupTheme();setupCollapsibleCards();setupLauncher();setupPlanner();renderToday();show('today');
})();
