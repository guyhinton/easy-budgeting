// First Home: stamp duty and first home buyer help by state, shared by Budget, Buy vs rent and When to buy.
// FHR.costsAt() also applies changes that start on a later date (FUTURE), so waiting sums use the rules in force when you'd buy.
window.FHR = (() => {
  // ── Stamp duty and first home buyer help, by state (checked with each revenue office, December 2026).
  // Each scale is [from, base, rate]: duty = base + rate × (value − from), for the highest "from" at or below the value.
  const scale = rows => v => { let r = rows[0]; for (const x of rows) if (v > x[0]) r = x; return r[1] + r[2] * (v - r[0]); };
  const per100 = (v, from) => Math.ceil(Math.max(0, v - from) / 100);
  const GEN = {
    NSW: scale([[0, 0, .0125], [18000, 225, .015], [38000, 525, .0175], [103000, 1662, .035], [387000, 11602, .045], [1290000, 52237, .055]]),
    VIC: v => v <= 25000 ? v * .014 : v <= 130000 ? 350 + (v - 25000) * .024 : v <= 960000 ? 2870 + (v - 130000) * .06 : v <= 2e6 ? v * .055 : 110000 + (v - 2e6) * .065,
    QLD: scale([[0, 0, 0], [5000, 0, .015], [75000, 1050, .035], [540000, 17325, .045], [1000000, 38025, .0575]]),
    WA: scale([[0, 0, .019], [120000, 2280, .0285], [150000, 3135, .038], [360000, 11115, .0475], [725000, 28453, .0515]]),
    SA: scale([[0, 0, .01], [12000, 120, .02], [30000, 480, .03], [50000, 1080, .035], [100000, 2830, .04], [200000, 6830, .0425], [250000, 8955, .0475], [300000, 11330, .05], [500000, 21330, .055]]),
    TAS: v => v <= 3000 ? 50 : scale([[3000, 50, .0175], [25000, 435, .0225], [75000, 1560, .035], [200000, 5935, .04], [375000, 12935, .0425], [725000, 27810, .045]])(v),
    ACT: v => v > 1455000 ? v * .0454 : scale([[0, 0, .0028], [260000, 728, .022], [300000, 1608, .034], [500000, 8408, .0432], [750000, 19208, .059], [1000000, 33958, .064]])(v),
    NT: v => { const k = v / 1000; return v <= 525000 ? .06571441 * k * k + 15 * k : v <= 3e6 ? v * .0495 : v <= 5e6 ? v * .0575 : v * .0595; },
  };
  // Queensland home concession: 1% on the first $350,000, general rates above that.
  const qldHome = v => v <= 350000 ? v * .01 : 3500 + GEN.QLD(v) - GEN.QLD(350000);
  const RULES = {
    NSW: { name: 'New South Wales', city: 'Sydney', cap: [1500000, 800000],
      duty: (v, f, n) => !f ? GEN.NSW(v) : v <= 800000 ? 0 : v < 1e6 ? Math.max(0, GEN.NSW(v) - (1e6 - v) / 2e5 * GEN.NSW(800000)) : GEN.NSW(v),
      grant: (v, n) => n && v <= 600000 ? 10000 : 0,
      notes: ['<b>No stamp duty</b> up to $800,000, and less duty up to $1 million, for new and established homes.', '<b>First Home Owner Grant:</b> $10,000 for a brand new home up to $600,000 ($750,000 for house and land). Not for established homes.'] },
    VIC: { name: 'Victoria', city: 'Melbourne', cap: [950000, 650000],
      duty: (v, f) => !f ? GEN.VIC(v) : v <= 600000 ? 0 : v < 750000 ? GEN.VIC(v) * (v - 600000) / 150000 : GEN.VIC(v),
      grant: (v, n) => n && v <= 750000 ? 10000 : 0,
      notes: ['<b>No stamp duty</b> up to $600,000, and less duty up to $750,000, for new and established homes.', '<b>First Home Owner Grant:</b> $10,000 for a brand new home up to $750,000. Not for established homes.'] },
    QLD: { name: 'Queensland', city: 'Brisbane', cap: [1000000, 700000],
      duty: (v, f, n) => { if (f && n) return 0; const h = qldHome(v); if (!f || v >= 800000) return h; const ded = v < 710000 ? 17350 : 17350 - 1735 * Math.floor((v - 700000) / 10000); return Math.max(0, h - ded); },
      grant: (v, n) => n && v < 750000 ? 30000 : 0,
      notes: ['<b>No stamp duty on a brand new home</b>, at any price.', '<b>Established homes:</b> no stamp duty up to $700,000, and less duty up to $800,000.', '<b>First Home Owner Grant:</b> $30,000 for a brand new home under $750,000.'] },
    WA: { name: 'Western Australia', city: 'Perth', cap: [850000, 600000],
      duty: (v, f) => !f || v > 800000 ? GEN.WA(v) : v <= 600000 ? 0 : per100(v, 600000) * 16.15,
      grant: (v, n) => n && v <= 800000 ? 10000 : 0,
      notes: ['<b>No stamp duty</b> up to $600,000, and less duty up to $800,000.', '<b>First Home Owner Grant:</b> $10,000 for a brand new home (price limits apply). Not for established homes.'] },
    SA: { name: 'South Australia', city: 'Adelaide', cap: [900000, 500000],
      duty: (v, f, n) => f && n ? 0 : GEN.SA(v),
      grant: (v, n) => n ? 15000 : 0,
      notes: ['<b>No stamp duty on a brand new home</b>, at any price. No first home discount for established homes.', '<b>First Home Owner Grant:</b> $15,000 for a brand new home, no price limit.'] },
    TAS: { name: 'Tasmania', city: 'Hobart', cap: [700000, 550000],
      duty: v => GEN.TAS(v),
      grant: (v, n) => n ? 20000 : 0,
      notes: ['<b>Stamp duty:</b> the first home exemption ended on 30 June 2026, so full duty applies.', '<b>First Home Owner Grant:</b> $20,000 for a brand new home in 2026-27.'] },
    ACT: { name: 'the ACT', city: 'Canberra', cap: [1000000, 1000000],
      duty: (v, f) => f ? 0 : GEN.ACT(v),
      grant: () => 0,
      notes: ['<b>No stamp duty</b> for first home buyers, at any price and with no income test, from 1 July 2026.', 'There is no First Home Owner Grant in the ACT.'] },
    NT: { name: 'the Northern Territory', city: 'Darwin', cap: [750000, 600000],
      duty: v => GEN.NT(v),
      grant: (v, n) => n ? 50000 : 0,
      notes: ['<b>Stamp duty:</b> no first home discount, so full duty applies.', '<b>HomeGrown Territory Grant:</b> $50,000 for a brand new home, no price limit, for contracts signed by 30 September 2027.'] },
  };
  const regFees = p => Math.min(3800, 120 + p / 1000 * 2.46) + 140;   // transfer and mortgage registration (estimate)

  // Changes on a later date. promised: announced by a government but not yet law (counted only when asked).
  // Victoria: the promised first home exemption limit rises $100,000 a year to $1 million; we assume the reduced-duty band above it (now $150,000 wide) moves up too.
  const vicFhb = lim => (v, f) => !f ? GEN.VIC(v) : v <= lim ? 0 : v < lim + 150000 ? GEN.VIC(v) * (v - lim) / 150000 : GEN.VIC(v);
  const FUTURE = {
    VIC: [
      { from: '2027-07-01', promised: true, duty: vicFhb(700000), grant: () => 0, note: 'no stamp duty up to $700,000 and no $10,000 grant' },
      { from: '2028-07-01', promised: true, duty: vicFhb(800000), note: 'no stamp duty up to $800,000' },
      { from: '2029-07-01', promised: true, duty: vicFhb(900000), note: 'no stamp duty up to $900,000' },
      { from: '2030-07-01', promised: true, duty: vicFhb(1000000), note: 'no stamp duty up to $1 million' }],
    TAS: [{ from: '2027-07-01', grant: () => 0, note: 'the $20,000 grant ends (nothing announced after 30 June 2027)' }],
    NT: [{ from: '2027-10-01', grant: () => 0, note: 'the $50,000 HomeGrown grant ends (contracts after 30 September 2027)' }],
  };
  // The date as YYYY-MM-DD in the person's own time zone (toISOString would give UTC, the day before in Australia).
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  // The rules in force on a date: today's, with any later changes up to that date laid over them.
  function at(st, date, promised) {
    const r = Object.assign({}, RULES[st] || RULES.VIC), day = iso(date), used = [];
    (FUTURE[st] || []).forEach(c => { if (c.from <= day && (promised || !c.promised)) { if (c.duty) r.duty = c.duty; if (c.grant) r.grant = c.grant; used.push(c); } });
    r.used = used; return r;
  }
  // Duty, registration and other buying costs, less any grant, for a price bought on a date.
  function costsAt(o, price, date, promised) {
    const r = at(o.st, date, promised), duty = r.duty(price, o.fhb, o.isNew), grant = o.fhb ? r.grant(price, o.isNew) : 0;
    return { duty, grant, reg: regFees(price), fees: o.fees || 0, net: duty + regFees(price) + (o.fees || 0) - grant, used: r.used };
  }
  const hasPromise = st => (FUTURE[st] || []).some(c => c.promised);
  // What Budget saved about the purchase: state, first home buyer, new or established, other buying costs.
  function buyer(saved) { const v = x => +String(x == null ? '' : x).replace(/[^\d.]/g, '') || 0;
    return { st: saved.state || 'VIC', fhb: saved.fhb !== false, isNew: saved.kind === 'new', fees: saved.fees != null ? v(saved.fees) : 3000 }; }
  // Help for first home buyers in a state today: duty, grants, the 5% Deposit Scheme and living in the home.
  const $m = n => '$' + Math.round(n).toLocaleString('en-AU');
  function help(st) {
    const r = RULES[st] || RULES.VIC, caps = r.cap[0] === r.cap[1] ? `up to ${$m(r.cap[0])}` : `up to ${$m(r.cap[0])} in ${r.city} and regional centres (${$m(r.cap[1])} elsewhere)`;
    return { title: 'Help for first home buyers in ' + r.name, items: r.notes.concat([
      `<b>5% Deposit Scheme:</b> buy with a 5% deposit and no lenders mortgage insurance, ${caps}. No income limit.`,
      'You must <b>live in the home</b>, usually for 6 to 12 months from moving in. Renting out spare rooms while you live there is usually fine, but check with your lender.']) };
  }
  return { GEN, RULES, regFees, FUTURE, at, costsAt, hasPromise, buyer, help };
})();
