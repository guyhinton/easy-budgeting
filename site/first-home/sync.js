/* First home pages: keep "what I can afford" and "what I want" in the person's Easy Budgeting account,
   so they see the same thing on every device. Works without an account too (this device only). */
window.FH = (() => {
  const KEYS = { afford: 'eb.firsthome.v1', prefs: 'eb.firsthome.prefs.v1', alerts: 'eb.firsthome.alerts.v1', inspect: 'eb.firsthome.inspect.v1', rent: 'eb.firsthome.rent.v1' }, AT = 'eb.firsthome.at', FK = 'eb.firsthome.fk', SENT = 'eb.firsthome.sent';
  const WAIT = 5000;   // save this long after the last change, so a run of changes is one save
  let signed = false, timer = null, last = '', share = null, shared = false, fails = 0, locked = false, plus = false, open = false;
  const hooks = [];
  const read = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const mine = () => ({ afford: read(KEYS.afford), prefs: read(KEYS.prefs), alerts: read(KEYS.alerts), inspect: read(KEYS.inspect), rent: read(KEYS.rent) });
  const setLS = (k, v) => { try { v == null || v === '' ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { } };
  // Put the account copy on this device in place of what's here.
  const take = d => { Object.keys(KEYS).forEach(k => setLS(KEYS[k], d && d[k] ? JSON.stringify(d[k]) : null)); setLS(AT, d ? d.at || '' : ''); };
  // locked: some parts need First Home Plus and this person hasn't got it (the Worker decides; see PLUS_GATE in wrangler.toml).
  const note = j => { if ('gate' in j) { plus = !!j.plus; locked = !!j.gate && !plus; } if ('shareOpen' in j) open = !!j.shareOpen; if ('share' in j) share = j.share || null; if ('shared' in j) shared = !!j.shared; if (j.fk) setLS(FK, j.fk); hooks.forEach(f => { try { f(); } catch (e) { } }); };
  const who = () => share && share.with ? share.with : 'your partner';
  function toast(msg) {
    const t = document.createElement('div'); t.className = 'fhtoast'; t.setAttribute('role', 'status'); t.textContent = msg;
    const put = () => { document.body.appendChild(t); setTimeout(() => t.remove(), 6000); };
    document.body ? put() : addEventListener('DOMContentLoaded', put);
  }
  // A save didn't reach the account: say so once, and keep trying (30 seconds, then longer, up to 5 minutes).
  function failed() {
    setLS(SENT, null);
    if (!fails++) toast('Not saved to your account yet. Your changes are safe on this device, and we\'ll keep trying.');
    if (!timer) timer = setTimeout(push, Math.min(300000, 30000 * 2 ** (fails - 1)));
  }
  // First sign-in on this device (or the first since signing out). The account's plan always stays: a page opened while signed out saves
  // its blank boxes with a later date, and that must never replace it. Only what's new here is added: parts the account doesn't have, a
  // finished Budget where the account's isn't, and homes that aren't on its list.
  const homeKey = h => [h.url, (h.addr || '').toLowerCase().replace(/[^a-z0-9]/g, '')].filter(Boolean);
  function blend(d, m) {
    const o = Object.assign({}, d); Object.keys(KEYS).forEach(k => { if (!o[k] && m[k]) o[k] = m[k]; });
    if (m.afford && m.afford.done && !(d.afford && d.afford.done)) o.afford = m.afford;
    const mh = (m.inspect && m.inspect.homes) || [];
    if (d.inspect && mh.length) { const dh = d.inspect.homes || [], have = new Set(dh.flatMap(homeKey)); o.inspect = Object.assign({}, d.inspect, { homes: dh.concat(mh.filter(h => !homeKey(h).some(x => have.has(x)))) }); }
    return o;
  }
  // None of this device's homes are on the account's newer list: keep them aside so Inspect can offer them back (see rescued()).
  const RES = 'eb.firsthome.rescue.v1';
  const rescue = d => { const mh = ((read(KEYS.inspect) || {}).homes || []), dh = ((d && d.inspect) || {}).homes || []; const have = new Set(dh.flatMap(homeKey)); if (mh.length && !mh.some(h => homeKey(h).some(x => have.has(x)))) setLS(RES, JSON.stringify(mh)); };
  async function push(gone) {
    clearTimeout(timer); timer = null;
    setLS(SENT, (localStorage.getItem(AT) || '') + '|' + Date.now());
    const body = JSON.stringify({ data: Object.assign(mine(), { at: localStorage.getItem(AT) || '' }), fk: localStorage.getItem(FK) || undefined, erase: gone === true || undefined });
    try {
      const r = await fetch('/app/api/firsthome', { method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-EB': '1' }, body, keepalive: true });
      if (r.status === 401) { signed = false; setLS(SENT, null); toast('You\'ve been signed out. Sign in again to save to your account. Your changes are safe on this device.'); }
      else if (r.status === 413) { setLS(SENT, null); toast('This plan is too big to save to your account. Your changes are safe on this device.'); }
      else if (r.status === 409) { const j = await r.json(); if (j.moved) { take(j.data); note(j); try { sessionStorage.setItem('eb.fhmoved', j.shared ? 'You\'re now seeing the plan you share with ' + who() + '.' : 'This is your own First Home plan again.'); } catch (e) { } location.reload(); } }
      else if (r.ok) { if (fails) toast('Saved to your account.'); fails = 0; note(await r.json()); }
      else failed();
    } catch (e) { failed(); }
  }
  // The search's top price (Homes) is Budget's answer until the person types their own. Kept in step here so every page, not just Homes, shows the latest.
  function follow() {
    const a = read(KEYS.afford), p = read(KEYS.prefs);
    if (!a || !a.top || !p || p.max === a.top || (p.max && p.maxAuto === false)) return false;
    p.max = a.top; p.maxAuto = true; setLS(KEYS.prefs, JSON.stringify(p)); return true;
  }
  async function pull() { const ok = await fetchCopy(); if (follow()) touch(); return ok; }
  // Fetch the account copy; the newer of the account and this device wins.
  // A plan shared with a partner lives in the owner's account; fk names it. When this device was on another plan
  // (it just joined or left a shared plan), the account copy replaces this device's, so one person's plan never overwrites the other's.
  async function fetchCopy() {
    try {
      const r = await fetch('/app/api/firsthome', { credentials: 'same-origin' }); if (!r.ok) { if (r.status === 401) { const j = await r.json(); note({ gate: j.gate, shareOpen: j.shareOpen }); }; return false; }
      signed = true; const j = await r.json(), d = j.data, here = localStorage.getItem(AT) || '', was = localStorage.getItem(FK) || '';
      if (j.fk && j.fk !== was && (was || j.shared)) {
        // Pages read this device's copy only after pull() finishes, so they show the right plan straight away.
        take(d); toast(j.shared ? 'You\'re now seeing the plan you share with ' + ((j.share && j.share.with) || 'your partner') + '.' : 'This is your own First Home plan again.');
      } else if (d && !was && here) {
        const m = mine(), o = blend(d, m), more = Object.keys(KEYS).some(k => JSON.stringify(o[k] || null) !== JSON.stringify(d[k] || null));
        take(Object.assign(o, { at: more ? new Date().toISOString() : d.at })); setLS(FK, j.fk); if (more) push();
      } else if (d && (d.at || '') > here) { rescue(d); take(d); }
      else if (here && (!d || here > (d.at || ''))) {
        // The page just left may still be sending this same copy: check again shortly instead of sending it twice.
        const [at, when] = (localStorage.getItem(SENT) || '').split('|');
        setLS(FK, j.fk); if (at !== here || Date.now() - when > 60000) push(); else setTimeout(recheck, 10000);
      }
      note(j);
      last = JSON.stringify(mine());
      return true;
    } catch (e) { return false; }
  }
  async function recheck() {
    try {
      const r = await fetch('/app/api/firsthome', { credentials: 'same-origin' }), j = r.ok ? await r.json() : null;
      if (j && !timer && (localStorage.getItem(AT) || '') > ((j.data && j.data.at) || '')) push();
    } catch (e) { }
  }
  // The price in use: the latest one the person set, on whichever page. Buy vs rent and When to buy both work from it (FHS.now in sums.js).
  // s: 'budget' (worked out or tried there), 'search' (typed on Homes) or 'typed' with p (typed on those two pages). A home picked there is inspect.wh.
  function use(s, p) { const o = read(KEYS.inspect) || { homes: [] }; o.use = p ? { s, p } : { s }; o.wh = ''; setLS(KEYS.inspect, JSON.stringify(o)); }
  // Pages that work from figures set elsewhere: when the person comes back by Back or from another tab, show the new ones, not those from before.
  let seen = '';
  function watch() {
    const fresh = () => { if (JSON.stringify(mine()) !== seen) location.reload(); }; seen = JSON.stringify(mine());
    addEventListener('pageshow', e => { if (e.persisted) fresh(); }); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') fresh(); });
  }
  // Call after saving to this device: sends changes to the account a moment later.
  function touch() {
    follow();
    const now = JSON.stringify(mine()); if (seen) seen = now; if (now === last) return; last = now;
    try { localStorage.setItem(AT, new Date().toISOString()); } catch (e) { }
    if (signed) { clearTimeout(timer); timer = setTimeout(push, WAIT); }
  }
  // Start a new search: clear every First Home page on this device and, when signed in, the plan in the account (a shared plan for both).
  async function erase() {
    clearTimeout(timer); timer = null;
    Object.values(KEYS).forEach(k => setLS(k, null)); setLS('eb.firsthome.guide.v1', null); setLS('eb.firsthome.plan.v1', null); setLS(RES, null); setLS(AT, new Date().toISOString());
    try { sessionStorage.removeItem('eb.fhback'); sessionStorage.removeItem('eb.back'); } catch (e) { }
    last = JSON.stringify(mine());
    if (signed) await push(true);
  }
  // Sign out: make sure the account has the latest plan, then leave nothing of it (or the budget) on this device. Returns why not, or ''.
  const saveFirst = 'Your latest changes haven\'t saved yet. Check your connection, then try again.';
  async function signOut() {
    try { if (localStorage.getItem('eb.dirty') === '1') return 'Your budget has changes that haven\'t saved yet. Open My budget first, then sign out.'; } catch (e) { }
    // Count anything changed on this page that hasn't been noted yet (Budget waits for "Work out my price"), or that was never dated.
    touch(); if (!localStorage.getItem(AT) && Object.values(mine()).some(Boolean)) setLS(AT, new Date().toISOString());
    clearTimeout(timer); timer = null;
    try {
      const get = async () => { const r = await fetch('/app/api/firsthome', { credentials: 'same-origin' }); return r.ok ? (((await r.json()).data || {}).at || '') : r.status === 401 ? null : undefined; };
      const here = localStorage.getItem(AT) || ''; let there = await get();
      if (there !== null && here > (there || '')) { await push(); there = await get(); if (here > (there || '')) return saveFirst; }
      const r = await fetch('/app/api/signout', { method: 'POST', credentials: 'same-origin', headers: { 'X-EB': '1' } }); if (!r.ok) return 'That didn\'t work. Please try again.';
      clearTimeout(timer); timer = null; signed = false;
      Object.keys(localStorage).filter(k => k.startsWith('eb.firsthome.') || ['eb.budget.v1', 'eb.base', 'eb.bk', 'eb.bid'].includes(k)).forEach(k => setLS(k, null));
      try { sessionStorage.removeItem('eb.fhback'); sessionStorage.removeItem('eb.back'); } catch (e) { }
      return '';
    } catch (e) { return saveFirst; }
  }
  const flush = () => { if (timer) push(); };
  addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
  try { const mv = sessionStorage.getItem('eb.fhmoved'); if (mv) { sessionStorage.removeItem('eb.fhmoved'); toast(mv); } } catch (e) { }
  // Homes set aside by rescue(). rescued(true) forgets them.
  const rescued = done => { const h = read(RES) || []; if (done) setLS(RES, null); return h; };
  return { rescued, pull, touch, use, watch, erase, toast, signed: () => signed, locked: () => locked, shareOpen: () => open, plus: () => plus, signOut, share: () => share, shared: () => shared, onShare: f => hooks.push(f) };
})();
// A pop-up: a bottom sheet on phones, a centred dialog on computers. Pages use it too (e.g. Budget's "How we worked this out").
// Long explanations: <div class="explain">…</div><button class="xbtn" data-explain="Title">…</button>. Computers show the text;
// phones hide it behind the button, which opens it in a pop-up. A word in a table (class xw) can open it too: data-src names the
// <div class="explain" data-x="…"> after the table.
// In the pop-up each bold point starts its own line. The pop-up is half height and scrolls on its own; the page behind is
// held still with the table being explained in view above it.
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-explain]'); if (!b) return;
  let src = b.previousElementSibling;
  if (b.dataset.src) for (src = b.closest('.scroll').nextElementSibling; src && src.dataset.x !== b.dataset.src;) src = src.nextElementSibling;
  if (!src) return;
  const d = window.FHSheet(b.dataset.explain, src.innerHTML); d.classList.add('fhx');
  d.querySelectorAll('.fhb p b').forEach(x => { const t = x.previousSibling; if (t && t.nodeType === 3 && /[.:)!?]\s*$/.test(t.textContent)) x.before(Object.assign(document.createElement('span'), { className: 'xl' })); });
  let tb = null; for (let el = src.previousElementSibling; el && !tb; el = el.previousElementSibling) tb = el.matches('table') ? el : el.querySelector('table');
  if (tb && matchMedia('(max-width:600px)').matches) { const hd = document.querySelector('.fhhead, header'); window.scrollTo({ top: tb.getBoundingClientRect().top + scrollY - (hd ? hd.offsetHeight : 0) - 8 }); }
  const root = document.documentElement, was = root.style.overflow; root.style.overflow = 'hidden';
  d.hidden = false; d.addEventListener('click', ev => { if (d.hidden) { root.style.overflow = was; d.remove(); } });
});
window.FHSheet = (title, inner) => { const d = document.createElement('div'); d.className = 'fhsheet'; d.hidden = true; d.innerHTML = `<div class="fhs" role="dialog" aria-label="${title}"><div class="fhh"><b>${title}</b><button type="button" aria-label="Close"><i class="ph ph-x"></i></button></div><div class="fhb"></div></div>`; if (inner) d.querySelector('.fhb').innerHTML = inner; d.onclick = e => { if (e.target === d || e.target.closest('.fhh button')) d.hidden = true; }; document.body.appendChild(d); return d; };
// In place of a part that needs First Home Plus. FHLock(box, …) hides what's in the box and shows the card instead.
window.FHLockCard = (title, text) => `<div class="lock"><i class="ph ph-lock-simple"></i><b>${title}</b><p>${text}</p><div class="lkb"><a class="btn sm" href="/first-home/plus/"><span class="dia">See First Home Plus</span></a>${FH.signed() ? '' : '<a href="/app/">Sign in</a>'}</div></div>`;
window.FHLock = (box, title, text) => { box.classList.add('locked'); box.insertAdjacentHTML('beforeend', FHLockCard(title, text)); };
// A section that folds on phones behind its title, with its main result (key) still in view. Computers show it in full under a heading.
// It stays open when the page redraws it.
window.FHFold = (id, title, key, inner) => matchMedia('(max-width:600px)').matches
  ? `<details class="chev foldk" data-fid="${id}"${FHFold.open[id] ? ' open' : ''}><summary><span>${title}${key ? `<small>${key}</small>` : ''}</span></summary>${inner}</details>` : (title ? `<h3>${title}</h3>` : '') + inner;
FHFold.open = {};
document.addEventListener('toggle', e => { const id = e.target.dataset && e.target.dataset.fid; if (id) FHFold.open[id] = e.target.open; }, true);
// Phones: a bottom bar like the main app (4 steps + More) instead of the step pills.
// Page extras: [data-more="Label"] (with data-icon) moves into the More menu on phones;
// h3[data-fold] makes the content up to the next h3 fold away (closed on phones unless data-fold="open").
addEventListener('DOMContentLoaded', () => {
  const phone = matchMedia('(max-width:600px)').matches;
  // Desktop: pills stick under the header; keep the gap right and show a line once stuck.
  const hd = document.querySelector('header.nav'), pills = document.querySelector('.stepper');
  if (hd && pills) {
    const fit = () => document.documentElement.style.setProperty('--fhhd', hd.offsetHeight + 'px');
    const mark = () => pills.classList.toggle('stuck', pills.getBoundingClientRect().top <= hd.offsetHeight + 1 && scrollY > 0);
    fit(); mark(); addEventListener('resize', () => { fit(); mark(); }); addEventListener('scroll', mark, { passive: true });
  }
  document.querySelectorAll('h3[data-fold]').forEach(h => {
    const body = document.createElement('div'); body.className = 'fbody';
    let n = h.nextElementSibling; while (n && n.tagName !== 'H3') { const nx = n.nextElementSibling; body.appendChild(n); n = nx; }
    h.after(body); h.classList.add('fold'); h.tabIndex = 0; h.setAttribute('role', 'button');
    const set = open => { h.classList.toggle('shut', !open); body.hidden = !open; h.setAttribute('aria-expanded', open); };
    let hit = false; try { hit = !!(location.hash && h.closest(location.hash)); } catch (e) { }
    set(!phone || h.dataset.fold === 'open' || hit);
    const flip = () => set(body.hidden); h.onclick = flip; h.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } };
  });
  const S = [['/first-home/wants/', 'ph-heart', 'Homes', 'Homes'], ['/first-home/', 'ph-calculator', 'Budget', 'Budget'], ['/first-home/alerts/', 'ph-bell-ringing', 'Alerts', 'Alerts'],
    ['/first-home/inspect/', 'ph-binoculars', 'Inspect', 'Inspect'], ['/first-home/rent/', 'ph-scales', 'Buy vs rent', 'Buy vs rent'], ['/first-home/market/', 'ph-trend-up', 'When to buy', 'When to buy'], ['/first-home/buy/', 'ph-handshake', 'Buy', "Buyer's checklist"]];
  const here = location.pathname.replace(/index\.html$/, ''), on = u => here === u;
  // The page name sits in the header pill ("First Home: Budget"); the long question heading is kept for screen readers only.
  const cur = S.find(s => on(s[0])), sect = document.querySelector('.sect'); if (cur && sect) sect.textContent = 'First Home: ' + cur[phone ? 3 : 2];
  // Share First Home: the link itself, native share (with the poster where the device allows), WhatsApp, SMS, email. The posters to download are on /share.
  const SURL = 'https://easybudgeting.com.au/buy-my-first-home', STXT = 'First Home: work out what you can afford, get new listings, plan Saturday inspections and compare buying with renting.';
  const shb = document.createElement('div'); shb.className = 'calcbox fhshare'; shb.dataset.more = 'Tell a friend'; shb.dataset.icon = 'ph-share-network';
  shb.innerHTML = `<h3 style="margin-top:0">Tell a friend</h3><div class="shl"><input type="text" readonly value="${SURL.replace('https://', '')}" aria-label="Link to First Home"><button type="button" class="btn" data-sh="copy"><i class="ph ph-link"></i> Copy link</button></div><div class="shr"><button type="button" class="btn ghost" data-sh="native"><i class="ph ph-share-network"></i> Share</button>`
    + `<a class="btn ghost" href="https://wa.me/?text=${encodeURIComponent(STXT + ' ' + SURL)}" target="_blank" rel="noopener"><i class="ph ph-whatsapp-logo"></i> WhatsApp</a>`
    + `<a class="btn ghost" href="sms:?&body=${encodeURIComponent(STXT + ' ' + SURL)}"><i class="ph ph-chat-text"></i> Text</a>`
    + `<a class="btn ghost" href="mailto:?subject=${encodeURIComponent('First Home')}&body=${encodeURIComponent(STXT + '\n\n' + SURL)}"><i class="ph ph-envelope"></i> Email</a></div>`;
  const mainEl = document.querySelector('main'), lastMeta = mainEl && [...mainEl.querySelectorAll(':scope>p.meta')].pop();
  const putIn = el => { if (mainEl) lastMeta ? mainEl.insertBefore(el, lastMeta) : mainEl.appendChild(el); };
  const shLink = shb.querySelector('.shl input'), nat = shb.querySelector('[data-sh="native"]'); shLink.onfocus = () => shLink.select(); if (!navigator.share) nat.remove();
  // Desktop: a small Share button in the header, same place on every page, opens the panel in a pop-up; phones get the panel in More.
  const hdrBtn = document.querySelector('header.nav > .btn');
  if (phone) putIn(shb); else if (hdrBtn) {
    const a = document.createElement('button'), p = window.FHSheet('Tell a friend'); a.type = 'button'; a.className = 'btn sm ghost fhshb'; a.innerHTML = '<i class="ph ph-share-network"></i> Share';
    p.querySelector('.fhb').appendChild(shb); a.onclick = () => { p.hidden = false; shb.querySelector('[data-sh="copy"]').focus(); }; addEventListener('keydown', e => { if (e.key === 'Escape') p.hidden = true; }); hdrBtn.before(a);
  }
  let poster = null; const getPoster = () => poster || fetch('/share/first-home-poster.png').then(r => r.ok ? r.blob() : null).then(b => (poster = b && new File([b], 'first-home.png', { type: 'image/png' }))).catch(() => null);
  const copy = btn => { (navigator.clipboard ? navigator.clipboard.writeText(SURL) : Promise.reject()).then(() => { btn.innerHTML = '<i class="ph ph-check"></i> Copied'; }, () => { shLink.focus(); btn.textContent = 'Now press copy'; }); };
  shb.querySelector('[data-sh="copy"]').onclick = e => copy(e.currentTarget);
  nat.onclick = async e => {
    if (!navigator.share) return copy(shb.querySelector('[data-sh="copy"]'));
    const f = await getPoster(), files = f && navigator.canShare && navigator.canShare({ files: [f] }) ? [f] : null;
    try { await navigator.share(files ? { files, title: 'First Home', text: STXT + ' ' + SURL } : { title: 'First Home', text: STXT, url: SURL }); }
    catch (x) { if (x.name !== 'AbortError') try { await navigator.share({ title: 'First Home', text: STXT, url: SURL }); } catch (y) { } }
  };
  const extras = phone ? [...document.querySelectorAll('[data-more]')] : [];
  // Not yet on the home screen: offer how to add First Home as its own app.
  if (phone && !matchMedia('(display-mode: standalone)').matches && !navigator.standalone) {
    const add = document.createElement('div'); add.dataset.more = 'Add First Home to your phone'; add.dataset.icon = 'ph-device-mobile';
    add.innerHTML = '<p><img src="/first-home/fh-180.png" alt="" width="56" height="56" style="border-radius:13px;float:left;margin:0 12px 6px 0">First Home works like an app from your home screen, with its own icon.</p><p style="clear:both"><b>iPhone:</b> in Safari, tap <b>Share</b>, then <b>Add to Home Screen</b>.<br><b>Android:</b> in Chrome, tap <b>&#8942;</b>, then <b>Add to Home screen</b>.</p>';
    document.body.appendChild(add); extras.push(add);
  }
  const SUM = ['/first-home/summary/', 'ph-file-text', 'For your bank or broker', 'For your bank or broker'];
  const more = S.slice(4).concat([['/app/', 'ph-wallet', 'My budget', 'My budget'], SUM, ['/', 'ph-house', 'Easy Budgeting home', 'Easy Budgeting home']]);
  const nav = document.createElement('nav'); nav.className = 'fhbar'; nav.setAttribute('aria-label', 'Steps');
  nav.innerHTML = S.slice(0, 4).map(s => `<a href="${s[0]}"${on(s[0]) ? ' class="on" aria-current="page"' : ''}><i class="ph ${s[1]}"></i>${s[2]}</a>`).join('')
    + `<button type="button"${more.some(s => on(s[0])) ? ' class="on"' : ''}><i class="ph ph-dots-three-outline"></i>More</button>`;
  const sheet = window.FHSheet;
  const panels = extras.map(el => { const p = sheet(el.dataset.more); el.querySelectorAll('details.dsk').forEach(d => d.open = true); p.querySelector('.fhb').appendChild(el); return p; });
  // More on phones, under small headings: the plan, with partner sharing under When to buy; this page's extras; sharing; the app.
  // Start a new search is always last, away from the everyday items.
  const top3 = [['/app/', 'ph-wallet', 'My budget', 'My budget']].concat(S.slice(4)), SHARE = 'Tell a friend', PHONE = 'Add First Home to your phone';
  const tag = el => 'plus' in el.dataset ? '<span class="plustag">Plus</span>' : '';   // shown only to people without First Home Plus
  const link = s => `<a href="${s[0]}"${on(s[0]) ? ' class="on"' : ''}><i class="ph ${s[1]}"></i>${s[3]}</a>`, btn = i => `<button type="button" data-x="${i}"><i class="ph ${extras[i].dataset.icon || 'ph-info'}"></i>${extras[i].dataset.more}${tag(extras[i])}</button>`;
  const pick = f => extras.map((el, i) => f(el.dataset.more) ? btn(i) : '').join(''), pageX = pick(n => n !== SHARE && n !== PHONE), group = (name, items) => items ? `<h4 class="fhgrp">${name}</h4>` + items : '';
  // Plan-wide items, on phones in More and on computers in the header's More: guide, partner, broker summary, Plus, Easy Budgeting home, start again.
  const steps = link(['/first-home/?guide=1', 'ph-compass', '', 'Step-by-step guide']), partner = `<button type="button" data-act="partner"><i class="ph ph-users"></i><span class="fhpl">Share with your partner</span><span class="plustag fhpt">Plus</span></button>`;
  const plus = link(['/first-home/plus/', 'ph-star-four', '', '<span class="fhplus">First Home Plus</span>']), home = link(['/', 'ph-house', '', 'Easy Budgeting home']), erase = `<button type="button" data-act="erase"><i class="ph ph-arrow-counter-clockwise"></i>Start a new search</button>`, sign = '<span class="fhsign"></span>';
  const main = sheet('More', group('Plan', steps + top3.slice(0, 3).map(link).join('') + partner + top3.slice(3).map(link).join(''))
    + group(/\/(alerts|inspect)\/$/.test(here) ? 'Find and inspect' : 'On this page', pageX) + group('Share', link(SUM) + pick(n => n === SHARE)) + group('App', plus + home + pick(n => n === PHONE) + sign + erase));
  // Computers: page extras marked data-more-all (e.g. Add new homes each day on Inspect) go in the header's More too.
  const dx = phone ? [] : [...document.querySelectorAll('[data-more-all]')];
  const dpan = dx.map(el => { const p = sheet(el.dataset.more); p.querySelector('.fhb').appendChild(el); return p; });
  const dmore = phone ? null : sheet('More', steps + partner + dx.map((el, i) => `<button type="button" data-dx="${i}"><i class="ph ${el.dataset.icon || 'ph-info'}"></i>${el.dataset.more}${tag(el)}</button>`).join('') + link(SUM) + plus + home + sign + erase);
  if (dmore) dmore.querySelectorAll('[data-dx]').forEach(b => b.onclick = () => { dmore.hidden = true; dpan[+b.dataset.dx].hidden = false; });
  if (dmore && hdrBtn) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm ghost fhmoreb'; b.innerHTML = '<i class="ph ph-dots-three-outline"></i> More'; b.onclick = () => { dmore.hidden = false; }; hdrBtn.before(b); }

  // Share with your partner: part of First Home Plus once that's on sale (open to everyone until then), using the same invite as My budget (which is free to share). Once they join, you both see one First Home plan.
  // Partners who were already sharing before it moved to Plus still have a share here, so they see it as before.
  const esc = v => String(v == null ? '' : v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ptab = sheet('Share with your partner');
  function partnerBody() {
    const sh = FH.share(), nm = sh ? '<b>' + esc(sh.with) + '</b>' : '';
    const go = (label, ghost) => `<a class="btn${ghost ? ' ghost' : ''}" href="/app/?partner=1"><i class="ph ph-users"></i> ${label}</a>`;
    const soon = FH.locked() ? '<p class="note2">This will be part of First Home Plus. Until Plus goes on sale, anyone can share, and you\'ll keep sharing after that.</p>' : '';
    if (FH.locked() && !FH.shareOpen() && !sh) return FHLockCard('Plan your first home together', 'You and your partner see and change one plan, each on your own phone: your joint price range, the homes you want, alerts and inspections. One plan covers you both.') + '<p class="note2">Sharing My budget with your partner is free.</p>';
    if (!FH.signed()) return `<p>Invite your partner, and you'll both see the same First Home plan on your own phones or computers: your price range, the homes you want, alerts and inspections.</p><p class="note2">First, sign in so your plan is saved to your account.</p><p>${go('Sign in to share')}</p>${soon}`;
    if (sh && sh.role === 'partner') return `<p>You're using the plan shared by ${nm}. You both see and change the same budget, homes, alerts and inspections.</p><p class="note2">If you both change the same thing at the same time, the later save wins. Changes show when you next open a page.</p><p>${go('Manage sharing', true)}</p>`;
    if (sh && sh.status === 'joined') return `<p>Shared with ${nm}. You both see and change the same budget, homes, alerts and inspections, and you both get the Friday inspection email if it's on.</p><p class="note2">If you both change the same thing at the same time, the later save wins. Changes show when you next open a page.</p><p>${go('Manage sharing', true)}</p>`;
    if (sh) return `<p>Invite sent to ${nm}. Once they join, they'll see this plan as well as your budget.</p><p class="note2">The link in the email works for 14 days. They sign in with that email address to join.</p><p>${go('Manage sharing', true)}</p>`;
    return `<p>Buying together? Invite your partner, and you'll both see and change one plan: your joint price range, the homes you want, alerts and inspections.</p><p class="note2">It's the same invite as My budget, so they'll share your budget too. One partner per plan.</p><p>${go('Invite my partner')}</p>${soon}`;
  }
  const label = () => { const sh = FH.share(); return sh && (sh.role === 'partner' || sh.status === 'joined') ? 'Shared with ' + sh.with : sh ? 'Invite sent to ' + sh.with : 'Share with your partner'; };
  FH.onShare(() => { document.querySelectorAll('.fhpl').forEach(e => e.textContent = label()); document.querySelectorAll('.fhpt').forEach(e => e.hidden = !!FH.share()); if (!ptab.hidden) ptab.querySelector('.fhb').innerHTML = partnerBody(); });

  // Depends on who's here: Sign in or Sign out, "My Plus plan" for people who have it, and a Plus tag on what's behind it, or partly behind it, for people who don't.
  document.querySelectorAll('.stepper a,.fhs>.fhb>a').forEach(a => { if (/\/(rent|market|summary)\/$/.test(a.getAttribute('href'))) a.insertAdjacentHTML('beforeend', '<span class="plustag">Plus</span>'); });
  function whoami() {
    document.body.classList.toggle('fhlocked', FH.locked());
    document.querySelectorAll('.fhplus').forEach(e => e.textContent = FH.plus() ? 'My Plus plan' : 'First Home Plus');
    document.querySelectorAll('.fhsign').forEach(e => { e.innerHTML = FH.signed() ? '<button type="button" data-act="signout"><i class="ph ph-sign-out"></i>Sign out</button>' : '<a href="/app/"><i class="ph ph-sign-in"></i>Sign in</a>'; });
  }
  whoami(); FH.onShare(whoami);
  const stab = sheet('Sign out');
  async function signOutTab() {
    const ai = ['guide', 'plan'].some(k => { try { return !!localStorage.getItem('eb.firsthome.' + k + '.v1'); } catch (e) { return false; } });
    openTab(stab, `<p id="sowho">Your plan and budget stay saved in your account, and come off this device.</p>${ai ? '<p class="note2">Your AI answers are kept only on this device, so they\'ll be erased.</p>' : ''}<p class="note2" role="status"></p><div class="fhbtns"><button type="button" class="btn ghost" data-stay>Stay signed in</button><button type="button" class="btn" data-out>Sign out</button></div>`);
    stab.querySelector('[data-stay]').onclick = () => { stab.hidden = true; };
    stab.querySelector('[data-out]').onclick = async ev => {
      const b = ev.currentTarget; b.disabled = true; b.textContent = 'Signing out…';
      const why = await FH.signOut(); if (!why) { location.href = '/?signedout=1'; return; }
      stab.querySelector('[role=status]').textContent = why; b.disabled = false; b.textContent = 'Sign out';
    };
    try { const j = await (await fetch('/app/api/me', { credentials: 'same-origin' })).json(); if (j.ok) stab.querySelector('#sowho').insertAdjacentHTML('afterbegin', `You're signed in as <b>${esc(j.email)}</b>. `); } catch (e) { }
  }

  // Start a new search: says what goes and whose, then clears the plan on this device and in the account.
  const etab = sheet('Start a new search');
  function eraseBody() {
    const sh = FH.share(), both = sh && (sh.role === 'partner' || sh.status === 'joined');
    return `<p>This erases your First Home plan and starts it again from the beginning:</p>
      <ul class="fhgone"><li>your Budget figures and price range</li><li>the homes and suburbs you want</li><li>your alert setup</li><li>homes you're inspecting, notes and ticked buying steps</li><li>purchase details, if you've bought</li></ul>
      ${both ? `<p class="fhwarn"><i class="ph ph-users"></i> You share this plan with <b>${esc(sh.with)}</b>, so it's erased for them too.</p>` : ''}
      <p class="note2">${FH.signed() ? 'It goes from your account and all your devices. ' : ''}My budget isn't changed. You can't undo this.</p>
      <div class="fhbtns"><button type="button" class="btn ghost" data-keep>Keep my plan</button><button type="button" class="btn" data-erase>Erase and start again</button></div>`;
  }
  const openTab = (d, html) => { document.querySelectorAll('.fhsheet').forEach(x => x.hidden = true); d.querySelector('.fhb').innerHTML = html; d.hidden = false; };
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('[data-act]'); if (!a) return;
    if (a.dataset.act === 'partner') openTab(ptab, partnerBody());
    if (a.dataset.act === 'signout') signOutTab();
    if (a.dataset.act === 'erase') {
      openTab(etab, eraseBody());
      etab.querySelector('[data-keep]').onclick = () => { etab.hidden = true; };
      etab.querySelector('[data-erase]').onclick = async ev => { ev.currentTarget.disabled = true; ev.currentTarget.textContent = 'Erasing…'; await FH.erase(); try { sessionStorage.setItem('eb.fhmoved', 'Your First Home plan was erased. Start again here.'); } catch (x) { } location.href = '/first-home/wants/'; };
    }
  });
  // Phones: the not-advice disclaimer sits at the bottom of the More sheet, not under each page.
  const disc = phone && mainEl && [...mainEl.querySelectorAll(':scope>p.meta')].find(p => /isn't a lender/.test(p.textContent));
  const saved = phone && document.querySelector('main #saved:not(span), main #syncnote');
  if (saved) { saved.classList.add('fhsaved'); main.querySelector('.fhb').appendChild(saved); }
  if (disc) { disc.classList.add('fhdisc'); main.querySelector('.fhb').appendChild(disc); }
  main.querySelectorAll('[data-x]').forEach(b => b.onclick = () => { main.hidden = true; panels[+b.dataset.x].hidden = false; });
  document.body.appendChild(nav);
  nav.querySelector('button').onclick = () => { main.hidden = false; };
  // The bar steps aside while a box is being typed in, then comes back at the bottom (the small scroll makes an iPhone put it back in place).
  const types = e => e.target.matches && e.target.matches('textarea,input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=range]):not([readonly])'); let back;
  if (matchMedia('(pointer:coarse)').matches) {
    document.addEventListener('focusin', e => { if (types(e)) { clearTimeout(back); document.body.classList.add('typing'); } });
    document.addEventListener('focusout', e => { if (types(e)) { clearTimeout(back); back = setTimeout(() => { document.body.classList.remove('typing'); scrollTo(scrollX, scrollY + 1); scrollTo(scrollX, scrollY - 1); }, 150); } });
  }
  addEventListener('keydown', e => { if (e.key === 'Escape') document.querySelectorAll('.fhsheet').forEach(d => d.hidden = true); });
  // Going to My budget: remember this page so My budget can show a button straight back here.
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('a[href^="/app/"]')) try { sessionStorage.setItem('eb.fhback', here); sessionStorage.setItem('eb.back', here); } catch (x) { } });
});
