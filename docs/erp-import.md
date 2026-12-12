# Importing an Easy Budgeting budget into the Easy Retirement Planner

Same pull as the School Fees Planner (see `esp-import.md` and `esp-import-for-planner.md`), with `connect=erp`.

1. The planner sends the person to
   `https://easybudgeting.com.au/app/?connect=erp&state=<random>&return=<planner page>`.
   The return address must be on `easyretirementplanner.com.au` or `www.easyretirementplanner.com.au` (https). Anything else is ignored.
2. They sign in if needed, then see "Send your budget to Easy Retirement Planner?" and press Send or Cancel.
3. They come back to `return` with `?eb_code=…&state=…`, or `?eb_error=cancelled|none&state=…`. Check `state` matches what you sent.
4. The planner page calls `GET https://easybudgeting.com.au/app/api/export/redeem?code=<eb_code>` from the browser. It works once, for 10 minutes.

## The code is tied to the planner that asked

The worker stores which planner asked (`esp` or `erp`) with the code. On redeem:

- From an Easy Retirement Planner origin: CORS header and the budget.
- From any other origin (including the School Fees Planner): 403 "This link is for another planner", and the code stays unused.
- With no Origin header (a call from the planner's own server): the budget, as before.
- Expired or used: 404 "This link has expired or was already used…".

For testing on another origin, add it to the worker variable `ERP_ORIGINS` (comma separated).

## Payload

Identical to the School Fees import (`v: 1`, `source: 'easybudgeting'`, `name`, `start`, `months`, `assumptions`, `lines`, `yearlyByTag`). Two things to know when turning it into retirement spending:

- **`yearly` is always a full year.** For budgets shorter than 12 months it is scaled up (first N months x 12/N). One-off rows (`oneoff: true`) are the actual amount, not scaled, and are left out of `yearlyByTag`.
- **Loans and credit cards count as regular spending.** They carry tag `expense.line` and are included in the yearly spending total. If the planner wants retirement spending without debt repayments (or without `housing.mortgage`, `fees`, `savings`), subtract those tags from the total.

A simple retirement spending figure: sum of `yearly` for `type: 'exp'` lines where `oneoff` is false, minus `fees` and `savings` if you don't want them carried into retirement.
