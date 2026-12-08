"""Builds the calculator pages in site/ from the shared shell of site/privacy.html.
Run from the repo root: python3 tools/seo/make_pages.py  (needs /tmp/saltable.html from the node one-liner in README)."""
import pathlib, json, re
root = pathlib.Path('site')
shell = (root / 'privacy.html').read_text()
head = shell.split('<title>', 1)[0]
rest = shell.split('</head>', 1)[1]
nav = rest[:rest.index('<main')]
foot = rest[rest.index('</main>') + len('</main>'):]

def page(slug, title, desc, ogtitle, h1, crumbs, faq, body, script):
    url = 'https://easybudgeting.com.au/' + slug
    ld = [{"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "Home", "item": "https://easybudgeting.com.au/"},
        {"@type": "ListItem", "position": 2, "name": crumbs, "item": url}]}]
    if faq:
        ld.append({"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
            {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": re.sub('<[^>]+>', '', a)}} for q, a in faq]})
    faq_html = ''
    if faq:
        faq_html = '<h2>Questions</h2><div class="faq">' + ''.join(f'<details><summary>{q}</summary><p>{a}</p></details>' for q, a in faq) + '</div>'
    html = (head + f'''<title>{title}</title>
<meta name="description" content="{desc}">
<link rel="canonical" href="{url}">
<meta property="og:url" content="{url}">
<meta property="og:title" content="{ogtitle}">
<meta property="og:description" content="{desc}">
<meta name="twitter:title" content="{ogtitle}">
<meta name="twitter:description" content="{desc}">
<script type="application/ld+json">{json.dumps(ld if len(ld) > 1 else ld[0], separators=(',', ':'))}</script>
</head>''' + nav + f'''<main class="article calc">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › {crumbs}</nav>
  <h1>{h1}</h1>
{body}
{faq_html}
  <div class="cta-box"><b>Turn this into a budget</b><p>Easy Budgeting lays out your income and every bill month by month, so you can see the tight months coming. It's free.</p><a class="btn" href="/app/">Build my budget</a></div>
  <p class="meta" style="margin-top:28px">General information only, not financial advice. Figures are estimates.</p>
</main>''' + foot)
    html = html.replace('</body>', script + '\n</body>') if script else html
    (root / (slug + '.html')).write_text(html)

money = "const $m = n => '$' + Math.round(n).toLocaleString('en-AU');"

# 1. Take-home pay calculator
sal = pathlib.Path('/tmp/saltable.html').read_text()
page('take-home-pay-calculator',
  'Take-home pay calculator Australia 2026-27 | Easy Budgeting',
  'Work out your take-home pay after tax, the Medicare levy and HELP for 2026-27. Weekly, fortnightly, monthly and yearly, using current ATO rates. Free.',
  'Take-home pay calculator (2026-27)', 'Take-home pay calculator', 'Take-home pay calculator',
  [('Does the salary include super?', 'No. Enter your salary before tax and not counting the super your employer pays on top. If your package includes super, take the super out first.'),
   ('Why is my payslip slightly different?', 'Employers withhold tax using ATO tax tables that round each pay, and things like salary sacrifice, allowances, other tax offsets or a tax-free threshold claimed elsewhere all change the figure. Over a full year, your tax return evens it out.'),
   ('Which tax year does this use?', 'The 2026-27 financial year, from 1 July 2026 to 30 June 2027. The second tax rate is 15% this year and is legislated to fall to 14% from 1 July 2027.'),
   ('Does it include the Medicare levy surcharge?', 'No. The surcharge only applies to higher earners without private hospital cover. This calculator includes the standard 2% Medicare levy.'),
   ('Is this for residents only?', 'Yes. It uses Australian resident tax rates and assumes you claim the tax-free threshold with one employer.')],
  '''  <p class="meta">For Australian residents, 2026-27 tax year (from 1 July 2026). Includes income tax, the Medicare levy, the low income tax offset and HELP repayments.</p>
  <div class="calcbox">
    <div class="row2">
      <label class="fl"><span>Your salary before tax</span><input id="amt" type="number" inputmode="decimal" min="0" step="any" value="85000"></label>
      <label class="fl"><span>Paid</span><select id="per"><option value="1">a year</option><option value="12">a month</option><option value="26">a fortnight</option><option value="52">a week</option></select></label>
    </div>
    <label class="tick"><input id="help" type="checkbox"> I have a HELP (student) debt</label>
    <div class="result"><span>Your take-home pay</span><b id="r-main">$0</b><small id="r-sub"></small></div>
    <div class="scroll"><table class="rt"><thead><tr><th></th><th>Week</th><th>Fortnight</th><th>Month</th><th>Year</th></tr></thead><tbody id="r-tbl"></tbody></table></div>
  </div>

  <h2>How your take-home pay is worked out</h2>
  <p>Take-home pay is your salary less income tax, the Medicare levy and, if you have a student loan, your HELP repayment. Lower earners also get the low income tax offset, which reduces the tax they pay.</p>
  <h3>Income tax rates for 2026-27</h3>
  <table><thead><tr><th>Taxable income</th><th>Tax on this income</th></tr></thead><tbody>
    <tr><td>$0 to $18,200</td><td>Nil</td></tr>
    <tr><td>$18,201 to $45,000</td><td>15c for each $1 over $18,200</td></tr>
    <tr><td>$45,001 to $135,000</td><td>$4,020 plus 30c for each $1 over $45,000</td></tr>
    <tr><td>$135,001 to $190,000</td><td>$31,020 plus 37c for each $1 over $135,000</td></tr>
    <tr><td>$190,001 and over</td><td>$51,370 plus 45c for each $1 over $190,000</td></tr>
  </tbody></table>
  <p>On top of this, most people pay the Medicare levy of 2% of taxable income. People on low incomes pay less or none.</p>

  <h2>Take-home pay for common salaries</h2>
  <p>After income tax and the Medicare levy, without a HELP debt, for 2026-27.</p>
  <div class="scroll"><table class="num"><thead><tr><th>Salary</th><th>Per year</th><th>Per month</th><th>Per fortnight</th><th>Per week</th></tr></thead><tbody>
''' + sal + '''
  </tbody></table></div>''',
  '<script src="/calc.js"></script>\n<script>\n{\n  ' + money + '''
  const amt = document.getElementById('amt'), per = document.getElementById('per'), help = document.getElementById('help');
  function run() {
    const g = Math.max(0, (+amt.value || 0) * +per.value), th = EB_takeHome(g, 2027, help.checked);
    const tax = Math.max(0, EB_ausTax(g, 2027) - EB_lito(g)), med = EB_medicare(g), hp = help.checked ? EB_helpRepay(g, 2027) : 0;
    const p = +per.value, name = { 1: 'a year', 12: 'a month', 26: 'a fortnight', 52: 'a week' }[p];
    document.getElementById('r-main').textContent = $m(th / p) + ' ' + name;
    document.getElementById('r-sub').textContent = g ? 'You keep ' + Math.round(th / g * 100) + '% of your pay.' : '';
    const row = (l, v, c) => `<tr${c ? ' class="' + c + '"' : ''}><th>${l}</th>${[52, 26, 12, 1].map(d => `<td>${$m(v / d)}</td>`).join('')}</tr>`;
    document.getElementById('r-tbl').innerHTML = row('Salary', g) + row('Income tax', tax) + row('Medicare levy', med) + (help.checked ? row('HELP repayment', hp) : '') + row('Take-home pay', th, 'tot');
  }
  [amt, per, help].forEach(e => e.addEventListener('input', run)); run();
}
</script>''')

# 2. Mortgage stress calculator
page('mortgage-stress-calculator',
  'Mortgage stress calculator Australia: are you over 30%? | Easy Budgeting',
  'See what share of your take-home pay goes on your mortgage. Work out repayments from your loan, interest rate and term, and check it against the 30% rule. Free.',
  'Mortgage stress calculator', 'Mortgage stress calculator', 'Mortgage stress calculator',
  [('What is mortgage stress?', 'A household is usually said to be in mortgage stress when its home loan repayments take more than 30% of its income. It is a rule of thumb, not a hard line, but it is widely used by researchers and lenders as a warning sign.'),
   ('Should I use income before or after tax?', 'Researchers use both, which is why figures in the news differ. Using take-home pay, as this calculator does, gives the stricter and more practical picture because it is the money you actually have to pay the loan from.'),
   ('What can I do if I am over 30%?', 'Options include asking your lender for a better rate, refinancing, making sure your offset account is working for you, cutting other spending, or speaking to a free financial counsellor on the National Debt Helpline (1800 007 007).'),
   ('Does this include rates and insurance?', 'No, just the loan repayment. Council rates, insurance and maintenance come on top, which is one reason staying well under 30% helps.')],
  '''  <p class="meta">Find out what share of your household's take-home pay goes on your home loan.</p>
  <div class="calcbox">
    <h3 style="margin-top:0">Your home loan</h3>
    <div class="row3">
      <label class="fl"><span>Loan amount</span><input id="loan" type="number" inputmode="decimal" min="0" step="any" value="600000"></label>
      <label class="fl"><span>Interest rate (% a year)</span><input id="rate" type="number" inputmode="decimal" min="0" step="0.01" value="6.0"></label>
      <label class="fl"><span>Years left</span><input id="yrs" type="number" inputmode="numeric" min="1" max="40" value="30"></label>
    </div>
    <label class="fl"><span>Or type your monthly repayment instead</span><input id="rep" type="number" inputmode="decimal" min="0" step="any" placeholder="Worked out from the loan"></label>
    <h3>Your household's income</h3>
    <div class="row2">
      <label class="fl"><span>Salary 1 before tax (a year)</span><input id="s1" type="number" inputmode="decimal" min="0" step="any" value="110000"></label>
      <label class="fl"><span>Salary 2 before tax (a year)</span><input id="s2" type="number" inputmode="decimal" min="0" step="any" value="60000"></label>
    </div>
    <div class="result"><span>Your mortgage takes</span><b id="r-pct">0%</b><small id="r-sub"></small></div>
    <div class="meter" aria-hidden="true"><i id="r-bar"></i><em style="left:30%"></em></div>
    <p id="r-note" class="verdict"></p>
  </div>

  <h2>What counts as mortgage stress?</h2>
  <p>The most common rule of thumb in Australia is that a household is in mortgage stress when repayments take more than <b>30% of its income</b>. Above 40%, many people find it very hard to keep up with other bills or cope with a rate rise.</p>
  <ul>
    <li><b>Under 25%:</b> comfortable for most households, with room for rate rises.</li>
    <li><b>25% to 30%:</b> manageable, but keep an eye on rates and other spending.</li>
    <li><b>30% to 40%:</b> mortgage stress. A budget helps you find the tight months early.</li>
    <li><b>Over 40%:</b> severe stress. Consider talking to your lender or a free financial counsellor.</li>
  </ul>
  <h2>How the repayment is worked out</h2>
  <p>The calculator uses a standard principal and interest loan with monthly repayments. Take-home pay for each salary uses 2026-27 Australian tax rates, including the Medicare levy. See the <a href="/take-home-pay-calculator">take-home pay calculator</a> for the detail.</p>''',
  '<script src="/calc.js"></script>\n<script>\n{\n  ' + money + '''
  const g = id => document.getElementById(id), num = id => Math.max(0, +g(id).value || 0);
  function run() {
    const P = num('loan'), r = num('rate') / 100 / 12, n = Math.max(1, num('yrs')) * 12;
    const calc = P ? (r ? P * r / (1 - Math.pow(1 + r, -n)) : P / n) : 0, rep = num('rep') || calc;
    const inc = (EB_takeHome(num('s1'), 2027, false) + EB_takeHome(num('s2'), 2027, false)) / 12;
    const pct = inc ? rep / inc * 100 : 0;
    g('r-pct').textContent = inc ? Math.round(pct) + '%' : '-';
    g('r-sub').textContent = `${$m(rep)} a month of ${$m(inc)} take-home pay`;
    g('r-bar').style.width = Math.min(100, pct) + '%';
    g('r-bar').className = pct > 40 ? 'sev' : pct > 30 ? 'bad' : pct > 25 ? 'mid' : 'ok';
    g('r-note').textContent = !inc ? 'Add your household income to see the result.' : pct > 40 ? 'Severe mortgage stress. It may be worth talking to your lender or a free financial counsellor (1800 007 007).' : pct > 30 ? 'Mortgage stress: above the 30% rule of thumb. A month-by-month budget helps you see the tight months coming.' : pct > 25 ? 'Manageable, but close to the 30% line. Check how a rate rise would affect you.' : 'Comfortable: well under the 30% rule of thumb.';
    g('rep').placeholder = calc ? 'Worked out: ' + $m(calc) + ' a month' : 'Worked out from the loan';
  }
  document.querySelectorAll('.calcbox input').forEach(e => e.addEventListener('input', run)); run();
}
</script>''')

# 3. 50/30/20 budget
page('50-30-20-budget',
  '50/30/20 budget calculator and guide (Australia) | Easy Budgeting',
  'Split your take-home pay into needs, wants and savings with the 50/30/20 rule. Free calculator, Australian examples, and when the rule does not fit.',
  'The 50/30/20 budget rule, with a calculator', 'The 50/30/20 budget rule', '50/30/20 budget',
  [('Is 50/30/20 based on income before or after tax?', 'After tax. Use your take-home pay, the amount that lands in your bank account.'),
   ('Does super count as savings?', 'No. Your employer pays super on top of your salary, so it is not part of the 20%. Extra voluntary super contributions from your take-home pay can count.'),
   ('What if my rent or mortgage alone is more than 50%?', 'That is common in Australian cities. Try 60/20/20 or 70/20/10 for a while, and look at what is fixed and what could change, such as insurance, energy plans or a cheaper phone plan.'),
   ('Is paying off a credit card a need or savings?', 'The minimum repayment is a need. Anything extra you pay to clear the debt faster counts toward the 20%.')],
  '''  <p class="meta">A simple way to split your take-home pay: 50% on needs, 30% on wants and 20% on savings and paying down debt.</p>
  <div class="calcbox">
    <div class="row2">
      <label class="fl"><span>Your take-home pay</span><input id="amt" type="number" inputmode="decimal" min="0" step="any" value="6000"></label>
      <label class="fl"><span>Per</span><select id="per"><option value="12">month</option><option value="26">fortnight</option><option value="52">week</option><option value="1">year</option></select></label>
    </div>
    <p class="note2">Only know your salary before tax? Use the <a href="/take-home-pay-calculator">take-home pay calculator</a> first.</p>
    <div class="split" id="split"></div>
  </div>

  <h2>What goes in each bucket</h2>
  <h3>50% needs</h3>
  <p>Things you must pay to live and work: rent or mortgage, groceries, electricity, gas and water, insurance, transport to work, childcare, phone and internet, and minimum loan repayments.</p>
  <h3>30% wants</h3>
  <p>Things that make life better but you could cut back on: eating out and takeaway, streaming and subscriptions, holidays, hobbies, new clothes beyond the basics, and upgrades.</p>
  <h3>20% savings and debt</h3>
  <p>Building an emergency fund, saving for a home deposit or a car, extra repayments on your mortgage or credit card, and investing.</p>

  <h2>Does 50/30/20 work in Australia?</h2>
  <p>It's a good starting point, but housing costs in Sydney, Melbourne and Brisbane often push needs well past 50%. If that's you, don't give up on the idea. Adjust the split to something realistic, such as 60/20/20, and aim to move toward 50/30/20 as your income grows or your costs fall.</p>
  <p>The rule also treats every month the same, while real bills don't arrive evenly. Car registration, insurance and quarterly energy bills can make some months much tighter. A <a href="/how-to-build-a-budget">month-by-month budget</a> shows you those months in advance.</p>''',
  '<script>\n{\n  ' + money + '''
  const amt = document.getElementById('amt'), per = document.getElementById('per');
  const B = [['Needs', 0.5, 'Rent or mortgage, groceries, bills, transport, insurance', 'n'], ['Wants', 0.3, 'Eating out, subscriptions, holidays, hobbies', 'w'], ['Savings and debt', 0.2, 'Emergency fund, deposit, extra repayments', 's']];
  function run() {
    const v = Math.max(0, +amt.value || 0), lbl = { 12: 'a month', 26: 'a fortnight', 52: 'a week', 1: 'a year' }[per.value];
    document.getElementById('split').innerHTML = B.map(([t, f, d, c]) => `<div class="bk ${c}"><span>${Math.round(f * 100)}% ${t}</span><b>${$m(v * f)}</b><small>${lbl}</small><p>${d}</p></div>`).join('');
  }
  [amt, per].forEach(e => e.addEventListener('input', run)); run();
}
</script>''')
print('ok')
