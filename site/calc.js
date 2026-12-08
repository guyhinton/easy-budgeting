/* Easy Budgeting calculators: Australian resident tax for 2026-27 (same rules as the app).
   Income tax brackets 2026-27, Medicare levy 2% with the 2025-26 low-income thresholds (latest published),
   low income tax offset, and HELP compulsory repayment thresholds for 2026-27. */
window.EB_ausTax = function (income, fy) {
  if (income <= 18200) return 0;
  const r2 = fy <= 2027 ? 0.15 : 0.14, t2 = (45000 - 18200) * r2;
  if (income <= 45000) return (income - 18200) * r2;
  const t3 = t2 + (135000 - 45000) * 0.30;
  if (income <= 135000) return t2 + (income - 45000) * 0.30;
  const t4 = t3 + (190000 - 135000) * 0.37;
  if (income <= 190000) return t3 + (income - 135000) * 0.37;
  return t4 + (income - 190000) * 0.45;
}
window.EB_lito = function (i) { if (i <= 37500) return 700; if (i <= 45000) return 700 - (i - 37500) * 0.05; if (i <= 66667) return 325 - (i - 45000) * 0.015; return 0; }
window.EB_medicare = function (i) { const lo = 28011, hi = 35013; if (i <= lo) return 0; if (i < hi) return (i - lo) * 0.10; return i * 0.02; }
// HELP compulsory repayments (ATO): 2025-26 and 2026-27 marginal thresholds; later years use 2026-27 until indexed figures are published
window.EB_helpRepay = function (i, fy) {
  const t = fy >= 2027 ? [69528, 129717, 186050, 9028] : [67000, 125000, 179285, 8700];
  if (i <= t[0]) return 0; if (i <= t[1]) return (i - t[0]) * 0.15; if (i <= t[2]) return t[3] + (i - t[1]) * 0.17; return i * 0.10;
}
window.EB_takeHome = (gross, fy, help) => Math.max(0, gross - Math.max(0, EB_ausTax(gross, fy) + EB_medicare(gross) - EB_lito(gross)) - (help ? EB_helpRepay(gross, fy) : 0));
