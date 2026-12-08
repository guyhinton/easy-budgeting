# Easy Budgeting → Easy School Fees Planner import (planner side)

Paste this into the planner project and ask it to fit the code into the new-plan wizard. Easy Budgeting's side is already built.

## How it works (a pull, started from the planner)
1. In the new-plan wizard, a button "Bring in my Easy Budgeting budget" calls `ebStartImport()`. That sends the person to `https://easybudgeting.com.au/app/?connect=esp&state=…&return=…`.
2. Easy Budgeting shows "Send your budget to Easy School Fees Planner?" with a short summary. Their budget there is untouched.
3. If they agree, they come back to the return address with `?eb_code=…&state=…`. If they cancel, or have no budget, it's `?eb_error=cancelled|none&state=…`.
4. On load, the wizard calls `ebFinishImport()`. It checks the state, fetches the budget once from `GET https://easybudgeting.com.au/app/api/export/redeem?code=…` (CORS allowed for easyschoolfeesplanner.com.au and www. only), and returns `{ budget }` or `{ error }`.
5. `ebToPlan(budget, plan)` copies it into the plan. Show `plan._ebNotes` to the person (for example, "enter your loan balance and rate").

The code works once, for 10 minutes. The return address must be on easyschoolfeesplanner.com.au. To test on another address, such as a workers.dev preview, ask for that origin to be added to Easy Budgeting's `ESP_ORIGINS` setting.

## What arrives (`budget`)
`{ v: 1, source: 'easybudgeting', name, start: { y, m }, months, assumptions: { cpi, pay }, lines: [...], yearlyByTag: { tag: dollars a year } }`

Each line has: `name`, `pill` (fixed row type), `tag` (where it goes, see below), `type` (`inc` or `exp`), `freq`, `amount`, `growth` (`flat`, `cpi` or `pay`), `oneoff`, `start` and `end` (`YYYY-MM`), `yearly` (dollars over the first 12 months), `monthly[12]`. Salary rows also have `gross`, `help` and `salaryYear`.

| Tag | Goes to |
|---|---|
| `parent1.salary`, `parent2.salary` | `parents[i].salary` (gross a year). Take-home figures go to `board.income[i][year]`. |
| `housing.rent` | `household.housing` (a month), status `renter` |
| `housing.mortgage` | Status `owner`; a note asks for the loan balance and rate |
| `living` | `household.living` (a month) |
| `other` | `household.other` (a month) |
| `income.line` | `board.lines` (max 6) |
| `expense.line` | `board.expenses` (max 8) |
| `fees` | Not copied; a note gives the figure to compare |
| `savings` | Not copied |

## Things for the planner project to check
- The new-plan wizard's own fields and defaults (`SFP_DEFAULTS`), so imported values aren't overwritten later in the wizard.
- Where the wizard should show `_ebNotes`.
- Whether parent pay-rise month and other fields need setting.
- That `sessionStorage` survives the round trip in the planner's setup (same tab, so it should).

## Code
```js
// Easy Budgeting import for the Easy School Fees Planner (paste into the planner and adapt).
// Flow (a pull, started from the planner's new-plan wizard):
//   1. ebStartImport() sends the person to Easy Budgeting with a return address and a random state.
//   2. Easy Budgeting shows "Send your budget to Easy School Fees Planner?" and, if they agree, returns them to
//      the return address with ?eb_code=<one-time code>&state=<state>   (or ?eb_error=cancelled|none&state=…).
//   3. ebFinishImport() checks the state, fetches the budget once from Easy Budgeting and returns it.
//   4. ebToPlan(budget, plan) copies it into a plan object (the planner's own shape, see SFP_DEFAULTS).
// The code works once, for 10 minutes. Only easyschoolfeesplanner.com.au (and www.) may receive or read codes;
// for testing on another address, ask for it to be added to Easy Budgeting's ESP_ORIGINS setting.

const EB_ORIGIN = 'https://easybudgeting.com.au';

function ebStartImport(returnPath) {
  const state = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');
  sessionStorage.setItem('sfp.ebState', state);
  const ret = location.origin + (returnPath || location.pathname);
  location.href = `${EB_ORIGIN}/app/?connect=esp&state=${state}&return=${encodeURIComponent(ret)}`;
}

// Call on page load. Returns null when this load is not a return from Easy Budgeting,
// { error } when the person cancelled or something failed, or { budget } on success. Cleans the address bar.
async function ebFinishImport() {
  const q = new URLSearchParams(location.search), code = q.get('eb_code'), err = q.get('eb_error'), state = q.get('state');
  if (!code && !err) return null;
  const want = sessionStorage.getItem('sfp.ebState'); sessionStorage.removeItem('sfp.ebState');
  ['eb_code', 'eb_error', 'state'].forEach(k => q.delete(k));
  history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash);
  if (!want || state !== want) return { error: 'That import did not start in this browser. Please start again.' };
  if (err) return { error: err === 'none' ? 'There was no budget to bring across.' : 'Import cancelled.' };
  try {
    const r = await fetch(`${EB_ORIGIN}/app/api/export/redeem?code=${encodeURIComponent(code)}`);
    const j = await r.json();
    if (!j.ok) return { error: j.error || 'The import did not work. Please try again.' };
    return { budget: j.budget };
  } catch (e) { return { error: 'Could not reach Easy Budgeting. Check your connection and try again.' }; }
}

// Copies an Easy Budgeting budget into a planner plan (mutates and returns plan).
// budget.lines[] each have: name, pill, tag, type ('inc'|'exp'), freq, amount, growth ('flat'|'cpi'|'pay'), oneoff, start ('YYYY-MM'), end,
// yearly (first 12 months, dollars), monthly[12]; salary rows also have gross, help, salaryYear (gross or take-home a year).
// Returns notes[] (things to tell the person) on plan._ebNotes.
function ebToPlan(budget, plan) {
  const notes = [], H = plan.household = Object.assign({}, plan.household);
  const board = plan.board = Object.assign({ option: 0, income: [{}, {}], extra: {}, living: {}, lines: [], expenses: [] }, plan.board);
  board.lines = (board.lines || []).slice(); board.expenses = (board.expenses || []).slice();
  const L = budget.lines || [], sum = tag => L.filter(l => l.tag === tag && !l.oneoff).reduce((x, l) => x + l.yearly, 0);
  const startY = budget.start && budget.start.y || new Date().getFullYear(), yearOf = s => +String(s || '').slice(0, 4) || startY;
  if (budget.assumptions && budget.assumptions.cpi > 0) H.costGrowth = budget.assumptions.cpi;

  // Salaries: Person 1 and 2 become Parent 1 and 2.
  ['parent1.salary', 'parent2.salary'].forEach((tag, i) => {
    const rows = L.filter(l => l.tag === tag); if (!rows.length || !plan.parents || !plan.parents[i]) return;
    const p = plan.parents[i] = Object.assign({}, plan.parents[i], { on: true });
    const gross = rows.filter(r => r.gross !== false).reduce((x, r) => x + (r.salaryYear || 0), 0);
    const takeHome = rows.filter(r => r.gross === false).reduce((x, r) => x + (r.yearly || 0), 0);
    if (gross) p.salary = gross;
    if (budget.assumptions && budget.assumptions.pay >= 0) p.salaryGrow = budget.assumptions.pay;
    if (takeHome) { board.income[i] = Object.assign({}, board.income[i], { [startY]: takeHome }); notes.push(`${p.label || 'Parent ' + (i + 1)}'s pay came across as take-home pay, so it is typed into ${startY} on the board.`); }
  });

  // Housing: rent goes straight in; a mortgage is worked out by the planner from the loan, so ask for balance and rate.
  const rent = sum('housing.rent'), mort = sum('housing.mortgage');
  if (rent && !mort) { H.status = H.status === 'first' ? 'first' : 'renter'; H.housing = Math.round(rent / 12); }
  if (mort) { H.status = 'owner'; notes.push(`Mortgage repayments in your budget: about $${Math.round(mort / 12).toLocaleString('en-AU')} a month. Enter the loan balance and rate so the planner can work them out.`); }

  // Monthly living and other costs.
  const living = sum('living'), other = sum('other');
  if (living) H.living = Math.round(living / 12);
  if (other) H.other = Math.round(other / 12);

  // Income lines (max 6 on the board) and expense lines (max 8).
  const toLine = l => ({ name: String(l.name).slice(0, 40), kind: l.oneoff ? 'oneoff' : 'recurring', amount: Math.round(l.oneoff ? l.amount : l.yearly), from: yearOf(l.start), to: l.end ? yearOf(l.end) : 0, indexed: l.growth === 'cpi' || l.growth === 'pay', amounts: {} });
  L.filter(l => l.tag === 'income.line' && l.yearly > 0).forEach(l => { if (board.lines.length < 6) board.lines.push(toLine(l)); else notes.push(`No room on the board for the income line "${l.name}".`); });
  L.filter(l => l.tag === 'expense.line' && l.yearly > 0).forEach(l => { if (board.expenses.length < 8) board.expenses.push(toLine(l)); else notes.push(`No room on the board for the expense line "${l.name}".`); });

  // School fees and savings are worked out by the planner itself.
  const fees = sum('fees'); if (fees) notes.push(`Your budget had $${fees.toLocaleString('en-AU')} a year for school fees. The planner works fees out from each child's school, so compare it with the plan.`);
  if (budget.name && !plan.name) plan.name = budget.name;
  plan._ebNotes = notes;
  return plan;
}
```
