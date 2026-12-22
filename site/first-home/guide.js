// "Buy, rent or wait?": a short AI-written conclusion from the page's own figures and the latest headlines (Worker: /app/api/guide).
// Hidden unless the Worker has it switched on. The last answers (one for each home asked about) stay on this device.
window.FHGuide = (() => {
  const KEY = 'eb.firsthome.guide.v1', esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let ready = null;
  const on = () => ready || (ready = fetch('/app/api/config').then(r => r.json()).then(j => !!j.guide).catch(() => false));
  const LEAN = { buy: 'towards buying soon', wait: 'towards waiting', rent: 'towards renting for now' };
  const badge = (a, one) => LEAN[a.lean] ? `Leans ${a.strength === 'clear' ? 'clearly' : 'slightly'} ${one && a.lean === 'buy' ? 'towards buying at this price' : LEAN[a.lean]}` : 'Finely balanced';
  const ul = (title, items) => items && items.length ? `<div><h4>${title}</h4><ul>${items.map(t => `<li>${t}</li>`).join('')}</ul></div>` : '';
  function answer(a, q, same) {
    const news = (a.news || []).map(p => `${esc(p.point)} <small>${p.from.filter(n => /^https:\/\//.test(n.link)).map(n => `<a href="${esc(n.link)}" target="_blank" rel="noopener" title="${esc(n.title)}">${esc(n.src || 'Read it')}</a>`).join(' · ')}</small>`);
    return `${q && !same ? `<p class="gdq">${esc(q)}</p>` : ''}<p class="gdlean"><b>${badge(a, q)}</b></p><p class="gdsum">${esc(a.summary)}</p>
      <div class="explain"><div class="gdcols">${ul('From your figures', (a.figures || []).map(esc))}${ul('From the news', news.length ? news : ['No recent headlines helped with this one.'])}${ul('What could change this', (a.change || []).map(esc))}${ul('Worth checking next', (a.next || []).map(esc))}</div></div><button type="button" class="xbtn gdwhy" data-explain="Why it leans this way"><i class="ph ph-info"></i> Why, and what could change it</button>
      <p class="note2 gdnot"><b>Not financial advice.</b> Written by AI on ${new Date(a.at).toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' })} from the figures you entered and recent headlines, not full articles. It can be wrong, and it doesn't know everything about you. Use it as a starting point, then talk to a licensed broker or financial adviser before you decide.</p>`;
  }
  // Free answers left this month (from the Worker), and the way to more once they're used up. plan.js shows the same.
  const leftNote = n => n == null ? '' : n ? `${n} free AI answer${n === 1 ? '' : 's'} left this month.` : 'That was your last free AI answer this month.';
  const PLUS = '<a class="btn plusb" href="/first-home/plus/">See First Home Plus</a>';
  // box is shown once guidance is known to be on; the answer goes in body. figures() returns the numbers to send, or null when Budget hasn't been
  // worked out yet. about() returns { id, q } when the question is about one home (q is the question in words), or null.
  function mount(box, body, figures, about) {
    let busy = false, err = '', left = null, live = false;
    // The last few answers, newest first, one for each home: { id, q, key, a }. Older versions kept a single one.
    const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); return Array.isArray(v) ? v : v ? [v] : []; } catch (e) { return []; } };
    function draw() {
      if (!live) return; box.hidden = false;
      const f = figures(), key = JSON.stringify(f), who = about(), shown = read().find(o => (o.id || '') === (who ? who.id : '')) || null;
      // Current while the figures are the same and it's less than a day old: after that the news may have moved on.
      const sameFigs = shown && shown.key === key, same = sameFigs && Date.now() - new Date(shown.a.at) < 864e5;
      if (!f && !box.querySelector('#ask').hidden) { body.innerHTML = ''; return; }
      if (!f) { body.innerHTML = '<p class="hint">Work out your price on <a href="/first-home/">Budget</a> first. Then this weighs up your figures and the latest market news for you.</p>'; return; }
      if (!FH.signed()) { body.innerHTML = '<p class="hint">Get a short conclusion that weighs up your figures and the latest market news. You need to be signed in.</p><a class="btn" href="/app/">Sign in</a>'; return; }
      const label = busy ? 'Weighing it up…' : !shown ? 'Weigh it up for me' : same ? 'Up to date' : 'Weigh it up again';
      body.innerHTML = (shown ? '' : '<p class="hint">A short conclusion from your figures<span class="phone-hide"> on Budget, Buy vs rent and this page,</span> and the latest market news.</p>')
        + (f.rentW || same ? '' : '<p class="note2">Add your rent on <a href="/first-home/rent/">Buy vs rent</a> to have renting counted too.</p>')
        + (shown ? `<div class="gdans${same ? '' : ' old'}">${same ? '' : `<p class="note2"><b>${sameFigs ? 'The news may have changed since this was written.' : 'Your figures have changed since this was written.'}</b></p>`}${answer(shown.a, shown.q, same)}</div>` : '')
        + `<button type="button" class="btn ${same ? 'go' : shown ? 'ghost' : ''}"${busy || same ? ' disabled' : ''}>${same ? '<i class="ph ph-check"></i> ' : ''}${label}</button>`
        + `<p class="note2" role="status">${busy ? 'This usually takes under a minute.' : esc(err) || leftNote(left)}</p>${err && left === 0 ? PLUS : ''}`
        + (same ? '' : '<p class="note2"><span class="phone-hide">Pressing this sends your figures, without your name or email, to Anthropic\'s AI, Claude.</span><span class="phone-only">Sends your figures, not your name, to Anthropic\'s AI, Claude.</span> <a href="/privacy">Privacy</a></p>');
      const b = body.querySelector('.btn[type=button]'); if (b) b.onclick = ask;
    }
    async function ask() {
      const f = figures(), who = about() || { id: '', q: '' }; if (busy || !f) return; busy = true; err = ''; left = null; draw();
      try {
        const r = await fetch('/app/api/guide', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-EB': '1' }, body: JSON.stringify({ figures: f }) }), j = await r.json();
        if (j.left != null) left = j.left; else if (j.plus) left = 0;
        if (j.ok) { const all = [{ id: who.id, q: who.q, key: JSON.stringify(f), a: j.guide }].concat(read().filter(o => (o.id || '') !== who.id)).slice(0, 10); try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) { } }
        else err = r.status === 401 ? 'You\'ve been signed out. Sign in again, then come back here.' : j.error || 'That didn\'t work. Please try again.';
      } catch (e) { err = 'We couldn\'t reach the server. Check your connection and try again.'; }
      busy = false; draw();
    }
    on().then(y => { live = y; draw(); if (y && location.hash === '#guide') box.scrollIntoView(); });
    return { changed: draw };
  }
  return { on, mount, leftNote, PLUS };
})();
