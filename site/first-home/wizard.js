// First Home: a step-by-step guide for first-time visitors to the Budget page.
// One question per screen, each with a short "why we ask". Answers go straight into the
// Budget page's own fields, so the page works the same afterwards; the last screen presses
// "Work out my price". Opens by itself until finished or skipped once; ?guide=1 opens it again.
window.FHWizard = function (ctx) {
  const { g, $m, money } = ctx, val = v => +String(v == null ? '' : v).replace(/[^\d.]/g, '') || 0;
  const two = () => g('who').value === '2', hasSal = () => ctx.sal().length > 0;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  if (!document.getElementById('fhwcss')) {
    const st = document.createElement('style'); st.id = 'fhwcss';
    st.textContent = `.fhw{position:fixed;inset:0;z-index:70;background:rgba(40,20,20,.35);display:flex;align-items:center;justify-content:center}
.fhw[hidden]{display:none}
.fhwb{background:var(--card);width:min(520px,94vw);max-height:90vh;border-radius:20px;display:flex;flex-direction:column;box-shadow:0 20px 60px rgba(40,20,20,.25);overflow:hidden}
.fhwt{display:flex;align-items:center;gap:10px;padding:12px 14px 4px 20px}
.fhwt .dots{flex:1;display:flex;gap:5px}.fhwt .dots i{height:5px;flex:1;border-radius:3px;background:var(--line)}.fhwt .dots i.d{background:var(--inc)}.fhwt .dots i.c{background:var(--brand)}
.fhwt button{border:0;background:none;min-width:44px;min-height:44px;font-size:22px;color:var(--muted);cursor:pointer}
.fhwc{padding:6px 20px 8px;overflow:auto;flex:1}
.fhwc h2{font-size:22px;margin:4px 0 6px;line-height:1.2}
.fhwc .lead{font-size:16px;margin:0 0 14px}
.fhwy{display:flex;gap:8px;align-items:flex-start;background:var(--bg);border-radius:12px;padding:10px 12px;font-size:14px;color:var(--muted);margin:14px 0 6px}.fhwy i{font-size:18px;color:var(--brand-d);flex:none;margin-top:1px}
.fhwo{display:grid;gap:8px;margin:4px 0 12px}.fhwo.two{grid-template-columns:1fr 1fr}
.fhwo button{display:flex;align-items:center;gap:10px;text-align:left;min-height:52px;border:1.5px solid var(--line);border-radius:14px;background:var(--card);padding:8px 14px;font:600 16px Figtree,system-ui,sans-serif;color:var(--ink);cursor:pointer}
.fhwo button small{display:block;font-weight:500;font-size:13px;color:var(--muted)}
.fhwo button.on{border-color:var(--inc);background:#E8F5EE}.fhwo button.on::after{content:'\\2713';margin-left:auto;color:var(--inc);font-weight:800}
.fhwq{font-weight:700;font-size:15px;margin:10px 0 6px}
.fhws{list-style:none;padding:0;margin:6px 0 10px;display:grid;gap:8px}.fhws li{display:flex;gap:10px;align-items:flex-start;font-size:15px}.fhws li i{font-size:20px;color:var(--brand-d);flex:none;margin-top:1px}.fhws b{display:block}
.fhwok{display:flex;gap:10px;align-items:flex-start;background:#E8F5EE;border-radius:12px;padding:12px;margin:0 0 10px}.fhwok i{color:var(--inc);font-size:22px;flex:none}
.fhwf{display:flex;gap:10px;padding:10px 20px calc(14px + env(safe-area-inset-bottom));border-top:1px solid var(--line);background:var(--card)}
.fhwf .btn{flex:1;min-height:48px;display:inline-flex;align-items:center;justify-content:center;gap:6px}.fhwf .btn.ghost{flex:0 0 auto}.fhwf .back[hidden]{display:none}
.fhwskip{display:block;margin:8px auto 0;border:0;background:none;color:var(--muted);font:600 14px Figtree,system-ui,sans-serif;text-decoration:underline;cursor:pointer;min-height:40px}
@media (max-width:600px){.fhw{align-items:stretch}.fhwb{width:100%;max-height:none;height:100%;border-radius:0}.fhwc h2{font-size:21px}}`;
    document.head.appendChild(st);
  }

  // Set a Budget page field and let the page react as if it was typed.
  const put = (id, v) => { const e = g(id); if (!e) return; if (e.type === 'checkbox') e.checked = !!v; else e.value = e.classList.contains('money') ? money(v) : v; e.dispatchEvent(new Event('change', { bubbles: true })); };
  const sel = id => [...g(id).options].map(o => [o.value, o.text]);
  const choice = (id, opts, cls) => `<div class="fhwo${cls ? ' ' + cls : ''}" data-for="${id}">${(opts || sel(id)).map(([v, t, s]) => `<button type="button" data-v="${esc(v)}"${String(g(id).type === 'checkbox' ? g(id).checked : g(id).value) === String(v) ? ' class="on"' : ''}>${t ? `<span>${t}${s ? `<small>${s}</small>` : ''}</span>` : ''}</button>`).join('')}</div>`;
  const box = (id, label, opts) => `<label class="fl"><span>${label}</span><input data-for="${id}" ${opts && opts.num ? 'type="number" inputmode="numeric" min="18" max="85"' : 'class="money" type="text" inputmode="numeric" autocomplete="off"'} value="${esc(g(id) && g(id).value !== '$0' ? g(id).value : '')}"${opts && opts.num ? '' : ' placeholder="$0"'}></label>`;
  const why = t => `<div class="fhwy"><i class="ph ph-lightbulb"></i><span><b>Why we ask:</b> ${t}</span></div>`;
  const yn = id => choice(id, [['true', 'Yes'], ['false', 'No']], 'two');
  const tenure = [['u3', 'Under 3 months'], ['3', '3 to 6 months'], ['6', '6 to 12 months'], ['12', '1 to 2 years'], ['24', 'Over 2 years']];

  const steps = [
    { t: 'Buying your first home, step by step', body: () => `<p class="lead">We'll ask a few quick questions to work out a price range the way a bank would. It takes about 3 minutes, and you can change any answer later.</p>
      <p class="fhwq">What First Home helps you do</p>
      <ul class="fhws">
        <li><i class="ph ph-calculator"></i><span><b>Budget</b>What you could pay, with your state's stamp duty and first home help.</span></li>
        <li><i class="ph ph-heart"></i><span><b>Homes</b>The suburbs and kind of home you want.</span></li>
        <li><i class="ph ph-bell"></i><span><b>Alerts</b>Get new listings emailed to you.</span></li>
        <li><i class="ph ph-calendar-check"></i><span><b>Inspect</b>Plan your Saturday inspections.</span></li>
        <li><i class="ph ph-key"></i><span><b>Buy</b>Each step from pre-approval to getting the keys.</span></li>
      </ul>`, next: 'Let\'s start' },
    { t: 'Start with your budget', body: () => {
      if (hasSal()) return `<div class="fhwok"><i class="ph ph-check-circle"></i><span>We found ${ctx.name() ? `<b>${esc(ctx.name())}</b>` : 'your budget'}, with income of <b>${$m(ctx.sal().reduce((a, s) => a + s.gross, 0))} a year</b> before tax${val(g('liv').value) ? ` and living costs of <b>${$m(val(g('liv').value))} a month</b>` : ''}.</span></div>
        <p class="lead">We'll use those figures, so you won't need to type them again.</p>` + why('a bank works out what you can borrow from what\'s left each month after your living costs. Your budget gives the real figures.');
      return `<p class="lead">Your Easy Budgeting budget gives us your income and living costs, so the price range is based on your real figures.</p>
        <a class="btn" style="width:100%;justify-content:center;display:flex;gap:6px;align-items:center;min-height:48px" href="/app/"><i class="ph ph-wallet"></i> ${ctx.signed() ? 'Add my salary to my budget' : 'Build my budget first'}</a>
        <p class="note2" style="margin-top:8px">${ctx.signed() ? 'Your budget has no salary yet.' : 'Takes about 5 minutes. Come back here when it\'s done.'} Or press Next to type your income in here instead.</p>` + why('a bank works out what you can borrow from what\'s left each month after your living costs.'); } },
    { t: 'Where are you buying?', body: () => choice('state', sel('state').map(([v, t]) => [v, t.replace('Australian Capital Territory', 'ACT').replace('Northern Territory', 'Northern Territory')]), 'two') + `<p class="fhwq">Whereabouts?</p>` + choice('area') + why('stamp duty, first home grants and the price limits for the 5% deposit scheme are different in each state, and sometimes in the city and the country.') },
    { t: 'Who\'s buying?', body: () => choice('who', [['1', 'Just me'], ['2', 'Two of us', 'a partner, friend or family member']]) + box('age1', two() ? 'First person\'s age' : 'Your age', { num: 1 }) + (two() ? box('age2', 'Second person\'s age', { num: 1 }) : '')
      + why('two incomes can borrow more. Your age matters because banks like a loan to be paid off by about 70, so it can shorten the loan.'), redraw: 1 },
    { t: 'Your work', body: () => [0].concat(two() ? [1] : []).map(i => `<p class="fhwq">${two() ? (i ? 'Second person' : 'First person') : 'What kind of work?'}</p>` + choice('emp' + (i + 1), sel('emp1').map(([v, t]) => [v, t]), 'two') + `<p class="fhwq">Time in this job</p>` + choice('ten' + (i + 1), tenure, 'two')).join('')
      + why('banks want to see steady pay. Most want you past probation, casual workers usually need 6 to 12 months, and self-employed people need 2 years of tax returns.') },
    { t: 'Your income', skip: hasSal, body: () => box('g0', two() ? 'First person\'s salary before tax, all jobs (a year)' : 'Your salary before tax, all jobs (a year)') + (two() ? box('g1', 'Second person\'s salary before tax (a year)') : '')
      + box('liv', 'Roughly what you spend a month, not counting rent') + why('banks lend from what\'s left after your living costs. If you\'re not sure of your spending, leave it: banks use a minimum for someone like you anyway.') },
    { t: 'Other debts', body: () => box('loans', 'Loan repayments, e.g. a car (a month)') + box('cards', 'Credit card limits, added up') + `<p class="fhwq">A HELP (student) debt?</p>` + yn('help')
      + why('banks take other repayments off what you can afford. They count a credit card limit as if it was used, even at $0, so cancelling a card you don\'t need can help.') },
    { t: 'Your savings', body: () => box('cash', 'Savings you\'ll put towards buying') + why('your savings pay the deposit, plus stamp duty and buying costs like the conveyancer. With 5% or more, first home buyers can often avoid lenders mortgage insurance.') },
    { t: 'The home you\'re after', body: () => choice('kind', [['est', 'An established home', 'one that\'s been lived in'], ['new', 'A brand new home', 'off the plan or just built']])
      + `<p class="fhwq">${two() ? 'Has either of you owned a home in Australia?' : 'Have you owned a home in Australia before?'}</p>` + choice('fhb', [['true', 'No, never'], ['false', 'Yes']], 'two')
      + why('first home buyers get stamp duty savings, and brand new homes can also get a first home grant.') },
    { t: 'Rent out a spare room?', body: () => choice('rooms', [['0', 'No'], ['1', '1 room'], ['2', '2 rooms'], ['3', '3 rooms']], 'two') + (+g('rooms').value ? box('rr', 'Rent per room (a week)') : '')
      + why('room rent helps with the repayments. Banks count about 80% of it, because a room can sit empty.'), redraw: 1 },
    { t: 'Will family help with a guarantee?', body: () => yn('guar') + why('a guarantor, usually a parent, uses their own home as extra security. You can then borrow up to the full price with no lenders mortgage insurance. It helps with the deposit, not the repayments.') },
    { t: 'All set', body: () => `<p class="lead">That's everything we need. Press <b>Work out my price</b> to see what you could look at, with the stamp duty, deposit and repayments.</p>
      <div class="fhwok"><i class="ph ph-pencil-simple"></i><span>Every answer is on the Budget page, so you can change it and work it out again any time.</span></div>`, next: 'Work out my price', last: 1 },
  ];

  let el = document.querySelector('.fhw'), at = 0;
  if (!el) {
    el = document.createElement('div'); el.className = 'fhw'; el.hidden = true;
    el.innerHTML = '<div class="fhwb" role="dialog" aria-modal="true" aria-labelledby="fhwh"><div class="fhwt"><div class="dots"></div><button type="button" class="x" aria-label="Close"><i class="ph ph-x"></i></button></div><div class="fhwc"></div><div class="fhwf"><button type="button" class="btn ghost back"><i class="ph ph-arrow-left"></i> Back</button><button type="button" class="btn next"></button></div></div>';
    document.body.appendChild(el);
  }
  const list = () => steps.filter(s => !(s.skip && s.skip()));
  function draw() {
    const L = list(), s = L[at];
    el.querySelector('.dots').innerHTML = L.map((x, i) => `<i class="${i < at ? 'd' : i === at ? 'c' : ''}"></i>`).join('');
    el.querySelector('.fhwc').innerHTML = `<h2 id="fhwh">${s.t}</h2>${s.body()}${at === 0 ? '<button type="button" class="fhwskip">I\'ll fill in the page myself</button>' : ''}`;
    el.querySelector('.back').hidden = at === 0;
    el.querySelector('.next').innerHTML = s.next ? (s.last ? '<i class="ph ph-calculator"></i> ' : '') + s.next : 'Next <i class="ph ph-arrow-right"></i>';
    el.querySelector('.next').className = 'btn next' + (s.last ? ' go' : '');
    el.querySelector('.fhwc').scrollTop = 0;
  }
  // Answers save as they're chosen or typed, so closing part way keeps them.
  el.onclick = e => {
    const b = e.target.closest('.fhwo button');
    if (b) { const grp = b.parentElement, id = grp.dataset.for; grp.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); put(id, g(id).type === 'checkbox' ? b.dataset.v === 'true' : b.dataset.v); if (list()[at].redraw) draw(); return; }
    if (e.target.closest('.x') || e.target.closest('.fhwskip') || e.target === el) { close(); return; }
    if (e.target.closest('.back')) { at = Math.max(0, at - 1); draw(); return; }
    if (e.target.closest('.next')) { if (list()[at].last) { close(); ctx.finish(); return; } at = Math.min(list().length - 1, at + 1); draw(); }
  };
  el.oninput = e => { const id = e.target.dataset.for; if (id) put(id, e.target.value); };
  el.onkeydown = e => { if (e.key === 'Escape') close(); if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); el.querySelector('.next').click(); } };
  function close() { el.hidden = true; document.documentElement.style.overflow = ''; ctx.seen(); }
  at = 0; draw(); el.hidden = false; document.documentElement.style.overflow = 'hidden';
};
