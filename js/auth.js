// ===================== AUTH =====================
function switchAuth(tab){
  document.querySelectorAll('.auth-tab').forEach((t,i)=>t.classList.toggle('active',(i===0&&tab==='login')||(i===1&&tab==='signup')));
  document.getElementById('loginForm').style.display=tab==='login'?'flex':'none';
  document.getElementById('signupForm').style.display=tab==='signup'?'flex':'none';
  // Always reset to step 1 when opening signup
  if(tab==='signup'){
    const s1=document.getElementById('signupStep1');
    const s2=document.getElementById('signupStep2');
    if(s1) s1.style.display='flex';
    if(s2) s2.style.display='none';
    const err=document.getElementById('signupStep1Error');
    if(err) err.style.display='none';
  }
}
// ===================== SIGNUP STEPS =====================
function goToSignupStep2() {
  const firstName = document.getElementById('signupFirstName').value.trim();
  const email = document.getElementById('signupEmail').value.trim();
  const country = document.getElementById('signupCountry').value;
  const password = document.getElementById('signupPassword').value;
  const confirm = document.getElementById('signupConfirmPassword').value;
  const err = document.getElementById('signupStep1Error');
  err.style.display = 'none';
  if (!firstName) { err.textContent = 'Please enter your first name.'; err.style.display = 'block'; return; }
  if (!country) { err.textContent = 'Please select your country.'; err.style.display = 'block'; return; }
  if (!email) { err.textContent = 'Please enter your email address.'; err.style.display = 'block'; return; }
  if (!password) { err.textContent = 'Please create a password.'; err.style.display = 'block'; return; }
  if (password !== confirm) { err.textContent = 'Passwords do not match.'; err.style.display = 'block'; return; }
  if (password.length < 8) { err.textContent = 'Password must be at least 8 characters.'; err.style.display = 'block'; return; }
  document.getElementById('signupStep1').style.display = 'none';
  document.getElementById('signupStep2').style.display = 'flex';
  selectPlan('standard');
}
// "How did you hear about us?" — show a text box when "Other" is picked.
function onHeardAboutChange() {
  const sel = document.getElementById('signupHeardAbout');
  const other = document.getElementById('signupHeardAboutOther');
  if (!sel || !other) return;
  other.style.display = sel.value === 'Other' ? 'block' : 'none';
  if (sel.value === 'Other') other.focus();
}

// The answer to save, or null if they skipped it.
function getHeardAbout() {
  const sel = document.getElementById('signupHeardAbout');
  if (!sel || !sel.value) return null;
  if (sel.value !== 'Other') return sel.value;
  const other = (document.getElementById('signupHeardAboutOther')?.value || '').trim();
  return other ? ('Other: ' + other).slice(0, 140) : 'Other';
}

function backToSignupStep1() {
  document.getElementById('signupStep2').style.display = 'none';
  document.getElementById('signupStep1').style.display = 'flex';
}

// ===================== AUTH FUNCTIONS =====================
async function doLogin() {
  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;
  const keepSignedIn = document.getElementById('keepSignedIn').checked;
  const errEl = document.getElementById('loginError');
  const btn = document.getElementById('loginBtn');
  errEl.style.display = 'none';
  if (!email || !password) { errEl.textContent = 'Please enter your email and password.'; errEl.style.display = 'block'; return; }
  // Release the login field's focus/undo-manager state now that we've read
  // its value — avoids the iOS "Undo Typing" popup surfacing later in the app.
  blurActiveInput();
  btn.textContent = 'Signing in...'; btn.disabled = true;
  try {
    const session = await sbSignIn(email, password);
    _sbToken = session.access_token;
    const toSave = { ...session, expires_at: Math.floor(Date.now()/1000) + session.expires_in };
    if (keepSignedIn) {
      localStorage.setItem('sb_session', JSON.stringify(toSave));
      _sbMemSession = null;
    } else {
      // Not staying signed in: keep the login for this visit only (see db.js)
      localStorage.removeItem('sb_session');
      _sbMemSession = toSave;
    }
    await loadAndEnterApp(session.user);
  } catch(e) {
    errEl.textContent = e.message || 'Login failed. Check your email and password.';
    errEl.style.display = 'block';
  } finally {
    btn.textContent = 'Log in'; btn.disabled = false;
  }
}

async function doSignup() {
  const firstName = document.getElementById('signupFirstName').value.trim();
  const lastName = document.getElementById('signupLastName').value.trim();
  const email = document.getElementById('signupEmail').value.trim();
  const country = document.getElementById('signupCountry').value;
  const password = document.getElementById('signupPassword').value;
  const confirm = document.getElementById('signupConfirmPassword').value;
  const err = document.getElementById('signupError');
  const btn = document.getElementById('signupBtn');
  err.style.display='none';
  if (!firstName){err.textContent='Please enter your first name.';err.style.display='block';return;}
  if (!country){err.textContent='Please select your country.';err.style.display='block';return;}
  if (!email){err.textContent='Please enter your email address.';err.style.display='block';return;}
  if (!password){err.textContent='Please create a password.';err.style.display='block';return;}
  if (password!==confirm){err.textContent='Passwords do not match.';err.style.display='block';return;}
  if (password.length<8){err.textContent='Password must be at least 8 characters.';err.style.display='block';return;}
  // Same fix as doLogin() — see blurActiveInput() in globals.js.
  blurActiveInput();
  if (btn){btn.textContent='Creating account...';btn.disabled=true;}
  try {
    const name = lastName ? firstName+' '+lastName : firstName;
    const plan = getSelectedSignupPlan();
    const trialEnd = new Date(Date.now() + 30 * 86400000).toISOString();
    const signupData = await sbSignUp(email, password);
    const userId = signupData.user?.id || signupData.id;
    if (!userId) { err.textContent='Signup failed. Try again.'; err.style.display='block'; return; }
    // Sign in immediately to get token
    const session = await sbSignIn(email, password);
    _sbToken = session.access_token;
    const toSave = { ...session, expires_at: Math.floor(Date.now()/1000) + session.expires_in };
    localStorage.setItem('sb_session', JSON.stringify(toSave));
    // Save profile — with starting map toggles for the user's region
    // (US map + globe for the US, the home region's map + globe elsewhere; see COUNTRY_MAP_DEFAULTS in app-load.js)
    const md = COUNTRY_MAP_DEFAULTS[country] || COUNTRY_MAP_DEFAULTS['other'];
    await dbUpsert('profiles', {
      id: userId, name, email, country,
      join_date: new Date().toLocaleDateString('en-US',{month:'long',year:'numeric'}),
      subscription_tier: plan, trial_end: trialEnd,
      heard_about: getHeardAbout(),
      show_globe: md.showGlobe, show_us_map: md.showUSMap, show_na_map: md.showNAMap,
      show_sa_map: md.showSAMap, show_eu_map: md.showEUMap, show_af_map: md.showAFMap,
      show_as_map: md.showASMap, show_oc_map: md.showOCMap
    });
    state.country = country; state.mapsInitialized = false;
    // Website: send the new user to Stripe to start the 30-day free trial (no card needed).
    // iPhone app: Stripe isn't allowed, so go straight in — the access gate in
    // billing.js then shows the App Store paywall with this plan pre-selected.
    if (!isNativeApp()) {
      try {
        const { url } = await callFn('create-checkout-session', { tier: plan });
        markCheckoutStarted();   // lets the return from Stripe in while the webhook catches up (billing.js)
        window.location.href = url;
        return;
      } catch (e) {
        console.warn('Signup checkout redirect failed, entering app:', e);
      }
    }
    await loadAndEnterApp(session.user);
  } catch(e) {
    err.textContent = e.message || 'Signup failed. Please try again.';
    err.style.display='block';
  } finally {
    if (btn){btn.textContent='Create account';btn.disabled=false;}
  }
}

async function doForgotPassword() {
  const email = document.getElementById('loginEmail').value.trim();
  if (!email) { alert('Please enter your email address first.'); return; }
  try {
    // Inside the iPhone app the page address isn't a real website, so the reset
    // link in the email always opens the website version to set the new password.
    const redirect = (typeof isNativeApp === 'function' && isNativeApp())
      ? 'https://marathonrhino.run/'
      : window.location.origin + window.location.pathname;
    await sbResetPassword(email, redirect);
    alert('Password reset email sent! Check your inbox.');
  } catch(e) { alert(e.message || 'Something went wrong sending the reset email. Please try again in a minute.'); }
}

async function doLogout() {
  await sbSignOut();
  state = { user:null, unit:'mi', showGlobe:false, showPace:true, runDisplay:'pace',
    showUSMap:false, showNAMap:false, showSAMap:false,
    showEUMap:false, showAFMap:false, showASMap:false, showOCMap:false,
    country:null, mapsInitialized:false, nextRace:null, runs:{}, raceHistory:[],
    calYear:new Date().getFullYear(), calMonth:new Date().getMonth(),
    activeDayKey:null, activePhotoRaceIdx:null };
  document.getElementById('authPage').style.display='flex';
  document.getElementById('appShell').classList.remove('visible');
}

// Pressing Enter in the login email or password box logs in, like a normal form.
['loginEmail', 'loginPassword'].forEach(id => {
  const el = document.getElementById(id);
  if (el) el.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); doLogin(); } });
});
