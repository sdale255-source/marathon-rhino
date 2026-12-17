// ===================== ERROR REPORTING =====================
// When something goes wrong in the app on someone's phone, send a short report
// to the client_errors table in Supabase so it can be seen and fixed. Reports
// are listed in Settings → Admin → App errors (only the admin can read them).
//
// What is sent: the error message, where in the code it happened (stack), the
// page that was open, the browser/phone type and the signed-in user's id.
// Never sent: anything after "?" or "#" in the address (password-reset links
// carry login codes there), form contents, or login tokens.
//
// Loaded first, before every other script, so it catches errors from all of them.
(function () {
  var APP_VERSION = '2026-12-17';
  var MAX_REPORTS = 15;          // per app session, so one broken loop can't flood the table
  var sent = 0;
  var seen = {};                 // the same error is reported once per session
  var sending = false;           // never report an error raised while reporting

  function clip(s, n) { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n - 1) + '…' : s; }

  // Removes anything that looks like a login token, just in case a message contains one.
  function scrub(s) {
    return String(s == null ? '' : s)
      .replace(/(access_token|refresh_token|token|apikey|Authorization)=?[:\s"']*[A-Za-z0-9._\-]{16,}/gi, '$1=[removed]')
      .replace(/eyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}/g, '[removed]')
      // Database errors can quote the row being saved (which may hold a note): drop it.
      .replace(/(Failing row contains )\([\s\S]*/, '$1(…)');
  }

  function describe(x) {
    if (x instanceof Error) return x.name + ': ' + x.message;
    if (typeof x === 'string') return x;
    try { return JSON.stringify(x); } catch (e) { return String(x); }
  }

  // Errors that aren't ours or aren't actionable.
  function ignorable(msg, stack) {
    var m = String(msg || '');
    if (!m) return true;
    if (/ResizeObserver loop/i.test(m)) return true;
    if (/(chrome|moz|safari(-web)?)-extension:\/\//i.test(String(stack || '') + m)) return true;
    return false;
  }

  function currentPage() {
    var el = document.querySelector('.page.active');
    return el ? el.id : (document.getElementById('authPage') && document.getElementById('authPage').style.display === 'flex' ? 'login' : '');
  }

  function report(source, message, stack) {
    try {
      if (sending || sent >= MAX_REPORTS) return;
      message = scrub(message); stack = scrub(stack);
      if (ignorable(message, stack)) return;
      var key = source + '|' + message;
      if (seen[key]) return;
      seen[key] = true;
      if (typeof SB_URL === 'undefined' || typeof SB_KEY === 'undefined') { setTimeout(function () { delete seen[key]; report(source, message, stack); }, 3000); return; }
      sent++;
      sending = true;
      var token = (typeof _sbToken !== 'undefined' && _sbToken) ? _sbToken : null;
      var headers = { 'apikey': SB_KEY, 'Content-Type': 'application/json', 'Prefer': 'return=minimal' };
      if (token) headers['Authorization'] = 'Bearer ' + token;
      var uid = (typeof state !== 'undefined' && state && state.user && state.user.id) ? state.user.id : null;
      var body = {
        source: clip(source, 40),
        message: clip(message, 1000),
        stack: stack ? clip(stack, 4000) : null,
        page: clip(currentPage(), 200),
        url: clip(location.pathname, 300),
        user_agent: clip(navigator.userAgent, 300),
        app_version: APP_VERSION,
        user_id: token ? uid : null   // without a login the report is anonymous
      };
      fetch(SB_URL + '/rest/v1/client_errors', {
        method: 'POST',
        keepalive: true,
        headers: headers,
        body: JSON.stringify(body)
      }).catch(function () {});   // no signal: the report is simply dropped
    } catch (e) {}
    sending = false;
  }

  window.addEventListener('error', function (ev) {
    // A failed image/script load fires here too, without an error object.
    if (ev && ev.target && ev.target !== window && (ev.target.src || ev.target.href)) return;
    var err = ev && ev.error;
    var msg = err ? describe(err) : (ev && ev.message) || 'Unknown error';
    var where = ev && ev.filename ? ' (' + String(ev.filename).split('/').pop() + ':' + ev.lineno + ':' + ev.colno + ')' : '';
    report('error', msg + where, err && err.stack);
  });

  window.addEventListener('unhandledrejection', function (ev) {
    var r = ev && ev.reason;
    report('promise', describe(r), r && r.stack);
  });

  // The app already logs its own problems with console.error (a run that
  // couldn't be saved, a failed upload…). Send those too.
  var origError = console.error;
  console.error = function () {
    try { origError.apply(console, arguments); } catch (e) {}
    try {
      var parts = Array.prototype.map.call(arguments, describe);
      var errArg = Array.prototype.find.call(arguments, function (a) { return a instanceof Error; });
      report('console', parts.join(' '), errArg && errArg.stack);
    } catch (e) {}
  };

  // For code that wants to report something it caught itself.
  window.reportAppError = function (message, err) { report('app', String(message) + (err ? ' — ' + describe(err) : ''), err && err.stack); };
})();
