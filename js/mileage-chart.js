// ===================== WEEKLY MILEAGE CHART (Home) =====================
// Bars: total distance each week (Monday–Sunday) for the last 16 weeks.
// Orange dots: the longest single run of that week.
// Tap / hover / keyboard-focus a week to see its numbers. A hidden table
// gives screen readers the same numbers.
// Redrawn by renderStats() (after every save, unit change and new day) and
// when the card changes width.
const MC_WEEKS = 16;
const MC_BAR = '#185FA5';     // --navy
const MC_DOT = '#E8720C';     // brand orange
let _mcLastWidth = 0;
let _mcObserver = null;

function _mcConv(mi) { return state.unit === 'km' ? mi * 1.60934 : mi; }
function _mcFmt(v) { return (Math.round(v * 10) / 10).toFixed(1); }
function _mcMonthDay(d) { return ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()] + ' ' + d.getDate(); }

// Weekly totals, oldest first: {start: Date, total, longest, runs} in miles.
function mileageWeeks(n) {
  const thisMon = getMondayOfWeek(today);
  const weeks = [];
  for (let w = n - 1; w >= 0; w--) {
    const start = new Date(thisMon); start.setDate(thisMon.getDate() - 7 * w);
    let total = 0, longest = 0, runs = 0;
    for (let i = 0; i < 7; i++) {
      const d = new Date(start); d.setDate(start.getDate() + i);
      const r = state.runs[dateKey(d)];
      if (r && r.type === 'run' && r.miles > 0) { total += r.miles; runs++; if (r.miles > longest) longest = r.miles; }
    }
    weeks.push({ start, total, longest, runs, current: w === 0 });
  }
  return weeks;
}

// A round axis top and step (e.g. 0 / 10 / 20 / 30) with at most 4 steps.
function _mcScale(max) {
  if (max <= 0) return { top: 10, step: 5 };
  const steps = [1, 2, 5, 10, 15, 20, 25, 50, 75, 100, 150, 200, 250, 500];
  for (const s of steps) { if (max / s <= 4) return { top: Math.ceil(max / s) * s, step: s }; }
  const s = Math.pow(10, Math.ceil(Math.log10(max / 4)));
  return { top: Math.ceil(max / s) * s, step: s };
}

// Bar with a 4px rounded top and a square bottom.
function _mcBarPath(x, y, w, h) {
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

function renderMileageChart() {
  const host = document.getElementById('mileageChart');
  if (!host) return;
  const card = host.closest('.card');
  // Not visible yet (e.g. drawn before the Home page shows): try again when it is.
  const width = Math.round(host.clientWidth || 0);
  if (!_mcObserver && 'ResizeObserver' in window) {
    _mcObserver = new ResizeObserver(() => {
      const w = Math.round(host.clientWidth || 0);
      if (w && Math.abs(w - _mcLastWidth) > 4) renderMileageChart();
    });
    _mcObserver.observe(host);
  }
  if (!width) return;
  _mcLastWidth = width;

  const unit = state.unit === 'km' ? 'km' : 'mi';
  const weeks = mileageWeeks(MC_WEEKS).map(w => ({ ...w, t: _mcConv(w.total), l: _mcConv(w.longest) }));
  const summary = document.getElementById('mileageChartSummary');
  const legend = document.getElementById('mileageChartLegend');

  if (!weeks.some(w => w.t > 0)) {
    host.innerHTML = '<p style="font-size:14px;color:var(--text-muted);text-align:center;padding:1.5rem 0;">Log a few runs and your weekly distance will build up here.</p>';
    if (summary) summary.textContent = '';
    if (legend) legend.style.display = 'none';
    return;
  }
  if (legend) legend.style.display = 'flex';

  // Summary: average of the last 4 full weeks, and the biggest week shown.
  const full = weeks.filter(w => !w.current).slice(-4);
  const avg = full.reduce((s, w) => s + w.t, 0) / (full.length || 1);
  const peak = weeks.reduce((a, w) => (w.t > a.t ? w : a), weeks[0]);
  if (summary) {
    summary.innerHTML = '';
    const a = document.createElement('span');
    a.innerHTML = `Last 4 weeks: <strong>${_mcFmt(avg)} ${unit}</strong>/week`;
    const b = document.createElement('span');
    b.innerHTML = `Biggest week: <strong>${_mcFmt(peak.t)} ${unit}</strong>`;
    summary.append(a, b);
  }

  // Geometry
  const H = width >= 520 ? 220 : 180;
  const m = { top: 20, right: 6, bottom: 24, left: 30 };
  const pw = width - m.left - m.right, ph = H - m.top - m.bottom;
  const max = Math.max(...weeks.map(w => w.t));
  const sc = _mcScale(max);
  const y = v => m.top + ph - (v / sc.top) * ph;
  const band = pw / weeks.length;
  const barW = Math.max(4, Math.min(24, band - 4));

  let svg = `<svg width="${width}" height="${H}" viewBox="0 0 ${width} ${H}" aria-hidden="true" focusable="false" style="display:block;overflow:visible;">`;
  // Grid + y labels
  for (let v = 0; v <= sc.top + 1e-9; v += sc.step) {
    const yy = Math.round(y(v)) + 0.5;
    svg += `<line x1="${m.left}" x2="${width - m.right}" y1="${yy}" y2="${yy}" stroke="${v === 0 ? '#C9D6E3' : '#E9EEF4'}" stroke-width="1"/>`;
    svg += `<text x="${m.left - 6}" y="${yy + 3.5}" text-anchor="end" font-size="10" fill="#5a6a7e" style="font-variant-numeric:tabular-nums">${v}</text>`;
  }
  // x labels: about every 40px, always including the current week
  const every = Math.max(1, Math.ceil(44 / band));
  weeks.forEach((w, i) => {
    const fromEnd = weeks.length - 1 - i;
    if (!w.current && (fromEnd % every !== 0 || fromEnd < every)) return;
    const cx = m.left + band * i + band / 2;
    const label = w.current ? 'This wk' : _mcMonthDay(w.start);
    const anchor = w.current ? 'end' : 'middle';
    const x = w.current ? Math.min(cx + barW / 2, width - m.right) : cx;
    svg += `<text x="${x}" y="${H - 6}" text-anchor="${anchor}" font-size="10" fill="#5a6a7e">${label}</text>`;
  });
  // Bars
  weeks.forEach((w, i) => {
    if (w.t <= 0) return;
    const x = m.left + band * i + (band - barW) / 2;
    const top = y(w.t);
    svg += `<path class="mc-bar" data-i="${i}" d="${_mcBarPath(x, top, barW, m.top + ph - top)}" fill="${MC_BAR}"/>`;
  });
  // Longest-run dots (2px white ring so they read on top of the bar)
  weeks.forEach((w, i) => {
    if (w.l <= 0) return;
    const cx = m.left + band * i + band / 2;
    svg += `<circle cx="${cx}" cy="${y(w.l)}" r="4" fill="${MC_DOT}" stroke="#fff" stroke-width="2"/>`;
  });
  // One direct label: the biggest week's total, above its bar
  {
    const i = weeks.indexOf(peak);
    const cx = m.left + band * i + band / 2;
    const anchor = i >= weeks.length - 2 ? 'end' : i <= 1 ? 'start' : 'middle';
    const lx = anchor === 'end' ? Math.min(cx + barW / 2, width - m.right) : anchor === 'start' ? cx - barW / 2 : cx;
    svg += `<text x="${lx}" y="${y(peak.t) - 6}" text-anchor="${anchor}" font-size="10" font-weight="700" fill="#1a1a2e">${_mcFmt(peak.t)}</text>`;
  }
  svg += '</svg>';

  // Hit areas: one per week, full height, bigger than the bar. Focusable for keyboards.
  let hits = '';
  weeks.forEach((w, i) => {
    hits += `<div class="mc-hit" data-i="${i}" aria-hidden="true" style="left:${m.left + band * i}px;width:${band}px;top:${m.top}px;height:${ph}px;"></div>`;
  });

  // Table for screen readers (same numbers as the chart)
  let table = `<table class="sr-only"><caption>Weekly distance, last ${MC_WEEKS} weeks (${unit})</caption><thead><tr><th scope="col">Week of</th><th scope="col">Total</th><th scope="col">Longest run</th><th scope="col">Runs</th></tr></thead><tbody>`;
  weeks.forEach(w => { table += `<tr><th scope="row">${w.current ? 'This week' : _mcMonthDay(w.start)}</th><td>${_mcFmt(w.t)}</td><td>${_mcFmt(w.l)}</td><td>${w.runs}</td></tr>`; });
  table += '</tbody></table>';

  host.innerHTML = `<div class="mc-wrap" style="position:relative;height:${H}px;" tabindex="0" role="group" aria-label="Weekly distance chart. Use the arrow keys to move between weeks.">${svg}${hits}<div class="mc-tip" role="status" aria-live="polite"></div></div>${table}`;
  _mcWire(host.querySelector('.mc-wrap'), weeks, unit, m, band, barW, y);
}

function _mcWire(wrap, weeks, unit, m, band, barW, y) {
  const tip = wrap.querySelector('.mc-tip');
  const hits = Array.from(wrap.querySelectorAll('.mc-hit'));
  const bars = Array.from(wrap.querySelectorAll('.mc-bar'));
  let active = -1;
  function show(i) {
    if (i < 0 || i >= weeks.length) return hide();
    active = i;
    const w = weeks[i];
    bars.forEach(b => b.setAttribute('opacity', Number(b.dataset.i) === i ? '1' : '0.55'));
    tip.innerHTML = '';
    const head = document.createElement('div'); head.className = 'mc-tip-head';
    head.textContent = w.current ? 'This week' : 'Week of ' + _mcMonthDay(w.start);
    const row1 = document.createElement('div'); row1.className = 'mc-tip-row';
    row1.innerHTML = `<span class="mc-key mc-key-bar"></span><strong>${_mcFmt(w.t)} ${unit}</strong>&nbsp;total`;
    tip.append(head, row1);
    if (w.runs) {
      const row2 = document.createElement('div'); row2.className = 'mc-tip-row';
      row2.innerHTML = `<span class="mc-key mc-key-dot"></span><strong>${_mcFmt(w.l)} ${unit}</strong>&nbsp;longest · ${w.runs} run${w.runs === 1 ? '' : 's'}`;
      tip.append(row2);
    }
    tip.style.display = 'block';
    const cx = m.left + band * i + band / 2;
    const tw = tip.offsetWidth, W = wrap.clientWidth;
    let left = cx - tw / 2; left = Math.max(0, Math.min(W - tw, left));
    const top = Math.max(0, y(w.t) - tip.offsetHeight - 10);
    tip.style.left = left + 'px'; tip.style.top = top + 'px';
  }
  function hide() {
    active = -1;
    tip.style.display = 'none';
    bars.forEach(b => b.setAttribute('opacity', '1'));
  }
  hits.forEach(h => {
    const i = Number(h.dataset.i);
    h.addEventListener('pointerenter', () => show(i));
    h.addEventListener('pointerdown', () => show(i));
  });
  wrap.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') hide(); });
  wrap.addEventListener('focus', () => show(active >= 0 ? active : weeks.length - 1));
  wrap.addEventListener('blur', hide);
  wrap.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); show(Math.max(0, (active < 0 ? weeks.length : active) - 1)); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); show(Math.min(weeks.length - 1, active + 1)); }
    else if (e.key === 'Escape') hide();
  });
  _mcCurrent = { wrap, hide };
}
// Tapping anywhere else on the page closes the tooltip on phones (one listener for the app).
let _mcCurrent = null;
document.addEventListener('pointerdown', e => {
  if (_mcCurrent && !_mcCurrent.wrap.contains(e.target)) _mcCurrent.hide();
}, { passive: true });
