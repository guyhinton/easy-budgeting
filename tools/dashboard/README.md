# Outside dashboard

A Google Sheet that checks the site once a day and charts the numbers. It runs on Google, so it keeps working (and tells you) if the site itself is down.

## What it reads

`GET /app/api/admin/summary` with `Authorization: Bearer <STATS_TOKEN>` returns `{ ok, signups:{total,today,last7,last30}, budgets:{total,savedToday,saved7}, visitorsToday }` (401 if the token is wrong).

`GET https://easybudgeting.com.au/app/api/metrics?key=STATS_TOKEN` returns flat JSON:
`saved_budgets`, `budgets_saved_today`, `budgets_saved_7d`, `users`, `signups_today`, `signups_7d`,
`visitors_today`, `visitors_yesterday`, `new_visitors_yesterday`, `app_visitors_yesterday`, `date` (Sydney), `at` (UTC).
Add `&format=csv` for a header and one row (`&header=0` for the row only), which any tool can read, for example `=IMPORTDATA(...)` in Sheets.
Without the right key, or before `STATS_TOKEN` is set, the address is a plain not-found. Counts only, no emails or budget contents.

## Set up (once)

1. Skip this if the Worker already has a stats token secret. Otherwise: GitHub repo > Settings > Secrets and variables > Actions > New repository secret: name `STATS_TOKEN`, value any long random text, then re-run the deploy.
2. Open https://sheets.new, then Extensions > Apps Script. Replace the contents with `Code.gs`, and put the same key in `KEY`.
3. Choose `setup` in the function list and press Run. Allow the access Google asks for (fetch from the web, edit this sheet, send you email, run on a timer).

It then runs every morning at 7am Sydney time, adds a row to **Daily** and updates **Dashboard**. If the site can't be reached you get an email.
