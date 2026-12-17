// ===================== DATA LOAD =====================
// Runs a read, trying up to 3 times so a brief signal drop doesn't stop the app opening.
async function withRetry(read, tries = 3) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try { return await read(); }
    catch (e) { lastErr = e; if (i < tries - 1) await new Promise(r => setTimeout(r, 800 * (i + 1))); }
  }
  throw lastErr;
}

async function loadAndEnterApp(supaUser) {
  // Load the profile, runs and races. If any of them can't be loaded, stop here
  // and let the caller show "Couldn't load your account — try again". Carrying
  // on with an empty profile used to let the next settings change save blanks
  // over the user's real name, country, next race and map choices.
  let profiles, runsData, racesData;
  try {
    await ensureFreshToken();
    [profiles, runsData, racesData] = await Promise.all([
      withRetry(() => dbSelect('profiles', 'id=eq.'+supaUser.id)),
      withRetry(() => dbSelectAll('runs', 'user_id=eq.'+supaUser.id, 'date_key.asc')),   // every day, not just the first 1,000
      withRetry(() => dbSelect('races', 'user_id=eq.'+supaUser.id+'&order=sort_order.desc')),
    ]);
  } catch(e) {
    console.warn('Data load error:', e);
    const err = new Error("Couldn't load your account — check your connection and try again.");
    err.isLoadError = true;
    throw err;
  }
  const profile = Array.isArray(profiles) ? profiles[0] : profiles;
  state.profileLoaded = true;   // saveProfileToDB() refuses to run until this is set
  if (profile) {
    state.user = { id: supaUser.id, name: profile.name || supaUser.email.split('@')[0], email: supaUser.email, joinDate: profile.join_date };
    // First-login welcome popup: only show when the DB explicitly says "not seen yet".
    // (If the has_seen_welcome column doesn't exist, this stays true and nothing shows.)
    state.user.hasSeenWelcome = profile.has_seen_welcome !== false;
    state.unit = profile.unit || 'mi';
    state.showPace = profile.show_pace !== false;
    // What run boxes show under the distance: 'pace', 'time' or 'both'.
    // Older profiles only have show_pace, so fall back to that.
    state.runDisplay = ['pace','time','both'].includes(profile.run_display) ? profile.run_display : (state.showPace ? 'pace' : 'time');
    console.log('LOADING profile maps:', {globe:profile.show_globe, us:profile.show_us_map, oc:profile.show_oc_map, allNull: profile.show_globe==null && profile.show_us_map==null});
    state.showGlobe  = profile.show_globe  != null ? !!profile.show_globe  : false;
    state.showUSMap  = profile.show_us_map != null ? !!profile.show_us_map : false;
    state.showEUMap  = profile.show_eu_map != null ? !!profile.show_eu_map : false;
    state.showNAMap  = profile.show_na_map != null ? !!profile.show_na_map : false;
    state.showSAMap  = profile.show_sa_map != null ? !!profile.show_sa_map : false;
    state.showAFMap  = profile.show_af_map != null ? !!profile.show_af_map : false;
    state.showASMap  = profile.show_as_map != null ? !!profile.show_as_map : false;
    state.showOCMap  = profile.show_oc_map != null ? !!profile.show_oc_map : false;
    // If ALL map columns are null (columns not yet in DB), fall back to country defaults
    const allNull = profile.show_globe == null && profile.show_us_map == null;
    state.country = profile.country;
    // Only use country defaults if map prefs have never been saved
    state.mapsInitialized = !allNull;
    state.nextRace = profile.next_race || null;
    // Sync toggle checkboxes to loaded prefs
    ['Globe','USMap','NAMap','SAMap','EUMap','AFMap','ASMap','OCMap'].forEach(k=>{
      const el=document.getElementById('toggle'+k);if(el)el.checked=state['show'+k];
    });
    // Geocode next race if coordinates are missing
    if (state.nextRace && !state.nextRace.lat) {
      geocodeLocation(state.nextRace.location, state.nextRace.name).then(coords => {
        if (coords) { state.nextRace.lat=coords.lat; state.nextRace.lng=coords.lng; debouncedSaveProfile(); renderNextRaceMap(); }
      });
    }
    // Load subscription info into state.user
    if (state.user) {
      state.user.subscriptionTier = profile.subscription_tier || 'standard';
      state.user.trialEnd = profile.trial_end || null;
      state.user.paymentLast4 = profile.payment_last4 || null;
      state.user.paymentHistory = profile.payment_history || [];
    }
  } else {
    state.user = { id: supaUser.id, name: supaUser.email.split('@')[0], email: supaUser.email, joinDate: new Date().toLocaleDateString('en-US',{month:'long',year:'numeric'}), hasSeenWelcome: false };
  }

  // Runs
  state.runs = {};
  if (Array.isArray(runsData)) {
    runsData.forEach(r => {
      state.runs[r.date_key] = { type: r.type, miles: r.miles || 0, minutes: r.minutes || null,
        strength: !!r.strength, feel: r.feel || null, note: r.note || null };
      if (r.photo_path) state.runs[r.date_key].photoPath = r.photo_path; // photo added for that day's run
    });
  }

  // Races
  state.raceHistory = [];
  if (Array.isArray(racesData)) {
    state.raceHistory = racesData.map(r => ({
      id: r.id, name: r.name, location: r.location || '',
      date: r.date || '', time: r.finish_time || '',
      raceType: r.race_type || 'marathon',
      lat: r.lat || null, lng: r.lng || null,
      countryCode: r.country_code || null, stateCode: r.state_code || null, regionKey: r.region_key || null,
      photos: r.photos || []
    }));
  }

  enterApp();
}

// Shown on app open when the user's data couldn't be loaded (no signal, server
// busy). Their saved login is kept, so "Try again" picks up where they left off.
function showLoadErrorScreen() {
  const ls = document.getElementById('loadingScreen');
  if (!ls) return;
  const ap = document.getElementById('authPage'); if (ap) ap.style.display = 'none';
  ls.style.display = 'flex';
  const spinner = ls.querySelector('div[style*="animation"]'); if (spinner) spinner.style.display = 'none';
  let box = document.getElementById('loadErrorBox');
  if (!box) {
    box = document.createElement('div');
    box.id = 'loadErrorBox';
    box.style.cssText = 'margin-top:20px;max-width:320px;padding:0 24px;text-align:center;color:#fff;font-size:15px;line-height:1.5;';
    ls.appendChild(box);
  }
  const offline = navigator.onLine === false;
  box.innerHTML =
    '<p style="margin:0 0 18px;">' + (offline
      ? "You're offline. Connect to the internet to load your runs."
      : "Couldn't load your account. Check your connection and try again.") + '</p>' +
    '<button type="button" id="loadRetryBtn" style="border:0;border-radius:999px;background:#E8720C;color:#fff;font:inherit;font-weight:800;padding:12px 28px;cursor:pointer;">Try again</button>' +
    '<div><button type="button" id="loadLogoutBtn" style="margin-top:16px;background:none;border:0;color:rgba(255,255,255,0.75);font:inherit;font-size:13px;text-decoration:underline;cursor:pointer;">Log out</button></div>';
  document.getElementById('loadRetryBtn').onclick = () => location.reload();
  document.getElementById('loadLogoutBtn').onclick = async () => { try { await sbSignOut(); } catch (e) {} location.reload(); };
  // Try again by itself as soon as the phone is back online.
  if (offline) window.addEventListener('online', () => location.reload(), { once: true });
}

// ===================== NEW DAY =====================
// Home Screen apps can stay open in the background for days. When the app comes
// back on screen on a new day (or midnight passes while it's open), move "today"
// forward and redraw everything that depends on it: the week grid, race
// countdown, calendar highlight and monthly totals.
function refreshTodayIfNewDay() {
  const now = new Date(); now.setHours(0, 0, 0, 0);
  if (now.getTime() === today.getTime()) return;
  const calWasOnThisMonth = state.calYear === today.getFullYear() && state.calMonth === today.getMonth();
  today.setTime(now.getTime());
  if (!state.user) return;   // not signed in yet: nothing has been drawn
  if (calWasOnThisMonth) { state.calYear = today.getFullYear(); state.calMonth = today.getMonth(); }
  try {
    renderWeek(); renderCalendar(); renderHomeMonthly(); updateRaceDisplay();
    updateWeeklyTotal(); renderStats(); renderAchievements();
  } catch (e) { console.warn('New-day refresh failed:', e); }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refreshTodayIfNewDay(); });
window.addEventListener('focus', refreshTodayIfNewDay);
window.addEventListener('pageshow', refreshTodayIfNewDay);
setInterval(refreshTodayIfNewDay, 60000);

// ===================== DATA SAVE =====================
async function saveProfileToDB() {
  if (!state.user?.id) return;
  // Never save before the real profile has been loaded — that would overwrite it with blanks.
  if (!state.profileLoaded) { console.warn('Profile save skipped: profile not loaded'); return; }
  console.log('SAVING maps:', {globe:state.showGlobe, us:state.showUSMap, eu:state.showEUMap, na:state.showNAMap, sa:state.showSAMap, af:state.showAFMap, as:state.showASMap, oc:state.showOCMap});
  try { await dbUpsert('profiles', {
    id: state.user.id,
    name: state.user.name,
    email: state.user.email,
    unit: state.unit,
    show_pace: state.runDisplay !== 'time',
    run_display: state.runDisplay,
    show_globe: state.showGlobe,
    show_us_map: state.showUSMap,
    show_eu_map: state.showEUMap,
    show_na_map: state.showNAMap,
    show_sa_map: state.showSAMap,
    show_af_map: state.showAFMap,
    show_as_map: state.showASMap,
    show_oc_map: state.showOCMap,
    country: state.country,
    next_race: state.nextRace,
    subscription_tier: state.user?.subscriptionTier || 'standard',
    trial_end: state.user?.trialEnd || null,
    payment_last4: state.user?.paymentLast4 || null,
    updated_at: new Date().toISOString()
  }); } catch(e) { console.warn('Profile save error:', e); }
}
const debouncedSaveProfile = debounce(saveProfileToDB, 1000);

const SAVE_TIMEOUT_MS = 20000;
// Rejects if the promise hasn't settled within ms (the request itself may still finish).
function withTimeout(promise, ms) {
  let t;
  return Promise.race([promise, new Promise((_, rej) => { t = setTimeout(() => rej(new Error('Timed out')), ms); })])
    .finally(() => clearTimeout(t));
}

// Returns true if the save worked, false if it failed (never throws).
async function saveRunToDB(dateKey, run) {
  if (!state.user?.id) return false;
  try {
    if (!run) {
      await withTimeout(dbDelete('runs', 'user_id=eq.'+state.user.id+'&date_key=eq.'+encodeURIComponent(dateKey)), SAVE_TIMEOUT_MS);
    } else {
      console.log('saveRunToDB', dateKey, 'token:', _sbToken ? 'present' : 'MISSING');
      await ensureFreshToken();
      const body = {
        user_id: state.user.id, date_key: dateKey,
        type: run.type, miles: run.miles || 0, minutes: run.minutes || null,
        strength: !!run.strength, feel: run.feel || null, note: run.note || null,
        updated_at: new Date().toISOString()
      };
      // Only send photo_path when this run has (or is clearing) a photo, so runs
      // without photos save exactly as before.
      if (run.photoPath !== undefined) body.photo_path = run.photoPath || null;
      // Give up after SAVE_TIMEOUT_MS so a dead connection can't leave the
      // day editor stuck on "Saving…".
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), SAVE_TIMEOUT_MS);
      let res, text;
      try {
        res = await fetch(SB_URL + '/rest/v1/runs?on_conflict=user_id,date_key', {
          method: 'POST',
          headers: dbHeaders({ 'Prefer': 'resolution=merge-duplicates,return=representation' }),
          body: JSON.stringify(body),
          signal: ctrl.signal
        });
        text = await res.text();
      } finally { clearTimeout(timer); }
      console.log('saveRunToDB response', res.status, text.slice(0,100));
      if (!res.ok) { console.error('Run save error:', res.status, text); return false; }
    }
    return true;
  } catch(e) { console.error('Run save error:', e.message); return false; }
}

async function saveRaceToDB(race) {
  if (!state.user?.id) { console.warn('saveRaceToDB: no user'); throw new Error('Not logged in'); }
  if (race.id) {
    // Which state/country the race was in (for the race badges); looked up
    // again only when the race's map position has changed.
    if (typeof ensureRaceRegion === 'function') await ensureRaceRegion(race);
    await dbUpdate('races', {
      name: race.name, location: race.location, date: race.date,
      finish_time: race.time, photos: race.photos || [],
      race_type: race.raceType || 'marathon',
      lat: race.lat || null, lng: race.lng || null,
      country_code: race.countryCode || null, state_code: race.stateCode || null, region_key: race.regionKey || null,
      updated_at: new Date().toISOString()
    }, 'id=eq.'+race.id);
  } else {
    // Geocode the location for map pins. Non-critical — don't let a geocode failure
    // block the actual race save.
    if (!race.lat || !race.lng) {
      try {
        const coords = await geocodeLocation(race.location, race.name);
        if (coords) { race.lat = coords.lat; race.lng = coords.lng; }
      } catch(e) { console.warn('Geocode error (non-fatal):', e); }
    }
    if (typeof ensureRaceRegion === 'function') await ensureRaceRegion(race);
    const inserted = await dbInsert('races', {
      user_id: state.user.id, name: race.name, location: race.location || '',
      date: race.date || '', finish_time: race.time || '',
      photos: race.photos || [], sort_order: Math.floor(Date.now() / 1000),
      race_type: race.raceType || 'marathon',
      lat: race.lat || null, lng: race.lng || null,
      country_code: race.countryCode || null, state_code: race.stateCode || null, region_key: race.regionKey || null
    });
    if (inserted?.id) {
      race.id = inserted.id;
    } else {
      throw new Error('Race insert returned no id');
    }
  }
}

// Returns true if the race is gone from the database, false if the delete failed.
async function deleteRaceFromDB(raceId) {
  if (!state.user?.id) return false;
  if (!raceId) return true;   // never saved, so nothing to delete
  try { await withTimeout(dbDelete('races', 'id=eq.'+raceId), SAVE_TIMEOUT_MS); return true; }
  catch(e) { console.warn('Race delete error:', e); return false; }
}

// ===================== PASSWORD RESET (from email link) =====================
// When a user clicks the reset link in their email, Supabase verifies the link
// and redirects back here with the recovery tokens in the URL hash, e.g.
//   #access_token=...&type=recovery&refresh_token=...
// We detect that, show the "Set a new password" screen, and use the recovery
// token to update the password.
var _recoveryToken = null;
function parseHashParams(){
  var h = (window.location.hash || '').replace(/^#/, '');
  var out = {};
  h.split('&').forEach(function(kv){
    if(!kv) return;
    var i = kv.indexOf('=');
    var k = i >= 0 ? kv.slice(0, i) : kv;
    var v = i >= 0 ? kv.slice(i+1) : '';
    try { out[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g,' ')); }
    catch(e) { out[k] = v; }
  });
  return out;
}
function showResetScreen(){
  var ls = document.getElementById('loadingScreen'); if(ls) ls.style.display = 'none';
  var ap = document.getElementById('authPage'); if(ap) ap.style.display = 'none';
  var rp = document.getElementById('resetPasswordPage'); if(rp) rp.style.display = 'flex';
}
function _rpShowMessage(text, ok){
  var msg = document.getElementById('rpMessage'); if(!msg) return;
  msg.textContent = text;
  msg.style.color = ok ? '#2d7a2d' : '#e24b4a';
  msg.style.display = 'block';
}
// Returns true if a password-recovery link was detected (and handled).
function handleRecoveryFlow(){
  var p = parseHashParams();
  // Expired / invalid link — Supabase redirects with error params
  if((p.error || p.error_description) && (p.type === 'recovery' || /recover|expired|otp/i.test((p.error_description||'') + (p.error_code||'')))){
    showResetScreen();
    _rpShowMessage('This reset link has already been used or has expired. Please request a new password reset from the login screen.', false);
    var sb = document.getElementById('rpSubmitBtn'); if(sb) sb.style.display = 'none';
    try { history.replaceState(null, '', window.location.pathname + window.location.search); } catch(e){}
    return true;
  }
  if(p.type === 'recovery' && p.access_token){
    _recoveryToken = p.access_token;
    showResetScreen();
    // Strip the tokens from the URL so they aren't left sitting in history
    try { history.replaceState(null, '', window.location.pathname + window.location.search); } catch(e){}
    return true;
  }
  return false;
}
function backToLoginFromReset(){
  var rp = document.getElementById('resetPasswordPage'); if(rp) rp.style.display = 'none';
  var ap = document.getElementById('authPage'); if(ap) ap.style.display = 'flex';
  if(typeof switchAuth === 'function') switchAuth('login');
}
async function submitResetPassword(){
  var nw = (document.getElementById('rpNew').value || '');
  var cf = (document.getElementById('rpConfirm').value || '');
  if(!nw || !cf){ _rpShowMessage('Please fill in both fields.', false); return; }
  if(nw.length < 8){ _rpShowMessage('Password must be at least 8 characters.', false); return; }
  if(nw !== cf){ _rpShowMessage('Passwords do not match.', false); return; }
  if(!_recoveryToken){ _rpShowMessage('Your reset link is missing or has expired. Please request a new one from the login screen.', false); return; }
  var btn = document.getElementById('rpSubmitBtn');
  if(btn){ btn.disabled = true; btn.textContent = 'Updating…'; }
  try {
    await sbFetch('/auth/v1/user', 'PUT', { password: nw }, _recoveryToken);
    _recoveryToken = null;
    _rpShowMessage('Password updated! You can now log in with your new password.', true);
    setTimeout(function(){
      var rp = document.getElementById('resetPasswordPage'); if(rp) rp.style.display = 'none';
      var ap = document.getElementById('authPage'); if(ap) ap.style.display = 'flex';
      if(typeof switchAuth === 'function') switchAuth('login');
    }, 1800);
  } catch(err){
    _rpShowMessage((err && err.message) ? err.message : 'Could not update password. Your link may have expired — please request a new reset.', false);
    if(btn){ btn.disabled = false; btn.textContent = 'Update password'; }
  }
}

// Auto-login via saved session.
// Runs on DOMContentLoaded — i.e. after EVERY deferred script has loaded —
// so billing.js has already wrapped loadAndEnterApp (subscription check +
// access gate). Running it straight away raced billing.js: with a saved
// login the app often opened before billing.js loaded, so the subscription
// was never checked ("Not subscribed", no paywall).
document.addEventListener('DOMContentLoaded', async function checkSession() {
  try {
    // If the user arrived from a password-reset email link, show the reset
    // screen and stop here (don't auto-login into the app).
    if (handleRecoveryFlow()) return;
    const session = await sbGetSession();
    if (session?.user) {
      await loadAndEnterApp(session.user);
      document.getElementById('loadingScreen').style.display = 'none';
    } else {
      document.getElementById('loadingScreen').style.display = 'none';
      document.getElementById('authPage').style.display = 'flex';
    }
  } catch(e) {
    // Keep the saved login: a failed load is usually just a weak signal.
    console.warn('Session check failed:', e);
    showLoadErrorScreen();
  }
});
const COUNTRY_MAP_DEFAULTS={
  us:{showUSMap:true,showNAMap:false,showSAMap:false,showEUMap:false,showAFMap:false,showASMap:false,showOCMap:false,showGlobe:true},
  ca:{showUSMap:false,showNAMap:true,showSAMap:false,showEUMap:false,showAFMap:false,showASMap:false,showOCMap:false,showGlobe:true},
  gb:{showUSMap:false,showNAMap:false,showSAMap:false,showEUMap:true,showAFMap:false,showASMap:false,showOCMap:false,showGlobe:true},
  eu:{showUSMap:false,showNAMap:false,showSAMap:false,showEUMap:true,showAFMap:false,showASMap:false,showOCMap:false,showGlobe:true},
  na:{showUSMap:false,showNAMap:true,showSAMap:false,showEUMap:false,showAFMap:false,showASMap:false,showOCMap:false,showGlobe:true},
  sa:{showUSMap:false,showNAMap:false,showSAMap:true,showEUMap:false,showAFMap:false,showASMap:false,showOCMap:false,showGlobe:true},
  af:{showUSMap:false,showNAMap:false,showSAMap:false,showEUMap:false,showAFMap:true,showASMap:false,showOCMap:false,showGlobe:true},
  as:{showUSMap:false,showNAMap:false,showSAMap:false,showEUMap:false,showAFMap:false,showASMap:true,showOCMap:false,showGlobe:true},
  oc:{showUSMap:false,showNAMap:false,showSAMap:false,showEUMap:false,showAFMap:false,showASMap:false,showOCMap:true,showGlobe:true},
  other:{showUSMap:false,showNAMap:false,showSAMap:false,showEUMap:false,showAFMap:false,showASMap:false,showOCMap:false,showGlobe:true},
};
function applyMapDefaults(c){
  const d=COUNTRY_MAP_DEFAULTS[c]||COUNTRY_MAP_DEFAULTS['other'];Object.assign(state,d);
  state.unit=(c==='us')?'mi':'km';
  ['Globe','USMap','NAMap','SAMap','EUMap','AFMap','ASMap','OCMap'].forEach(k=>{const el=document.getElementById('toggle'+k);if(el)el.checked=state['show'+k];});
}
function syncUnitUI(){
  const u=state.unit;
  const mi=document.getElementById('unitMi');const km=document.getElementById('unitKm');const lbl=document.getElementById('distanceLabel');
  if(mi)mi.classList.toggle('active',u==='mi');if(km)km.classList.toggle('active',u==='km');
  if(lbl)lbl.textContent=u==='mi'?'Miles run':'Kilometers run';
  const pl=document.getElementById('paceUnitLabel');if(pl)pl.textContent=u==='mi'?'per mile':'per km';
}
function syncMapDefaults(){if(state.country&&!state.mapsInitialized){applyMapDefaults(state.country);state.mapsInitialized=true;}}

function enterApp(){
  // The loading spinner stays up while data loads (see checkSession); hide it now.
  const loading = document.getElementById('loadingScreen'); if (loading) loading.style.display = 'none';
  // Splash: show the animated rhino (transparent APNG) briefly, then dismiss.
  // APNG is an image, so there's no 'ended' event — we cap the display time.
  var splash = document.getElementById('splash');
  splash.style.display = 'flex';
  var splashDismissed = false;
  function dismissSplash(){
    if (splashDismissed) return;
    splashDismissed = true;
    splash.style.display = 'none';
  }
  setTimeout(dismissSplash, 2000); // how long the splash stays up, in ms

  document.getElementById('authPage').style.display='none';
  document.getElementById('appShell').classList.add('visible');
  const np=state.user.name.trim().split(' ');
  const initials=np.length>=2?(np[0][0]+np[np.length-1][0]).toUpperCase():np[0].slice(0,2).toUpperCase();
  document.getElementById('profileAvatar').textContent=initials;
  const firstName=state.user.name.trim().split(' ')[0];
  // First-timers (welcome popup not seen yet) get "Welcome", everyone else "Welcome back"
  document.getElementById('topbarWelcome').textContent=(state.user.hasSeenWelcome===false?'Welcome, ':'Welcome back, ')+firstName+'!';
  document.getElementById('profileName').textContent=state.user.name;
  document.getElementById('profileEmail').textContent=state.user.email;
  const mEl=document.getElementById('profileMemberSince');if(mEl)mEl.textContent=state.user.joinDate?'Member since '+state.user.joinDate:'';
  // Always start on home page
  showPage('pageHome');
  syncUnitUI();if(typeof syncRunDisplayUI==='function')syncRunDisplayUI();
  renderWeek();renderCalendar();renderHomeMonthly();renderRaceHistory();
  updateWeeklyTotal();renderStats();renderNews();renderAchievements();updateRaceDisplay();
  updateGlobe();updateUSMap();updateNAMap();updateSAMap();updateEUMap();updateAFMap();updateASMap();updateOCMap();
  initUnlockedAchievements();
  // Races saved before the state/country badges existed: look up where they were (in the background).
  if(typeof backfillRaceRegions==='function')backfillRaceRegions();
  showWelcomeIfNeeded();
}

// ===================== FIRST-LOGIN WELCOME =====================
// Shows the "Welcome!" popup once per account. The flag is stored in
// profiles.has_seen_welcome so it follows the user across devices.
// It opens underneath the splash screen and appears as the splash clears.
function showWelcomeIfNeeded(){
  if (!state.user?.id || state.user.hasSeenWelcome) return;
  state.user.hasSeenWelcome = true;
  openModal('welcomeModal');
  saveWelcomeSeen(); // save right away, so tapping outside the popup also counts as seen
}
async function saveWelcomeSeen(){
  try {
    const rows = await dbUpdate('profiles', { has_seen_welcome: true }, 'id=eq.'+state.user.id);
    if (Array.isArray(rows) && rows.length === 0) {
      // No profile row yet (brand-new account): create it, then set the flag.
      await saveProfileToDB();
      await dbUpdate('profiles', { has_seen_welcome: true }, 'id=eq.'+state.user.id);
    }
  } catch(e) {
    // If this fails, the popup will simply show again on the next login.
    console.warn('Welcome flag save error:', e);
  }
}


// ===================== PAGES =====================
function showPage(id){
  // See blurActiveInput() in globals.js — prevents the iOS "Undo Typing" bug
  // by releasing any lingering focus/undo-manager state before navigating.
  blurActiveInput();
  document.querySelectorAll('.page').forEach(p=>p.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  document.querySelectorAll('.nav-btn').forEach(b=>b.classList.remove('active'));
  const m={pageHome:'navHome',pageCalendar:'navCalendar',pageCharity:'navCharity',pageSettings:'navSettings',pageNews:'navHome',pageAdvice:'navHome'};
  if(m[id])document.getElementById(m[id]).classList.add('active');
  if(typeof a11ySyncPage==='function')a11ySyncPage(); // screen readers: which page/nav button is current
  if(id==='pageCalendar')renderCalendar();
  if(id==='pageNews')renderNews();
  if(id==='pageAchievements')renderAchievements();
  if(id==='pageSettings') { renderSubSettings(); }
  // Always open each page scrolled to the top, whichever element is the scroller.
  // Run now, after the next paint, and once more shortly after (covers async
  // content like maps/images that can shift layout and move the scroll position).
  scrollPageToTop(id);
  requestAnimationFrame(function(){ scrollPageToTop(id); });
  setTimeout(function(){ scrollPageToTop(id); }, 60);
}
function scrollPageToTop(id){
  try{
    var pg = id && document.getElementById(id);
    if(pg) pg.scrollTop = 0;
    var app = document.getElementById('appShell');
    if(app) app.scrollTop = 0;
    var ac = document.querySelector('.app-container');
    if(ac) ac.scrollTop = 0;
    if(document.scrollingElement) document.scrollingElement.scrollTop = 0;
    if(document.documentElement) document.documentElement.scrollTop = 0;
    if(document.body) document.body.scrollTop = 0;
    window.scrollTo(0, 0);
  }catch(e){}
}

// ===================== UNIT =====================
function setUnit(u){state.unit=u;debouncedSaveProfile();syncUnitUI();renderWeek();renderCalendar();renderHomeMonthly();renderRaceHistory();updateWeeklyTotal();renderStats();}
function displayDist(m){if(state.unit==='km')return(m*1.60934).toFixed(1)+' km';return m.toFixed(1)+' mi';}
