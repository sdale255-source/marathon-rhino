// ===================== NEXT RACE =====================
function openRaceModal(){
  if(state.nextRace){
    document.getElementById('inputRaceName').value=state.nextRace.name||'';
    document.getElementById('inputRaceLocation').value=state.nextRace.location||'';
    document.getElementById('inputRaceDate').value=state.nextRace.date||'';
    const webEl = document.getElementById('inputRaceWebsite');
    if(webEl) webEl.value=state.nextRace.website||'';
    const gm = state.nextRace.goalMins;
    const noGoalEl = document.getElementById('inputNoGoal');
    const hrsEl = document.getElementById('inputGoalHours');
    const minsEl = document.getElementById('inputGoalMins');
    if (gm) {
      if (hrsEl) hrsEl.value = Math.floor(gm/60);
      if (minsEl) minsEl.value = gm % 60;
      if (noGoalEl) noGoalEl.checked = false;
      toggleGoalInput(false);
    } else {
      if (hrsEl) hrsEl.value = '';
      if (minsEl) minsEl.value = '';
      if (noGoalEl) noGoalEl.checked = false;
      toggleGoalInput(false);
    }
  } else {
    // Reset form
    ['inputRaceName','inputRaceLocation','inputRaceDate','inputRaceWebsite','inputGoalHours','inputGoalMins'].forEach(id=>{
      const el=document.getElementById(id); if(el) el.value='';
    });
    const noGoalEl=document.getElementById('inputNoGoal');
    if(noGoalEl) noGoalEl.checked=false;
    toggleGoalInput(false);
  }
  openModal('raceModal');
}
function toggleGoalInput(noGoal) {
  const hrs = document.getElementById('inputGoalHours');
  const mins = document.getElementById('inputGoalMins');
  if (hrs) hrs.disabled = noGoal;
  if (mins) mins.disabled = noGoal;
  if (noGoal) { if (hrs) hrs.value = ''; if (mins) mins.value = ''; }
}

function calcGoalPace(totalMins, unit) {
  // Marathon = 26.2 miles or 42.195 km
  const dist = unit === 'km' ? 42.195 : 26.2;
  // Round to whole seconds first, then split, so 10:59.5 shows as 11:00, not 10:60
  const totalSecs = Math.round(totalMins * 60 / dist);
  const paceMins = Math.floor(totalSecs / 60);
  const paceSecs = totalSecs % 60;
  const unitLabel = unit === 'km' ? '/km' : '/mi';
  return `${paceMins}:${paceSecs.toString().padStart(2,'0')} min${unitLabel}`;
}

async function saveRace(){
  const name=document.getElementById('inputRaceName').value.trim();
  const location=document.getElementById('inputRaceLocation').value.trim();
  const date=document.getElementById('inputRaceDate').value;
  if(!name||!date)return;
  // Goal time
  const noGoal = document.getElementById('inputNoGoal')?.checked;
  const hrs = parseInt(document.getElementById('inputGoalHours')?.value || '0') || 0;
  const mins = parseInt(document.getElementById('inputGoalMins')?.value || '0') || 0;
  const goalMins = (!noGoal && (hrs > 0 || mins > 0)) ? hrs * 60 + mins : null;
  // Optional race website — blank is fine, the bubble just won't show
  const websiteRaw = document.getElementById('inputRaceWebsite')?.value || '';
  const website = (typeof normaliseRaceUrl === 'function') ? normaliseRaceUrl(websiteRaw) : websiteRaw.trim();
  state.nextRace={name, location, date, goalMins, website};
  // Geocode the next race location
  const coords = await geocodeLocation(location, name);
  if(coords){ state.nextRace.lat=coords.lat; state.nextRace.lng=coords.lng; }
  debouncedSaveProfile();closeModal('raceModal');updateRaceDisplay();
}
function confirmClearRace(){
  state.nextRace=null;
  if(_nextRaceMap){_nextRaceMap.remove();_nextRaceMap=null;}
  document.getElementById('nextRaceMap').style.display='none';
  const goalEl=document.getElementById('dispGoalTime');
  if(goalEl) goalEl.style.display='none';
  debouncedSaveProfile();closeModal('clearRaceModal');updateRaceDisplay();
}
let _nextRaceMap = null;

function updateRaceDisplay(){
  const empty=document.getElementById('raceEmpty');const display=document.getElementById('raceDisplay');
  if(!state.nextRace){
    empty.style.display='flex';display.style.display='none';
    document.getElementById('nextRaceMap').style.display='none';
    if(typeof renderRaceWebsiteBubble==='function') renderRaceWebsiteBubble();
    return;
  }
  empty.style.display='none';display.style.display='block';
  document.getElementById('dispRaceName').textContent=state.nextRace.name;
  document.getElementById('dispRaceLocation').innerHTML='📍 '+(state.nextRace.location||'');
  const rd=new Date(state.nextRace.date+'T00:00:00');
  document.getElementById('dispCountdown').textContent=Math.max(0,daysBetween(today,rd));
  // Show goal time if set
  const goalEl = document.getElementById('dispGoalTime');
  const goalVal = document.getElementById('dispGoalTimeVal');
  const goalPace = document.getElementById('dispGoalPace');
  if (goalEl && state.nextRace?.goalMins) {
    const gm = state.nextRace.goalMins;
    const hrs = Math.floor(gm / 60);
    const mins = gm % 60;
    const timeStr = hrs > 0 ? `${hrs}h ${mins.toString().padStart(2,'0')}m` : `${mins}m`;
    if (goalVal) goalVal.textContent = timeStr;
    if (goalPace) goalPace.textContent = calcGoalPace(gm, state.unit);
    goalEl.style.display = 'block';
  } else if (goalEl) {
    goalEl.style.display = 'none';
  }
  // Show map if we have coordinates
  renderNextRaceMap();
  // Show the race website bubble (hides itself if there's nothing to link to)
  if(typeof renderRaceWebsiteBubble==='function') renderRaceWebsiteBubble();
}

function renderNextRaceMap() {
  const mapEl = document.getElementById('nextRaceMap');
  const race = state.nextRace;
  if (!race || !race.lat || !race.lng) {
    mapEl.style.display = 'none';
    document.getElementById('dispCountdownBox').style.height = '120px';
    return;
  }
  mapEl.style.display = 'block';
  mapEl.style.height = '120px';
  document.getElementById('dispCountdownBox').style.height = '120px';
  // Destroy previous map instance if it exists
  if (_nextRaceMap) { _nextRaceMap.remove(); _nextRaceMap = null; }
  // Small delay to ensure the container is visible before initializing
  setTimeout(function() {
    try {
      _nextRaceMap = L.map('nextRaceMap', { zoomControl: false, attributionControl: false, dragging: false, scrollWheelZoom: false, doubleClickZoom: false, boxZoom: false, keyboard: false, touchZoom: false }).setView([race.lat, race.lng], 11);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18 }).addTo(_nextRaceMap);
      // Custom coloured pin marker
      const icon = L.divIcon({
        html: '<div style="width:20px;height:28px;position:relative;"><div style="width:20px;height:20px;background:#E8720C;border:2.5px solid #fff;border-radius:50% 50% 50% 0;transform:rotate(-45deg);box-shadow:0 2px 6px rgba(0,0,0,0.4);"></div><div style="width:6px;height:6px;background:#fff;border-radius:50%;position:absolute;top:5px;left:5px;transform:rotate(0deg);"></div></div>',
        iconSize: [20,28], iconAnchor: [10,28], className: ''
      });
      L.marker([race.lat, race.lng], {icon}).addTo(_nextRaceMap).bindPopup(race.name);
    } catch(e) { console.warn('Map render error:', e.message); mapEl.style.display='none'; }
  }, 100);
}

// ===================== BRICKS =====================
function buildBricks(miles,brickH,gap,maxRows){
  const dv=state.unit==='km'?(miles*1.60934)/2:miles;
  const total=Math.min(dv,maxRows*2);const whole=Math.floor(total);const frac=parseFloat((total-whole).toFixed(2));
  const fullRows=Math.floor(whole/2);const rem=whole%2;let left=[],right=[];
  for(let i=0;i<fullRows;i++){left.push(1);right.push(1);}
  if(rem===1){left.push(1);right.push(0);}
  if(frac>0){if(rem===1){right[right.length-1]=frac;}else{left.push(frac);right.push(0);}}
  const col=c=>c.map(v=>{if(v===0)return`<div style="height:${brickH}px;flex-shrink:0;"></div>`;if(v===1)return`<div style="height:${brickH}px;border-radius:1px;background:var(--navy);flex-shrink:0;"></div>`;return`<div style="height:${brickH}px;border-radius:1px;background:var(--navy);opacity:${v};flex-shrink:0;"></div>`;}).join('');
  return`<div style="flex:1;display:flex;flex-direction:column-reverse;gap:${gap}px;">${col(left)}</div><div style="flex:1;display:flex;flex-direction:column-reverse;gap:${gap}px;">${col(right)}</div>`;
}

// ===================== WEEK =====================
function renderWeek(){
  const mon=getMondayOfWeek(today);const dn=['M','T','W','T','F','S','S'];let html='';
  for(let i=0;i<7;i++){
    const d=new Date(mon);d.setDate(mon.getDate()+i);const key=dateKey(d);const isToday=d.getTime()===today.getTime();const run=state.runs[key];
    html+=`<div class="day-box${isToday?' today':''}" onclick="openDayModal('${key}')"><div class="day-name">${dn[i]}</div><div class="day-date">${formatDateShort(d)}</div>`;
    if(run&&run.type==='run'&&run.miles>0){
      html+=`<div class="miles-label">${displayDist(run.miles)}</div>`;const rd=getRunDisplay(run);if(rd)html+=`<div style="font-size:9px;color:var(--text-muted);margin-bottom:2px;">${rd}</div>`;
      html+=`<div style="flex:1;display:flex;gap:3px;align-items:flex-end;min-height:70px;">${buildBricks(run.miles,7,2,15)}</div>`;
    }else if(run&&run.type==='rest'){html+=`<div class="rest-area"><span style="font-size:20px;">🌙</span><span>Rest</span></div>`;}
    else{html+=`<div class="empty-area">+</div>`;}
    html+=`</div>`;
  }
  document.getElementById('weekGrid').innerHTML=html;
}

// ===================== DAY MODAL =====================
function openDayModal(key){
  state.activeDayKey=key;const d=new Date(key+'T00:00:00');
  const dNames=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const mNames=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  document.getElementById('dayModalTitle').textContent=dNames[d.getDay()]+', '+mNames[d.getMonth()]+' '+d.getDate();
  const run=state.runs[key];
  const isRun=run&&run.type==='run';
  // Distance is stored in miles; show it in the runner's unit
  document.getElementById('inputMiles').value=isRun?(state.unit==='km'?Math.round(run.miles*1.60934*10)/10:run.miles):'';
  const sec=(isRun&&run.minutes)?Math.round(run.minutes*60):0;
  fillDayTime(sec);fillDayPace(0);
  _dayTimeSource=sec?'time':null;
  document.getElementById('distanceLabel').textContent=state.unit==='mi'?'Miles run':'Kilometers run';
  const pl=document.getElementById('paceUnitLabel');if(pl)pl.textContent=state.unit==='mi'?'per mile':'per km';
  resetDayPhoto();renderDayPhotoUI();
  updatePreview();openModal('dayModal');
}

// ===================== RUN TIME <-> PACE =====================
// The runner fills in either the run time or the average pace, and the other
// is worked out from the distance and filled in. Whichever one they typed
// last is kept when the distance changes; the other is recalculated.
let _dayTimeSource=null; // 'time' | 'pace' | null
const DAY_TIME_IDS=['inputHours','inputMinutes','inputSeconds'];
const DAY_PACE_IDS=['inputPaceMin','inputPaceSec'];
function _dayNum(id){const v=parseFloat(document.getElementById(id).value);return isNaN(v)||v<0?0:v;}
function _dayHasAny(ids){return ids.some(id=>document.getElementById(id).value.trim()!=='');}
function _pad2(n){return(n<10?'0':'')+n;}
// Distance as typed, in the runner's unit (mi or km)
function dayDistance(){const v=parseFloat(document.getElementById('inputMiles').value);return isNaN(v)||v<=0?0:v;}
function readDayTimeSec(){return Math.round(_dayNum('inputHours')*3600+_dayNum('inputMinutes')*60+_dayNum('inputSeconds'));}
function readDayPaceSec(){return Math.round(_dayNum('inputPaceMin')*60+_dayNum('inputPaceSec'));}
function fillDayTime(sec){
  const [h,m,s]=DAY_TIME_IDS.map(id=>document.getElementById(id));
  if(!sec||sec<=0){h.value=m.value=s.value='';return;}
  const hh=Math.floor(sec/3600),mm=Math.floor((sec%3600)/60),ss=sec%60;
  h.value=hh?hh:'';m.value=hh?_pad2(mm):mm;s.value=_pad2(ss);
}
function fillDayPace(sec){
  const [m,s]=DAY_PACE_IDS.map(id=>document.getElementById(id));
  if(!sec||sec<=0){m.value=s.value='';return;}
  m.value=Math.floor(sec/60);s.value=_pad2(sec%60);
}
// Recalculates whichever box the runner did NOT type into
function recalcDayTimePace(){
  const dist=dayDistance();
  if(_dayTimeSource==='time'){const t=readDayTimeSec();fillDayPace(dist&&t?Math.round(t/dist):0);}
  else if(_dayTimeSource==='pace'){const p=readDayPaceSec();fillDayTime(dist&&p?Math.round(p*dist):0);}
}
function onDayTimeInput(){
  _dayTimeSource=_dayHasAny(DAY_TIME_IDS)?'time':null;
  if(!_dayTimeSource)fillDayPace(0);
  updatePreview();
}
function onDayPaceInput(){
  _dayTimeSource=_dayHasAny(DAY_PACE_IDS)?'pace':null;
  if(!_dayTimeSource)fillDayTime(0);
  updatePreview();
}
function updatePreview(){
  recalcDayTimePace();
  let miles=dayDistance();if(state.unit==='km')miles=miles/1.60934;
  const prev=document.getElementById('brickPreview');
  if(miles<=0){prev.innerHTML='<span style="font-size:12px;color:var(--text-muted);">Enter distance to preview</span>';return;}
  prev.innerHTML=buildBricks(miles,8,2,15);
}
async function saveDay(){
  const raw=parseFloat(document.getElementById('inputMiles').value);if(isNaN(raw)||raw<0)return;
  let miles=raw;
  // km are stored as miles to 4 decimals, so 6 x 10 km still adds up to 60.0 km
  // (2 decimals lost a few metres per run) and pace still works out to the second
  if(state.unit==='km')miles=Math.round(raw/1.60934*10000)/10000;else miles=Math.round(miles*10)/10;
  recalcDayTimePace();
  let totalSec=readDayTimeSec();
  if(!totalSec&&_dayTimeSource==='pace'&&raw>0)totalSec=Math.round(readDayPaceSec()*raw);
  const totalMinutes=totalSec>0?totalSec/60:null;
  const key=state.activeDayKey;
  const prev=state.runs[key];
  const prevPhoto=prev&&prev.photoPath?prev.photoPath:null;
  const entry={type:'run',miles,minutes:totalMinutes};
  // Buttons stay locked until the server answers, so Submit can't be tapped twice.
  setDaySavingUI(true);

  // Upload a newly chosen photo first, so the run row can point to it.
  let newPhotoPath=null;
  if(_dayPhoto.blob){
    const b=_dayPhoto.blob;
    const ext=b.type==='image/png'?'png':b.type==='image/heic'?'heic':'jpg';
    const path=`${state.user.id}/runs/${key}_${Date.now()}.${ext}`;
    try{await sbUploadFile('race-photos',path,b);newPhotoPath=path;}
    catch(e){
      console.error('Run photo upload error:',e.message);
      setDaySavingUI(false);
      alert("Your photo couldn't be uploaded — check your connection and tap Submit again (or remove the photo).\n("+e.message+')');
      return; // nothing saved; the modal stays open so they can retry
    }
  }

  // One photo per day: a new photo replaces the old one; "Remove photo" clears it;
  // otherwise editing miles/time keeps the photo already saved.
  if(newPhotoPath)entry.photoPath=newPhotoPath;
  else if(_dayPhoto.remove&&prevPhoto)entry.photoPath=null;
  else if(prevPhoto)entry.photoPath=prevPhoto;

  const saved=await saveRunToDB(key,entry);
  if(!saved){
    // Nothing was saved. Leave the day as it was, keep the editor open with
    // everything still filled in, and tell the runner so they can try again.
    if(newPhotoPath)sbDeleteFile('race-photos',newPhotoPath); // nothing points to it
    setDaySavingUI(false);
    alertDayNotSaved();
    return;
  }
  state.runs[key]=entry;
  // Clean up the replaced/removed photo (best-effort)
  if(prevPhoto&&entry.photoPath!==prevPhoto)sbDeleteFile('race-photos',prevPhoto);
  setDaySavingUI(false);
  resetDayPhoto();
  closeModal('dayModal');renderWeek();renderCalendar();renderHomeMonthly();syncMapDefaults();updateWeeklyTotal();renderStats();renderAchievements();
  checkForNewAchievements();
}
async function saveRestDay(){
  const key=state.activeDayKey;const prev=state.runs[key];
  const entry={type:'rest',miles:0};
  if(prev&&prev.photoPath)entry.photoPath=null;
  setDaySavingUI(true);
  const saved=await saveRunToDB(key,entry);
  setDaySavingUI(false);
  if(!saved){alertDayNotSaved();return;} // the day stays as it was; editor stays open
  if(prev&&prev.photoPath)sbDeleteFile('race-photos',prev.photoPath);
  resetDayPhoto();
  state.runs[key]=entry;
  closeModal('dayModal');renderWeek();renderCalendar();renderHomeMonthly();renderAchievements();syncMapDefaults();updateWeeklyTotal();renderStats();
}
async function clearDayEntry(){
  const key=state.activeDayKey;const prev=state.runs[key];
  setDaySavingUI(true);
  const saved=await saveRunToDB(key,null);
  setDaySavingUI(false);
  if(!saved){alertDayNotSaved();return;} // the day stays as it was; editor stays open
  if(prev&&prev.photoPath)sbDeleteFile('race-photos',prev.photoPath);
  resetDayPhoto();
  delete state.runs[key];
  closeModal('dayModal');renderWeek();renderCalendar();renderHomeMonthly();renderAchievements();syncMapDefaults();updateWeeklyTotal();renderStats();
}
// Shown whenever a day can't be saved to the server (no signal, server busy).
function alertDayNotSaved(){
  alert("Couldn't save — check your connection and try again.\n\nNothing has been saved yet, so this day hasn't changed.");
}

// ===================== DAY PHOTO (one photo per day) =====================
// A photo chosen in the day editor (camera or photo library) is kept on the
// phone until Submit, then uploaded to the private 'race-photos' bucket under
// <userId>/runs/ and linked to that day's run. Cancel = nothing uploaded.
let _dayPhoto={blob:null,previewUrl:null,remove:false};

function resetDayPhoto(){
  if(_dayPhoto.previewUrl)URL.revokeObjectURL(_dayPhoto.previewUrl);
  _dayPhoto={blob:null,previewUrl:null,remove:false};
  const input=document.getElementById('dayPhotoInput');if(input)input.value='';
}

function pickDayPhoto(){
  const input=document.getElementById('dayPhotoInput');if(!input)return;
  input.value='';input.click();
}

async function handleDayPhoto(event){
  const file=event.target.files&&event.target.files[0];
  event.target.value='';
  if(!file)return;
  const key=state.activeDayKey;
  const btn=document.getElementById('dayPhotoBtn');
  if(btn){btn.textContent='Processing photo…';btn.disabled=true;}
  const blob=await compressRunPhoto(file);
  if(state.activeDayKey!==key)return; // a different day was opened meanwhile
  if(_dayPhoto.previewUrl)URL.revokeObjectURL(_dayPhoto.previewUrl);
  _dayPhoto={blob,previewUrl:URL.createObjectURL(blob),remove:false};
  renderDayPhotoUI();
}

function removeDayPhoto(){
  if(_dayPhoto.previewUrl)URL.revokeObjectURL(_dayPhoto.previewUrl);
  _dayPhoto={blob:null,previewUrl:null,remove:true};
  renderDayPhotoUI();
}

// Shows the day's photo (new or already saved) and the Add/Change/Remove buttons
function renderDayPhotoUI(){
  const key=state.activeDayKey;const run=state.runs[key];
  const wrap=document.getElementById('dayPhotoWrap');const img=document.getElementById('dayPhotoImg');
  const btn=document.getElementById('dayPhotoBtn');const rm=document.getElementById('dayPhotoRemoveBtn');
  if(!wrap||!img||!btn||!rm)return;
  const savedPath=(!_dayPhoto.remove&&run&&run.type==='run'&&run.photoPath)?run.photoPath:null;
  img.removeAttribute('src');
  let has=false;
  if(_dayPhoto.previewUrl){img.src=_dayPhoto.previewUrl;has=true;}
  else if(savedPath){
    has=true;
    getSignedPhotoUrl(savedPath).then(url=>{if(url&&state.activeDayKey===key&&!_dayPhoto.previewUrl&&!_dayPhoto.remove)img.src=url;});
  }
  wrap.style.display=has?'block':'none';
  btn.disabled=false;
  btn.textContent=has?'📷 Change photo':'📷 Add a photo';
  rm.style.display=has?'block':'none';
}

// Shrinks a camera photo (often 3–8 MB) to max 1600px / JPEG so it uploads fast.
// If the browser can't decode the image, the original file is used as-is.
function compressRunPhoto(file, maxDim = 1600, quality = 0.82) {
  return new Promise(resolve => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.round(img.naturalWidth * scale);
        const h = Math.round(img.naturalHeight * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        canvas.toBlob(b => resolve(b || file), 'image/jpeg', quality);
      } catch (e) { URL.revokeObjectURL(url); resolve(file); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
    img.src = url;
  });
}

// Locks the day editor's buttons while the photo uploads
function setDaySavingUI(saving){
  document.querySelectorAll('#dayModal button').forEach(b=>{b.disabled=saving;});
  const submit=document.getElementById('daySubmitBtn');
  if(submit)submit.textContent=saving?'Saving…':'Submit';
}

// ===================== CALENDAR =====================
function changeMonth(dir){state.calMonth+=dir;if(state.calMonth>11){state.calMonth=0;state.calYear++;}if(state.calMonth<0){state.calMonth=11;state.calYear--;}renderCalendar();}
function resetCalToToday(){state.calYear=today.getFullYear();state.calMonth=today.getMonth();renderCalendar();}
function renderCalendar(){
  const mN=['January','February','March','April','May','June','July','August','September','October','November','December'];
  const dows=['M','T','W','T','F','S','S'];const nowMo=today.getMonth(),nowYr=today.getFullYear();
  [-1,0,1].forEach((offset,idx)=>{
    let mo=state.calMonth+offset;let yr=state.calYear;
    if(mo<0){mo=11;yr--;}if(mo>11){mo=0;yr++;}
    const isCurr=mo===nowMo&&yr===nowYr;
    document.getElementById('calLabel'+idx).textContent=mN[mo]+' '+yr;
    const badge=document.getElementById('calCurrentBadge'+idx);if(badge)badge.style.display=isCurr?'inline-block':'none';
    const card=document.getElementById('calCard'+idx);card.style.border=isCurr?'2px solid #E8720C':'none';
    document.getElementById('calDow'+idx).innerHTML=dows.map(d=>`<div class="cal-dow">${d}</div>`).join('');
    const fl=new Date(yr,mo,1);const ll=new Date(yr,mo+1,0);const sd=(fl.getDay()+6)%7;
    let cells='';
    for(let i=0;i<sd;i++)cells+=calCell(new Date(yr,mo,1-(sd-i)),true);
    for(let i=1;i<=ll.getDate();i++)cells+=calCell(new Date(yr,mo,i),false);
    const rem=7-((sd+ll.getDate())%7);if(rem<7)for(let i=1;i<=rem;i++)cells+=calCell(new Date(yr,mo+1,i),true);
    document.getElementById('calGrid'+idx).innerHTML=cells;
  });
}
function calCell(d,otherMonth){
  const key=dateKey(d);const isToday=d.getTime()===today.getTime();const run=state.runs[key];
  let inner=`<div class="cal-day-num">${d.getDate()}</div>`;
  if(run&&run.type==='run'&&run.miles>0){inner+=`<div class="cal-day-miles">${displayDist(run.miles)}</div>`;const rd=getRunDisplay(run);if(rd)inner+=`<div style="font-size:9px;color:var(--text-muted);">${rd}</div>`;}
  else if(run&&run.type==='rest'){inner+=`<div class="cal-day-rest">🌙</div>`;}
  return`<div class="cal-day${isToday?' today':''}${otherMonth?' other-month':''}" onclick="openDayModal('${key}')">${inner}</div>`;
}

// HOME MONTHLY
function renderHomeMonthly(){
  const now=new Date();const yr=now.getFullYear();const mo=now.getMonth();
  const mN=['January','February','March','April','May','June','July','August','September','October','November','December'];
  document.getElementById('homeMonthlabel').textContent=mN[mo]+' training';
  const fl=new Date(yr,mo,1);const ll=new Date(yr,mo+1,0);let tm=0,rd=0,rsd=0;
  for(let i=1;i<=ll.getDate();i++){const key=dateKey(new Date(yr,mo,i));const run=state.runs[key];if(run&&run.type==='run'&&run.miles>0){tm+=run.miles;rd++;}else if(run&&run.type==='rest'){rsd++;}}
  const ds=state.unit==='km'?(tm*1.60934).toFixed(1)+'<span style="font-size:13px;font-weight:700;margin-left:2px;">km</span>':tm.toFixed(1)+'<span style="font-size:13px;font-weight:700;margin-left:2px;">mi</span>';
  document.getElementById('homeMonthStats').innerHTML=`<div class="stat-card"><div class="stat-card-val" style="color:#E8720C">${ds}</div><div class="stat-card-lbl">Total distance</div></div><div class="stat-card"><div class="stat-card-val">${rd}</div><div class="stat-card-lbl">Run days</div></div><div class="stat-card"><div class="stat-card-val">${rsd}</div><div class="stat-card-lbl">Rest days</div></div>`;
  const dows=['M','T','W','T','F','S','S'];
  document.getElementById('homeCalDowRow').innerHTML=dows.map(d=>`<div class="cal-dow">${d}</div>`).join('');
  const sd=(fl.getDay()+6)%7;let cells='';
  for(let i=0;i<sd;i++)cells+=homeCalCell(new Date(yr,mo,1-(sd-i)),true);
  for(let i=1;i<=ll.getDate();i++)cells+=homeCalCell(new Date(yr,mo,i),false);
  const rem=7-((sd+ll.getDate())%7);if(rem<7)for(let i=1;i<=rem;i++)cells+=homeCalCell(new Date(yr,mo+1,i),true);
  document.getElementById('homeCalGrid').innerHTML=cells;
}
function homeCalCell(d,otherMonth){
  const key=dateKey(d);const isToday=d.getTime()===today.getTime();const run=state.runs[key];
  let inner=`<div class="cal-day-num">${d.getDate()}</div>`;
  if(run&&run.type==='run'&&run.miles>0){inner+=`<div class="cal-day-miles">${displayDist(run.miles)}</div>`;const rd=getRunDisplay(run);if(rd)inner+=`<div style="font-size:9px;color:var(--text-muted);">${rd}</div>`;}
  else if(run&&run.type==='rest')inner+=`<div class="cal-day-rest">🌙</div>`;
  return`<div class="cal-day${isToday?' today':''}${otherMonth?' other-month':''}" onclick="openDayModal('${key}')">${inner}</div>`;
}
