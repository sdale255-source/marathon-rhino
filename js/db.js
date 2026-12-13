// ===================== SUPABASE REST API (no CDN needed) =====================
const SB_URL = 'https://ubxifthikgtekxilbswp.supabase.co';
const SB_KEY = 'sb_publishable_sSZUpk4uUooAoCsnoqdE5Q_RFGTjBCq';
let _sbToken = null; // set after login

// Where the current login lives: in localStorage when "Keep me signed in" was
// ticked, otherwise only in memory for this visit (gone when the app closes).
// Keeping it in memory lets the login be renewed after its first hour, so saves
// keep working for people who chose not to stay signed in.
let _sbMemSession = null;
function readSavedSession() {
  const saved = localStorage.getItem('sb_session');
  if (saved) { try { return JSON.parse(saved); } catch (e) {} }
  return _sbMemSession;
}
// Stores a renewed login in the same place the current one lives.
function writeSession(session) {
  if (localStorage.getItem('sb_session')) localStorage.setItem('sb_session', JSON.stringify(session));
  else _sbMemSession = session;
}

// Core REST helpers
async function sbFetch(path, method='GET', body=null, token=null) {
  // Always use the most current token
  if (!_sbToken) {
    const saved = localStorage.getItem('sb_session');
    if (saved) { try { _sbToken = JSON.parse(saved).access_token; } catch(e) {} }
  }
  const headers = {
    'apikey': SB_KEY,
    'Content-Type': 'application/json',
    'Prefer': 'return=representation'
  };
  if (token || _sbToken) headers['Authorization'] = 'Bearer ' + (token || _sbToken);
  const opts = { method, headers };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(SB_URL + path, opts);
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch(e) { data = text; }
  if (!res.ok) throw new Error(data?.message || data?.error_description || (typeof data === 'string' ? data : JSON.stringify(data)) || res.statusText);
  return data;
}

// Auth
async function sbSignUp(email, password) {
  const res = await fetch(SB_URL + '/auth/v1/signup', {
    method: 'POST',
    headers: { 'apikey': SB_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || data.error_description || JSON.stringify(data));
  return data;
}
async function sbSignIn(email, password) {
  const res = await fetch(SB_URL + '/auth/v1/token?grant_type=password', {
    method: 'POST',
    headers: { 'apikey': SB_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || data.error_description || JSON.stringify(data));
  if (!data.access_token) throw new Error('No access token in response: ' + JSON.stringify(data));
  console.log('Login OK, token starts with:', data.access_token.slice(0,20));
  return data;
}
async function sbSignOut() {
  try {
    await fetch(SB_URL + '/auth/v1/logout', {
      method: 'POST',
      headers: { 'apikey': SB_KEY, 'Authorization': 'Bearer ' + (_sbToken||'') }
    });
  } catch(e) {}
  _sbToken = null;
  _sbMemSession = null;
  localStorage.removeItem('sb_session');
  clearSavedPhotoLinks();
}
async function sbGetSession() {
  const saved = localStorage.getItem('sb_session');
  if (!saved) return null;
  try {
    const session = JSON.parse(saved);
    if (session.expires_at && Date.now() / 1000 > session.expires_at - 60) {
      // Refresh token
      let res;
      try {
        res = await fetch(SB_URL + '/auth/v1/token?grant_type=refresh_token', {
          method: 'POST',
          headers: { 'apikey': SB_KEY, 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh_token: session.refresh_token })
        });
      } catch (netErr) {
        // No internet: keep the saved login so the user stays signed in and the
        // app can try again once the signal is back.
        console.warn('Offline — keeping saved login');
        _sbToken = session.access_token;
        return session;
      }
      if (isLoginRejected(res.status)) { localStorage.removeItem('sb_session'); return null; }  // login really ended
      if (!res.ok) { _sbToken = session.access_token; return session; }  // server trouble: keep it
      const refreshed = await res.json();
      if (refreshed?.access_token) {
        const newSession = { ...refreshed, expires_at: Math.floor(Date.now()/1000) + refreshed.expires_in };
        localStorage.setItem('sb_session', JSON.stringify(newSession));
        _sbToken = newSession.access_token;
        return newSession;
      }
      localStorage.removeItem('sb_session');
      return null;
    }
    _sbToken = session.access_token;
    console.log('Session restored, token starts with:', _sbToken.slice(0,20));
    return session;
  } catch(e) { localStorage.removeItem('sb_session'); return null; }
}
// True when Supabase has refused a refresh token (the login is over), as
// opposed to a network or server problem, where the saved login must be kept.
function isLoginRejected(status) { return status === 400 || status === 401 || status === 403; }

async function sbResetPassword(email, redirectTo) {
  // Tell Supabase where to send the user after they click the reset link.
  // Must also be allow-listed under Auth > URL Configuration > Redirect URLs.
  let url = SB_URL + '/auth/v1/recover';
  if (redirectTo) url += '?redirect_to=' + encodeURIComponent(redirectTo);
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'apikey': SB_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email })
  });
  if (!res.ok) {
    let d = {};
    try { d = await res.json(); } catch(e) {}
    const msg = d.msg || d.message || d.error_description || d.error || '';
    if (res.status === 429) {
      throw new Error(msg || 'Too many requests — please wait about a minute before requesting another reset email.');
    }
    throw new Error(msg || 'Reset failed');
  }
}

// Database helpers - all use _sbToken for authenticated requests
// Decodes the access token's expiry and refreshes it via the refresh_token if it's
// expired or about to be. Without this, any request made more than ~1hr after login
// (or after the page has been open a while) fails with "exp claim timestamp check failed".
async function ensureFreshToken() {
  if (!_sbToken) {
    const saved = localStorage.getItem('sb_session');
    if (saved) { try { _sbToken = JSON.parse(saved).access_token; } catch(e) {} }
  }
  if (!_sbToken) return;
  let expMs = null;
  try {
    const payload = JSON.parse(atob(_sbToken.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
    if (payload.exp) expMs = payload.exp * 1000;
  } catch(e) { /* couldn't decode — fall through and just try the request as-is */ }
  if (expMs && expMs - Date.now() > 60000) return; // still valid for more than another minute
  const session = readSavedSession();
  if (!session) return;
  try {
    if (!session.refresh_token) return;
    const res = await fetch(SB_URL + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      headers: { 'apikey': SB_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: session.refresh_token })
    });
    if (!res.ok) {
      // Couldn't refresh — let the caller's own request fail normally. If Supabase
      // says the login itself has ended (revoked or expired), forget it so the
      // next app open goes to the login screen instead of failing again.
      if (isLoginRejected(res.status)) { localStorage.removeItem('sb_session'); _sbMemSession = null; }
      return;
    }
    const refreshed = await res.json();
    if (refreshed?.access_token) {
      const newSession = { ...refreshed, expires_at: Math.floor(Date.now()/1000) + refreshed.expires_in };
      writeSession(newSession);
      _sbToken = newSession.access_token;
    }
  } catch(e) { console.warn('Token refresh failed:', e); }
}
function dbHeaders(extra={}) {
  if (!_sbToken) console.warn('dbHeaders: no _sbToken set!');
  return {
    'apikey': SB_KEY,
    'Content-Type': 'application/json',
    'Authorization': 'Bearer ' + (_sbToken || ''),
    ...extra
  };
}
async function dbSelect(table, filters='') {
  await ensureFreshToken();
  const url = SB_URL + '/rest/v1/' + table + (filters ? '?' + filters + '&limit=1000' : '?limit=1000');
  const res = await fetch(url, { headers: dbHeaders() });
  const text = await res.text();
  if (!res.ok) throw new Error('dbSelect error ' + res.status + ': ' + text);
  return text ? JSON.parse(text) : [];
}
// Reads every matching row, 1,000 at a time (the server returns at most 1,000
// rows per request). `order` must give a stable order, e.g. 'date_key.asc'.
async function dbSelectAll(table, filters, order) {
  const PAGE = 1000;
  let all = [];
  for (let offset = 0; ; offset += PAGE) {
    await ensureFreshToken();
    const url = SB_URL + '/rest/v1/' + table + '?' + (filters ? filters + '&' : '') +
      'order=' + order + '&limit=' + PAGE + '&offset=' + offset;
    const res = await fetch(url, { headers: dbHeaders() });
    const text = await res.text();
    if (!res.ok) throw new Error('dbSelect error ' + res.status + ': ' + text);
    const rows = text ? JSON.parse(text) : [];
    all = all.concat(rows);
    if (rows.length < PAGE) return all;
  }
}
async function dbUpsert(table, body) {
  await ensureFreshToken();
  const res = await fetch(SB_URL + '/rest/v1/' + table, {
    method: 'POST',
    headers: dbHeaders({ 'Prefer': 'resolution=merge-duplicates,return=representation' }),
    body: JSON.stringify(body)
  });
  const text = await res.text();
  if (!res.ok) throw new Error('dbUpsert error ' + res.status + ': ' + text);
  return text ? JSON.parse(text) : null;
}
async function dbInsert(table, body) {
  await ensureFreshToken();
  console.log('dbInsert', table, 'token:', _sbToken ? 'present ('+_sbToken.slice(0,15)+'...)' : 'MISSING');
  const res = await fetch(SB_URL + '/rest/v1/' + table, {
    method: 'POST',
    headers: dbHeaders({ 'Prefer': 'return=representation' }),
    body: JSON.stringify(body)
  });
  const text = await res.text();
  console.log('dbInsert', table, 'response:', res.status, text.slice(0, 150));
  if (!res.ok) throw new Error('dbInsert error ' + res.status + ': ' + text);
  const data = text ? JSON.parse(text) : null;
  return Array.isArray(data) ? data[0] : data;
}
async function dbUpdate(table, body, filter) {
  await ensureFreshToken();
  const res = await fetch(SB_URL + '/rest/v1/' + table + '?' + filter, {
    method: 'PATCH',
    headers: dbHeaders({ 'Prefer': 'return=representation' }),
    body: JSON.stringify(body)
  });
  const text = await res.text();
  if (!res.ok) throw new Error('dbUpdate error ' + res.status + ': ' + text);
  return text ? JSON.parse(text) : null;
}
async function dbDelete(table, filter) {
  await ensureFreshToken();
  const res = await fetch(SB_URL + '/rest/v1/' + table + '?' + filter, {
    method: 'DELETE',
    headers: dbHeaders()
  });
  if (!res.ok) { const text = await res.text(); throw new Error('dbDelete error ' + res.status + ': ' + text); }
}

// ===================== STORAGE (private buckets, e.g. race-photos) =====================
// Uploads a File to a private bucket. Returns the storage path (NOT a public URL —
// private buckets require a signed URL, generated on demand, to actually view the file).
async function sbUploadFile(bucket, path, file) {
  await ensureFreshToken();
  const res = await fetch(SB_URL + '/storage/v1/object/' + bucket + '/' + path, {
    method: 'POST',
    headers: {
      'apikey': SB_KEY,
      'Authorization': 'Bearer ' + (_sbToken || ''),
      'Content-Type': file.type || 'application/octet-stream',
      // Photos never change once uploaded (each gets a new, unique path), so
      // browsers may keep them for a year instead of Supabase's 1-hour default.
      'cache-control': 'max-age=31536000',
      'x-upsert': 'true'
    },
    body: file
  });
  const text = await res.text();
  if (!res.ok) throw new Error('Storage upload error ' + res.status + ': ' + text);
  return path;
}
// Best-effort delete of a storage object. Never throws — a failed cleanup shouldn't
// block the user-facing action (e.g. removing a photo from a race).
async function sbDeleteFile(bucket, path) {
  try {
    await ensureFreshToken();
    await fetch(SB_URL + '/storage/v1/object/' + bucket + '/' + path, {
      method: 'DELETE',
      headers: { 'apikey': SB_KEY, 'Authorization': 'Bearer ' + (_sbToken || '') }
    });
  } catch(e) { console.warn('Storage delete error:', e); }
}
// Signed URLs are needed to view files in a PRIVATE bucket. Each new signed URL
// looks like a brand-new file to the browser (it has a unique ?token=...), so
// making a fresh one on every app load meant every photo was re-downloaded in
// full every time. Instead, each link lasts 7 days and is saved on this device
// (localStorage) and reused until shortly before it expires, so the browser —
// and the service worker in sw.js — can serve the photo from its saved copy.
const PHOTO_LINK_SECONDS = 7 * 24 * 60 * 60;   // how long each signed link works
const PHOTO_LINK_REFRESH_MS = 60 * 60 * 1000;  // get a new link 1 hour before expiry
const PHOTO_LINKS_KEY = 'mr_photo_links';      // localStorage: path -> {url, expiresAt}
let _signedUrlCache = null;
function _photoLinks() {
  if (!_signedUrlCache) {
    try { _signedUrlCache = JSON.parse(localStorage.getItem(PHOTO_LINKS_KEY) || '{}') || {}; }
    catch(e) { _signedUrlCache = {}; }
  }
  return _signedUrlCache;
}
function _savePhotoLinks() {
  const links = _photoLinks(), now = Date.now();
  Object.keys(links).forEach(p => { if (!links[p] || links[p].expiresAt <= now) delete links[p]; });
  try { localStorage.setItem(PHOTO_LINKS_KEY, JSON.stringify(links)); } catch(e) {}
}
function clearSavedPhotoLinks() {
  _signedUrlCache = {};
  try { localStorage.removeItem(PHOTO_LINKS_KEY); } catch(e) {}
  // Also remove the race photos and thumbnails saved on this device, so the next
  // person to use it can't find them (photos re-download after the next log-in).
  try {
    if (window.caches) caches.keys().then(keys => keys
      .filter(k => k.startsWith('mm-photos-') || k.startsWith('mm-thumbs-'))
      .forEach(k => caches.delete(k))).catch(() => {});
  } catch(e) {}
}
async function getSignedPhotoUrl(path) {
  if (!path) return '';
  // Backward compatibility: photos saved before this fix are raw base64 data URLs
  // (or could be a plain http(s) URL) rather than a storage path — use them as-is.
  if (path.startsWith('data:') || path.startsWith('http://') || path.startsWith('https://')) return path;
  const cached = _photoLinks()[path];
  if (cached && cached.expiresAt - PHOTO_LINK_REFRESH_MS > Date.now()) return cached.url;
  try {
    await ensureFreshToken();
    const res = await fetch(SB_URL + '/storage/v1/object/sign/race-photos/' + path, {
      method: 'POST',
      headers: { 'apikey': SB_KEY, 'Authorization': 'Bearer ' + (_sbToken || ''), 'Content-Type': 'application/json' },
      body: JSON.stringify({ expiresIn: PHOTO_LINK_SECONDS })
    });
    const data = await res.json();
    if (!res.ok || !data.signedURL) throw new Error(data.message || 'Could not load photo');
    let suffix = data.signedURL;
    if (!suffix.startsWith('/storage/v1')) suffix = '/storage/v1' + suffix; // Supabase sometimes omits this prefix
    const url = SB_URL + suffix;
    _photoLinks()[path] = { url, expiresAt: Date.now() + PHOTO_LINK_SECONDS * 1000 };
    _savePhotoLinks();
    return url;
  } catch(e) {
    console.warn('getSignedPhotoUrl error:', path, e.message);
    return '';
  }
}
// ---------------------------------------------------------------------------
// Small copies of race photos for thumbnails (Race History strips, calendar
// days, the photo manager). Showing a full-size phone photo (12+ megapixels,
// ~48 MB once decoded) in a 48px square made the browser decode dozens of
// huge images, so on fast scrolls cards appeared late. Each photo is now
// shrunk once on this device (shortest side 300px) and the small copy is kept
// in the browser's cache storage, so later visits never decode the original.
// The originals are untouched: tapping a photo still opens it at full size.
// ---------------------------------------------------------------------------
const THUMB_CACHE = 'mm-thumbs-v1';
const THUMB_SHORT_SIDE = 300;
const _thumbUrls = new Map();   // photo path -> Promise of an object URL (this visit)
let _thumbQueue = Promise.resolve();  // shrink one photo at a time to keep memory low

function _thumbKey(path) {
  return location.origin + '/__photo-thumbs/' + encodeURIComponent(path);
}

async function _makeThumbBlob(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('photo ' + res.status);
  const blob = await res.blob();
  const objUrl = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = objUrl;
    await img.decode();   // respects the photo's rotation (EXIF), like an <img> does
    const w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h) throw new Error('empty photo');
    const scale = Math.min(1, THUMB_SHORT_SIDE / Math.min(w, h));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * scale));
    c.height = Math.max(1, Math.round(h * scale));
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const out = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85));
    c.width = c.height = 0;   // let Safari free the canvas memory right away
    if (!out) throw new Error('could not shrink photo');
    return out;
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}

function getPhotoThumbUrl(path) {
  if (_thumbUrls.has(path)) return _thumbUrls.get(path);
  const job = (async () => {
    let cache = null;
    try { cache = await caches.open(THUMB_CACHE); } catch (e) {}
    if (cache) {
      const hit = await cache.match(_thumbKey(path)).catch(() => null);
      if (hit) return URL.createObjectURL(await hit.blob());
    }
    const url = await getSignedPhotoUrl(path);
    if (!url) return '';
    let blob = null;
    const run = _thumbQueue.then(() => _makeThumbBlob(url)).catch(e => { console.warn('thumbnail skipped:', path, e.message); return null; });
    _thumbQueue = run.then(() => {});
    blob = await run;
    if (!blob) return url;   // couldn't shrink it: show the full photo as before
    if (cache) cache.put(_thumbKey(path), new Response(blob, { headers: { 'Content-Type': 'image/jpeg' } })).catch(() => {});
    return URL.createObjectURL(blob);
  })();
  _thumbUrls.set(path, job);
  job.then(u => { if (!u) _thumbUrls.delete(path); }, () => _thumbUrls.delete(path));
  return job;
}

// Call after inserting any HTML containing <img data-photo-path="..."> placeholders —
// fills in each one with the photo's small copy (see above).
async function hydratePhotoImages(root) {
  const imgs = (root || document).querySelectorAll('img[data-photo-path]');
  await Promise.all(Array.from(imgs).map(async img => {
    const path = img.getAttribute('data-photo-path');
    img.decoding = 'async';
    let url = '';
    try { url = await getPhotoThumbUrl(path); } catch (e) {}
    if (!url) url = await getSignedPhotoUrl(path);
    if (url) img.src = url;
  }));
}
