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
// Phones: a bottom bar like the main app (4 steps + More) instead of the step pills.
// Page extras: [data-more="Label"] (with data-icon) moves into the More menu on phones;
// h3[data-fold] makes the content up to the next h3 fold away (closed on phones unless data-fold="open").
addEventListener('DOMContentLoaded', () => {
  const phone = matchMedia('(max-width:600px)').matches;
  document.querySelectorAll('h3[data-fold]').forEach(h => {
    const body = document.createElement('div'); body.className = 'fbody';
    let n = h.nextElementSibling; while (n && n.tagName !== 'H3') { const nx = n.nextElementSibling; body.appendChild(n); n = nx; }
    h.after(body); h.classList.add('fold'); h.tabIndex = 0; h.setAttribute('role', 'button');
    const set = open => { h.classList.toggle('shut', !open); body.hidden = !open; h.setAttribute('aria-expanded', open); };
    set(!phone || h.dataset.fold === 'open');
    const flip = () => set(body.hidden); h.onclick = flip; h.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } };
  });
  const S = [['/first-home/', 'ph-calculator', 'Budget', 'Budget'], ['/first-home/wants/', 'ph-heart', 'Homes', 'Homes'], ['/first-home/alerts/', 'ph-bell-ringing', 'Alerts', 'Alerts'],
    ['/first-home/inspect/', 'ph-binoculars', 'Inspect', 'Inspect'], ['/first-home/buy/', 'ph-handshake', 'Buy', 'Buy'], ['/first-home/rent/', 'ph-scales', 'Buy vs rent', 'Buy vs rent']];
  const here = location.pathname.replace(/index\.html$/, ''), on = u => here === u;
  // The page name sits in the header pill ("First Home: Budget"); the long question heading is kept for screen readers only.
  const cur = S.find(s => on(s[0])), sect = document.querySelector('.sect'); if (cur && sect) sect.textContent = 'First Home: ' + cur[2];
  const extras = phone ? [...document.querySelectorAll('[data-more]')] : [];
  // Not yet on the home screen: offer how to add First Home as its own app.
  if (phone && !matchMedia('(display-mode: standalone)').matches && !navigator.standalone) {
    const add = document.createElement('div'); add.dataset.more = 'Add First Home to your phone'; add.dataset.icon = 'ph-device-mobile';
    add.innerHTML = '<p><img src="/first-home/fh-180.png" alt="" width="56" height="56" style="border-radius:13px;float:left;margin:0 12px 6px 0">First Home works like an app from your home screen, with its own icon.</p><p style="clear:both"><b>iPhone:</b> in Safari, tap <b>Share</b>, then <b>Add to Home Screen</b>.<br><b>Android:</b> in Chrome, tap <b>&#8942;</b>, then <b>Add to Home screen</b>.</p>';
    document.body.appendChild(add); extras.push(add);
  }
  const more = S.slice(4).concat([['/app/', 'ph-wallet', 'My budget', 'My budget'], ['/', 'ph-house', 'Easy Budgeting home', 'Easy Budgeting home']]);
  const nav = document.createElement('nav'); nav.className = 'fhbar'; nav.setAttribute('aria-label', 'Steps');
  nav.innerHTML = S.slice(0, 4).map(s => `<a href="${s[0]}"${on(s[0]) ? ' class="on" aria-current="page"' : ''}><i class="ph ${s[1]}"></i>${s[2]}</a>`).join('')
    + `<button type="button"${more.some(s => on(s[0])) ? ' class="on"' : ''}><i class="ph ph-dots-three-outline"></i>More</button>`;
  const sheet = (title, inner) => { const d = document.createElement('div'); d.className = 'fhsheet'; d.hidden = true; d.innerHTML = `<div class="fhs"><div class="fhh"><b>${title}</b><button type="button" aria-label="Close"><i class="ph ph-x"></i></button></div><div class="fhb"></div></div>`; if (inner) d.querySelector('.fhb').innerHTML = inner; d.onclick = e => { if (e.target === d || e.target.closest('.fhh button')) d.hidden = true; }; document.body.appendChild(d); return d; };
  const panels = extras.map(el => { const p = sheet(el.dataset.more); el.querySelectorAll('details.dsk').forEach(d => d.open = true); p.querySelector('.fhb').appendChild(el); return p; });
  const main = sheet('More', extras.map((el, i) => `<button type="button" data-x="${i}"><i class="ph ${el.dataset.icon || 'ph-info'}"></i>${el.dataset.more}</button>`).join('') + more.map(s => `<a href="${s[0]}"${on(s[0]) ? ' class="on"' : ''}><i class="ph ${s[1]}"></i>${s[3]}</a>`).join(''));
  main.querySelectorAll('[data-x]').forEach(b => b.onclick = () => { main.hidden = true; panels[+b.dataset.x].hidden = false; });
  document.body.appendChild(nav);
  nav.querySelector('button').onclick = () => { main.hidden = false; };
  addEventListener('keydown', e => { if (e.key === 'Escape') document.querySelectorAll('.fhsheet').forEach(d => d.hidden = true); });
});
