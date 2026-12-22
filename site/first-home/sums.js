// First Home: the buy, rent and wait sums, shared by Buy vs rent, When to buy and the "weigh it up" guidance, so every page gives the same answer.
window.FHS = (() => {
  const repay = (P, rate, yrs) => { const r = rate / 1200, n = yrs * 12; return r ? P * r / (1 - Math.pow(1 + r, -n)) : P / n; };
  const pick = (v, d) => v != null && v !== '' ? +v : d;
  // Year by year: x is Budget's purchase (eb.firsthome.v1 bv); o has yearly rises as fractions: gr rent and costs, hg home values, ir savings, mt repairs;
  // rentW weekly rent, strata a year, U the savings used to buy.
  function years(x, o, count = 15) {
    const ownY = (+x.own || 0) * 12, rep = repay(x.loan, x.rate, x.term), rows = []; let bal = x.loan;
    for (let y = 0; y < count; y++) {
      const up = Math.pow(1 + o.gr, y); let int = 0, prin = 0;
      for (let m = 0; m < 12 && bal > 0; m++) { const i = bal * x.rate / 1200, pd = Math.min(rep - i, bal); int += i; prin += pd; bal -= pd; }
      const value = x.p * Math.pow(1 + o.hg, y), rates = ownY * up, keep = value * o.mt, other = o.strata * up;
      const run = rates + keep + other, rooms = x.rooms * up;
      rows.push({ n: y + 1, int, run, rates, keep, other, rooms, prin, own: int + run - rooms, rent: o.rentW * 52 * up, lost: o.U * Math.pow(1 + o.ir, y) * o.ir });
    }
    return rows;
  }
  // Waiting some months against buying today. RS is Buy vs rent's settings, BY the buyer (FHR.buyer); growth and earn are % a year.
  function wait({ BY, X, RS, price, months, when, growth, saveM, cash, earn, promised, rentW }) {
    const t = months / 12, mr = Math.pow(1 + earn / 100, 1 / 12) - 1;
    // Savings earnings: on what you have and what you put away. What you put away isn't a gain itself: buying, it would pay the loan down.
    let bal = cash; for (let m = 0; m < months; m++) bal = bal * (1 + mr) + saveM;
    const earned = bal - cash - saveM * months;
    // The higher price, and stamp duty, buying costs and grants under the rules in force when you'd buy (shared rules, with dates).
    const up = price * (Math.pow(1 + growth / 100, t) - 1), cNow = FHR.costsAt(BY, price, new Date(), false), cLater = FHR.costsAt(BY, price + up, when, promised), dc = cLater.net - cNow.net;
    let own = null, gap = 0;
    if (X && X.p && rentW) {
      // Buying now: interest on the loan, plus rates, water, insurance and repairs, less room rent. Waiting: the rent.
      const loan = Math.max(0, price - (X.p - X.loan)), r = X.rate / 1200, rep = repay(loan, X.rate, X.term);
      let b = loan, int = 0; for (let m = 0; m < months; m++) { const i = b * r; int += i; b -= rep - i; }
      const mt = pick(RS.mt, .5) / 100, strata = +RS.sf || 0;
      // Rent, room rent, rates and strata rise each year by Buy vs rent's figure (3% unless changed); repairs follow the home's value.
      const gr = pick(RS.gr, 3) / 100, yrs = f => { let a = 0; for (let m = 0; m < months; m++) a += Math.pow(1 + f, m / 12) / 12; return a; }, G = yrs(gr), H = yrs(growth / 100);
      const owner = ((+X.own || 0) * 12 + strata) * G + price * mt * H, rooms = (X.rooms || 0) * G, cost = int + owner - rooms, rent = rentW * 52 * G;
      own = { int, owner, rooms, cost, rent }; gap = cost - rent;
    }
    return { earned, up, cNow, cLater, dc, own, gap, net: earned + gap - up - dc };
  }
  return { repay, years, wait, pick };
})();
