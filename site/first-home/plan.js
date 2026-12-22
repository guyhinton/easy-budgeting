// "Renovate or rebuild?" on Inspect: paste a home's listing description, add a few details, and the AI (Worker: /app/api/guide/home) weighs up living in
// it, renovating, extending or rebuilding. The cost ranges are the site's own (COSTS in worker/homeplan.js); the sources are listed below.
// What's typed and the answer stay on this device only (the last 10 homes).
window.FHPlan = (() => {
  const KEY = 'eb.firsthome.plan.v1', esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = v => +String(v || '').replace(/[^0-9.]/g, '') || 0, money = v => '$' + Math.round(v).toLocaleString('en-AU');
  const $k = v => v >= 1e6 ? '$' + (v / 1e6).toFixed(2).replace(/0$/, '') + 'm' : '$' + Math.round(v / 1000) + 'k';
  const FIT = { good: 'Good fit', possible: 'Possible', unlikely: 'Unlikely' };
  let tried = false, openId = '', live = false, busy = '', err = '', left = null;
  const all = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
  const get = id => all().find(o => o.id === id) || { id, f: {} };
  const put = o => { try { localStorage.setItem(KEY, JSON.stringify([o].concat(all().filter(x => x.id !== o.id)).slice(0, 10))); } catch (e) { } };
  const price = h => h.buy || FHS.guide(h.price).hi;
  // What's sent, without the street address: the server also takes out any other address, phone number, email or link it can spot.
  function ask(h, f, o) {
    const street = String(h.addr || '').split(',')[0].trim();
    const text = /\d/.test(street) && street.length > 5 ? String(f.text || '').split(street).join('this address') : String(f.text || '');
    return { st: o.st, type: f.type || 'house', era: f.era || '', land: num(f.land), floor: num(f.floor), beds: num(f.beds), baths: num(f.baths), price: price(h), top: Math.round(o.top || 0), suburb: FHS.suburb(h.addr), text };
  }
  // Details the description gives away: filled in only where the box is empty.
  function spot(f) {
    const t = f.text || '', set = (k, m) => { if (!f[k] && m) f[k] = m[1].replace(/,/g, ''); }, SQ = '(?:sqm|sq\\.? ?m(?:et(?:re|er)s?)?|m2|m²|square met(?:re|er)s?)';
    set('beds', t.match(/\b(\d{1,2})[ -]*(?:x ?)?bed(?:room)?s?\b/i)); set('baths', t.match(/\b(\d{1,2})[ -]*(?:x ?)?bath(?:room)?s?\b/i));
    set('land', t.match(new RegExp('(?:land|block|allotment|site)[^.\\d]{0,30}(\\d[\\d,]*)(?:\\.\\d+)? ?' + SQ, 'i')) || t.match(new RegExp('(\\d[\\d,]*)(?:\\.\\d+)? ?' + SQ + '[^.\\d]{0,20}(?:land|block|allotment|site)', 'i')));
    if (!f.type) f.type = /\b(apartment|flat|unit)\b/i.test(t) ? 'unit' : /\b(townhouse|villa)\b/i.test(t) ? 'townhouse' : '';
  }
  const ul = (title, items) => items && items.length ? `<div><h4>${title}</h4><ul>${items.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>` : '';
  const BASIS = `<div><h4>Where the costs come from</h4><p class="note2">Broad national ranges including GST, checked 22 December 2026. They're not quotes. They leave out design, permits, landscaping, rent during the work and a contingency of at least 10%. Sources: <a href="https://byarchitecture.com.au/home-extension-cost-melbourne-2026/" target="_blank" rel="noopener">Archicentre Australia Cost Guide 2026</a> (kitchens, bathrooms, renovating, extending), <a href="https://www.bmtqs.com.au/construction-cost-table" target="_blank" rel="noopener">BMT quantity surveyors</a> (new houses), <a href="https://www.canstar.com.au/home-loans/knock-down-rebuild-costs/" target="_blank" rel="noopener">Canstar</a> and <a href="https://www.simonds.com.au/resources/articles/ultimate-guide-for-knockdown-rebuild-costs" target="_blank" rel="noopener">Simonds</a> (demolition), <a href="https://whatsthedamage.com.au/asbestos-removal-cost-australia/" target="_blank" rel="noopener">What's The Damage</a> (asbestos, stumps).</p></div>`;
  // Work that can go into "Weigh it up" (at the top of its range). Not a rebuild: that needs a building loan and somewhere else to live.
  const WORK = ['refresh', 'renovate', 'extend'];
  function answer(a, id) {
    const best = a.choices.find(c => c.id === a.best), sum = a.choices.find(c => c.total), paid = sum ? sum.total[0] - sum.cost[0] : 0, two = c => `${$k(c[0])} to ${$k(c[1])}`;
    return `<p class="gdlean"><b>${best ? 'Looks the best fit: ' + esc(best.name.toLowerCase()) : 'No clear best fit yet'}</b></p><p class="gdsum">${esc(a.summary)}</p>
      ${paid ? `<p class="note2">Cost of the work, then in all with the ${money(paid)} price:</p>` : ''}<div class="hpt">${a.choices.map(c => `<div class="hpo"><b>${esc(c.name)}</b><span class="fit ${c.fit}">${FIT[c.fit]}</span><p>${c.cost ? `<b>${two(c.cost)}</b>` : 'No building cost'}${c.total ? `, or ${two(c.total)} in all` : ''}</p>${c.basis ? `<small>For ${esc(c.basis)}</small>` : ''}${WORK.includes(c.id) && c.cost ? `<a href="/first-home/market/?home=${encodeURIComponent(id)}&work=${+c.cost[1]}#guide"><i class="ph ph-sparkle"></i> Weigh it up with ${$k(c.cost[1])} of work</a>` : ''}</div>`).join('')}</div>
      <div class="explain"><div class="gdcols"><div><h4>Each choice for this home</h4><ul>${a.choices.map(c => `<li><b>${esc(c.name)}.</b> ${esc(c.why)}</li>`).join('')}</ul></div>${ul('From the listing', a.listing)}${ul('Check first', a.checks)}${ul('Ask the agent', a.next)}${BASIS}</div></div><button type="button" class="xbtn gdwhy" data-explain="Renovate or rebuild?"><i class="ph ph-info"></i> Why, what to check, and cost sources</button>
      <p class="note2 gdnot"><b>Not building or financial advice.</b> Written by AI on ${new Date(a.at).toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' })} from the listing's words, not from seeing the home. It can be wrong, and it hasn't checked zoning, heritage, flood or other controls. Ask the council, a building inspector and a builder before you rely on it.</p>`;
  }
  const link = h => live ? `<button type="button" class="linkbtn wif" data-plan aria-expanded="${openId === h.id}"><i class="ph ph-hammer"></i> Renovate<span class="phone-hide"> or rebuild</span>?</button>` : '';
  function panel(h) {
    if (!live || openId !== h.id) return '';
    if (FH.locked() && tried && !get(h.id).a) return `<div class="hedit gd">${FHLockCard('Renovate or rebuild?', 'You\'ve used your free try. Compare living in it, renovating, extending and rebuilding for any home.')}</div>`;
    if (!FH.signed()) return '<div class="hedit gd"><p class="hint">Ask what could be done with this home: live in it, renovate, extend or rebuild. You need to be signed in.</p><a class="btn sm" href="/app/">Sign in</a></div>';
    const s = get(h.id), f = s.f, opt = (v, l, cur) => `<option value="${v}"${(cur || '') === v ? ' selected' : ''}>${l}</option>`;
    const box = (k, l, ph) => `<label class="fl"><span>${l}</span><input type="text" inputmode="numeric" data-p="${k}" value="${esc(f[k])}" placeholder="${ph}"></label>`;
    return `<div class="hedit gd hplan">
      ${s.a ? '<details class="more"><summary>Description and details</summary>' : ''}<label class="fl"><span>Paste the listing's description</span><textarea data-p="text" rows="4" maxlength="6000" placeholder="Copy the words from the listing, including any land size">${esc(f.text)}</textarea></label>
      <div class="hpf"><label class="fl"><span>Type</span><select data-p="type">${opt('', 'House', f.type)}${opt('townhouse', 'Townhouse or villa', f.type)}${opt('unit', 'Unit or apartment', f.type)}</select></label>
      <label class="fl"><span>Built</span><select data-p="era">${opt('', 'Not sure', f.era)}${opt('old', 'Before 1950', f.era)}${opt('mid', '1950 to 1990', f.era)}${opt('new', 'After 1990', f.era)}</select></label>
      ${box('land', 'Land (m²)', 'Not sure')}${box('floor', 'Floor area (m²)', 'Not sure')}${box('beds', 'Bedrooms', '')}${box('baths', 'Bathrooms', '')}</div>${s.a ? '</details>' : ''}
      <div data-out>${out(h)}</div></div>`;
  }
  let sent = {};   // o from wire(): the state and top price, needed to tell whether an answer is still current
  function out(h) {
    const s = get(h.id), same = s.a && s.key === JSON.stringify(ask(h, s.f, sent)), on = busy === h.id;
    return (s.a ? `<div class="gdans${same ? '' : ' old'}">${same ? '' : '<p class="note2"><b>Something has changed since this was written.</b></p>'}${answer(s.a, h.id)}</div>` : '')
      + `<button type="button" class="btn ${same ? 'go' : s.a ? 'ghost' : ''}" data-ask${on || same ? ' disabled' : ''}>${same ? '<i class="ph ph-check"></i> ' : ''}${on ? 'Weighing it up…' : same ? 'Up to date' : s.a ? 'Weigh it up again' : 'Weigh it up for me'}</button>`
      + `<p class="note2" role="status">${on ? 'This usually takes under a minute.' : esc(err) || FHGuide.leftNote(left) || (FH.locked() && !tried ? 'One free try. After that it\'s part of First Home Plus.' : '')}</p>${err && left === 0 ? FHGuide.PLUS : ''}`
      + (same ? '' : '<p class="note2">Pressing this sends the description and details, without the street address or your name, to Anthropic\'s AI, Claude. <a href="/privacy">Privacy</a></p>');
  }
  function wire(el, h, draw, o) {
    sent = o;
    const b = el.querySelector('[data-plan]'); if (b) b.onclick = () => { openId = openId === h.id ? '' : h.id; err = ''; left = null; draw(); };
    const p = el.querySelector('.hplan'); if (!p) return;
    const fill = () => { p.querySelector('[data-out]').innerHTML = out(h); p.querySelector('[data-ask]').onclick = go; };
    p.querySelectorAll('[data-p]').forEach(i => i.oninput = () => {
      const s = get(h.id); s.f[i.dataset.p] = i.value;
      if (i.dataset.p === 'text') { spot(s.f); p.querySelectorAll('.hpf [data-p]').forEach(x => { x.value = s.f[x.dataset.p] || ''; }); }
      put(s); err = ''; fill();
    });
    async function go() {
      const s = get(h.id), body = ask(h, s.f, o); if (busy) return;
      if (body.text.trim().length < 40) { err = 'Paste a bit more of the listing\'s description first.'; fill(); p.querySelector('[data-p="text"]').focus(); return; }
      busy = h.id; err = ''; left = null; fill();
      try {
        const r = await fetch('/app/api/guide/home', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-EB': '1' }, body: JSON.stringify({ home: body }) }), j = await r.json();
        if (j.left != null) left = j.left; else if (j.plus) left = 0;
        if (j.tried != null) tried = j.tried;
        if (j.ok) put(Object.assign(get(h.id), { key: JSON.stringify(body), a: j.guide }));
        else err = r.status === 401 ? 'You\'ve been signed out. Sign in again, then come back here.' : j.error || 'That didn\'t work. Please try again.';
      } catch (e) { err = 'We couldn\'t reach the server. Check your connection and try again.'; }
      busy = ''; draw();
    }
    fill();
  }
  // on(): once guidance is known to be switched on, the links appear.
  const ready = draw => Promise.all([FHGuide.on(), FH.locked() && FH.signed() ? fetch('/app/api/plus', { credentials: 'same-origin' }).then(r => r.json()).then(j => { tried = !!j.tried; }).catch(() => { }) : 0]).then(([y]) => { live = y; if (y) draw(); });
  return { link, panel, wire, ready };
})();
