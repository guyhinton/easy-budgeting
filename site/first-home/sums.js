// First Home: the buy, rent and wait sums, shared by Buy vs rent, When to buy and the "weigh it up" guidance, so every page gives the same answer.
window.FHS = (() => {
  const repay = (P, rate, yrs) => { const r = rate / 1200, n = yrs * 12; return r ? P * r / (1 - Math.pow(1 + r, -n)) : P / n; };
  const pick = (v, d) => v != null && v !== '' ? +v : d;
  // What $1 of home is worth after t years, rising g a year. h1 is an optional different change in the first year (a fall, say); null when there's none.
  const grow = (g, h1, t) => h1 == null ? Math.pow(1 + g, t) : t <= 1 ? Math.pow(1 + h1, t) : (1 + h1) * Math.pow(1 + g, t - 1);
  const first = RS => RS && RS.h1 != null && RS.h1 !== '' && isFinite(+RS.h1) ? +RS.h1 / 100 : null;
  // Year by year: x is Budget's purchase (eb.firsthome.v1 bv); o has yearly rises as fractions: gr rent and costs, hg home values (h1 in the first year, if different), ir savings, mt repairs;
  // rentW weekly rent, strata a year, U the savings used to buy.
  function years(x, o, count = 15) {
    const ownY = (+x.own || 0) * 12, rep = repay(x.loan, x.rate, x.term), rows = []; let bal = x.loan;
    for (let y = 0; y < count; y++) {
      const up = Math.pow(1 + o.gr, y); let int = 0, prin = 0;
      for (let m = 0; m < 12 && bal > 0; m++) { const i = bal * x.rate / 1200, pd = Math.min(rep - i, bal); int += i; prin += pd; bal -= pd; }
      const value = x.p * grow(o.hg, o.h1, y), rates = ownY * up, keep = value * o.mt, other = o.strata * up;
      const run = rates + keep + other, rooms = x.rooms * up;
      rows.push({ n: y + 1, int, run, rates, keep, other, rooms, prin, own: int + run - rooms, rent: o.rentW * 52 * up, lost: o.U * Math.pow(1 + o.ir, y) * o.ir });
    }
    return rows;
  }
  // Buying at any price today with the savings Budget worked from: stamp duty and costs come out first, the rest is the deposit, and the loan is what's left.
  // need is the least deposit wanted: 5% under the Deposit Scheme's price limit, 20% otherwise, or none with a guarantor (who can cover the costs too).
  // work is money spent on the home when you buy: it comes out of the savings too, so the deposit is smaller and the loan bigger.
  function deal(BY, X, A, price, work = 0) {
    const net = p => FHR.costsAt(BY, p, new Date(), false).net, costs = net(price), dep = X.p - X.loan - (costs - net(X.p)) - work;
    const scheme = BY.fhb && price <= FHR.RULES[BY.st].cap[A.area === 'reg' ? 1 : 0], pc = A.guar ? -5 : scheme ? 5 : 20;
    return { costs, dep, loan: Math.max(0, price - dep), scheme, guar: !!A.guar, pc, need: price * pc / 100, ok: dep >= price * pc / 100 - 1 };
  }
  // Waiting some months against buying today. RS is Buy vs rent's settings, BY the buyer (FHR.buyer); growth and earn are % a year; h1 is the first year's change as a fraction, if different.
  function wait({ BY, X, RS, price, work, months, when, growth, h1 = null, saveM, cash, earn, promised, rentW }) {
    const t = months / 12, mr = Math.pow(1 + earn / 100, 1 / 12) - 1;
    // Savings earnings: on what you have and what you put away. What you put away isn't a gain itself: buying, it would pay the loan down.
    let bal = cash; for (let m = 0; m < months; m++) bal = bal * (1 + mr) + saveM;
    const earned = bal - cash - saveM * months;
    // The higher price, and stamp duty, buying costs and grants under the rules in force when you'd buy (shared rules, with dates).
    const up = price * (grow(growth / 100, h1, t) - 1), cNow = FHR.costsAt(BY, price, new Date(), false), cLater = FHR.costsAt(BY, price + up, when, promised), dc = cLater.net - cNow.net;
    let own = null, gap = 0;
    if (X && X.p && rentW) {
      // Buying now: interest on the loan, plus rates, water, insurance and repairs, less room rent. Waiting: the rent.
      const loan = deal(BY, X, {}, price, work).loan, r = X.rate / 1200, rep = repay(loan, X.rate, X.term);
      let b = loan, int = 0; for (let m = 0; m < months; m++) { const i = b * r; int += i; b -= rep - i; }
      const mt = pick(RS.mt, .5) / 100, strata = +RS.sf || 0;
      // Rent, room rent, rates and strata rise each year by Buy vs rent's figure (3% unless changed); repairs follow the home's value.
      const gr = pick(RS.gr, 3) / 100, yrs = f => { let a = 0; for (let m = 0; m < months; m++) a += Math.pow(1 + f, m / 12) / 12; return a; }, G = yrs(gr), H = Array.from({ length: months }, (_, m) => grow(growth / 100, h1, m / 12) / 12).reduce((a, b) => a + b, 0);
      const owner = ((+X.own || 0) * 12 + strata) * G + price * mt * H, rooms = (X.rooms || 0) * G, cost = int + owner - rooms, rent = rentW * 52 * G;
      own = { int, owner, rooms, cost, rent }; gap = cost - rent;
    }
    return { earned, up, cNow, cLater, dc, own, gap, net: earned + gap - up - dc };
  }
  // The dollar range in a listing's price guide, however it's worded: "$600,000 - $650,000", "Offers over $1.1m", "$600-$650k". Zeros when there's none.
  function guide(text) {
    const found = [...String(text || '').matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(k|m|mil|million)?(?![\w.])/gi)].map(m => ({ v: +m[1].replace(/,/g, ''), u: (m[2] || '')[0] }));
    const size = u => /m/i.test(u) ? 1e6 : /k/i.test(u) ? 1e3 : 1;
    const v = found.map((f, i) => f.v * size(f.u || (f.v < 1000 && found[i + 1] && found[i + 1].u) || '')).filter(n => n >= 5e4 && n <= 2e7);
    return v.length ? { lo: Math.min(...v), hi: Math.max(...v) } : { lo: 0, hi: 0 };
  }
  // What the person is thinking of buying: the home they picked (at the price they'd pay for it), else the latest price they set on any page (FH.use), else Budget's.
  // A, I and P are the saved Budget, Inspect and Homes parts. s says where the price came from; h is the home, or null.
  function now(A, I, P) {
    const X = A.bv || {}, u = I.use || {}, h = (I.homes || []).find(x => x.id === I.wh && x.status !== 'no' && (x.addr || x.url));
    if (h) return { s: 'home', h, p: h.buy != null ? h.buy : guide(h.price).hi, work: +h.work || 0 };
    const p = u.s === 'typed' ? +u.p || 0 : u.s === 'search' ? +P.max || 0 : 0;
    return p ? { s: u.s, h: null, p, work: 0 } : { s: X.tried ? 'tried' : 'top', h: null, p: +X.p || +A.top || 0, work: 0 };
  }
  // Just the suburb from an address ("12 New St, Kew VIC 3101" gives "Kew"), or '' when it isn't clear.
  function suburb(addr) {
    let s = String(addr || '').trim().replace(/,?\s*\b(VIC|NSW|QLD|WA|SA|TAS|ACT|NT)\b\.?,?(\s+\d{4})?$/i, '');
    if (s.includes(',')) s = s.split(',').pop();
    else if (/\d/.test(s)) { const m = s.match(/^\D*\d\S*\s+\S.*?\s(?:st|street|rd|road|ave|avenue|dr|drive|ct|court|cres|crescent|pl|place|pde|parade|gr|grove|tce|terrace|hwy|highway|ln|lane|cl|close|way|bvd|blvd|boulevard|cct|circuit|sq|square|walk|mews|rise|esplanade)\b\.?\s+(.+)$/i); s = m ? m[1] : ''; }
    s = s.trim(); return /^[A-Za-z][A-Za-z' -]{1,39}$/.test(s) && s.split(/\s+/).length <= 4 ? s : '';
  }
  return { grow, first, guide, now, suburb, repay, years, deal, wait, pick };
})();
