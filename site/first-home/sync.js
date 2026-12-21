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
    set(!phone || h.dataset.fold === 'open');
    const flip = () => set(body.hidden); h.onclick = flip; h.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } };
  });
  const S = [['/first-home/', 'ph-calculator', 'Budget', 'Budget'], ['/first-home/wants/', 'ph-heart', 'Homes', 'Homes'], ['/first-home/alerts/', 'ph-bell-ringing', 'Alerts', 'Alerts'],
    ['/first-home/inspect/', 'ph-binoculars', 'Inspect', 'Inspect'], ['/first-home/rent/', 'ph-scales', 'Buy vs rent', 'Buy vs rent'], ['/first-home/market/', 'ph-trend-up', 'When to buy', 'When to buy'], ['/first-home/buy/', 'ph-handshake', 'Buy', "Buyer's checklist"]];
  const here = location.pathname.replace(/index\.html$/, ''), on = u => here === u;
  // The page name sits in the header pill ("First Home: Budget"); the long question heading is kept for screen readers only.
  const cur = S.find(s => on(s[0])), sect = document.querySelector('.sect'); if (cur && sect) sect.textContent = 'First Home: ' + cur[phone ? 3 : 2];
  // Share First Home: native share (with the poster where the phone allows), WhatsApp, SMS, email, copy, posters.
  const SURL = 'https://easybudgeting.com.au/first-home/', STXT = 'First Home: work out what you can afford, get new listings, plan Saturday inspections and compare buying with renting. Free.';
  const shb = document.createElement('div'); shb.className = 'calcbox fhshare'; shb.dataset.more = 'Share First Home'; shb.dataset.icon = 'ph-share-network';
  shb.innerHTML = `<h3 style="margin-top:0">Share First Home</h3><div class="shr"><button type="button" class="btn" data-sh="native"><i class="ph ph-share-network"></i> Share</button>`
    + `<a class="btn ghost" href="https://wa.me/?text=${encodeURIComponent(STXT + ' ' + SURL)}" target="_blank" rel="noopener"><i class="ph ph-whatsapp-logo"></i> WhatsApp</a>`
    + `<a class="btn ghost" href="sms:?&body=${encodeURIComponent(STXT + ' ' + SURL)}"><i class="ph ph-chat-text"></i> Text</a>`
    + `<a class="btn ghost" href="mailto:?subject=${encodeURIComponent('First Home')}&body=${encodeURIComponent(STXT + '\n\n' + SURL)}"><i class="ph ph-envelope"></i> Email</a>`
    + `<button type="button" class="btn ghost" data-sh="copy"><i class="ph ph-link"></i> Copy link</button></div>`
    + `<p class="note2">Posters: <a href="/share/first-home-poster.png" download>square</a> · <a href="/share/first-home-story.png" download>story</a> · <a href="/share/first-home-poster-a4.pdf" download>A4 to print</a></p>`;
  const mainEl = document.querySelector('main'), lastMeta = mainEl && [...mainEl.querySelectorAll(':scope>p.meta')].pop();
  const putIn = el => { if (mainEl) lastMeta ? mainEl.insertBefore(el, lastMeta) : mainEl.appendChild(el); };
  // Desktop: a small Share button in the header, same place on every page; phones get the share panel in More.
  const hdrBtn = document.querySelector('header.nav > .btn');
  if (phone) putIn(shb); else if (hdrBtn) { const a = document.createElement('a'); a.className = 'btn sm ghost fhshb'; a.href = '/share#first-home'; a.innerHTML = '<i class="ph ph-share-network"></i> Share'; hdrBtn.before(a); }
  let poster = null; const getPoster = () => poster || fetch('/share/first-home-poster.png').then(r => r.ok ? r.blob() : null).then(b => (poster = b && new File([b], 'first-home.png', { type: 'image/png' }))).catch(() => null);
  const copy = btn => { (navigator.clipboard ? navigator.clipboard.writeText(SURL) : Promise.reject()).then(() => { btn.innerHTML = '<i class="ph ph-check"></i> Copied'; }, () => prompt('Copy this link', SURL)); };
  shb.querySelector('[data-sh="copy"]').onclick = e => copy(e.currentTarget);
  shb.querySelector('[data-sh="native"]').onclick = async e => {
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
  const more = S.slice(4).concat([['/app/', 'ph-wallet', 'My budget', 'My budget'], ['/', 'ph-house', 'Easy Budgeting home', 'Easy Budgeting home']]);
  const nav = document.createElement('nav'); nav.className = 'fhbar'; nav.setAttribute('aria-label', 'Steps');
  nav.innerHTML = S.slice(0, 4).map(s => `<a href="${s[0]}"${on(s[0]) ? ' class="on" aria-current="page"' : ''}><i class="ph ${s[1]}"></i>${s[2]}</a>`).join('')
    + `<button type="button"${more.some(s => on(s[0])) ? ' class="on"' : ''}><i class="ph ph-dots-three-outline"></i>More</button>`;
  const sheet = (title, inner) => { const d = document.createElement('div'); d.className = 'fhsheet'; d.hidden = true; d.innerHTML = `<div class="fhs"><div class="fhh"><b>${title}</b><button type="button" aria-label="Close"><i class="ph ph-x"></i></button></div><div class="fhb"></div></div>`; if (inner) d.querySelector('.fhb').innerHTML = inner; d.onclick = e => { if (e.target === d || e.target.closest('.fhh button')) d.hidden = true; }; document.body.appendChild(d); return d; };
  const panels = extras.map(el => { const p = sheet(el.dataset.more); el.querySelectorAll('details.dsk').forEach(d => d.open = true); p.querySelector('.fhb').appendChild(el); return p; });
  // More: My budget, Buy vs rent, When to buy, Buyer's checklist first; then this page's extras; then home; Share and Add to phone last.
  const top3 = [['/app/', 'ph-wallet', 'My budget', 'My budget']].concat(S.slice(4)), last = ['Share First Home', 'Add First Home to your phone'];
  const link = s => `<a href="${s[0]}"${on(s[0]) ? ' class="on"' : ''}><i class="ph ${s[1]}"></i>${s[3]}</a>`, btn = i => `<button type="button" data-x="${i}"><i class="ph ${extras[i].dataset.icon || 'ph-info'}"></i>${extras[i].dataset.more}</button>`;
  const idx = extras.map((el, i) => i), pageX = idx.filter(i => !last.includes(extras[i].dataset.more)), endX = idx.filter(i => last.includes(extras[i].dataset.more));
  const main = sheet('More', top3.map(link).join('') + pageX.map(btn).join('') + link(['/', 'ph-house', '', 'Easy Budgeting home']) + endX.map(btn).join(''));
  // Phones: the not-advice disclaimer sits at the bottom of the More sheet, not under each page.
  const disc = phone && mainEl && [...mainEl.querySelectorAll(':scope>p.meta')].find(p => /isn't a lender/.test(p.textContent));
  const saved = phone && document.querySelector('main #saved:not(span), main #syncnote');
  if (saved) { saved.classList.add('fhsaved'); main.querySelector('.fhb').appendChild(saved); }
  if (disc) { disc.classList.add('fhdisc'); main.querySelector('.fhb').appendChild(disc); }
  main.querySelectorAll('[data-x]').forEach(b => b.onclick = () => { main.hidden = true; panels[+b.dataset.x].hidden = false; });
  document.body.appendChild(nav);
  nav.querySelector('button').onclick = () => { main.hidden = false; };
  addEventListener('keydown', e => { if (e.key === 'Escape') document.querySelectorAll('.fhsheet').forEach(d => d.hidden = true); });
  // Going to My budget: remember this page so My budget can show a button straight back here.
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('a[href^="/app/"]')) try { sessionStorage.setItem('eb.fhback', here); } catch (x) { } });
});
