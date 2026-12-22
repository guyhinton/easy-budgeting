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
  if (navigator.webdriver) return;
  if (location.hostname === 'easybudgeting.com.au' && CF_TOKEN.indexOf('_HERE') < 0) {
    var s = document.createElement('script'); s.defer = true; s.src = 'https://static.cloudflareinsights.com/beacon.min.js';
    s.setAttribute('data-cf-beacon', JSON.stringify({ token: CF_TOKEN })); document.head.appendChild(s);
  }
  if (!ls) return;
  var day = new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
  // First Home pages: each page counts each device once a day (owner-only table in /app/admin).
  var fm = location.pathname.match(/^\/first-home\/(?:(wants|alerts|inspect|buy|rent|market|plus)\/)?(?:index\.html)?$/);
  if (fm) {
    var fp = fm[1] || 'budget', fk = 'eb.fhday.' + fp;
    if (ls.getItem(fk) !== day) {
      ls.setItem(fk, day);
      try { fetch('/app/api/hit', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-EB': '1' }, body: JSON.stringify({ fh: fp }), keepalive: true }); } catch (e) { }
    }
  }
  if (ls.getItem('eb.day') === day) return;
  var isNew = !ls.getItem('eb.seen');
  ls.setItem('eb.day', day); ls.setItem('eb.seen', '1');
  try { fetch('/app/api/hit', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-EB': '1' }, body: JSON.stringify({ n: isNew ? 1 : 0, p: location.pathname.indexOf('/app') === 0 ? 'app' : 'site' }), keepalive: true }); } catch (e) { }
})();
