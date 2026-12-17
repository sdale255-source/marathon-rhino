// ===================== YOUR DATA: DOWNLOAD (Settings) =====================
// "Download my runs" and "Download my races" make a CSV file (opens in Excel,
// Numbers or Google Sheets) from what's already loaded in the app.
// On a phone the file goes to the share sheet (Save to Files, Mail, AirDrop…);
// on a computer it downloads.

function _csvCell(v) {
  if (v == null) return '';
  let s = String(v);
  // Text that starts with = + - @ could run as a formula in a spreadsheet: make it plain text.
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  if (/[",\r\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
  return s;
}
function _csv(rows) { return rows.map(r => r.map(_csvCell).join(',')).join('\r\n') + '\r\n'; }
function _hms(sec) {
  if (!sec || sec <= 0) return '';
  sec = Math.round(sec);
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
}
function _ms(sec) {
  if (!sec || !isFinite(sec) || sec <= 0) return '';
  sec = Math.round(sec);
  return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
}

function runsCsv() {
  const rows = [['Date', 'Day', 'Distance (mi)', 'Distance (km)', 'Time (h:mm:ss)', 'Pace (min/mi)', 'Pace (min/km)', 'Strength workout', 'How it felt (1-5)', 'How it felt', 'Note', 'Photo']];
  Object.keys(state.runs).sort().forEach(key => {
    const r = state.runs[key];
    if (!r) return;
    const isRun = r.type === 'run' && r.miles > 0;
    const mi = isRun ? r.miles : 0;
    const km = mi * 1.60934;
    const sec = isRun && r.minutes ? r.minutes * 60 : 0;
    const strength = r.type === 'strength' || (r.type === 'run' && r.strength);
    rows.push([
      key,
      r.type === 'run' ? 'Run' : r.type === 'rest' ? 'Rest day' : r.type === 'strength' ? 'Strength only' : r.type,
      isRun ? mi.toFixed(2) : '',
      isRun ? km.toFixed(2) : '',
      _hms(sec),
      sec && mi ? _ms(sec / mi) : '',
      sec && km ? _ms(sec / km) : '',
      strength ? 'Yes' : '',
      r.feel || '',
      r.feel && FEELS[r.feel] ? FEELS[r.feel].word : '',
      r.note || '',
      r.photoPath ? 'Yes' : ''
    ]);
  });
  return _csv(rows);
}

function racesCsv() {
  const typeName = { marathon: 'Marathon', half: 'Half marathon', ultra: 'Ultra' };
  const rows = [['Date', 'Race', 'Distance', 'Location', 'Finish time', 'Country', 'US state', 'Photos']];
  (state.raceHistory || []).slice()
    .sort((a, b) => (a.date || '').localeCompare(b.date || ''))
    .forEach(r => rows.push([
      r.date || '', r.name || '', typeName[r.raceType || 'marathon'] || r.raceType || '',
      r.location || '', r.time || '',
      r.countryCode ? r.countryCode.toUpperCase() : '', r.stateCode || '',
      (r.photos || []).length || ''
    ]));
  return _csv(rows);
}

// Hands the file to the person: share sheet on phones, a normal download elsewhere.
async function deliverCsv(filename, text) {
  const blob = new Blob(['\ufeff' + text], { type: 'text/csv;charset=utf-8' }); // BOM so Excel reads accents/emoji
  const isPhone = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (isPhone && typeof File === 'function' && navigator.canShare) {
    const file = new File([blob], filename, { type: 'text/csv' });
    if (navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: filename }); return 'shared'; }
      catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; /* otherwise fall back to a download */ }
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.style.display = 'none';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return 'downloaded';
}

async function downloadMyData(kind) {
  const msg = document.getElementById('exportMsg');
  const say = t => { if (msg) { msg.textContent = t; msg.style.display = t ? 'block' : 'none'; } };
  const stamp = dateKey(new Date());
  let filename, text, count;
  if (kind === 'races') {
    count = (state.raceHistory || []).length;
    if (!count) { say('There are no races in your race history yet.'); return; }
    filename = `marathon-rhino-races-${stamp}.csv`; text = racesCsv();
  } else {
    count = Object.keys(state.runs || {}).length;
    if (!count) { say("You haven't logged any days yet."); return; }
    filename = `marathon-rhino-runs-${stamp}.csv`; text = runsCsv();
  }
  try {
    const how = await deliverCsv(filename, text);
    if (how === 'downloaded') say(`Downloaded ${filename} (${count} ${kind === 'races' ? (count === 1 ? 'race' : 'races') : (count === 1 ? 'day' : 'days')}).`);
    else if (how === 'shared') say('');
    else say('');
  } catch (e) {
    console.error('Data export failed:', e);
    say("Sorry — the file couldn't be made. Please try again.");
  }
}
