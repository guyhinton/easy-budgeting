// "Buy, rent or wait?": a short AI-written conclusion from the page's own figures and the latest headlines (Worker: /app/api/guide).
// Hidden unless the Worker has it switched on. The last answer stays on this device and shows again while the figures are the same.
window.FHGuide = (() => {
  const KEY = 'eb.firsthome.guide.v1', esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let ready = null;
  const on = () => ready || (ready = fetch('/app/api/config').then(r => r.json()).then(j => !!j.guide).catch(() => false));
  const LEAN = { buy: 'towards buying soon', wait: 'towards waiting', rent: 'towards renting for now' };
  const badge = a => LEAN[a.lean] ? `Leans ${a.strength === 'clear' ? 'clearly' : 'slightly'} ${LEAN[a.lean]}` : 'Finely balanced';
  const ul = (title, items) => items && items.length ? `<div><h4>${title}</h4><ul>${items.map(t => `<li>${t}</li>`).join('')}</ul></div>` : '';
  function answer(a) {
    const news = (a.news || []).map(p => `${esc(p.point)} <small>${p.from.filter(n => /^https:\/\//.test(n.link)).map(n => `<a href="${esc(n.link)}" target="_blank" rel="noopener" title="${esc(n.title)}">${esc(n.src || 'Read it')}</a>`).join(' · ')}</small>`);
    return `<p class="gdlean"><b>${badge(a)}</b></p><p class="gdsum">${esc(a.summary)}</p>
      <div class="explain"><div class="gdcols">${ul('From your figures', (a.figures || []).map(esc))}${ul('From the news', news.length ? news : ['No recent headlines helped with this one.'])}${ul('What could change this', (a.change || []).map(esc))}${ul('Worth checking next', (a.next || []).map(esc))}</div></div><button type="button" class="xbtn gdwhy" data-explain="Why it leans this way"><i class="ph ph-info"></i> Why, and what could change it</button>
      <p class="note2 gdnot"><b>Not financial advice.</b> Written by AI on ${new Date(a.at).toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' })} from the figures you entered and recent headlines, not full articles. It can be wrong, and it doesn't know everything about you. Use it as a starting point, then talk to a licensed broker or financial adviser before you decide.</p>`;
  }
  // figures() returns the numbers to send, or null when Budget hasn't been worked out yet.
  function mount(box, figures) {
    let shown = null, busy = false, err = '', live = false;
    const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } };
    function draw() {
      if (!live) return; box.hidden = false;
      const f = figures(), key = JSON.stringify(f), old = read(); if (!shown && old && old.key === key) shown = old;
      // Current while the figures are the same and it's less than a day old: after that the news may have moved on.
      const sameFigs = shown && shown.key === key, same = sameFigs && Date.now() - new Date(shown.a.at) < 864e5;
      const intro = '<h3 style="margin-top:0"><i class="ph ph-sparkle"></i> Buy, rent or wait?</h3>';
      if (!f) { box.innerHTML = intro + '<p class="hint">Work out your price on <a href="/first-home/">Budget</a> first. Then this weighs up your figures and the latest market news for you.</p>'; return; }
      if (!FH.signed()) { box.innerHTML = intro + '<p class="hint">Get a short conclusion that weighs up your figures and the latest market news. It\'s free, and you need to be signed in.</p><a class="btn" href="/app/">Sign in</a>'; return; }
      const label = busy ? 'Weighing it up…' : !shown ? 'Weigh it up for me' : same ? 'Up to date' : 'Weigh it up again';
      box.innerHTML = intro + (shown ? '' : '<p class="hint">A short conclusion from your figures on Budget, Buy vs rent and this page, plus the latest market news.</p>')
        + (f.rentW || same ? '' : '<p class="note2">Add your rent on <a href="/first-home/rent/">Buy vs rent</a> to have renting counted too.</p>')
        + (shown ? `<div class="gdans${same ? '' : ' old'}">${same ? '' : `<p class="note2"><b>${sameFigs ? 'The news may have changed since this was written.' : 'Your figures have changed since this was written.'}</b></p>`}${answer(shown.a)}</div>` : '')
        + `<button type="button" class="btn ${same ? 'go' : shown ? 'ghost' : ''}"${busy || same ? ' disabled' : ''}>${same ? '<i class="ph ph-check"></i> ' : ''}${label}</button>`
        + `<p class="note2" role="status">${busy ? 'This usually takes under a minute.' : esc(err)}</p>`
        + (same ? '' : '<p class="note2">Pressing this sends your figures, without your name or email, to Anthropic\'s AI, Claude. <a href="/privacy">Privacy</a></p>');
      const b = box.querySelector('.btn[type=button]'); if (b) b.onclick = ask;
    }
    async function ask() {
      const f = figures(); if (busy || !f) return; busy = true; err = ''; draw();
      try {
        const r = await fetch('/app/api/guide', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-EB': '1' }, body: JSON.stringify({ figures: f }) }), j = await r.json();
        if (j.ok) { shown = { key: JSON.stringify(f), a: j.guide }; try { localStorage.setItem(KEY, JSON.stringify(shown)); } catch (e) { } }
        else err = r.status === 401 ? 'You\'ve been signed out. Sign in again, then come back here.' : j.error || 'That didn\'t work. Please try again.';
      } catch (e) { err = 'We couldn\'t reach the server. Check your connection and try again.'; }
      busy = false; draw();
    }
    on().then(y => { live = y; draw(); if (y && location.hash === '#guide') box.scrollIntoView(); });
    return { changed: draw };
  }
  return { on, mount };
})();
