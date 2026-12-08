# Importing an Easy Budgeting budget into the Easy School Fees Planner

Easy Budgeting never shows these tags. Every budget line keeps its pill key (`line.pill`), and `ESP_TAGS` in `app/index.html` maps each key to where it belongs on the planner's board. Use the pill key, not the line name, because people rename lines.

| Tag | Easy Budgeting rows | Goes to (planner plan) | How |
|---|---|---|---|
| `parent1.salary` / `parent2.salary` | Person 1 / Person 2 salary | `parents[i].salary` | Gross a year = amount x pays a year (`line.gross` true). If `gross` is false the figure is take-home: put it in `board.income[i]` per year instead. |
| `housing.mortgage` | Mortgage | housing (owners) | The planner works repayments out from `mortgageBalance` and `mortgageRate`, so show the monthly figure as a check and ask for the balance and rate. |
| `housing.rent` | Rent | `household.housing` | A month (weekly x 52 / 12). Set `household.status` to `renter`. |
| `living` | Rates, utilities, phone, insurances, food, transport, childcare, health | `household.living` | Sum, as a month. |
| `other` | Holidays, gifts, dining, subscriptions, clothing, Other | `household.other` | Sum, as a month. |
| `income.line` | Bonus, rent income, dividends, interest, government payments, side income, gifts, other income | `board.lines` (max 6) | One line each; `kind` one-off for one-off rows, else recurring with `indexed` = growth is CPI. |
| `expense.line` | Loan repayments, credit card | `board.expenses` (max 8) | One line each, recurring, yearly amount. |
| `fees` | School fees | skipped | The planner works out fees from the children. Show the figure so the family can compare. |
| `savings` | Savings | skipped | The planner saves any surplus itself. |

Amounts: use the line's yearly total from the budget (all frequencies), divide by 12 for the monthly household fields. Typed-over figures (`line.over`, by month index from `budget.y`/`budget.m`) can be summed into the year they fall in.
