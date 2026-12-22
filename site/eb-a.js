// Easy Budgeting visit counting. No cookies, no IDs.
// - Loads Cloudflare Web Analytics (page views and visits).
// - Once a day, tells our server whether this device is new or returning, so we can count unique devices.
// - Skips everything on the owner's devices: visit any page with ?me=1 to turn counting off on that device, ?me=0 to turn it back on.
(function () {
  var CF_TOKEN = '6bce91f30dc448a3a17576c11a59f56e';
  var ls; try { ls = window.localStorage; ls.getItem('x'); } catch (e) { ls = null; }
  var q = location.search;
  if (ls && /[?&]me=1\b/.test(q)) ls.setItem('eb.me', '1');
  if (ls && /[?&]me=0\b/.test(q)) ls.removeItem('eb.me');
  if (ls && ls.getItem('eb.me') === '1') return;
  // Search engines and link previews load pages too; they aren't visitors.
  if (navigator.webdriver || /bot\b|crawl|spider|slurp|facebookexternalhit|lighthouse|headless|google-inspectiontool/i.test(navigator.userAgent)) return;
  if (location.hostname === 'easybudgeting.com.au' && CF_TOKEN.indexOf('_HERE') < 0) {
    var s = document.createElement('script'); s.defer = true; s.src = 'https://static.cloudflareinsights.com/beacon.min.js';
    s.setAttribute('data-cf-beacon', JSON.stringify({ token: CF_TOKEN })); document.head.appendChild(s);
  }
  if (!ls) return;
  var day = new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
  // One message per page load at most: this device's visit today, the First Home page if it's one, and opening the app (each counts once a day).
  var hit = {}, set = {};
  var fm = location.pathname.match(/^\/first-home\/(?:(wants|alerts|inspect|buy|rent|market|plus)\/)?(?:index\.html)?$/), fp = fm ? fm[1] || 'budget' : /^\/buy-my-first-home(\.html)?$/.test(location.pathname) ? 'intro' : '';
  if (fp && ls.getItem('eb.fhday.' + fp) !== day) { hit.fh = fp; set['eb.fhday.' + fp] = day; }
  if (ls.getItem('eb.day') !== day) {
    hit.n = ls.getItem('eb.seen') ? 0 : 1;
    set['eb.day'] = day; set['eb.seen'] = '1';
  }
  if (location.pathname.indexOf('/app') === 0 && ls.getItem('eb.appday') !== day) { hit.p = 'app'; set['eb.appday'] = day; }
  if (!hit.fh && !hit.p && hit.n === undefined) return;
  // Marked as counted straight away (the page may close before the answer); unmarked if it fails, so the next page tries again.
  var was = {}, k; for (k in set) { was[k] = ls.getItem(k); ls.setItem(k, set[k]); }
  var undo = function () { for (var k in was) { if (was[k] === null) ls.removeItem(k); else ls.setItem(k, was[k]); } };
  try {
    fetch('/app/api/hit', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-EB': '1' }, body: JSON.stringify(hit), keepalive: true }).then(function (r) { if (!r.ok) undo(); }, undo);
  } catch (e) { undo(); }
})();
