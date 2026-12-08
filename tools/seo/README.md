# Calculator pages

`make_pages.py` builds site/take-home-pay-calculator.html, site/mortgage-stress-calculator.html and site/50-30-20-budget.html,
copying the header and footer from site/privacy.html (so edit the nav/footer there and in the other hand-made pages first).

The salary table on the take-home pay page is made first with:

    node -e "global.window=global;require('./site/calc.js');/* see git history of this README for the one-liner */"

site/calc.js holds the tax rules (2026-27). When rates change, update calc.js, app/index.html's tax section, the rates table in make_pages.py, then rebuild.
