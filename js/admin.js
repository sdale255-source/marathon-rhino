// ===================== ADMIN NEWS =====================
// ---- Article photo, filled in from the article's own website ----
// Pasting/typing the article URL asks our "race-preview-image" edge function
// (the same one that finds the photo for the Next Race card) for the site's
// link-preview image. With fallback:true it also accepts the page's main photo
// when a site sets no preview image. The found link goes into "Image URL" with
// a preview, so it can be kept or replaced before publishing. A link typed or
// pasted into "Image URL" by hand is never overwritten.
let _articleImgSeq = 0;

async function _fetchArticleImage(url) {
  if (typeof _sbToken === 'undefined' || !_sbToken) return null;
  if (typeof ensureFreshToken === 'function') { try { await ensureFreshToken(); } catch (e) {} }
  const res = await fetch(SB_URL + '/functions/v1/race-preview-image', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'apikey': SB_KEY, 'Authorization': 'Bearer ' + _sbToken },
    body: JSON.stringify({ url, fallback: true })
  });
  if (!res.ok) return null;
  const data = await res.json().catch(() => ({}));
  return (data && typeof data.image === 'string' && /^https:\/\//i.test(data.image)) ? data.image : null;
}

function _articleImageNote(text) {
  const n = document.getElementById('newArticleImageNote');
  if (!n) return;
  n.textContent = text || '';
  n.style.display = text ? 'block' : 'none';
}

function _showArticleImagePreview(src) {
  const img = document.getElementById('newArticleImagePreview');
  if (!img) return;
  if (!src) { img.style.display = 'none'; img.removeAttribute('src'); return; }
  img.onload = () => { img.style.display = 'block'; };
  img.onerror = () => { img.style.display = 'none'; _articleImageNote("That image link doesn't load. Try a different one."); };
  img.src = src;
}

function _resetArticleImagePreview() {
  _articleImgSeq++;
  const input = document.getElementById('newArticleImage');
  if (input) input.dataset.auto = '';
  _articleImageNote('');
  _showArticleImagePreview('');
}

async function adminArticleUrlChanged() {
  const url = document.getElementById('newArticleUrl').value.trim();
  const input = document.getElementById('newArticleImage');
  if (!url) return;
  if (input.value.trim() && input.dataset.auto !== '1') return;   // keep a photo entered by hand
  const seq = ++_articleImgSeq;
  _articleImageNote('Looking for a photo on that website...');
  let image = null;
  try { image = await _fetchArticleImage(url); } catch (e) {}
  if (seq !== _articleImgSeq) return;                              // URL changed meanwhile
  if (image) {
    input.value = image;
    input.dataset.auto = '1';
    _articleImageNote("Photo found on the article's website. Keep it, or paste a different image link.");
    _showArticleImagePreview(image);
  } else {
    if (input.dataset.auto === '1') { input.value = ''; input.dataset.auto = ''; }
    _articleImageNote("Couldn't find a photo on that website. Paste an image link if you have one.");
    _showArticleImagePreview('');
  }
}

function adminArticleImageTyped() {
  _articleImgSeq++;                                               // a lookup still running won't overwrite it
  const input = document.getElementById('newArticleImage');
  input.dataset.auto = '';
  const v = input.value.trim();
  _articleImageNote('');
  _showArticleImagePreview(/^https?:\/\//i.test(v) ? v : '');
}

async function openAdminNews() {
  await renderAdminArticleList();
  openModal('adminNewsModal');
}

async function renderAdminArticleList() {
  const el = document.getElementById('adminArticleList');
  let articles = [];
  try {
    const data = await dbSelect('news', 'order=created_at.desc');
    articles = Array.isArray(data) ? data : [];
  } catch(e) { el.innerHTML = '<p style="color:#e24b4a;font-size:13px;">Error loading articles: '+newsText(e.message)+'</p>'; return; }

  if (articles.length === 0) {
    el.innerHTML = '<p style="font-size:13px;color:var(--text-muted);font-style:italic;">No articles yet.</p>';
    return;
  }
  el.innerHTML = articles.map((a, i) => `
    <div style="display:flex;align-items:flex-start;gap:10px;padding:10px 0;border-bottom:1px solid var(--border);">
      <div style="flex:1;">
        <div style="font-size:13px;font-weight:600;color:var(--text);">${newsText(a.title)}</div>
        <div style="font-size:11px;color:var(--text-muted);margin-top:2px;">${newsText(a.source)}</div>
      </div>
      <button onclick="adminDeleteArticle('${String(a.id).replace(/[^A-Za-z0-9-]/g, '')}')" style="flex-shrink:0;background:none;border:1px solid #e24b4a;color:#e24b4a;border-radius:var(--radius-sm);padding:4px 10px;font-size:12px;cursor:pointer;">Delete</button>
    </div>`).join('');
}

async function adminAddArticle() {
  const title = document.getElementById('newArticleTitle').value.trim();
  const summary = document.getElementById('newArticleSummary').value.trim();
  const source = document.getElementById('newArticleSource').value.trim();
  const url = document.getElementById('newArticleUrl').value.trim();
  let image_url = document.getElementById('newArticleImage').value.trim();
  if (!title || !summary) { alert('Please enter a headline and summary.'); return; }

  const btn = document.querySelector('#adminNewsModal .btn-primary');
  if (btn) { btn.textContent = 'Publishing...'; btn.disabled = true; }

  try {
    // No photo yet but there's a link: try the article's own website once more.
    if (!image_url && url) {
      if (btn) btn.textContent = 'Finding photo...';
      image_url = (await _fetchArticleImage(url).catch(() => null)) || '';
      if (btn) btn.textContent = 'Publishing...';
    }
    // Get current articles sorted oldest first
    const data = await dbSelect('news', 'order=created_at.asc');
    const articles = Array.isArray(data) ? data : [];

    // If already 5, delete the oldest
    if (articles.length >= 5) {
      await dbDelete('news', 'id=eq.' + articles[0].id);
    }

    // Insert new article
    await dbInsert('news', { title, summary, source, url, image_url, created_at: new Date().toISOString() });

    // Clear form
    document.getElementById('newArticleTitle').value = '';
    document.getElementById('newArticleSummary').value = '';
    document.getElementById('newArticleSource').value = '';
    document.getElementById('newArticleUrl').value = '';
    document.getElementById('newArticleImage').value = '';
    _resetArticleImagePreview();

    await renderAdminArticleList();
    await renderNews(); // Refresh news on homepage
    alert('Article published!');
  } catch(e) {
    alert('Error: ' + e.message);
  } finally {
    if (btn) { btn.textContent = 'Publish article'; btn.disabled = false; }
  }
}

async function adminDeleteArticle(id) {
  if (!confirm('Delete this article?')) return;
  try {
    await dbDelete('news', 'id=eq.' + id);
    await renderAdminArticleList();
    await renderNews();
  } catch(e) { alert('Error: ' + e.message); }
}

// ===================== EDIT RACES =====================
function openEditRaces() {
  const list = document.getElementById('editRacesList');
  const mNames = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const raceTypeConfig = {
    half:     { label: '½ Marathon', color: '#a07700', bg: '#fff8dc' },
    marathon: { label: 'Marathon',      color: '#cc0000', bg: '#fff0f0' },
    ultra:    { label: 'Ultramarathon',         color: '#185FA5', bg: '#e6f1fb' }
  };
  if (state.raceHistory.length === 0) {
    list.innerHTML = '<p style="font-size:14px;color:var(--text-muted);text-align:center;padding:1rem 0;">No races to edit yet.</p>';
  } else {
    list.innerHTML = state.raceHistory.map((r, idx) => {
      let dateStr = '';
      if (r.date) { const d = new Date(r.date+'T00:00:00'); dateStr = mNames[d.getMonth()]+' '+d.getDate()+', '+d.getFullYear(); }
      const rtc = raceTypeConfig[r.raceType || 'marathon'];
      return `<div style="display:flex;align-items:center;justify-content:space-between;padding:12px 0;border-bottom:1px solid var(--border);">
        <div style="flex:1;">
          <div style="font-size:14px;font-weight:600;color:var(--text);">${escHtml(r.name)}</div>
          <div style="font-size:12px;color:var(--text-muted);margin-top:2px;">${escHtml([r.location, dateStr].filter(Boolean).join(' · '))}</div>
          <span style="font-size:10px;font-weight:700;color:${rtc.color};background:${rtc.bg};padding:2px 7px;border-radius:20px;display:inline-block;margin-top:3px;">${rtc.label}</span>
        </div>
        <div style="display:flex;align-items:center;gap:8px;margin-left:12px;">
          ${r.time ? `<span style="font-size:13px;font-weight:700;color:var(--navy);">${escHtml(r.time)}</span>` : ''}
          <button onclick="openEditSingleRace(${idx})" style="background:var(--navy-light);border:none;border-radius:var(--radius-sm);padding:7px 12px;font-size:12px;font-weight:600;color:var(--navy);cursor:pointer;">Edit</button>
        </div>
      </div>`;
    }).join('');
  }
  openModal('editRacesModal');
}

function openEditSingleRace(idx) {
  const r = state.raceHistory[idx];
  document.getElementById('editRaceIdx').value = idx;
  document.getElementById('editRaceName').value = r.name || '';
  document.getElementById('editRaceLocation').value = r.location || '';
  document.getElementById('editRaceDate').value = r.date || '';
  document.getElementById('editRaceTime').value = r.time || '';
  selectEditRaceType(r.raceType || 'marathon');
  closeModal('editRacesModal');
  openModal('editSingleRaceModal');
}

function selectEditRaceType(type) {
  const types = ['half','marathon','ultra'];
  const colors = { half: '#f5c400', marathon: '#E8720C', ultra: 'var(--navy)' };
  types.forEach(t => {
    const el = document.getElementById('editRt' + t.charAt(0).toUpperCase() + t.slice(1));
    if (el) el.style.borderColor = t === type ? colors[t] : 'var(--border)';
  });
  const radio = document.getElementById('editRhType' + type.charAt(0).toUpperCase() + type.slice(1));
  if (radio) radio.checked = true;
}

async function saveEditedRace() {
  const idx = parseInt(document.getElementById('editRaceIdx').value);
  const name = document.getElementById('editRaceName').value.trim();
  const location = document.getElementById('editRaceLocation').value.trim();
  const date = document.getElementById('editRaceDate').value;
  const time = document.getElementById('editRaceTime').value.trim();
  const typeRadio = document.querySelector('input[name="editRaceType"]:checked');
  const raceType = typeRadio ? typeRadio.value : 'marathon';
  if (!name) return;
  const race = state.raceHistory[idx];
  if (!race) return;
  // Work on a copy; the race on screen only changes once the save has worked.
  const updated = { ...race, name, location, date, time, raceType };
  const locationChanged = (race.location || '') !== location;
  setEditRaceBusy(true);
  if (locationChanged || race.name !== name) {
    let coords = null;
    try { coords = await geocodeLocation(location, name); } catch (e) { console.warn('Geocode error (non-fatal):', e); }
    if (coords) { updated.lat = coords.lat; updated.lng = coords.lng; }
    // New place that couldn't be found: drop the old pin rather than leave it in
    // the wrong place (the maps then fall back to the race directory).
    else if (locationChanged) { updated.lat = null; updated.lng = null; }
  }
  try {
    await saveRaceToDB(updated);
  } catch (e) {
    console.error('Race edit save error:', e);
    setEditRaceBusy(false);
    alert("Couldn't save your changes — check your connection and try again.\n\nThe race hasn't changed yet.");
    return; // the editor stays open with the changes still filled in
  }
  Object.assign(race, updated);
  setEditRaceBusy(false);
  closeModal('editSingleRaceModal');
  renderRaceHistory(); renderStats(); renderAchievements();
  updateGlobe(); updateUSMap(); updateNAMap(); updateSAMap();
  updateEUMap(); updateAFMap(); updateASMap(); updateOCMap();
}

async function deleteRace() {
  const idx = parseInt(document.getElementById('editRaceIdx').value);
  const race = state.raceHistory[idx];
  if (!race) return;
  if (!confirm(`Delete "${race.name}"? This cannot be undone.`)) return;
  setEditRaceBusy(true);
  const ok = await deleteRaceFromDB(race.id);
  setEditRaceBusy(false);
  if (!ok) {
    alert("Couldn't delete this race — check your connection and try again.");
    return; // nothing was deleted; the race stays
  }
  // The race's photos aren't used anywhere else now: remove them from storage (best-effort).
  (race.photos || []).forEach(p => { if (typeof p === 'string' && p && !p.startsWith('data:')) sbDeleteFile('race-photos', p); });
  state.raceHistory.splice(idx, 1);
  closeModal('editSingleRaceModal');
  renderRaceHistory(); renderStats(); renderAchievements();
  updateGlobe(); updateUSMap(); updateNAMap(); updateSAMap();
  updateEUMap(); updateAFMap(); updateASMap(); updateOCMap();
}

// Locks the race editor's buttons while a save or delete is in progress.
function setEditRaceBusy(busy) {
  document.querySelectorAll('#editSingleRaceModal button').forEach(b => { b.disabled = busy; b.style.opacity = busy ? '0.6' : ''; });
}


// ===================== APP ERRORS (admin) =====================
// Error reports sent by js/error-report.js from everyone's app, newest first.
// Only the admin account can read or clear them (database rules).
async function openAdminErrors() {
  openModal('adminErrorsModal');
  await renderAdminErrors();
}

function _shortDevice(ua) {
  ua = String(ua || '');
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'Other';
  const br = /CriOS|Chrome\//.test(ua) && !/Edg\//.test(ua) ? 'Chrome' : /Edg\//.test(ua) ? 'Edge' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : /Capacitor|Mobile\//.test(ua) ? 'App' : '';
  return br ? os + ' · ' + br : os;
}

async function renderAdminErrors() {
  const el = document.getElementById('adminErrorList');
  if (!el) return;
  el.innerHTML = '<p style="font-size:13px;color:var(--text-muted);">Loading…</p>';
  let rows = [];
  try {
    const data = await dbSelect('client_errors', 'order=created_at.desc&select=id,created_at,user_id,source,message,stack,page,url,user_agent,app_version');
    rows = Array.isArray(data) ? data.slice(0, 200) : [];
  } catch (e) {
    el.innerHTML = '';
    const p = document.createElement('p'); p.style.cssText = 'color:#c0392b;font-size:13px;';
    p.textContent = "Couldn't load error reports: " + (e.message || e);
    el.appendChild(p);
    return;
  }
  const count = document.getElementById('adminErrorCount');
  if (count) count.textContent = rows.length ? rows.length + (rows.length === 1 ? ' report' : ' reports') + ' (last 90 days)' : '';
  if (!rows.length) { el.innerHTML = '<p style="font-size:14px;color:var(--text-muted);text-align:center;padding:1rem 0;">No errors reported. 🎉</p>'; return; }
  el.innerHTML = '';
  rows.forEach(r => {
    const item = document.createElement('details');
    item.className = 'admin-error';
    const sum = document.createElement('summary');
    const when = new Date(r.created_at);
    const top = document.createElement('div'); top.className = 'admin-error-meta';
    top.textContent = when.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) +
      ' · ' + _shortDevice(r.user_agent) + (r.page ? ' · ' + r.page.replace(/^page/, '') : '') + (r.user_id ? '' : ' · not signed in');
    const msg = document.createElement('div'); msg.className = 'admin-error-msg';
    msg.textContent = r.message;
    sum.append(top, msg);
    const more = document.createElement('pre'); more.className = 'admin-error-stack';
    more.textContent = [r.stack || '(no stack trace)', '', 'Source: ' + r.source, 'User: ' + (r.user_id || '—'), 'Address: ' + (r.url || ''), 'Browser: ' + (r.user_agent || ''), 'App version: ' + (r.app_version || '')].join('\n');
    item.append(sum, more);
    el.appendChild(item);
  });
}

async function clearAdminErrors() {
  if (!confirm('Delete all error reports? This cannot be undone.')) return;
  try { await dbDelete('client_errors', 'id=gt.0'); }
  catch (e) { alert("Couldn't clear the reports: " + (e.message || e)); return; }
  await renderAdminErrors();
}
