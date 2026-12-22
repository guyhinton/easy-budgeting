# Easy Budgeting

A free household budget board. The app lives in `app/` and is served at **easybudgeting.com.au/app/** by a Cloudflare Worker (`worker/index.js`), which also handles sign-in and saved budgets.

## What's in here

| Path | What it is |
| --- | --- |
| `app/` | The app: one `index.html`, plus the home-screen files (manifest, service worker, icons) |
| `worker/index.js` | The Worker: serves `app/`, email-code and Google sign-in, saved budgets in KV |
| `wrangler.toml` | Worker settings |
| `.github/workflows/deploy.yml` | Deploys to Cloudflare on every push to `main` |

## One-time setup

1. **Cloudflare KV namespace.** In Cloudflare, go to Storage & Databases > KV, create a namespace called `EB_KV`, and copy its ID.
2. **Cloudflare API token.** In My Profile > API Tokens, create a token from the "Edit Cloudflare Workers" template. Note your Account ID (shown on the Workers overview page).
3. **GitHub settings.** In this repository: Settings > Secrets and variables > Actions.
   - Secrets: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `EB_SESSION_SECRET` (any long random text, 40+ characters), `RESEND_API_KEY` (for emailed sign-in codes).
   - Variables: `EB_KV_ID` (the namespace ID from step 1).
4. **Run the deploy.** Actions > Deploy to Cloudflare > Run workflow (or push to `main`). The app is then at `https://easy-budgeting.<your-subdomain>.workers.dev/app/`.

## Putting it on easybudgeting.com.au

The domain is on Cloudflare, with proxied AAAA `100::` records for `@` and `www`. The Worker takes the whole of `easybudgeting.com.au` and `www.easybudgeting.com.au` (see `routes` in `wrangler.toml`): `/app/` is the app and `/` redirects to it until the landing page is built.

## Email sign-in codes

Codes are sent through Resend from `MAIL_FROM` in `wrangler.toml` (`hello@easybudgeting.com.au`). Verify the easybudgeting.com.au domain in Resend first, or change `MAIL_FROM` to a sender on a domain already verified there.

## Google sign-in (optional)

In Google Cloud Console, create an OAuth client (Web application) with this redirect URI:
`https://easybudgeting.com.au/app/api/google/callback` (and the workers.dev one while testing). Then add the variable `GOOGLE_CLIENT_ID` and the secret `GOOGLE_CLIENT_SECRET`, and deploy again. The Google button appears once both are set.

## "Buy, rent or wait?" guidance (optional)

First Home's When to buy page can ask Claude to weigh the page's figures against the latest headlines (`worker/guide.js`). Add the GitHub secret `ANTHROPIC_API_KEY` (from the Claude Console), then deploy again (Actions > Deploy to Cloudflare > Run workflow): the deploy copies it to Cloudflare, so it doesn't need adding there. Without it the box stays hidden. Do the same after changing the key. **Check the AI guidance** (Actions) asks for one real answer from made-up figures whenever this code changes, and can be run by hand. Each answer costs a few cents, so people get 5 a day and the site stops at 100 a day (Worker variable `GUIDE_DAILY_MAX`). Set a monthly spend limit in the Console too.

## Apple sign-in

Planned once an Apple Developer membership is in place.

## Costs

Workers KV's free plan allows 1,000 writes a day. The app saves a budget 2.5 seconds after the last change, so each editing session uses a handful of writes. Move to the Workers paid plan (about US$5 a month) when traffic grows.
