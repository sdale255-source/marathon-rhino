// ===================== ADMIN =====================
const ADMIN_EMAIL = 'sdale255@gmail.com';
function isAdmin() { return state.user?.email === ADMIN_EMAIL; }

// ===================== STATE =====================
let state = {
  user:null, unit:'mi', showGlobe:false, showPace:true, runDisplay:'pace',
  showUSMap:false, showNAMap:false, showSAMap:false,
  showEUMap:false, showAFMap:false, showASMap:false, showOCMap:false,
  country:null, mapsInitialized:false,
  nextRace:null, runs:{}, raceHistory:[],
  calYear:new Date().getFullYear(), calMonth:new Date().getMonth(),
  activeDayKey:null, activePhotoRaceIdx:null
};

// Debounce helper for auto-saves
function debounce(fn, delay) {
  let t; return function(...args) { clearTimeout(t); t = setTimeout(() => fn(...args), delay); };
}

// iOS WKWebView keeps its text-editing "undo manager" attached to whichever
// input/textarea was last focused (e.g. the login/password fields), even
// after that field is hidden. If the page keeps mutating the DOM afterward
// (like the Run Tracker's live timer, ticking every second), WebKit can
// misattribute those unrelated changes to the stale editing session and
// periodically pop up the system "Undo Typing" bubble. Explicitly blurring
// the active element breaks that stale link. Call this after any form
// submission and before starting any long-running interval-based UI update.
function blurActiveInput() {
  const el = document.activeElement;
  if (el && el !== document.body && typeof el.blur === 'function') el.blur();
}
const today=new Date(); today.setHours(0,0,0,0);
// Turns user-typed text (race names, places, times) into plain display text for
// use inside HTML, so it can never be treated as page code.
function escHtml(s){return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}

function dateKey(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function getMondayOfWeek(d){const day=d.getDay();const diff=(day+6)%7;const mon=new Date(d);mon.setDate(d.getDate()-diff);mon.setHours(0,0,0,0);return mon;}
function formatDateShort(d){return(d.getMonth()+1)+'/'+d.getDate();}
function daysBetween(a,b){return Math.round((b-a)/86400000);}

// "How did it feel?" scale for a day's workout (stored as 1–5 in runs.feel)
const FEELS=[null,
  {emoji:'😫',word:'Awful'},
  {emoji:'😕',word:'Tough'},
  {emoji:'😐',word:'OK'},
  {emoji:'🙂',word:'Good'},
  {emoji:'😄',word:'Great'}];

// Dumbbell picture shown wherever a strength workout is logged (week grid,
// calendars, day editor). Size it with CSS: .strength-icon / .strength-icon-lg.
const STRENGTH_ICON_SRC='images/icons/dumbbell.png';
function strengthIcon(extraClass,title){
  return `<img class="strength-icon${extraClass?' '+extraClass:''}" src="${STRENGTH_ICON_SRC}" alt=""${title?` title="${title}"`:''} draggable="false">`;
}
