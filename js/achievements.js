// ===================== ACHIEVEMENTS =====================
const ACHIEVEMENTS=[
  {id:'run10mi',label:'10 mile run',desc:'Complete a single run of 10 miles',icon:'🏃',trophyImg:'https://ubxifthikgtekxilbswp.supabase.co/storage/v1/object/public/trophies/small/10milerun.png',check:runs=>Object.values(runs).some(r=>r.type==='run'&&meetsDistance(r.miles,10,1)),count:runs=>countRunsOver(runs,10)},
  {id:'run20km',label:'20 km run',desc:'Complete a single run of 20 km (12.4 mi)',icon:'🏃',trophyImg:'https://ubxifthikgtekxilbswp.supabase.co/storage/v1/object/public/trophies/small/20krun.png',check:runs=>Object.values(runs).some(r=>r.type==='run'&&meetsDistance(r.miles,12.427,1)),count:runs=>countRunsOver(runs,12.427)},
  {id:'run20mi',label:'20 mile run',desc:'Complete a single run of 20 miles',icon:'🏃',trophyImg:'https://ubxifthikgtekxilbswp.supabase.co/storage/v1/object/public/trophies/small/20milerun.png',check:runs=>Object.values(runs).some(r=>r.type==='run'&&meetsDistance(r.miles,20,1)),count:runs=>countRunsOver(runs,20)},
  {id:'run35km',label:'35 km run',desc:'Complete a single run of 35 km (21.7 mi)',icon:'🏃',trophyImg:'https://ubxifthikgtekxilbswp.supabase.co/storage/v1/object/public/trophies/small/35krun.png',check:runs=>Object.values(runs).some(r=>r.type==='run'&&meetsDistance(r.miles,21.748,1)),count:runs=>countRunsOver(runs,21.748)},
  {id:'week30mi',label:'30 miles in a week',desc:'Log 30 miles in a calendar week',icon:'📅',trophyImg:'https://ubxifthikgtekxilbswp.supabase.co/storage/v1/object/public/trophies/small/30milesinaweek.png',check:runs=>checkWeeklyMiles(runs,30),count:runs=>countWeeksOver(runs,30)},
  {id:'week60km',label:'60 km in a week',desc:'Log 60 km in a calendar week',icon:'📅',trophyImg:'https://ubxifthikgtekxilbswp.supabase.co/storage/v1/object/public/trophies/small/60kinaweek.png',check:runs=>checkWeeklyMiles(runs,37.282),count:runs=>countWeeksOver(runs,37.282)},
  {id:'week40mi',label:'40 miles in a week',desc:'Log 40 miles in a calendar week',icon:'📅',trophyImg:'https://ubxifthikgtekxilbswp.supabase.co/storage/v1/object/public/trophies/small/40milesinaweek.png',check:runs=>checkWeeklyMiles(runs,40),count:runs=>countWeeksOver(runs,40)},
  {id:'week75km',label:'75 km in a week',desc:'Log 75 km in a calendar week',icon:'📅',trophyImg:'https://ubxifthikgtekxilbswp.supabase.co/storage/v1/object/public/trophies/small/75kinaweek.png',check:runs=>checkWeeklyMiles(runs,46.603),count:runs=>countWeeksOver(runs,46.603)},
  {id:'week50mi',label:'50 miles in a week',desc:'Log 50 miles in a calendar week',icon:'📅',trophyImg:'https://ubxifthikgtekxilbswp.supabase.co/storage/v1/object/public/trophies/small/50milesinaweek.png',check:runs=>checkWeeklyMiles(runs,50),count:runs=>countWeeksOver(runs,50)},
  {id:'week90km',label:'90 km in a week',desc:'Log 90 km in a calendar week',icon:'📅',trophyImg:'https://ubxifthikgtekxilbswp.supabase.co/storage/v1/object/public/trophies/small/90kinaweek.png',check:runs=>checkWeeklyMiles(runs,55.923),count:runs=>countWeeksOver(runs,55.923)},
  {id:'week60mi',label:'60 miles in a week',desc:'Log 60 miles in a calendar week',icon:'📅',trophyImg:'https://ubxifthikgtekxilbswp.supabase.co/storage/v1/object/public/trophies/small/60milesinaweek.png',check:runs=>checkWeeklyMiles(runs,60),count:runs=>countWeeksOver(runs,60)},
  {id:'month100mi',label:'100 miles in a month',desc:'Log 100 miles in a calendar month',icon:'🗓️',trophyImg:'https://ubxifthikgtekxilbswp.supabase.co/storage/v1/object/public/trophies/small/100milesinamonth.png',check:runs=>checkMonthlyMiles(runs,100),count:runs=>countMonthsOver(runs,100)},
  {id:'month250km',label:'250 km in a month',desc:'Log 250 km in a calendar month',icon:'🗓️',trophyImg:'https://ubxifthikgtekxilbswp.supabase.co/storage/v1/object/public/trophies/small/250kinamonth.png',check:runs=>checkMonthlyMiles(runs,155.343),count:runs=>countMonthsOver(runs,155.343)},
  {id:'month200mi',label:'200 miles in a month',desc:'Log 200 miles in a calendar month',icon:'🗓️',trophyImg:'https://ubxifthikgtekxilbswp.supabase.co/storage/v1/object/public/trophies/small/200milesinamonth.png',check:runs=>checkMonthlyMiles(runs,200),count:runs=>countMonthsOver(runs,200)},
  // Race badges — earned from Race history (each one once, no repeats).
  {id:'raceFirstMarathon',cat:'raceMarathon',label:'First marathon',desc:'Finish a marathon (add it to your race history)',icon:'🏅',trophyImg:'images/badges/first-marathon.svg',check:()=>hasFinishedMarathon(),count:()=>hasFinishedMarathon()?1:0},
  {id:'raceStates5',cat:'raceStates',label:'Races in 5 states',desc:'Race in 5 different US states',icon:'🗺️',trophyImg:'images/badges/states-5.svg',check:()=>raceStates().size>=5,count:()=>raceStates().size>=5?1:0,progress:()=>progressText(raceStates().size,5,'state')},
  {id:'raceStates10',cat:'raceStates',label:'Races in 10 states',desc:'Race in 10 different US states',icon:'🗺️',trophyImg:'images/badges/states-10.svg',check:()=>raceStates().size>=10,count:()=>raceStates().size>=10?1:0,progress:()=>progressText(raceStates().size,10,'state')},
  {id:'raceCountries2',cat:'raceCountries',label:'Races in 2 countries',desc:'Race in 2 different countries',icon:'🌍',trophyImg:'images/badges/countries-2.svg',check:()=>raceCountries().size>=2,count:()=>raceCountries().size>=2?1:0,progress:()=>progressText(raceCountries().size,2,'country')},
  {id:'raceCountries3',cat:'raceCountries',label:'Races in 3 countries',desc:'Race in 3 different countries',icon:'🌍',trophyImg:'images/badges/countries-3.svg',check:()=>raceCountries().size>=3,count:()=>raceCountries().size>=3?1:0,progress:()=>progressText(raceCountries().size,3,'country')},
];
// ---- Race badges ----
// Races in the race history that have happened (a race dated in the future doesn't count yet).
function finishedRaces(){const t=dateKey(today);return(state.raceHistory||[]).filter(r=>!r.date||r.date<=t);}
// An ultra counts as a first marathon too: it's a marathon and then some.
function hasFinishedMarathon(){return finishedRaces().some(r=>{const t=r.raceType||'marathon';return t==='marathon'||t==='ultra';});}
// Different US states raced in (Washington, D.C. counts as one too).
function raceStates(){const s=new Set();finishedRaces().forEach(r=>{if(r.countryCode==='us'&&r.stateCode)s.add(r.stateCode);});return s;}
function raceCountries(){const s=new Set();finishedRaces().forEach(r=>{if(r.countryCode)s.add(r.countryCode);});return s;}
function progressText(have,need,noun){const n=Math.min(have,need);return n+' of '+need+' '+(need===1?noun:noun==='country'?'countries':noun+'s')+' so far';}
// Distances are stored in miles and rounded (km entries used to be rounded to
// 2 decimals), so a run entered as exactly 10 km can be stored a few metres
// short. Every distance check allows for that rounding: up to 0.005 mi per run.
// An exact 60 km week then counts, but a week that is genuinely short never does.
const ROUNDING_SLACK_MI=0.005;
function meetsDistance(totalMi,targetMi,runCount){return totalMi>=targetMi-ROUNDING_SLACK_MI*Math.max(1,runCount)-1e-9;}
// Miles and number of runs per period; periodOf(dateKey) names the period.
function periodTotals(runs,periodOf){const t={};Object.entries(runs).forEach(([key,run])=>{if(!run||run.type!=='run'||!run.miles)return;const k=periodOf(key);if(!t[k])t[k]={mi:0,n:0};t[k].mi+=run.miles;t[k].n++;});return Object.values(t);}
function mondayKeyOf(key){const d=new Date(key+'T00:00:00');const dow=(d.getDay()+6)%7;const mon=new Date(d);mon.setDate(d.getDate()-dow);return dateKey(mon);}
function monthKeyOf(key){return key.slice(0,7);}
function checkWeeklyMiles(runs,target){return periodTotals(runs,mondayKeyOf).some(p=>meetsDistance(p.mi,target,p.n));}
function checkMonthlyMiles(runs,target){return periodTotals(runs,monthKeyOf).some(p=>meetsDistance(p.mi,target,p.n));}
// ---- Repeat-achievement counting: how many times each achievement has been earned ----
// Single-run achievements: number of run days at/above the distance.
// Weekly: number of calendar weeks (Mon–Sun) at/above the total. Monthly: number of calendar months.
function countRunsOver(runs,min){return Object.values(runs).filter(r=>r&&r.type==='run'&&meetsDistance(r.miles||0,min,1)).length;}
function countWeeksOver(runs,target){return periodTotals(runs,mondayKeyOf).filter(p=>meetsDistance(p.mi,target,p.n)).length;}
function countMonthsOver(runs,target){return periodTotals(runs,monthKeyOf).filter(p=>meetsDistance(p.mi,target,p.n)).length;}
function achievementCountBadge(n){
  // Small dark blue circle, bottom-left of the trophy, showing total times earned (only from the 2nd time on)
  if(!n||n<2)return'';
  return`<div style="position:absolute;left:-4px;bottom:-4px;min-width:20px;height:20px;padding:0 5px;box-sizing:border-box;border-radius:10px;background:var(--navy);border:2px solid #fff;color:#fff;font-size:11px;font-weight:800;line-height:16px;text-align:center;box-shadow:0 1px 3px rgba(0,0,0,0.25);">${n}</div>`;
}
function renderAchievements(){
  const earned=ACHIEVEMENTS.filter(a=>a.check(state.runs));
  const hEl=document.getElementById('homeAchievements');const aEl=document.getElementById('allAchievementsList');
  if(hEl){
    if(earned.length===0){hEl.innerHTML='<p style="font-size:14px;color:var(--text-muted);text-align:center;padding:1rem 0;font-style:italic;">The journey begins....</p>';}
    else{hEl.innerHTML='<div style="display:flex;flex-wrap:wrap;gap:12px;justify-content:center;">'+earned.map(a=>{
      const inner=a.trophyImg
        ?`<img src="${a.trophyImg}" alt="" style="width:44px;height:44px;object-fit:contain;">`
        :`<span style="font-size:26px;">${a.icon}</span>`;
      return`<div style="display:flex;flex-direction:column;align-items:center;gap:4px;width:64px;"><div style="position:relative;width:56px;height:56px;background:var(--navy-light);border-radius:50%;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(0,0,0,0.1);">${inner}${achievementCountBadge(a.count(state.runs))}</div><div style="font-size:9px;font-weight:600;color:var(--navy);text-align:center;line-height:1.2;">${a.label}</div></div>`;
    }).join('')+'</div>';}
  }
  if(aEl){aEl.innerHTML=ACHIEVEMENTS.map(a=>{
    const ie=a.check(state.runs);
    const inner=ie&&a.trophyImg
      ?`<img src="${a.trophyImg}" alt="" style="width:36px;height:36px;object-fit:contain;">`
      :`<span style="font-size:22px;" aria-hidden="true">${ie?a.icon:'🔒'}</span>`;
    const prog=!ie&&a.progress?`<div style="font-size:12px;color:var(--navy);font-weight:600;margin-top:2px;">${a.progress()}</div>`:'';
    return`<div style="display:flex;align-items:center;gap:14px;padding:12px 0;border-bottom:1px solid var(--border);opacity:${ie?'1':'0.45'};"><div style="width:48px;height:48px;background:${ie?'var(--navy-light)':'#f0f0f0'};border-radius:50%;display:flex;align-items:center;justify-content:center;flex-shrink:0;">${inner}</div><div style="flex:1;"><div style="font-size:14px;font-weight:${ie?'700':'500'};color:${ie?'var(--navy-deeper)':'var(--text-muted)'};">${a.label}</div><div style="font-size:12px;color:var(--text-muted);margin-top:2px;">${a.desc}</div>${prog}</div>${ie?'<div style="font-size:18px;" role="img" aria-label="Earned">✅</div>':'<span class="sr-only">Not earned yet</span>'}</div>`;
  }).join('');}
}

// ===================== WEEKLY TOTAL & STATS =====================
function updateWeeklyTotal(){
  const mon=getMondayOfWeek(today);let total=0;
  for(let i=0;i<7;i++){const d=new Date(mon);d.setDate(mon.getDate()+i);const run=state.runs[dateKey(d)];if(run&&run.type==='run')total+=run.miles;}
  const el=document.getElementById('weeklyTotalVal');if(!el)return;
  el.textContent=state.unit==='km'?(total*1.60934).toFixed(1)+' km':total.toFixed(1)+' mi';
}
function renderStats(){
  const grid=document.getElementById('statsGrid');if(!grid)return;
  const allRuns=Object.values(state.runs).filter(r=>r.type==='run'&&r.miles>0);
  const allKeys=Object.keys(state.runs).sort();
  const totalMiles=allRuns.reduce((s,r)=>s+r.miles,0);
  const longest=allRuns.length?Math.max(...allRuns.map(r=>r.miles)):0;
  const totalRuns=allRuns.length;
  const monthTotals={};Object.entries(state.runs).forEach(([key,run])=>{if(run.type==='run'&&run.miles>0){const mk=key.slice(0,7);monthTotals[mk]=(monthTotals[mk]||0)+run.miles;}});
  const bestMonth=Object.values(monthTotals).length>0?Math.max(...Object.values(monthTotals)):0;
  let longestStreak=0,cs=0,prevDate=null;
  allKeys.forEach(key=>{const run=state.runs[key];if(run&&run.type==='run'&&run.miles>0){if(prevDate){const prev=new Date(prevDate+'T00:00:00');const curr=new Date(key+'T00:00:00');const diff=(curr-prev)/86400000;cs=diff===1?cs+1:1;}else{cs=1;}longestStreak=Math.max(longestStreak,cs);prevDate=key;}else{prevDate=null;cs=0;}});
  const avgRun=totalRuns>0?totalMiles/totalRuns:0;
  const totalRaces=state.raceHistory.length;
  // Best finish time for ONE distance (a half marathon time would always beat a
  // marathon): marathons first, then half marathons, then ultras.
  const raceSecs=t=>{const pts=String(t||'').split(':').map(Number);if(pts.some(isNaN))return 0;if(pts.length===3)return pts[0]*3600+pts[1]*60+pts[2];if(pts.length===2)return pts[0]*3600+pts[1]*60;return 0;};
  let bestTime=null;
  for(const [type,label] of [['marathon','Best marathon time'],['half','Best half marathon time'],['ultra','Best ultra time']]){
    state.raceHistory.forEach(r=>{if((r.raceType||'marathon')!==type)return;const secs=raceSecs(r.time);if(secs>0&&(!bestTime||secs<bestTime.secs))bestTime={secs,str:r.time,label};});
    if(bestTime)break;
  }
  const fmt=m=>state.unit==='km'?(m*1.60934).toFixed(1)+' km':m.toFixed(1)+' mi';
  const stats=[{label:'Total distance',value:fmt(totalMiles),icon:'🏃',roadImg:'https://ubxifthikgtekxilbswp.supabase.co/storage/v1/object/public/stats-icons/small/Road.png'},{label:'Longest run',value:longest>0?fmt(longest):'—',icon:'📏',mapImg:'https://ubxifthikgtekxilbswp.supabase.co/storage/v1/object/public/stats-icons/small/Map.png'},{label:'Total runs',value:totalRuns,icon:'📅',shoeImg:'https://ubxifthikgtekxilbswp.supabase.co/storage/v1/object/public/stats-icons/small/Shoe.png'},{label:'Avg run distance',value:avgRun>0?fmt(avgRun):'—',icon:'📊',rulerImg:'https://ubxifthikgtekxilbswp.supabase.co/storage/v1/object/public/stats-icons/small/Ruler.png'},{label:'Longest streak',value:longestStreak>0?longestStreak+' days':'—',icon:'🔥',fireImg:'https://ubxifthikgtekxilbswp.supabase.co/storage/v1/object/public/stats-icons/small/Fire.png'},{label:'Highest monthly distance',value:bestMonth>0?fmt(bestMonth):'—',icon:'📆',calendarImg:'https://ubxifthikgtekxilbswp.supabase.co/storage/v1/object/public/stats-icons/small/Calendar.png'},{label:'Races completed',value:totalRaces,icon:'🏅',medalImg:'https://ubxifthikgtekxilbswp.supabase.co/storage/v1/object/public/stats-icons/small/Medal.png'},{label:bestTime?bestTime.label:'Best race time',value:bestTime?bestTime.str:'—',icon:'⏱️',stopwatchImg:'https://ubxifthikgtekxilbswp.supabase.co/storage/v1/object/public/stats-icons/small/Stopwatch.png'},];
  grid.innerHTML=stats.map(s=>{
    const imgSrc = s.fireImg || s.roadImg || s.medalImg || s.calendarImg || s.stopwatchImg || s.mapImg || s.rulerImg || s.shoeImg;
    const imgHeight = s.rulerImg ? '18px' : '28px';
    const icon = imgSrc
      ? `<img src="${imgSrc}" alt="" style="height:${imgHeight};width:auto;object-fit:contain;vertical-align:middle;">`
      : s.icon;
    return `<div style="background:var(--navy-light);border-radius:var(--radius-sm);padding:12px;"><div style="font-size:20px;margin-bottom:4px;">${icon}</div><div style="font-size:16px;font-weight:800;color:var(--navy);line-height:1.1;">${s.value}</div><div style="font-size:12px;font-weight:700;color:var(--navy-dark);margin-top:3px;">${s.label}</div></div>`;
  }).join('');
  // The weekly mileage chart uses the same runs, so it refreshes with the stats.
  if(typeof renderMileageChart==='function')renderMileageChart();
}

// ===================== ACHIEVEMENT UNLOCK POPUP =====================
// Tracks how many times each achievement has been earned (id -> count).
// Count 0 -> 1 = first unlock (original popup). Count going up after that = repeat popup.
let achievementCounts = {};

function initUnlockedAchievements() {
  // Snapshot current counts on load, so existing achievements don't re-trigger
  achievementCounts = {};
  ACHIEVEMENTS.forEach(a => { achievementCounts[a.id] = a.count(state.runs); });
}

// Updates the remembered counts without any popup (e.g. after the app has
// worked out the states/countries of races that were already in the history).
function syncAchievementCountsQuietly() {
  ACHIEVEMENTS.forEach(a => { achievementCounts[a.id] = a.count(state.runs); });
}

function checkForNewAchievements() {
  // Categories: single run (run*), weekly (week*), monthly (month*)
  const getCategory = a => a.cat || (a.id.startsWith('run') ? 'run' : a.id.startsWith('week') ? 'week' : 'month');

  // Find every achievement whose count went up, keeping only the highest one per category.
  // ACHIEVEMENTS array is ordered lowest→highest, so the last match per category wins.
  const topPerCategory = {};
  ACHIEVEMENTS.forEach(a => {
    const prev = achievementCounts[a.id] || 0;
    const now = a.count(state.runs);
    achievementCounts[a.id] = now;
    if (now > prev) topPerCategory[getCategory(a)] = { a, count: now, isRepeat: prev > 0 };
  });

  const toShow = Object.values(topPerCategory);
  if (toShow.length === 0) return;
  showAchievementPopup(toShow, 0);
}

function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

function showAchievementPopup(list, idx) {
  if (idx >= list.length) return;
  const { a, count, isRepeat } = list[idx];
  const imgEl = document.getElementById('achievementModalImg');
  if (a.trophyImg) {
    imgEl.innerHTML = `<img src="${a.trophyImg}" alt="" style="height:110px;width:auto;object-fit:contain;">`;
  } else {
    imgEl.innerHTML = `<span style="font-size:72px;">${a.icon}</span>`;
  }
  document.getElementById('achievementModalTitle').textContent = a.label;
  document.getElementById('achievementModalText').textContent = isRepeat
    ? `Congrats! You earned ${a.label} again. That's your ${ordinal(count)} time!`
    : `Congrats! New achievement unlocked, ${a.label}.`;
  const btn = document.querySelector('#achievementModal .btn-primary');
  btn.onclick = function() {
    closeModal('achievementModal');
    if (idx + 1 < list.length) {
      setTimeout(() => showAchievementPopup(list, idx + 1), 400);
    }
  };
  openModal('achievementModal');
}
