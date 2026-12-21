/* First home pages: keep "what I can afford" and "what I want" in the person's Easy Budgeting account,
   so they see the same thing on every device. Works without an account too (this device only). */
window.FH = (() => {
  const KEYS = { afford: 'eb.firsthome.v1', prefs: 'eb.firsthome.prefs.v1', alerts: 'eb.firsthome.alerts.v1', inspect: 'eb.firsthome.inspect.v1', rent: 'eb.firsthome.rent.v1' }, AT = 'eb.firsthome.at';
  let signed = false, timer = null, last = '';
  const read = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const mine = () => ({ afford: read(KEYS.afford), prefs: read(KEYS.prefs), alerts: read(KEYS.alerts), inspect: read(KEYS.inspect), rent: read(KEYS.rent) });
  async function push() {
    const body = JSON.stringify({ data: Object.assign(mine(), { at: localStorage.getItem(AT) || '' }) });
    try { const r = await fetch('/app/api/firsthome', { method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-EB': '1' }, body, keepalive: true }); if (r.status === 401) signed = false; } catch (e) { }
  }
  // Fetch the account copy; the newer of the account and this device wins.
  async function pull() {
    try {
      const r = await fetch('/app/api/firsthome', { credentials: 'same-origin' }); if (!r.ok) return false;
      signed = true; const j = await r.json(), d = j.data, here = localStorage.getItem(AT) || '';
      if (d && (d.at || '') > here) {
        Object.keys(KEYS).forEach(k => { if (d[k]) localStorage.setItem(KEYS[k], JSON.stringify(d[k])); else localStorage.removeItem(KEYS[k]); });
        localStorage.setItem(AT, d.at || '');
      } else if (here && (!d || here > (d.at || ''))) push();
      last = JSON.stringify(mine());
      return true;
    } catch (e) { return false; }
  }
  // Call after saving to this device: sends changes to the account a moment later.
  function touch() {
    const now = JSON.stringify(mine()); if (now === last) return; last = now;
    try { localStorage.setItem(AT, new Date().toISOString()); } catch (e) { }
    if (signed) { clearTimeout(timer); timer = setTimeout(push, 800); }
  }
  addEventListener('pagehide', () => { if (timer) { clearTimeout(timer); timer = null; push(); } });
  return { pull, touch, signed: () => signed };
})();
// Phones: a bottom bar like the main app (4 steps + More) instead of the sideways-scrolling step pills.
addEventListener('DOMContentLoaded', () => {
  const S = [['/first-home/', 'ph-calculator', 'Afford', '1 What I can afford'], ['/first-home/wants/', 'ph-heart', 'Wants', '2 What I want'], ['/first-home/alerts/', 'ph-bell-ringing', 'Alerts', '3 Set up alerts'],
    ['/first-home/inspect/', 'ph-binoculars', 'Inspect', '4 Inspect'], ['/first-home/buy/', 'ph-handshake', 'Buy', '5 Buy'], ['/first-home/rent/', 'ph-scales', 'Buy or rent?', '6 Buy or rent?']];
  const here = location.pathname.replace(/index\.html$/, ''), on = u => here === u, more = S.slice(4).concat([['/app/', 'ph-wallet', 'My budget', 'My budget'], ['/', 'ph-house', 'Easy Budgeting home', 'Easy Budgeting home']]);
  const nav = document.createElement('nav'); nav.className = 'fhbar'; nav.setAttribute('aria-label', 'Steps');
  nav.innerHTML = S.slice(0, 4).map(s => `<a href="${s[0]}"${on(s[0]) ? ' class="on" aria-current="page"' : ''}><i class="ph ${s[1]}"></i>${s[2]}</a>`).join('')
    + `<button type="button"${more.some(s => on(s[0])) ? ' class="on"' : ''}><i class="ph ph-dots-three-outline"></i>More</button>`;
  const sh = document.createElement('div'); sh.className = 'fhsheet'; sh.hidden = true;
  sh.innerHTML = `<div class="fhs"><div class="fhh"><b>More</b><button type="button" aria-label="Close"><i class="ph ph-x"></i></button></div>${more.map(s => `<a href="${s[0]}"${on(s[0]) ? ' class="on"' : ''}><i class="ph ${s[1]}"></i>${s[3]}</a>`).join('')}</div>`;
  document.body.append(nav, sh);
  nav.querySelector('button').onclick = () => { sh.hidden = false; };
  sh.onclick = e => { if (e.target === sh || e.target.closest('.fhh button')) sh.hidden = true; };
  addEventListener('keydown', e => { if (e.key === 'Escape') sh.hidden = true; });
});
