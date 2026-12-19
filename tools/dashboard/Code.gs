// Easy Budgeting daily numbers, kept in a Google Sheet that has nothing to do with the app's own servers.
// Paste this into Extensions > Apps Script of a new Google Sheet, put your STATS_TOKEN below, then run setup() once.
// Every morning it asks easybudgeting.com.au for the day's numbers, adds a row to "Daily" and updates the charts on "Dashboard".
// If the site cannot be reached it emails you, so it doubles as an uptime check.

const KEY = 'PASTE-YOUR-STATS-KEY-HERE';
const URL_ = 'https://easybudgeting.com.au/app/api/metrics?key=';
const HOUR = 7;                       // run time each day, Sydney time
const COLS = [                        // [field from the site, column heading]
  ['date', 'Date'],
  ['saved_budgets', 'Saved budgets'],
  ['budgets_saved_today', 'Budgets saved that day'],
  ['budgets_saved_7d', 'Budgets saved, last 7 days'],
  ['users', 'Accounts'],
  ['signups_today', 'Sign-ups that day'],
  ['signups_7d', 'Sign-ups, last 7 days'],
  ['visitors_yesterday', 'Visitors (day before)'],
  ['new_visitors_yesterday', 'New visitors (day before)'],
  ['app_visitors_yesterday', 'App visitors (day before)'],
  ['at', 'Checked at (UTC)']
];

// Run once: makes the sheets, the charts and the daily timer, then takes the first reading.
function setup() {
  const ss = SpreadsheetApp.getActive();
  ss.setSpreadsheetTimeZone('Australia/Sydney');
  let daily = ss.getSheetByName('Daily') || ss.insertSheet('Daily');
  if (daily.getLastRow() === 0) {
    daily.appendRow(COLS.map(c => c[1]));
    daily.getRange(1, 1, 1, COLS.length).setFontWeight('bold');
    daily.setFrozenRows(1);
  }
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'logDaily').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('logDaily').timeBased().everyDays(1).atHour(HOUR).inTimezone('Australia/Sydney').create();
  logDaily();
  buildDashboard_();
}

// Takes today's reading. Runs every morning by itself; you can also run it by hand.
function logDaily() {
  let d;
  try {
    const r = UrlFetchApp.fetch(URL_ + encodeURIComponent(KEY), { muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw new Error('The site answered ' + r.getResponseCode() + (r.getResponseCode() === 404 ? ' (check the key matches STATS_TOKEN)' : ''));
    d = JSON.parse(r.getContentText());
  } catch (e) {
    MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'Easy Budgeting dashboard: could not get today\'s numbers', String(e && e.message || e) + '\n\n' + SpreadsheetApp.getActive().getUrl());
    throw e;
  }
  const sh = SpreadsheetApp.getActive().getSheetByName('Daily');
  const row = COLS.map(c => d[c[0]]);
  // One row per day: a second run on the same day replaces that day's row.
  const last = sh.getLastRow();
  const lastDate = last > 1 ? Utilities.formatDate(new Date(sh.getRange(last, 1).getValue()), 'Australia/Sydney', 'yyyy-MM-dd') : '';
  if (lastDate === d.date) sh.getRange(last, 1, 1, row.length).setValues([row]);
  else sh.appendRow(row);
}

function buildDashboard_() {
  const ss = SpreadsheetApp.getActive(), daily = ss.getSheetByName('Daily');
  let dash = ss.getSheetByName('Dashboard');
  if (dash) dash.getCharts().forEach(c => dash.removeChart(c)); else dash = ss.insertSheet('Dashboard', 0);
  dash.clear();
  dash.getRange('A1').setValue('Easy Budgeting').setFontSize(18).setFontWeight('bold');
  dash.getRange('A3:A6').setValues([['Saved budgets'], ['Accounts'], ['Sign-ups, last 7 days'], ['Last checked']]);
  dash.getRange('B3:B6').setFormulas([
    ['=INDEX(Daily!B:B, COUNTA(Daily!A:A))'],
    ['=INDEX(Daily!E:E, COUNTA(Daily!A:A))'],
    ['=INDEX(Daily!G:G, COUNTA(Daily!A:A))'],
    ['=INDEX(Daily!A:A, COUNTA(Daily!A:A))']
  ]);
  dash.getRange('B3:B5').setFontSize(16).setFontWeight('bold').setHorizontalAlignment('left');
  dash.getRange('B6').setNumberFormat('d mmm yyyy').setHorizontalAlignment('left');
  dash.setColumnWidth(1, 200);
  const line = (cols, title, row) => {
    let b = dash.newChart().setChartType(Charts.ChartType.LINE).addRange(daily.getRange('A:A'));
    cols.forEach(c => { b = b.addRange(daily.getRange(c + ':' + c)); });
    dash.insertChart(b.setNumHeaders(1).setPosition(row, 1, 0, 0)
      .setOption('title', title).setOption('legend', { position: 'bottom' }).setOption('width', 720).setOption('height', 300).build());
  };
  line(['B', 'E'], 'Saved budgets and accounts', 8);
  line(['C', 'F'], 'Budgets saved and sign-ups each day', 24);
  line(['H', 'I'], 'Visitors each day', 40);
}
