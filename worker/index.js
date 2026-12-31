import ADMIN_PAGE from './admin.html';   // bundled into the Worker as text, so it is never a public file
import { cleanFigures, guidance, PRICE } from './guide.js';
import { cleanHome, homePlan } from './homeplan.js';
export { VisitCounter } from './counter.js';
// Easy Budgeting Worker: serves the landing pages at /, the app at /app/ and its API at /app/api/.
// Modelled on the Easy School Fees Planner Worker (sign-in codes, guess limits, signed tokens), without Stripe, trials or AI.
//
// API (all JSON, same origin; changes need the header X-EB: 1):
//   GET  /app/api/config          which sign-in methods are switched on
//   POST /app/api/code/request    { email }          emails a 6-digit sign-in code (10 minutes, 5 tries, one use)
//   POST /app/api/code/verify     { email, code }    signs in: sets the session cookie
//   GET  /app/api/google/start    redirects to Google sign-in (needs GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET)
//   GET  /app/api/google/callback back from Google: signs in, then returns to /app/
//   GET  /app/api/me              { email } when signed in
//   POST /app/api/signout
//   GET  /app/api/budget?id=      { budget, savedAt } (budget is null when none is saved yet). No id (or id=main) is the account's first budget;
//                                 an id from /budgets is one of its other budgets (gone: true if it was deleted)
//   PUT  /app/api/budget          { budget, base, id }   saves; 409 with the saved copy if another device saved since `base`. A new id starts another budget
//   GET  /app/api/budgets         { list: [{ id, name, savedAt, n }] }  every budget in the account, the first budget first
//   DELETE /app/api/budget?id=    deletes one of the other budgets (never the first one, which First Home and a partner share)
//   POST /app/api/account/delete  deletes the account and its saved budget (and unlinks any partner)
//   GET  /app/api/rate          average new owner-occupier variable home loan rate (RBA F6 FLRHOFVA, checked daily, KV rate:oo2)
//   GET  /app/api/market?st=     latest housing market headlines (Google News RSS, cached 6h in KV mkt:<state>) for First Home's When to buy page
//   POST /app/api/guide          signed in: { figures } (numbers only) in, a short buy, rent or wait conclusion out, from Claude (needs ANTHROPIC_API_KEY; worker/guide.js)
//   POST /app/api/guide/home     signed in: { home } (listing text and details of one home) in, live in it, renovate or rebuild out (worker/homeplan.js)
//   GET  /app/api/geo?q=         an address's latitude/longitude (Nominatim, cached in KV geo:<hash>), for the First Home map
//   GET  /app/api/listing?url=    signed in: the listing a Domain alert email's tracking link leads to. We never read the listing pages themselves
//   GET|PUT /app/api/firsthome    the first home buyer pages' own data (afford, wants, alerts, inspect), so it follows them across devices.
//                                 Shared with a joined partner (planOwner: needs First Home Plus once it's on sale): both read and write the owner's record (firsthome:<owner uid>), last save wins;
//                                 fk names the record, and a PUT from a device still on the other record gets 409 moved with the right copy.
//                                 Email to homes@ (email(), Cloudflare Email Routing) adds listing links to inspect.inbox of that same record;
//                                 inspect.remind keeps a fhremind:<record uid> marker for the Friday inspection email (scheduled(), cron in wrangler.toml),
//                                 sent to the owner and a joined partner
//   POST /app/api/firsthome/bought { addr, settle }  "We bought it!": a congratulations email to the plan's owner and joined partner, once per address
//   GET  /app/api/partner/invite?t=  who sent an invite and to whom (public: the token is the secret)
//   POST /app/api/partner/invite  { email }  emails a partner a join link (14 days); one partner per budget
//   POST /app/api/partner/accept  { token }  joins the inviter's budget (must be signed in with the invited email)
//   POST /app/api/partner/stop    owner: cancel invite / stop sharing; partner: leave. Everyone keeps their own budget.
//   POST /app/api/congrats        once per person: well-done email when their first budget is complete
//   POST /app/api/export/code    { payload, ret, state, app }  one-time code (10 minutes) for a planner: app 'esp' (School Fees, default) or 'erp' (Retirement); ret must be that planner's address
//   GET  /app/api/export/redeem?code=  the planner that asked fetches the budget summary once (CORS only for that planner's origins)
//   POST /app/api/hit             one-a-day new/returning device count (no IDs)
//   GET  /app/api/admin/stats     daily device counts, owner only
//   GET  /app/api/admin/summary   sign-up, budget and visitor counts for an outside monitor (Authorization: Bearer <stats token>)
//   GET  /app/api/metrics?key=    the same numbers flat, &format=csv for one CSV row (stats token as key or Bearer)
//   GET  /app/api/admin/users     sign-up list, only for emails in ADMIN_EMAILS (page: /app/admin, served only to them)
//
// Bindings and settings
//   KV namespace binding  EB_KV
//   Durable Object        VISITS (VisitCounter in counter.js): adds up the daily visit counts
//   Assets binding        ASSETS (the app folder, see wrangler.toml)
//   Secrets               SESSION_SECRET (long random text), RESEND_API_KEY, GOOGLE_CLIENT_SECRET (optional),
//                         STATS_TOKEN (or STATS_KEY etc., see STATS_TOKEN_NAMES): switches on the monitor/dashboard numbers
//                         ANTHROPIC_API_KEY (optional): switches on First Home's "Buy, rent or wait?" guidance; each one costs a few cents
//   Variables             GUIDE_DAILY_MAX (optional: most guidance answers a day across everyone, default 100), MAIL_FROM (a sender on a domain verified in Resend), GOOGLE_CLIENT_ID (optional),
//                         ESP_ORIGINS, ERP_ORIGINS (optional extra planner origins for testing, e.g. https://x.workers.dev)
//                         ADMIN_EMAILS (who may see the sign-up list), NOTIFY_TO (gets an email per new sign-up; default hello@)
//
// KV records: user:<email> { uid, email, created, via }, budget:<uid> { budget, savedAt } (the first budget),
//   budgetx:<uid>:<id> { budget, savedAt } (other budgets), budgets:<uid> { list: [{ id, name, s, n }] } (index of the other budgets), code:<email> (10 minutes), invite:<token> (14 days), xp:<code> (planner import, 10 minutes), rl:<kind>:<key> (guess limits), gd:<day> (AI answers and tokens), plus:<uid> { e, p, t } (asked to hear when First Home Plus opens; plus:e:<hash of the email> without an account), pass:<email> (First Home Plus given free), fhtry:<uid> (used their one free Renovate or rebuild)

const COOKIE = 'eb_s', SESSION_DAYS = 30, CODE_MINUTES = 10, CODE_TRIES = 5, BUDGET_MAX = 300000;
const json = (o, status = 200, headers = {}) => new Response(JSON.stringify(o), { status, headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, headers) });
const enc = new TextEncoder();
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function hmac(secret, msg) { const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return b64u(await crypto.subtle.sign('HMAC', k, enc.encode(msg))); }
async function sha(msg) { return b64u(await crypto.subtle.digest('SHA-256', enc.encode(msg))); }
function same(a, b) { a = String(a); b = String(b); if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
function normEmail(e) { const s = String(e || '').trim().toLowerCase(); return /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/.test(s) ? s : ''; }
function cookies(req) { const o = {}; (req.headers.get('Cookie') || '').split(';').forEach(p => { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i).trim()] = p.slice(i + 1).trim(); }); return o; }
const ip = req => req.headers.get('CF-Connecting-IP') || 'unknown';

async function makeSession(env, user) {
  const payload = b64u(enc.encode(JSON.stringify({ uid: user.uid, email: user.email, exp: Date.now() + SESSION_DAYS * 864e5 })));
  return `${COOKIE}=${payload}.${await hmac(env.SESSION_SECRET, 'session:' + payload)}; Path=/app; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}`;
}
async function readSession(env, req) {
  const v = cookies(req)[COOKIE]; if (!v || !env.SESSION_SECRET) return null;
  const [payload, sig] = v.split('.'); if (!payload || !sig || !same(sig, await hmac(env.SESSION_SECRET, 'session:' + payload))) return null;
  try { const s = JSON.parse(new TextDecoder().decode(unb64u(payload))); return s && s.exp > Date.now() ? s : null; } catch (e) { return null; }
}
const clearCookie = `${COOKIE}=; Path=/app; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

// Guess limits: at most `max` events per `ttl` seconds for this key (KV's shortest expiry is 60 seconds)
async function limited(env, kind, key, max, ttl) {
  const k = `rl:${kind}:${key}`, n = parseInt(await env.EB_KV.get(k), 10) || 0;
  if (n >= max) return true;
  await env.EB_KV.put(k, String(n + 1), { expirationTtl: Math.max(60, ttl) });
  return false;
}
// The same limit for signed-in saving and lookups, counted in this Worker's memory instead of KV: a KV count costs one write per save,
// and the free plan allows 1,000 writes a day. Each running copy of the Worker counts for itself, so the limit is approximate.
const recent = new Map();
function limitedHere(kind, key, max, ttl) {
  const now = Date.now(), k = kind + ':' + key; let r = recent.get(k);
  if (!r || r.until <= now) {
    if (recent.size > 5000) for (const [x, v] of recent) if (v.until <= now) recent.delete(x);
    recent.set(k, r = { n: 0, until: now + ttl * 1000 });
  }
  return ++r.n > max;
}
// User records carry small metadata (uid, created, via, last sign-in) so the admin list can read them all in one KV list call.
const userMeta = u => ({ u: u.uid, c: u.created, v: u.via.join(','), l: u.last || u.created });
async function userFor(env, email, via) {
  const k = 'user:' + email, raw = await env.EB_KV.get(k), now = new Date().toISOString();
  if (raw) { const u = JSON.parse(raw); if (!u.via.includes(via)) u.via.push(via); u.last = now; await env.EB_KV.put(k, JSON.stringify(u), { metadata: userMeta(u) }); return u; }
  const u = { uid: b64u(crypto.getRandomValues(new Uint8Array(15))), email, created: now, via: [via], last: now };
  await env.EB_KV.put(k, JSON.stringify(u), { metadata: userMeta(u) });
  await notifySignup(env, u).catch(() => {});
  return u;
}
async function notifySignup(env, u) {
  const to = env.NOTIFY_TO || 'hello@easybudgeting.com.au';
  if (!env.RESEND_API_KEY || !to) return;
  const from = env.MAIL_FROM || 'Easy Budgeting <hello@easybudgeting.com.au>';
  const when = new Date(u.created).toLocaleString('en-AU', { timeZone: 'Australia/Sydney', dateStyle: 'medium', timeStyle: 'short' });
  const text = `New Easy Budgeting sign-up\n\n${u.email}\nSigned up with: ${u.via.join(', ')}\nWhen: ${when} (Sydney)\n\nSee everyone: https://easybudgeting.com.au/app/admin`;
  await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from, to: [to], subject: `New sign-up: ${u.email}`, text }) });
}
const isAdmin = (env, s) => !!s && String(env.ADMIN_EMAILS || '').toLowerCase().split(/[\s,]+/).filter(Boolean).includes(s.email);
async function listAll(env, prefix) {
  const out = []; let cursor;
  do { const r = await env.EB_KV.list({ prefix, cursor }); out.push(...r.keys); cursor = r.list_complete ? null : r.cursor; } while (cursor && out.length < 20000);
  return out;
}

// ── Partner sharing: one partner per budget. The owner's user record holds partner { email, uid?, status, token? };
// the partner's user record holds shared = owner uid and sharedWith = owner email. Budgets stay at budget:<owner uid>.
async function getUser(env, email) { const raw = await env.EB_KV.get('user:' + email); return raw ? JSON.parse(raw) : null; }
async function putUser(env, u) { await env.EB_KV.put('user:' + u.email, JSON.stringify(u), { metadata: userMeta(u) }); }
// Which budget this session reads and writes: the owner's when the user has joined a partner's budget, otherwise their own.
// Several budgets per account: the first stays at budget:<uid> so First Home, sharing and the stats keep working as before.
const BUDGETS_MAX = 10, BID = /^[a-z0-9]{1,16}$/;
const budgetKey = (uid, id) => !id || id === 'main' ? 'budget:' + uid : 'budgetx:' + uid + ':' + id;
async function budgetIndex(env, uid) { try { const x = JSON.parse(await env.EB_KV.get('budgets:' + uid) || 'null'); if (x && Array.isArray(x.list)) return x; } catch (e) { } return { list: [] }; }
async function budgetOwner(env, s) {
  const u = await getUser(env, s.email); if (!u || !u.shared) return { uid: s.uid, u };
  const o = await getUser(env, u.sharedWith || '');
  if (o && o.uid === u.shared && o.partner && o.partner.uid === s.uid && o.partner.status === 'joined') return { uid: o.uid, u, owner: o };
  delete u.shared; delete u.sharedWith; await putUser(env, u); return { uid: s.uid, u };
}
function shareInfo(u) {
  if (!u) return null;
  if (u.shared) return { role: 'partner', with: u.sharedWith };
  if (u.partner) return { role: 'owner', with: u.partner.email, status: u.partner.status };
  return null;
}
async function sendInvite(env, ownerEmail, to, token) {
  const from = env.MAIL_FROM || 'Easy Budgeting <hello@easybudgeting.com.au>', link = 'https://easybudgeting.com.au/app/?join=' + token;
  const text = `${ownerEmail} has invited you to share their household budget on Easy Budgeting.\n\nOpen this link and sign in with this email address (${to}) to join:\n${link}\n\nYou'll both see and edit the same budget. The link works for 14 days. If you weren't expecting this, you can ignore this email.`;
  const html = `<div style="font-family:system-ui,sans-serif;font-size:16px;color:#2A1A1B;line-height:1.5"><p><b>${ownerEmail.replace(/[<>&"]/g, '')}</b> has invited you to share their household budget on Easy Budgeting.</p><p><a href="${link}" style="display:inline-block;background:#E0605A;color:#fff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:10px">Join the shared budget</a></p><p>Sign in with this email address (${to}) to join. You'll both see and edit the same budget. The link works for 14 days.</p><p style="color:#7A6264;font-size:14px">If you weren't expecting this, you can ignore this email.</p></div>`;
  const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from, to: [to], reply_to: ownerEmail, subject: `${ownerEmail} has shared a budget with you`, text, html }) });
  return r.ok;
}
const INVITE_DAYS = 14;
async function sendCongrats(env, to, name) {
  const from = env.MAIL_FROM || 'Easy Budgeting <hello@easybudgeting.com.au>', app = 'https://easybudgeting.com.au/app/', nm = String(name).replace(/[<>&"]/g, '');
  const text = `Well done!\n\nYou've created your first budget${nm ? ', ' + nm : ''}. That's the hardest part done.\n\nThree tips to keep it working:\n- Check in once a month and update anything that's changed.\n- Share it with your partner (More, then Share this budget with your partner) so you're both on the same page.\n- When the year's nearly over, roll it over to next year in one tap.\n\nOpen your budget: ${app}\n\nEasy Budgeting`;
  const html = `<div style="font-family:system-ui,sans-serif;font-size:16px;color:#2A1A1B;line-height:1.5;max-width:520px"><p style="font-size:28px;margin:0">🎉</p><h2 style="margin:6px 0 10px">Well done!</h2><p>You've created your first budget${nm ? ', <b>' + nm + '</b>' : ''}. That's the hardest part done.</p><p><b>Three tips to keep it working</b></p><ul style="padding-left:20px"><li>Check in once a month and update anything that's changed.</li><li>Share it with your partner (More, then <i>Share this budget with your partner</i>) so you're both on the same page.</li><li>When the year's nearly over, roll it over to next year in one tap.</li></ul><p><a href="${app}" style="display:inline-block;background:#E0605A;color:#fff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:10px">Open your budget</a></p><p style="color:#7A6264;font-size:14px">Easy Budgeting</p></div>`;
  await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from, to: [to], subject: 'Well done on your first budget 🎉', text, html }) });
}
// "We bought it!" on the First Home Buyer's checklist: one email to the plan's owner and a joined partner.
async function sendBought(env, to, addr, settle) {
  const from = env.MAIL_FROM || 'Easy Budgeting <hello@easybudgeting.com.au>', page = 'https://easybudgeting.com.au/first-home/buy/', app = 'https://easybudgeting.com.au/app/';
  const a = String(addr).replace(/[<>&"]/g, ''), when = settle ? new Date(settle + 'T12:00:00Z').toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '';
  const tips = ['Building insurance from the day the risk passes to you (your conveyancer will tell you when). Your lender wants it by settlement.', 'A final inspection in the week before settlement, to check everything still works.', 'Delete your saved searches on realestate.com.au and Domain, so the alert emails stop.', 'Swap rent for your loan repayments in your budget.'];
  const text = `Congratulations!\n\nYou bought ${a}.${when ? `\nSettlement: ${when}.` : ''}\n\nBefore settlement:\n${tips.map(t => '- ' + t).join('\n')}\n\nYour checklist: ${page}\nYour budget: ${app}\n\nEasy Budgeting`;
  const html = `<div style="font-family:system-ui,sans-serif;font-size:16px;color:#2A1A1B;line-height:1.5;max-width:520px"><p style="font-size:34px;margin:0">🏡🎉</p><h2 style="margin:6px 0 10px">Congratulations!</h2><p>You bought <b>${a}</b>.${when ? `<br>Settlement: <b>${when}</b>.` : ''}</p><p><b>Before settlement</b></p><ul style="padding-left:20px">${tips.map(t => `<li>${t}</li>`).join('')}</ul><p><a href="${page}" style="display:inline-block;background:#E0605A;color:#fff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:10px">Open my checklist</a></p><p style="color:#7A6264;font-size:14px">Easy Budgeting. You got this email because you tapped We bought it! on First Home.</p></div>`;
  const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from, to, subject: `Congratulations on your new home 🏡`, text, html }) });
  return r.ok;
}
// Planner import (a pull) for Easy School Fees Planner (esp) and Easy Retirement Planner (erp): the app here asks the person, stores a
// summary under a one-time code tied to the planner that asked, and sends them back there; that planner fetches it once with
// GET /app/api/export/redeem. Only that planner's addresses may receive the code or read it.
const PLANNERS = {
  esp: { hosts: ['easyschoolfeesplanner.com.au', 'www.easyschoolfeesplanner.com.au'], extra: 'ESP_ORIGINS' },
  erp: { hosts: ['easyretirementplanner.com.au', 'www.easyretirementplanner.com.au'], extra: 'ERP_ORIGINS' },
};
function plannerAllowed(env, app, u) {
  const p = PLANNERS[app]; if (!p) return false;
  try { const x = new URL(u); const extra = String(env[p.extra] || '').split(/[\s,]+/).filter(Boolean);
    return (x.protocol === 'https:' && p.hosts.includes(x.hostname)) || extra.includes(x.origin); } catch (e) { return false; }
}

async function sendCode(env, email, code) {
  const from = env.MAIL_FROM || 'Easy Budgeting <hello@easybudgeting.com.au>';
  const text = `Your Easy Budgeting sign-in code is ${code}\n\nIt works once, for ${CODE_MINUTES} minutes. If you didn't ask for it, you can ignore this email.`;
  const html = `<div style="font-family:system-ui,sans-serif;font-size:16px;color:#2A1A1B"><p>Your Easy Budgeting sign-in code is</p><p style="font-size:32px;font-weight:800;letter-spacing:6px;color:#C2463F">${code}</p><p>It works once, for ${CODE_MINUTES} minutes. If you didn't ask for it, you can ignore this email.</p></div>`;
  const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from, to: [email], subject: `${code} is your Easy Budgeting code`, text, html }) });
  return r.ok;
}

// ── Stats for outside monitors. Days are Sydney days; "last 7/30" are rolling windows ending now.
const STATS_TOKEN_NAMES = ['STATS_TOKEN', 'STATS_KEY', 'ADMIN_TOKEN', 'MONITOR_TOKEN', 'SUMMARY_TOKEN', 'ADMIN_API_TOKEN'];
function statsTokens(env) { return STATS_TOKEN_NAMES.map(n => env[n]).filter(v => typeof v === 'string' && v.trim().length >= 8).map(v => v.trim()); }
async function collectStats(env) {
  const [users, budgets, plus] = await Promise.all([listAll(env, 'user:'), listAll(env, 'budget:'), listAll(env, 'plus:')]);
  const day = d => d ? new Date(d).toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' }) : '';
  const now = Date.now(), today = day(now), yesterday = day(now - 86400000);
  const since = (list, days) => list.filter(t => t && Date.parse(t) >= now - days * 86400000).length;
  const created = users.map(k => (k.metadata && k.metadata.c) || ''), saved = budgets.map(k => (k.metadata && k.metadata.s) || '');
  const stat = async d => JSON.parse(await env.EB_KV.get('stat:' + d) || '{"n":0,"r":0,"app":0}');
  const [vt, vy] = await Promise.all([stat(today), stat(yesterday)]);
  return {
    date: today, at: new Date(now).toISOString(),
    signups: { total: users.length, today: created.filter(c => day(c) === today).length, last7: since(created, 7), last30: since(created, 30) },
    budgets: { total: budgets.length, savedToday: saved.filter(t => day(t) === today).length, saved7: since(saved, 7) },
    visitorsToday: (vt.n || 0) + (vt.r || 0), visitorsYesterday: (vy.n || 0) + (vy.r || 0), newVisitorsYesterday: vy.n || 0, appVisitorsYesterday: vy.app || 0
  };
}

// Latest housing market news for First Home: Google News headlines (AU), cached for 6 hours per state.
async function marketNews(env, state) {
  const CITY = { NSW: 'Sydney', VIC: 'Melbourne', QLD: 'Brisbane', WA: 'Perth', SA: 'Adelaide', TAS: 'Hobart', ACT: 'Canberra', NT: 'Darwin' };
  const st = String(state || '').toUpperCase(), city = CITY[st] || '';
  const key = 'mkt:' + (city ? st : 'AU'), hit = await env.EB_KV.get(key);
  if (hit) return JSON.parse(hit);
  // Headlines: Google News RSS first; it often refuses Cloudflare's servers, so Bing News RSS fills in.
  const get = async u => { try { const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; EasyBudgeting/1.0; +https://easybudgeting.com.au)', 'Accept': 'application/rss+xml, application/xml, text/xml' } }); return r.ok ? await r.text() : ''; } catch (e) { return ''; } };
  const un = t => t.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
  const items = [], seen = new Set(), used = {}, since = Date.now() - 45 * 864e5;
  const add = (x, from) => {
    for (const it of x.split(/<item>/i).slice(1)) {
      const tag = n => { const mm = it.match(new RegExp('<' + n + '[^>]*>([\\s\\S]*?)</' + n + '>', 'i')); return mm ? un(mm[1]) : ''; };
      let title = tag('title'), link = tag('link'); const src = tag('source') || tag('News:Source'), date = tag('pubDate');
      if (src && title.endsWith(' - ' + src)) title = title.slice(0, -(src.length + 3));
      const real = link.match(/[?&]url=([^&]+)/); if (/bing\.com\/news\/apiclick/.test(link) && real) { try { link = decodeURIComponent(real[1]); } catch (e) { } }
      const at = date ? new Date(date) : null; if (at && !isNaN(at) && at.getTime() < since) continue;
      const k = title.toLowerCase().slice(0, 60); if (!title || !/^https:\/\//.test(link) || seen.has(k)) continue; seen.add(k);
      // The feed's one-line summary, for the guidance (Google's only repeats the headline, so it's left out).
      const sum = plainText(tag('description')).replace(/\s+/g, ' ').trim(), more = sum && !sum.toLowerCase().startsWith(title.toLowerCase().slice(0, 40));
      items.push(Object.assign({ title: title.slice(0, 200), src: src.slice(0, 60), link, at: at && !isNaN(at) ? at.toISOString() : '' }, more ? { sum: sum.slice(0, 300) } : {})); used[from] = (used[from] || 0) + 1;
    }
  };
  const place = city || 'Australia';
  for (const q of [place + ' house prices outlook', 'Australian housing market forecast']) add(await get('https://news.google.com/rss/search?q=' + encodeURIComponent(q + ' when:30d') + '&hl=en-AU&gl=AU&ceid=AU:en'), 'google');
  if (items.length < 4) for (const q of [place + ' house prices', 'Australia housing market']) add(await get('https://www.bing.com/news/search?format=rss&mkt=en-AU&q=' + encodeURIComponent(q)), 'bing');
  items.sort((a, b) => (b.at || '').localeCompare(a.at || ''));
  const rec = { items: items.slice(0, 8), from: used, fetched: new Date().toISOString() };
  if (rec.items.length) await env.EB_KV.put(key, JSON.stringify(rec), { expirationTtl: 6 * 3600 });
  return rec;
}

// Free AI answers each signed-in person gets in a calendar month (Sydney time).
const FREE_ANSWERS = 5;
// People with First Home Plus get PLUS_ANSWERS a month. Until it's on sale that's the owner and anyone given a free pass on the sign-ups page (pass:<email>).
const PLUS_ANSWERS = 100;
const ownPlus = async (env, email) => isAdmin(env, { email }) || !!await env.EB_KV.get('pass:' + email);
// One plan covers both partners who share. Returns null, or { via, mate }: via is the partner's email when the plan is theirs,
// and mate is the partner's uid when the two share one plan's answers.
async function hasPlus(env, s, bo) {
  bo = bo || await budgetOwner(env, s);
  const mine = await ownPlus(env, s.email), u = bo.u; let p = null;
  if (bo.owner) p = bo.owner;
  else if (u && u.partner && u.partner.status === 'joined') { const o = await getUser(env, u.partner.email); if (o && o.shared === s.uid) p = o; }
  if (!p) return mine ? { via: '', mate: '' } : null;
  const theirs = await ownPlus(env, p.email); if (!mine && !theirs) return null;
  return { via: mine ? '' : p.email, mate: mine && theirs ? '' : p.uid };
}
// Answers used this month, counting the partner's where they share one plan.
const planUsed = async (env, s, plus, month) => await answersUsed(env, s.uid, month) + (plus && plus.mate ? await answersUsed(env, plus.mate, month) : 0);
// PLUS_GATE = "on" keeps Buy vs rent's tables, "Is it worth waiting?", Renovate or rebuild (after one free try), the bank summary and setting up daily new homes for people with Plus. The pages hide their own parts.
const gated = env => env.PLUS_GATE === 'on';
// Sharing My budget is free. Sharing one First Home plan needs First Home Plus on either partner's account once Plus is on sale; without
// it each keeps their own. PLUS_OPENS (wrangler.toml) is when that starts: until then everyone can share, and partners who joined before it keep sharing.
const plusOpens = env => env.PLUS_OPENS || '';
const shareOpen = env => !gated(env) || !plusOpens(env) || new Date().toISOString() < plusOpens(env);
// Whose First Home plan this person uses: as budgetOwner, plus { plus, share, together }. together: the plan is shared with a joined partner.
async function planOwner(env, s) {
  const bo = await budgetOwner(env, s), plus = await hasPlus(env, s, bo), pr = bo.owner ? bo.owner.partner : bo.u && bo.u.partner, joined = !!pr && pr.status === 'joined';
  if (!shareOpen(env) && !plus && !(joined && (pr.at || '') < plusOpens(env))) return { uid: s.uid, u: bo.u, plus, share: null, together: false };
  // The owner's plan is the shared one. If only the partner has started one, it becomes the shared plan; the partner's own copy stays theirs if sharing ends.
  if (bo.owner && !await env.EB_KV.get('firsthome:' + bo.uid)) { const mine = await env.EB_KV.get('firsthome:' + s.uid); if (mine) await env.EB_KV.put('firsthome:' + bo.uid, mine); }
  return Object.assign(bo, { plus, share: shareInfo(bo.u), together: joined });
}
const answersKey = (uid, month) => `rl:guide:${uid}:${month}`;
const answersUsed = async (env, uid, month) => parseInt(await env.EB_KV.get(answersKey(uid, month)), 10) || 0;
const countAnswer = async (env, uid, month, by) => env.EB_KV.put(answersKey(uid, month), String(Math.max(0, await answersUsed(env, uid, month) + by)), { expirationTtl: 60 * 60 * 24 * 32 });

// First Home Plus isn't on sale yet: this tells the site's owner that someone wants it.
// Where someone without an account is kept on that list. With an account it's plus:<uid>.
const plusKey = async email => 'plus:e:' + (await sha(email)).slice(0, 32);
async function notifyPlus(env, email, plan) {
  const to = env.NOTIFY_TO || 'hello@easybudgeting.com.au';
  if (!env.RESEND_API_KEY || !to) return;
  const from = env.MAIL_FROM || 'Easy Budgeting <hello@easybudgeting.com.au>';
  const text = `Someone wants First Home Plus\n\n${email}\nPlan: ${PLUS[plan]}\n\nThey asked to be emailed when it opens. Nothing was charged.\n\nSee everyone: https://easybudgeting.com.au/app/admin`;
  await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from, to: [to], subject: `Wants First Home Plus: ${email}`, text }) });
}
// The list itself, whichever way someone joined: { e: email, p: plan, t: when they asked, m: when the thank-you email went }.
async function addPlus(env, key, email, plan) {
  const rec = { e: email, p: plan, t: new Date().toISOString() };
  if (await plusThanks(env, email).catch(() => false)) rec.m = new Date().toISOString();
  await env.EB_KV.put(key, JSON.stringify(rec), { metadata: rec });
  await notifyPlus(env, email, plan).catch(() => { });
}
// The code in each person's unsubscribe link. It names them by a hash, so no email address sits in a link.
const plusHash = async email => (await plusKey(email)).slice(7);
const plusOffCode = async (env, email) => { const h = await plusHash(email); return h + '.' + (await hmac(env.SESSION_SECRET, 'plusoff:' + h)).slice(0, 32); };
const THANKS_A_DAY = 40;   // anyone can type any address, so this keeps a flood of them from using up the emails that sign-in codes need
async function plusThanks(env, to) {
  if (!env.RESEND_API_KEY || limitedHere('thanks', 'all', THANKS_A_DAY, 86400)) return false;
  const since = new Date(Date.now() - 864e5).toISOString();
  if ((await listAll(env, 'plus:')).filter(k => k.metadata && k.metadata.m > since).length >= THANKS_A_DAY) return false;
  const from = 'Easy Budgeting <info@easybudgeting.com.au>', code = encodeURIComponent(await plusOffCode(env, to));
  const page = 'https://easybudgeting.com.au/first-home/', off = page + 'plus/?off=' + code, oneClick = 'https://easybudgeting.com.au/app/api/plus/off?t=' + code;
  const text = `Thanks for registering your interest in First Home Plus.\n\nWe'll contact you in 2027 when it's live. You haven't been charged anything.\n\nUntil then, you can work out what you could afford with First Home: ${page}\n\nEasy Budgeting\ninfo@easybudgeting.com.au\n\nUnsubscribe from future comms: ${off}`;
  const html = `<div style="font-family:system-ui,sans-serif;font-size:16px;color:#2A1A1B;line-height:1.5;max-width:520px"><h2 style="margin:6px 0 10px">Thanks for registering your interest in First Home Plus</h2><p>We'll contact you in 2027 when it's live. You haven't been charged anything.</p><p>Until then, you can work out what you could afford with First Home.</p><p><a href="${page}" style="display:inline-block;background:#E0605A;color:#fff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:10px">Open First Home</a></p><p style="color:#7A6264;font-size:14px">Easy Budgeting, <a href="mailto:info@easybudgeting.com.au" style="color:#7A6264">info@easybudgeting.com.au</a><br><a href="${off}" style="color:#7A6264">Unsubscribe</a> from future comms</p></div>`;
  const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from, to: [to], reply_to: 'info@easybudgeting.com.au', subject: 'Thanks for your interest in First Home Plus', text, html, headers: { 'List-Unsubscribe': `<${oneClick}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } }) });
  return r.ok;
}
// Whether an address's domain can receive email (it has a mail server listed). Only the part after the @ is looked up. If the lookup itself fails, the address is accepted.
async function takesMail(env, email) {
  const look = async type => { const r = await fetch(`${env.DNS_URL || 'https://cloudflare-dns.com/dns-query'}?name=${encodeURIComponent(email.split('@')[1])}&type=${type}`, { headers: { Accept: 'application/dns-json' }, signal: AbortSignal.timeout(3000) }); if (!r.ok) throw new Error('dns'); return r.json(); };
  try {
    const mx = await look('MX'); if (mx.Status === 3) return false; if (mx.Status !== 0) return true;
    const got = (mx.Answer || []).filter(a => a.type === 15);
    if (got.length) return got.some(a => !/^\d+\s+\.$/.test(String(a.data).trim()));   // "0 ." means it takes no email
    const a = await look('A'); return a.Status !== 0 || (a.Answer || []).some(x => x.type === 1);
  } catch (e) { return true; }
}
const PLUS = { any: 'not asked (prices aren\'t shown yet)', month: '$19.99 a month', pass: '$39 for 3 months' };

// AI answers per Sydney day, for the sign-ups page: answers given (a), tries that gave none (f), tokens in and out (i, o).
// h holds the same four for "Renovate or rebuild?", which are included in the totals too.
// The numbers are kept as metadata too, so the page reads every day with one list call.
async function countGuide(env, day, g, plan) {
  const k = 'gd:' + day, c = Object.assign({ a: 0, f: 0, i: 0, o: 0 }, JSON.parse(await env.EB_KV.get(k) || '{}'));
  const add = t => { if (g.guide) t.a++; else t.f++; t.i += g.used.in; t.o += g.used.out; };
  add(c); if (plan) add(c.h = Object.assign({ a: 0, f: 0, i: 0, o: 0 }, c.h));
  await env.EB_KV.put(k, JSON.stringify(c), { metadata: c, expirationTtl: 60 * 60 * 24 * 800 });
}

// Off the First Home Plus list, from the link in an email. Opening the link only shows a page with a button, because some email apps open every link to check it.
async function plusOff(req, env, m) {
  const code = new URL(req.url).searchParams.get('t') || '', h = code.split('.')[0];
  if (m === 'GET') return new Response(null, { status: 302, headers: { Location: '/first-home/plus/?off=' + encodeURIComponent(code) } });
  if (m !== 'POST' || !env.EB_KV || !env.SESSION_SECRET) return json({ ok: false, error: 'Not found.' }, 404);
  if (!h || code !== h + '.' + (await hmac(env.SESSION_SECRET, 'plusoff:' + h)).slice(0, 32)) return json({ ok: false, error: 'That link isn\'t complete. Email info@easybudgeting.com.au and we\'ll unsubscribe you.' }, 400);
  for (const k of await listAll(env, 'plus:')) if (k.metadata && k.metadata.e && await plusHash(k.metadata.e) === h) await env.EB_KV.delete(k.name);
  return json({ ok: true });
}

async function api(req, env, path) {
  const m = req.method;
  // The "unsubscribe" button in an email app posts here itself, so it can't send our header. The code in the link is the check.
  if (path === '/plus/off') return plusOff(req, env, m);
  if (m !== 'GET' && req.headers.get('X-EB') !== '1') return json({ ok: false, error: 'Missing header.' }, 400);
  if (!env.EB_KV) return json({ ok: false, error: 'EB_KV is not bound to this Worker yet.' }, 500);
  if (!env.SESSION_SECRET) return json({ ok: false, error: 'SESSION_SECRET is not set on this Worker yet.' }, 500);
  const body = async () => { try { return await req.json(); } catch (e) { return {}; } };

  if (m === 'GET' && path === '/config') return json({ ok: true, email: !!env.RESEND_API_KEY, google: !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET), apple: false, guide: !!env.ANTHROPIC_API_KEY });

  // Where an address is, for the First Home map: OpenStreetMap's Nominatim, Australia only, cached for 6 months so each address is looked up once.
  // Latest housing market news for the First Home "When to buy" page.
  if (m === 'GET' && path === '/market') return json(Object.assign({ ok: true }, await marketNews(env, new URL(req.url).searchParams.get('st'))), 200, { 'Cache-Control': 'public, max-age=1800' });
  // The average rate on new owner-occupier variable home loans, from the Reserve Bank's F6 table (series FLRHOFVA), for First Home's default rate.
  // The RBA publishes it monthly; we check once a day and keep the last good figure in case the RBA site is down.
  if (m === 'GET' && path === '/rate') {
    const hit = await env.EB_KV.get('rate:oo2');
    if (hit) return json(Object.assign({ ok: true }, JSON.parse(hit)), 200, { 'Cache-Control': 'public, max-age=3600' });
    let rec = null;
    try {
      const r = await fetch('https://www.rba.gov.au/statistics/tables/csv/f6-data.csv', { headers: { 'User-Agent': 'EasyBudgeting/1.0 (+https://easybudgeting.com.au)' } });
      if (r.ok) {
        const rows = (await r.text()).split(/\r?\n/).map(l => l.split(','));
        const ids = rows.find(x => /^Series ID$/i.test((x[0] || '').replace(/^\uFEFF/, '').trim())), col = ids ? ids.findIndex(c => c.trim() === 'FLRHOFVA') : -1;
        if (col > 0) for (let i = rows.length - 1; i >= 0; i--) {
          const d = (rows[i][0] || '').trim(), v = parseFloat(rows[i][col]);
          if (/^\d{1,2}[-/ ][A-Za-z0-9]{2,3}[-/ ]\d{2,4}$/.test(d) && v > 1 && v < 20) {
            const dm = d.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/), dt = dm ? new Date(Date.UTC(+dm[3], +dm[2] - 1, 15)) : new Date(d.replace(/-/g, ' ')), month = isNaN(dt) ? d : dt.toLocaleDateString('en-AU', { month: 'long', year: 'numeric', timeZone: 'UTC' });
            rec = { rate: Math.round(v * 100) / 100, month, series: 'FLRHOFVA', fetched: new Date().toISOString() }; break;
          }
        }
      }
    } catch (e) { }
    if (rec) { await env.EB_KV.put('rate:oo2', JSON.stringify(rec), { expirationTtl: 86400 }); await env.EB_KV.put('rate:oo:last', JSON.stringify(rec)); }
    else { const last = await env.EB_KV.get('rate:oo:last'); if (last) rec = Object.assign(JSON.parse(last), { stale: true }); }
    return rec ? json(Object.assign({ ok: true }, rec), 200, { 'Cache-Control': 'public, max-age=3600' }) : json({ ok: false, error: 'Rate not available.' }, 503);
  }
  if (m === 'GET' && path === '/geo') {
    const q = String(new URL(req.url).searchParams.get('q') || '').replace(/\s+/g, ' ').trim().slice(0, 160);
    if (q.length < 4) return json({ ok: false, error: 'Address too short.' }, 400);
    const key = 'geo:' + (await sha(q.toLowerCase())).slice(0, 32), hit = await env.EB_KV.get(key);
    if (hit) return json(Object.assign({ ok: true }, JSON.parse(hit)));
    if (await limited(env, 'geo', ip(req), 150, 3600)) return json({ ok: false, error: 'Too many.' }, 429);
    const one = async qq => { try { const r = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=au&q=' + encodeURIComponent(qq), { headers: { 'User-Agent': 'EasyBudgeting/1.0 (+https://easybudgeting.com.au)', 'Accept-Language': 'en-AU' } }); const j = r.ok ? await r.json() : []; return j[0] ? { lat: +(+j[0].lat).toFixed(5), lng: +(+j[0].lon).toFixed(5) } : null; } catch (e) { return null; } };
    // Try the full address, then without the unit number ("4/8 Banksia Ave" -> "8 Banksia Ave"), then just the suburb and postcode.
    let out = await one(q), near = false;
    if (!out && /^\s*[\w-]+\s*\/\s*/.test(q)) out = await one(q.replace(/^\s*[\w-]+\s*\/\s*/, ''));
    if (!out) { const sub = q.split(',').slice(1).join(',').trim(); if (sub) { out = await one(sub); near = !!out; } }
    const rec = out ? Object.assign(out, near ? { near: true } : {}) : { none: true };
    await env.EB_KV.put(key, JSON.stringify(rec), { expirationTtl: 60 * 60 * 24 * (out ? 180 : 7) });
    return json(Object.assign({ ok: true }, rec));
  }
  if (m === 'POST' && path === '/code/request') {
    const email = normEmail((await body()).email); if (!email) return json({ ok: false, error: 'Please check the email address.' }, 400);
    if (!env.RESEND_API_KEY) return json({ ok: false, error: 'Email sign-in is not switched on yet.' }, 503);
    if (await limited(env, 'ip', ip(req), 20, 3600) || await limited(env, 'em', email, 5, 3600)) return json({ ok: false, error: 'Too many codes asked for. Please wait a while and try again.' }, 429);
    const code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
    await env.EB_KV.put('code:' + email, JSON.stringify({ h: await sha(env.SESSION_SECRET + ':' + email + ':' + code), tries: 0, exp: Date.now() + CODE_MINUTES * 60000 }), { expirationTtl: CODE_MINUTES * 60 });
    if (!await sendCode(env, email, code)) return json({ ok: false, error: 'The email could not be sent. Please try again shortly.' }, 502);
    return json({ ok: true });
  }
  if (m === 'POST' && path === '/code/verify') {
    const b = await body(), email = normEmail(b.email), code = String(b.code || '').replace(/\D/g, '');
    if (!email || code.length !== 6) return json({ ok: false, error: 'Please enter the 6-digit code.' }, 400);
    if (await limited(env, 'vip', ip(req), 40, 3600)) return json({ ok: false, error: 'Too many tries. Please wait a while.' }, 429);
    const raw = await env.EB_KV.get('code:' + email), rec = raw ? JSON.parse(raw) : null;
    if (!rec || rec.exp < Date.now() || rec.tries >= CODE_TRIES) return json({ ok: false, error: 'That code has expired. Please ask for a new one.' }, 400);
    if (!same(rec.h, await sha(env.SESSION_SECRET + ':' + email + ':' + code))) {
      rec.tries++; await env.EB_KV.put('code:' + email, JSON.stringify(rec), { expirationTtl: Math.max(60, Math.round((rec.exp - Date.now()) / 1000)) });
      return json({ ok: false, error: rec.tries >= CODE_TRIES ? 'Too many wrong codes. Please ask for a new one.' : 'That code is not right. Please check it and try again.' }, 400);
    }
    await env.EB_KV.delete('code:' + email);
    const u = await userFor(env, email, 'email');
    return json({ ok: true, email: u.email }, 200, { 'Set-Cookie': await makeSession(env, u) });
  }

  if (m === 'GET' && path === '/google/start') {
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return Response.redirect(new URL('/app/?signin=off', req.url).href, 302);
    const nonce = b64u(crypto.getRandomValues(new Uint8Array(16))), state = nonce + '.' + await hmac(env.SESSION_SECRET, 'g:' + nonce);
    const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    u.search = new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, redirect_uri: new URL('/app/api/google/callback', req.url).href, response_type: 'code', scope: 'openid email', state, prompt: 'select_account' });
    return new Response(null, { status: 302, headers: { Location: u.href, 'Set-Cookie': `eb_g=${nonce}; Path=/app/api/google; HttpOnly; Secure; SameSite=Lax; Max-Age=600` } });
  }
  if (m === 'GET' && path === '/google/callback') {
    const q = new URL(req.url).searchParams, back = msg => new Response(null, { status: 302, headers: { Location: '/app/?signin=' + msg, 'Set-Cookie': 'eb_g=; Path=/app/api/google; Max-Age=0' } });
    const [nonce, sig] = String(q.get('state') || '').split('.');
    if (!nonce || !sig || nonce !== cookies(req).eb_g || !same(sig, await hmac(env.SESSION_SECRET, 'g:' + nonce)) || !q.get('code')) return back('failed');
    const tr = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ code: q.get('code'), client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: new URL('/app/api/google/callback', req.url).href, grant_type: 'authorization_code' }) });
    const tj = await tr.json().catch(() => ({}));
    if (!tr.ok || !tj.id_token) return back('failed');
    // The ID token came straight from Google's token endpoint over TLS, so its claims can be read without re-checking the signature.
    let claims = {}; try { claims = JSON.parse(new TextDecoder().decode(unb64u(tj.id_token.split('.')[1]))); } catch (e) { return back('failed'); }
    const email = normEmail(claims.email);
    if (!email || claims.email_verified !== true || claims.aud !== env.GOOGLE_CLIENT_ID) return back('failed');
    const u = await userFor(env, email, 'google');
    const h = new Headers({ Location: '/app/?signin=ok' }); h.append('Set-Cookie', await makeSession(env, u)); h.append('Set-Cookie', 'eb_g=; Path=/app/api/google; Max-Age=0');
    return new Response(null, { status: 302, headers: h });
  }

  if (path === '/partner/invite' && m === 'GET') {
    const t = String(new URL(req.url).searchParams.get('t') || '').replace(/[^A-Za-z0-9_-]/g, '');
    const raw = t && await env.EB_KV.get('invite:' + t); if (!raw) return json({ ok: false, error: 'This invite has expired or been cancelled. Ask for a new one.' }, 404);
    const iv = JSON.parse(raw); return json({ ok: true, from: iv.ownerEmail, to: iv.email });
  }

  if (path === '/export/code' && m === 'POST') {
    const b = await body(), ret = String(b.ret || ''), state = String(b.state || '').slice(0, 100), app = PLANNERS[b.app] ? b.app : 'esp';
    if (!plannerAllowed(env, app, ret)) return json({ ok: false, error: 'That address is not allowed.' }, 400);
    const text = JSON.stringify(b.payload || null); if (!b.payload || text.length > BUDGET_MAX) return json({ ok: false, error: 'Nothing to send.' }, 400);
    if (await limited(env, 'xp', ip(req), 30, 3600)) return json({ ok: false, error: 'Too many tries. Please wait a while and try again.' }, 429);
    const code = b64u(crypto.getRandomValues(new Uint8Array(18)));
    await env.EB_KV.put('xp:' + code, JSON.stringify({ app, payload: b.payload }), { expirationTtl: 600 });
    const u = new URL(ret); u.searchParams.set('eb_code', code); if (state) u.searchParams.set('state', state);
    return json({ ok: true, url: u.href });
  }
  if (path === '/export/redeem' && m === 'GET') {
    const origin = req.headers.get('Origin') || '', gone = 'This link has expired or was already used. Please try again from the planner.';
    const code = String(new URL(req.url).searchParams.get('code') || '').replace(/[^A-Za-z0-9_-]/g, '');
    const raw = code && await env.EB_KV.get('xp:' + code);
    let rec = null; try { rec = raw && JSON.parse(raw); } catch (e) {}
    if (rec && !(rec.app && rec.payload)) rec = { app: 'esp', payload: rec };   // codes made before planners were told apart
    // Only the planner that asked gets a CORS header; a code read from anywhere else stays unused.
    const cors = rec && plannerAllowed(env, rec.app, origin) ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {};
    if (!rec) return json({ ok: false, error: gone }, 404, plannerAllowed(env, 'esp', origin) || plannerAllowed(env, 'erp', origin) ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {});
    // A browser on any other site is refused; a request with no Origin (a planner's own server) still works, as before.
    if (origin && !cors['Access-Control-Allow-Origin']) return json({ ok: false, error: 'This link is for another planner.' }, 403);
    await env.EB_KV.delete('xp:' + code);
    return json({ ok: true, budget: rec.payload }, 200, cors);
  }

  // Unique-device counter: each browser posts at most once a day, plus once per First Home page (see site/eb-a.js). No IDs are stored.
  // One visit can carry n (1 new device, 0 returning), fh (the First Home page) and p 'app' (the app, opened for the first time today).
  if (path === '/hit' && m === 'POST') {
    let b = {}; try { b = await req.json() || {}; } catch (e) { }
    const n = b.n === 1 || b.n === 0 ? b.n : undefined, fh = b.fh;
    if ((n == null && fh == null && b.p !== 'app') || (fh != null && !/^(intro|budget|wants|alerts|inspect|buy|rent|market|plus)$/.test(fh))) return json({ ok: false }, 400);
    const day = new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
    const r = await env.VISITS.get(env.VISITS.idFromName('all')).fetch('https://visits/', { method: 'POST', body: JSON.stringify({ day, n, fh, app: b.p === 'app' }) });
    return r.ok ? json({ ok: true }) : json({ ok: false }, 503);
  }
  // Numbers for outside monitors and dashboards (see tools/dashboard). Counts only: no emails, no budget contents.
  //   GET /app/api/admin/summary  Authorization: Bearer <stats token>  → { ok, signups:{total,today,last7,last30}, budgets:{…}, visitorsToday }
  //   GET /app/api/metrics?key=<stats token>[&format=csv]               → flat numbers (CSV for spreadsheets)
  // The token is a Worker secret (any of STATS_TOKEN_NAMES). Secrets survive deploys, so the token never needs to change.
  if ((path === '/admin/summary' || path === '/metrics') && m === 'GET') {
    const url = new URL(req.url), auth = req.headers.get('Authorization') || '';
    const given = auth.startsWith('Bearer ') ? auth.slice(7).trim() : (path === '/metrics' ? url.searchParams.get('key') || '' : '');
    const ok = given && statsTokens(env).some(t => same(given, t));
    if (!ok) return path === '/metrics' ? json({ ok: false, error: 'Not found.' }, 404) : (statsTokens(env).length ? json({ ok: false, error: 'Token rejected.' }, 401) : json({ ok: false, error: 'No stats token is set on this Worker.' }, 503));
    const st = await collectStats(env);
    if (path === '/admin/summary') return json({ ok: true, signups: st.signups, budgets: st.budgets, visitorsToday: st.visitorsToday, visitorsYesterday: st.visitorsYesterday, date: st.date, at: st.at }, 200, { 'X-Robots-Tag': 'noindex' });
    const out = { date: st.date, at: st.at, saved_budgets: st.budgets.total, budgets_saved_today: st.budgets.savedToday, budgets_saved_7d: st.budgets.saved7,
      users: st.signups.total, signups_today: st.signups.today, signups_7d: st.signups.last7, signups_30d: st.signups.last30,
      visitors_today: st.visitorsToday, visitors_yesterday: st.visitorsYesterday, new_visitors_yesterday: st.newVisitorsYesterday, app_visitors_yesterday: st.appVisitorsYesterday };
    if (url.searchParams.get('format') === 'csv') {
      const cols = Object.keys(out), head = url.searchParams.get('header') !== '0';
      return new Response((head ? cols.join(',') + '\n' : '') + cols.map(c => out[c]).join(',') + '\n', { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
    }
    return json(Object.assign({ ok: true }, out), 200, { 'X-Robots-Tag': 'noindex' });
  }

  // "Email me when it opens" on the First Home Plus page, signed out: just an email address. The answer is the same whether or not it's already on the list or has an account.
  if (path === '/plus/join' && m === 'POST') {
    const b = await body(), email = normEmail(b.email); if (!email) return json({ ok: false, error: 'Please check the email address.' }, 400);
    if (b.web) return json({ ok: true });   // a box people can't see: only a robot fills it in
    if (limitedHere('join', ip(req), 10, 3600) || limitedHere('join', 'all', 200, 86400)) return json({ ok: false, error: 'Too many tries. Please try again later.' }, 429);
    const u = await getUser(env, email), k = u ? 'plus:' + u.uid : await plusKey(email);
    if (!await env.EB_KV.get(k)) {
      if (!await takesMail(env, email)) return json({ ok: false, error: `We can't find an email service at ${email.split('@')[1]}. Please check the address.` }, 400);
      await addPlus(env, k, email, 'any');
    }
    return json({ ok: true });
  }
  const s = await readSession(env, req);
  if (path === '/me' && m === 'GET') { if (!s) return json({ ok: false }, 401); const bo = await budgetOwner(env, s); return json({ ok: true, email: s.email, admin: isAdmin(env, s), share: shareInfo(bo.u) }); }
  if (path === '/signout' && m === 'POST') return json({ ok: true }, 200, { 'Set-Cookie': clearCookie });
  if (!s) return json(Object.assign({ ok: false, error: 'Please sign in again.' }, path === '/firsthome' && gated(env) ? { gate: true, shareOpen: shareOpen(env) } : {}), 401, { 'Set-Cookie': clearCookie });

  if (path === '/admin/users' && m === 'GET') {
    if (!isAdmin(env, s)) return json({ ok: false, error: 'Not found.' }, 404);
    const [users, budgets, plus, passes] = await Promise.all([listAll(env, 'user:'), listAll(env, 'budget:'), listAll(env, 'plus:'), listAll(env, 'pass:')]);
    const saved = new Map(budgets.map(k => [k.name.slice(7), k.metadata || {}]));
    const rows = [];
    for (const k of users) {
      let md = k.metadata;
      if (!md || !md.u) { const raw = await env.EB_KV.get(k.name); if (!raw) continue; const u = JSON.parse(raw); md = userMeta(u); }
      const b = saved.get(md.u);
      rows.push({ email: k.name.slice(5), created: md.c, via: md.v, last: md.l, saved: b ? (b.s || 'yes') : null, lines: b && b.n != null ? b.n : null });
    }
    rows.sort((a, b) => String(b.created).localeCompare(String(a.created)));
    const want = await Promise.all(plus.map(k => k.metadata).filter(Boolean).map(async x => Object.assign({}, x, { off: 'https://easybudgeting.com.au/first-home/plus/?off=' + encodeURIComponent(await plusOffCode(env, x.e)) })));
    return json({ ok: true, users: rows, plus: want.sort((a, b) => String(b.t).localeCompare(String(a.t))), passes: passes.map(k => ({ e: k.name.slice(5), t: (k.metadata || {}).t || '' })), gate: gated(env) });
  }
  // Give someone First Home Plus free, or take it back. It works from their email, so it can be given before they sign up.
  if (path === '/admin/pass' && m === 'POST') {
    if (!isAdmin(env, s)) return json({ ok: false, error: 'Not found.' }, 404);
    const b = await body(), email = String(b.email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return json({ ok: false, error: 'Please type an email address.' }, 400);
    if (b.on) await env.EB_KV.put('pass:' + email, '1', { metadata: { t: new Date().toISOString() } }); else await env.EB_KV.delete('pass:' + email);
    return json({ ok: true });
  }

  if (path === '/admin/stats' && m === 'GET') {
    if (!isAdmin(env, s)) return json({ ok: false, error: 'Not found.' }, 404);
    const keys = await listAll(env, 'stat:'), days = [];
    for (const k of keys.slice(-60)) { const v = await env.EB_KV.get(k.name); if (v) days.push(Object.assign({ day: k.name.slice(5) }, JSON.parse(v))); }
    const ai = (await listAll(env, 'gd:')).map(k => { const c = k.metadata || {}, one = t => ({ a: t.a || 0, f: t.f || 0, usd: ((t.i || 0) * PRICE.in + (t.o || 0) * PRICE.out) / 1e6 }); return Object.assign({ day: k.name.slice(3), h: one(c.h || {}) }, one(c)); });
    return json({ ok: true, days: days.reverse(), ai, aiOn: !!env.ANTHROPIC_API_KEY, aiMax: parseInt(env.GUIDE_DAILY_MAX, 10) || 100 });
  }

  if (path === '/partner/invite' && m === 'POST') {
    const to = normEmail((await body()).email); if (!to) return json({ ok: false, error: 'Please check the email address.' }, 400);
    if (to === s.email) return json({ ok: false, error: "That's your own email. Enter your partner's email." }, 400);
    const u = await getUser(env, s.email); if (!u) return json({ ok: false, error: 'Please sign in again.' }, 401);
    if (u.shared) return json({ ok: false, error: "You're using a shared budget. Leave it first to share your own." }, 409);
    if (u.partner && u.partner.status === 'joined') return json({ ok: false, error: 'This budget is already shared. Stop sharing first to invite someone else.' }, 409);
    if (!env.RESEND_API_KEY) return json({ ok: false, error: 'Email is not switched on yet.' }, 503);
    if (await limited(env, 'inv', s.uid, 8, 86400)) return json({ ok: false, error: 'Too many invites today. Please try again tomorrow.' }, 429);
    const p = await getUser(env, to); if (p && p.partner && p.partner.status === 'joined') return json({ ok: false, error: 'That person already shares their own budget with someone else.' }, 409);
    if (u.partner && u.partner.token) await env.EB_KV.delete('invite:' + u.partner.token);
    const token = b64u(crypto.getRandomValues(new Uint8Array(18)));
    await env.EB_KV.put('invite:' + token, JSON.stringify({ ownerUid: u.uid, ownerEmail: u.email, email: to }), { expirationTtl: INVITE_DAYS * 86400 });
    u.partner = { email: to, status: 'invited', token, at: new Date().toISOString() }; await putUser(env, u);
    if (!await sendInvite(env, u.email, to, token)) return json({ ok: false, error: 'The invite email could not be sent. Please try again shortly.' }, 502);
    return json({ ok: true, share: shareInfo(u) });
  }
  if (path === '/partner/accept' && m === 'POST') {
    const t = String((await body()).token || '').replace(/[^A-Za-z0-9_-]/g, ''), raw = t && await env.EB_KV.get('invite:' + t);
    if (!raw) return json({ ok: false, error: 'This invite has expired or been cancelled. Ask for a new one.' }, 404);
    const iv = JSON.parse(raw);
    if (iv.email !== s.email) return json({ ok: false, wrongEmail: true, to: iv.email, error: `This invite was sent to ${iv.email}. Sign out, then sign in with that email to join.` }, 403);
    const o = await getUser(env, iv.ownerEmail), u = await getUser(env, s.email);
    if (!o || o.uid !== iv.ownerUid || !o.partner || o.partner.token !== t) return json({ ok: false, error: 'This invite has been cancelled. Ask for a new one.' }, 404);
    if (u.partner && u.partner.status === 'joined') return json({ ok: false, error: 'You already share your own budget with someone. Stop sharing it first, then open the invite again.' }, 409);
    if (u.partner && u.partner.token) await env.EB_KV.delete('invite:' + u.partner.token);
    delete u.partner; u.shared = o.uid; u.sharedWith = o.email; await putUser(env, u);
    // Their First Home plans join up in planOwner.
    o.partner = { email: s.email, uid: s.uid, status: 'joined', at: new Date().toISOString() }; await putUser(env, o);
    await env.EB_KV.delete('invite:' + t);
    return json({ ok: true, share: shareInfo(u) });
  }
  if (path === '/partner/stop' && m === 'POST') {
    // Owner: cancel the invite or stop sharing. Partner: leave the shared budget. Each keeps their own budget.
    const u = await getUser(env, s.email); if (!u) return json({ ok: false, error: 'Please sign in again.' }, 401);
    if (u.shared) {
      const o = await getUser(env, u.sharedWith || ''); if (o && o.partner && o.partner.uid === s.uid) { delete o.partner; await putUser(env, o); }
      delete u.shared; delete u.sharedWith; await putUser(env, u);
    } else if (u.partner) {
      if (u.partner.token) await env.EB_KV.delete('invite:' + u.partner.token);
      if (u.partner.status === 'joined') { const p = await getUser(env, u.partner.email); if (p && p.shared === u.uid) { delete p.shared; delete p.sharedWith; await putUser(env, p); } }
      delete u.partner; await putUser(env, u);
    }
    return json({ ok: true, share: null });
  }

  if (path === '/congrats' && m === 'POST') {
    // Once per person: a well-done email when their first budget is complete (income, at least 4 costs, named, saved).
    const u = await getUser(env, s.email); if (!u) return json({ ok: false }, 401);
    if (u.congrats) return json({ ok: true, sent: false });
    const bo = await budgetOwner(env, s), raw = await env.EB_KV.get('budget:' + bo.uid), b = raw ? JSON.parse(raw).budget : null;
    const n = t => b ? b.lines.filter(l => l.type === t && (+l.amount > 0 || l.over)).length : 0;
    if (!b || n('inc') < 1 || n('exp') < 4) return json({ ok: false, error: 'Not finished yet.' }, 409);
    if (!env.RESEND_API_KEY) return json({ ok: false }, 503);
    u.congrats = new Date().toISOString(); await putUser(env, u);
    await sendCongrats(env, u.email, b.name || '').catch(() => {});
    return json({ ok: true, sent: true });
  }

  if (path === '/budgets' && m === 'GET') {
    const bo = await budgetOwner(env, s), raw = await env.EB_KV.get('budget:' + bo.uid), main = raw ? JSON.parse(raw) : null, ix = await budgetIndex(env, bo.uid);
    const list = [{ id: 'main', name: (main && main.budget && main.budget.name) || '', savedAt: main ? main.savedAt : null, n: main && main.budget ? main.budget.lines.length : 0 }].concat(ix.list.map(x => ({ id: x.id, name: x.name || '', savedAt: x.s || null, n: x.n || 0 })));
    return json({ ok: true, list, bk: bo.uid, share: shareInfo(bo.u) });
  }
  if (path === '/budget' && m === 'GET') {
    const id = new URL(req.url).searchParams.get('id') || 'main'; if (id !== 'main' && !BID.test(id)) return json({ ok: false, error: 'Bad budget.' }, 400);
    const bo = await budgetOwner(env, s), raw = await env.EB_KV.get(budgetKey(bo.uid, id));
    const gone = id !== 'main' && !(await budgetIndex(env, bo.uid)).list.some(x => x.id === id);
    return json(Object.assign({ ok: true, budget: null, savedAt: null }, raw && !gone ? JSON.parse(raw) : {}, { id, bk: bo.uid, share: shareInfo(bo.u) }, gone ? { gone: true } : {}));
  }
  if (path === '/budget' && m === 'DELETE') {
    const id = new URL(req.url).searchParams.get('id') || ''; if (!BID.test(id) || id === 'main') return json({ ok: false, error: 'Your first budget can\'t be deleted.' }, 400);
    const bo = await budgetOwner(env, s), ix = await budgetIndex(env, bo.uid);
    ix.list = ix.list.filter(x => x.id !== id); await env.EB_KV.put('budgets:' + bo.uid, JSON.stringify(ix)); await env.EB_KV.delete(budgetKey(bo.uid, id));
    return json({ ok: true });
  }
  if (path === '/budget' && m === 'PUT') {
    const text = await req.text(); if (text.length > BUDGET_MAX) return json({ ok: false, error: 'That budget is too large to save.' }, 413);
    let b; try { b = JSON.parse(text); } catch (e) { return json({ ok: false, error: 'Bad budget.' }, 400); }
    if (!b || !b.budget || b.budget.v !== 1 || !Array.isArray(b.budget.lines)) return json({ ok: false, error: 'Bad budget.' }, 400);
    if (limitedHere('sv', s.uid, 300, 3600)) return json({ ok: false, error: 'Saving too often. It will save again shortly.' }, 429);
    const id = b.id || 'main'; if (id !== 'main' && !BID.test(id)) return json({ ok: false, error: 'Bad budget.' }, 400);
    const bo = await budgetOwner(env, s), raw = await env.EB_KV.get(budgetKey(bo.uid, id)), cur = raw ? JSON.parse(raw) : null;
    const ix = id === 'main' ? null : await budgetIndex(env, bo.uid), had = ix && ix.list.find(x => x.id === id);
    // The device was working on a different budget (it joined or left a shared budget elsewhere): send back the right one.
    if (b.bk && b.bk !== bo.uid) return json({ ok: false, moved: true, budget: cur ? cur.budget : null, savedAt: cur ? cur.savedAt : null, bk: bo.uid, share: shareInfo(bo.u) }, 409);
    if (cur && b.base !== undefined && b.base !== cur.savedAt) return json({ ok: false, conflict: true, budget: cur.budget, savedAt: cur.savedAt, bk: bo.uid, share: shareInfo(bo.u) }, 409);
    // One of the other budgets: deleted on another device (base set), or one more than the limit.
    if (ix && !had && b.base) return json({ ok: false, gone: true, id, bk: bo.uid }, 409);
    if (ix && !had && ix.list.length >= BUDGETS_MAX - 1) return json({ ok: false, error: 'You can keep up to ' + BUDGETS_MAX + ' budgets. Delete one to start another.' }, 403);
    const savedAt = new Date().toISOString();
    await env.EB_KV.put(budgetKey(bo.uid, id), JSON.stringify({ budget: b.budget, savedAt, by: s.email }), { metadata: { s: savedAt, n: b.budget.lines.length } });
    if (ix) { const e = { id, name: String(b.budget.name || '').slice(0, 60), s: savedAt, n: b.budget.lines.length }; ix.list = had ? ix.list.map(x => x.id === id ? e : x) : ix.list.concat(e); await env.EB_KV.put('budgets:' + bo.uid, JSON.stringify(ix)); }
    return json({ ok: true, savedAt, bk: bo.uid, id });
  }
  if (path === '/listing' && m === 'GET') {
    const asked = new URL(req.url).searchParams.get('url') || '';
    let u = cleanListing(asked);
    // A Domain alert email's tracking link (https://<code>.domain.com.au/...): follow it to the listing first.
    const tracking = !u && /^https:\/\/[a-z0-9-]+\.domain\.com\.au\//i.test(asked) && !/^https:\/\/www\./i.test(asked);
    if (!u && !tracking) return json({ ok: false, error: 'Not a listing link.' }, 400);
    if (limitedHere('lst', s.uid, 120, 3600)) return json({ ok: false, error: 'Too many.' }, 429);
    if (tracking) { u = cleanListing(await follow(asked, { n: 3, log: [] })); if (!u) return json({ ok: true, got: false, status: 0 }); }
    return json({ ok: true, url: u });
  }
  // "Buy, rent or wait?": each answer costs money, so it's counted in KV: FREE_ANSWERS a month each, and a daily most for everyone. An answer that fails isn't counted against the person.
  // "Renovate or rebuild?" (/guide/home) shares the same limits and is counted separately for the cost table.
  if ((path === '/guide' || path === '/guide/home') && m === 'POST') {
    if (!env.ANTHROPIC_API_KEY) return json({ ok: false, error: 'This isn\'t switched on yet.' }, 503);
    const b = await body(), plan = path === '/guide/home', f = plan ? cleanHome(b.home) : cleanFigures(b.figures);
    if (!f) return json({ ok: false, error: plan ? 'Paste a bit more of the listing\'s description, then try again.' : 'Some figures are missing. Check Budget, then try again.' }, 400);
    const day = new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
    const owner = isAdmin(env, s);
    if (!owner && limitedHere('guide', s.uid, 6, 60)) return json({ ok: false, error: 'That\'s a lot at once. Please wait a minute, then try again.' }, 429);
    const month = day.slice(0, 7), pp = owner ? null : await hasPlus(env, s), used = owner ? 0 : await planUsed(env, s, pp, month);
    const paid = owner || !!pp, most = paid ? PLUS_ANSWERS : FREE_ANSWERS, tryKey = 'fhtry:' + s.uid, once = plan && !paid && gated(env);
    if (once && await env.EB_KV.get(tryKey)) return json({ ok: false, plus: true, tried: true, error: 'You\'ve used your free try of Renovate or rebuild. First Home Plus covers any home.' }, 429);
    if (used >= most) return json(paid ? { ok: false, error: `You've used your ${most} AI answers this month. You get ${most} more on the 1st.` } : { ok: false, plus: true, error: `You've used your ${most} free AI answers this month. You get ${most} more on the 1st.` }, 429);
    if (await limited(env, 'guideall', day, parseInt(env.GUIDE_DAILY_MAX, 10) || 100, 86400)) return json({ ok: false, error: 'This is very popular today. Please try again tomorrow.' }, 429);
    if (!owner) await countAnswer(env, s.uid, month, 1);
    const g = plan ? await homePlan(env, f) : await guidance(env, f, (await marketNews(env, f.st)).items);
    await countGuide(env, day, g, plan).catch(() => { });
    if (g.guide && once) await env.EB_KV.put(tryKey, new Date().toISOString());
    if (g.guide) return json(Object.assign({ ok: true, guide: g.guide }, paid ? {} : { left: most - used - 1 }, once ? { tried: true } : {}));
    if (!owner) await countAnswer(env, s.uid, month, -1);
    // The reason goes to the logs, and to the site's owner on screen; everyone else sees the plain message.
    console.log(path + ': failed:', g.why);
    return json({ ok: false, error: 'We couldn\'t put this together just now. Please try again in a few minutes.' + (owner ? ' (Only you see this, as the owner: ' + g.why + ')' : '') }, 502);
  }
  // First Home Plus, before it goes on sale: which plan this person asked to hear about, and their free answers left this month.
  if (path === '/plus' && m === 'GET') {
    const cur = await env.EB_KV.get('plus:' + s.uid) || await env.EB_KV.get(await plusKey(s.email)), month = new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' }).slice(0, 7);
    const pp = await hasPlus(env, s), paid = !!pp, most = paid ? PLUS_ANSWERS : FREE_ANSWERS;
    return json({ ok: true, email: s.email, plan: cur ? JSON.parse(cur).p : '', paid, via: paid ? pp.via : '', most, tried: gated(env) && !paid && !!await env.EB_KV.get('fhtry:' + s.uid), left: isAdmin(env, s) ? null : Math.max(0, most - await planUsed(env, s, pp, month)) });
  }
  if (path === '/plus' && m === 'POST') {
    const plan = (await body()).plan, k = 'plus:' + s.uid;
    if (limitedHere('plus', s.uid, 20, 3600)) return json({ ok: false, error: 'Too many changes. Please try again later.' }, 429);
    const early = await plusKey(s.email), was = await env.EB_KV.get(early); if (was) await env.EB_KV.delete(early);   // left before they had an account
    if (!plan) { await env.EB_KV.delete(k); return json({ ok: true, plan: '' }); }
    if (!Object.hasOwn(PLUS, plan)) return json({ ok: false, error: 'That didn\'t work. Please try again.' }, 400);
    const had = was || await env.EB_KV.get(k);
    if (had) { const rec = Object.assign(JSON.parse(had), { p: plan }); await env.EB_KV.put(k, JSON.stringify(rec), { metadata: rec }); }
    else await addPlus(env, k, s.email, plan);
    return json({ ok: true, plan });
  }
  if (path === '/firsthome' && m === 'GET') { const bo = await planOwner(env, s), raw = await env.EB_KV.get('firsthome:' + bo.uid), gate = gated(env); return json(Object.assign({ ok: true, data: null, savedAt: null }, raw ? JSON.parse(raw) : {}, { fk: bo.uid, shared: bo.uid !== s.uid, share: bo.share, gate, plus: gate && !!bo.plus, shareOpen: shareOpen(env) })); }
  // The code Gmail needs before it will forward to homes@ (see gmailCode).
  if (path === '/firsthome/code' && m === 'GET') return json({ ok: true, code: await env.EB_KV.get('fhcode:' + s.uid) || '' });
  if (path === '/firsthome' && m === 'PUT') {
    const text = await req.text(); if (text.length > 50000) return json({ ok: false, error: 'Too large to save.' }, 413);
    let b; try { b = JSON.parse(text); } catch (e) { return json({ ok: false, error: 'Bad data.' }, 400); }
    if (!b || typeof b.data !== 'object' || !b.data) return json({ ok: false, error: 'Bad data.' }, 400);
    if (limitedHere('fh', s.uid, 600, 3600)) return json({ ok: false, error: 'Saving too often.' }, 429);
    const bo = await planOwner(env, s), k = 'firsthome:' + bo.uid;
    // This device was on the other plan (it joined or left a shared plan elsewhere): send back the right one instead of overwriting it.
    if (b.fk && b.fk !== bo.uid) { const raw = await env.EB_KV.get(k), cur = raw ? JSON.parse(raw) : {}; return json({ ok: false, moved: true, data: cur.data || null, savedAt: cur.savedAt || null, fk: bo.uid, shared: bo.uid !== s.uid, share: bo.share }, 409); }
    const savedAt = new Date().toISOString();
    // Homes that arrived by email after this device last loaded the plan aren't in what it sends: carry them over, and date the plan later so the device picks them up.
    const ins0 = !b.erase && ((JSON.parse(await env.EB_KV.get(k) || '{}').data || {}).inspect), ins1 = b.data.inspect || {}, seen = ins1.mailAt || '';
    if (ins0 && (ins0.mailAt || '') > seen) {
      const has = new Set([...(ins1.homes || []), ...(ins1.inbox || [])].flatMap(h => [h.id, h.url]).filter(Boolean)), late = (ins0.inbox || []).filter(h => (h.got || '') > seen && !has.has(h.id) && !has.has(h.url));
      if (late.length) { b.data.inspect = Object.assign({ homes: [] }, ins1, { inbox: [...(ins1.inbox || []), ...late].slice(-40), mailAt: ins0.mailAt }); b.data.at = new Date(Math.max(Date.now(), Date.parse(b.data.at) || 0) + 1).toISOString(); }
    }
    await env.EB_KV.put(k, JSON.stringify({ data: b.data, savedAt, by: s.email }));
    // Friday reminder (step 4): a small marker per plan that asked for it, so the Friday run lists only them. e = the plan owner's email.
    const want = !!(b.data.inspect && b.data.inspect.remind), had = !!(await env.EB_KV.get('fhremind:' + bo.uid));
    if (want && !had) await env.EB_KV.put('fhremind:' + bo.uid, '1', { metadata: { e: bo.owner ? bo.owner.email : s.email } });
    if (!want && had) await env.EB_KV.delete('fhremind:' + bo.uid);
    return json({ ok: true, savedAt, fk: bo.uid, shared: bo.uid !== s.uid, share: bo.share });
  }
  if (path === '/firsthome/bought' && m === 'POST') {
    // "We bought it!": one congratulations email per bought address, to the plan's owner and a joined partner.
    const b = await body(), addr = String(b.addr || '').replace(/\s+/g, ' ').trim().slice(0, 140), settle = /^\d{4}-\d{2}-\d{2}$/.test(b.settle || '') ? b.settle : '';
    if (addr.length < 4) return json({ ok: false, error: 'Please add the address.' }, 400);
    if (!env.RESEND_API_KEY) return json({ ok: false, error: 'Email is not switched on yet.' }, 503);
    const bo = await planOwner(env, s), once = 'fhbought:' + bo.uid + ':' + (await sha(addr.toLowerCase())).slice(0, 24);
    if (await env.EB_KV.get(once)) return json({ ok: true, sent: false, already: true });
    if (await limited(env, 'fhb', bo.uid, 3, 86400)) return json({ ok: false, error: 'Too many today. Please try again tomorrow.' }, 429);
    const owner = bo.owner || bo.u || { email: s.email }, to = [owner.email];
    if (bo.together && owner.partner && owner.partner.email) to.push(owner.partner.email);
    if (!await sendBought(env, [...new Set(to)], addr, settle)) return json({ ok: false, error: 'The email could not be sent. Please try again shortly.' }, 502);
    await env.EB_KV.put(once, new Date().toISOString(), { expirationTtl: 60 * 60 * 24 * 800 });
    return json({ ok: true, sent: true, to: to.length });
  }
  if (path === '/account/delete' && m === 'POST') {
    const du = await getUser(env, s.email);
    if (du && du.shared) { const o = await getUser(env, du.sharedWith || ''); if (o && o.partner && o.partner.uid === s.uid) { delete o.partner; await putUser(env, o); } }
    if (du && du.partner) { if (du.partner.token) await env.EB_KV.delete('invite:' + du.partner.token); const p = du.partner.status === 'joined' && await getUser(env, du.partner.email); if (p && p.shared === du.uid) { delete p.shared; delete p.sharedWith; await putUser(env, p); } }
    for (const x of (await budgetIndex(env, s.uid)).list) await env.EB_KV.delete(budgetKey(s.uid, x.id));
    await env.EB_KV.delete('budgets:' + s.uid);
    await env.EB_KV.delete('budget:' + s.uid); await env.EB_KV.delete('firsthome:' + s.uid); await env.EB_KV.delete('fhremind:' + s.uid); await env.EB_KV.delete('plus:' + s.uid); await env.EB_KV.delete(await plusKey(s.email)); await env.EB_KV.delete('fhtry:' + s.uid); await env.EB_KV.delete('pass:' + s.email); await env.EB_KV.delete('user:' + s.email);
    return json({ ok: true }, 200, { 'Set-Cookie': clearCookie });
  }
  return json({ ok: false, error: 'Not found.' }, 404);
}

// Friday afternoon (cron in wrangler.toml): everyone who ticked "Email me on Fridays" on /first-home/inspect/ gets tomorrow's
// inspections in time order with a route link, or a nudge to add some.
const escH = v => String(v == null ? '' : v).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
function inspectEmail(homes, sat) {
  const page = 'https://easybudgeting.com.au/first-home/inspect/';
  const day = new Date(sat + 'T12:00:00Z').toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  const list = homes.filter(h => h && typeof h.at === 'string' && h.at.slice(0, 10) === sat && h.status !== 'no').sort((a, b) => a.at < b.at ? -1 : 1).slice(0, 20);
  const t = h => { const [H, M] = h.at.slice(11, 16).split(':').map(Number); return (H % 12 || 12) + ':' + String(M).padStart(2, '0') + (H < 12 ? 'am' : 'pm'); };
  const where = h => h.addr || h.sub || 'Home';
  const route = list.length > 1 ? 'https://www.google.com/maps/dir/' + list.map(h => encodeURIComponent(where(h))).join('/') : '';
  if (!list.length) return {
    subject: 'Plan your Saturday inspections',
    text: `Nothing is planned for ${day} yet.\n\nLook through this week's alert emails from realestate.com.au, Domain and agents. Add the homes you like and their inspection times, and we'll put them in order with a route.\n\n${page}\n\nEasy Budgeting`,
    html: `<div style="font-family:system-ui,sans-serif;font-size:16px;color:#2A1A1B;line-height:1.5;max-width:520px"><h2 style="margin:0 0 10px">Plan your Saturday inspections</h2><p>Nothing is planned for ${day} yet.</p><p>Look through this week's alert emails from realestate.com.au, Domain and agents. Add the homes you like and their inspection times, and we'll put them in order with a route.</p><p><a href="${page}" style="display:inline-block;background:#E0605A;color:#fff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:10px">Plan my Saturday</a></p><p style="color:#7A6264;font-size:14px">You asked for this Friday email. Untick it on the same page to stop it.</p></div>` };
  const rows = list.map(h => `<tr><td style="padding:6px 12px 6px 0;font-weight:700;white-space:nowrap;vertical-align:top">${t(h)}</td><td style="padding:6px 0">${h.url ? `<a href="${escH(h.url)}">${escH(where(h))}</a>` : escH(where(h))}${h.price ? `<br><span style="color:#7A6264">${escH(h.price)}</span>` : ''}</td></tr>`).join('');
  return {
    subject: `Tomorrow: ${list.length} inspection${list.length > 1 ? 's' : ''} from ${t(list[0])}`,
    text: `Your inspections for ${day}:\n\n${list.map(h => `${t(h)}  ${where(h)}${h.url ? '\n        ' + h.url : ''}`).join('\n')}${route ? '\n\nRoute in Google Maps: ' + route : ''}\n\nCheck the times on the listing before you leave; agents sometimes change them.\n\n${page}\n\nEasy Budgeting`,
    html: `<div style="font-family:system-ui,sans-serif;font-size:16px;color:#2A1A1B;line-height:1.5;max-width:520px"><h2 style="margin:0 0 10px">Your inspections for ${day}</h2><table style="border-collapse:collapse;font-size:16px">${rows}</table>${route ? `<p><a href="${route}" style="display:inline-block;background:#E0605A;color:#fff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:10px">Open the route in Google Maps</a></p>` : ''}<p>Check the times on the listing before you leave; agents sometimes change them. Take the inspection checklist: <a href="${page}">${page}</a></p><p style="color:#7A6264;font-size:14px">You asked for this Friday email. Untick it on the same page to stop it.</p></div>` };
}
async function fridayReminders(env) {
  if (!env.RESEND_API_KEY) return;
  const from = env.MAIL_FROM || 'Easy Budgeting <hello@easybudgeting.com.au>';
  const sat = new Date(Date.now() + 86400000).toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });   // YYYY-MM-DD
  let cursor;
  do {
    const page = await env.EB_KV.list({ prefix: 'fhremind:', cursor });
    for (const k of page.keys) {
      const uid = k.name.slice('fhremind:'.length), e = k.metadata && k.metadata.e; if (!e) continue;
      // The plan's owner, plus a partner who has joined it. Someone who has joined another person's plan gets that plan's email instead.
      const u = await getUser(env, e); if (u && u.uid !== uid) continue;
      const po = await planOwner(env, { uid, email: e }); if (po.uid !== uid) continue;
      const to = [e]; if (po.together && u && u.partner && u.partner.email) to.push(u.partner.email);
      const raw = await env.EB_KV.get('firsthome:' + uid), d = raw ? JSON.parse(raw).data : null, ins = d && d.inspect;
      if (!ins || !ins.remind) continue;
      const m = inspectEmail(Array.isArray(ins.homes) ? ins.homes : [], sat);
      await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from, to, subject: m.subject, text: m.text, html: m.html }) }).catch(() => {});
    }
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);
}

// Forwarded listings (Cloudflare Email Routing: homes@easybudgeting.com.au -> this Worker). The sender must be the email address
// the person signs in with. Listing links found in the email go into "From your emails" on /first-home/inspect/ to keep or skip.
// Alert emails usually wrap links in tracking redirects: those are followed (no more than 3 hops) only when the link text looks like
// a home or "view", never for unsubscribe/settings links.
function mimeText(raw) {
  const out = [];
  const qp = t => t.replace(/=\r?\n/g, '').replace(/(=[0-9A-F]{2})+/gi, m => { try { return new TextDecoder().decode(new Uint8Array(m.slice(1).split('=').map(h => parseInt(h, 16)))); } catch (e) { return m; } });
  const b64 = t => { try { return new TextDecoder().decode(Uint8Array.from(atob(t.replace(/\s+/g, '')), c => c.charCodeAt(0))); } catch (e) { return ''; } };
  (function part(text, depth) {
    const cut = text.search(/\r?\n\r?\n/); if (cut < 0 || depth > 6) { out.push(text); return; }
    const head = text.slice(0, cut).replace(/\r?\n[ \t]+/g, ' '), body = text.slice(cut).replace(/^\r?\n\r?\n/, '');
    const bd = head.match(/boundary="?([^";\r\n]+)"?/i);
    if (/content-type:\s*multipart\//i.test(head) && bd) { body.split('--' + bd[1]).slice(1).forEach(x => { if (!x.startsWith('--')) part(x.replace(/^\r?\n/, ''), depth + 1); }); return; }
    if (/content-type:\s*(image|application|audio|video)\//i.test(head)) return;
    // Header names start a line: an ARC or DKIM signature lists names like content-transfer-encoding:dkim-signature inside its own line.
    const enc = (head.match(/(?:^|\n)content-transfer-encoding:\s*([\w-]+)/i) || [])[1] || '';
    out.push(/base64/i.test(enc) ? b64(body) : /quoted/i.test(enc) ? qp(body) : body);
  })(raw, 0);
  return out.join('\n').replace(/&amp;/g, '&');
}
const LISTING = /^https:\/\/(www\.)?(realestate\.com\.au\/property-[a-z0-9+-]+-\d{6,}|domain\.com\.au\/[a-z0-9-]+-\d{7,})/i;
// Gmail wraps links copied from its web page in google.com/url?q=<real link>.
const unwrap = u => { const g = u.match(/^https:\/\/www\.google\.[a-z.]+\/url\?(?:[^#]*&)?q=([^&#]+)/i); if (!g) return u; try { return decodeURIComponent(g[1]); } catch (e) { return u; } };
const cleanListing = u => { const m = unwrap(u).match(LISTING); return m ? m[0].replace(/^https:\/\/(?!www\.)/, 'https://www.') : ''; };
// Price and next inspection as written in one listing's part of an alert email.
const PRICE_RE = '\\$\\s?[\\d,.]+\\s*[km]?(?:\\s*(?:-|–|to)\\s*\\$\\s?[\\d,.]+\\s*[km]?)?';
// The next inspection in the text, else the latest one in the past month (shown as past, so the person sees it).
// Returns { at: 'YYYY-MM-DDTHH:MM', mins } or {}. "11:30am-12:00pm" gives mins 30.
function timeIn(text) {
  const M = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  const now = new Date(Date.now() + 11 * 3600000); let past = null;
  for (const m of text.matchAll(/(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[^\d]{0,40}?(\d{1,2})[:.](\d{2})\s*(am|pm)(?:\s*(?:-|–|to)\s*(\d{1,2})[:.](\d{2})\s*(am|pm))?/gi)) {
    const mo = M[m[2].toLowerCase()]; let y = now.getUTCFullYear(); if (mo < now.getUTCMonth()) y++;
    const h = +m[3] % 12 + (/pm/i.test(m[5]) ? 12 : 0), when = Date.UTC(y, mo - 1, +m[1], h, +m[4]);
    const at = y + '-' + String(mo).padStart(2, '0') + '-' + String(m[1]).padStart(2, '0') + 'T' + String(h).padStart(2, '0') + ':' + m[4];
    const mins = m[6] ? ((+m[6] % 12 + (/pm/i.test(m[8]) ? 12 : 0)) * 60 + +m[7]) - (h * 60 + +m[4]) : 0;
    const r = { at, mins: mins > 0 && mins <= 180 ? mins : 15 };
    if (when > now.getTime()) return r;
    if (now.getTime() - when < 31 * 864e5 && (!past || at > past.at)) past = r;
  }
  return past || {};
}
const BROWSER = { 'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', Accept: 'text/html,*/*', 'Accept-Language': 'en-AU,en;q=0.9' };
// Follow a tracking link to the listing it points at: the Location header, else the page it lands on, else a listing link inside that page.
async function follow(href, budget) {
  let u = href;
  for (let i = 0; i < 3 && !cleanListing(u) && budget.n > 0; i++) {
    budget.n--;
    const r = await fetch(u, { method: 'GET', redirect: 'manual', headers: BROWSER }).catch(e => { budget.log.push('err'); return null; });
    if (!r) break;
    budget.log.push(r.status);
    const loc = r.headers.get('Location');
    if (loc) { u = new URL(loc, u).href; continue; }
    if (r.status === 200) {
      const body = (await r.text().catch(() => '')).slice(0, 300000).replace(/&amp;/g, '&');
      for (const m of body.matchAll(/https:\/\/(?:www\.)?(?:domain|realestate)\.com\.au\/[^\s"'<>)]+/gi)) { if (cleanListing(m[0])) { u = m[0]; break; } }
    }
    break;
  }
  return u;
}
async function listingsIn(text, dbg) {
  dbg = dbg || {};
  const found = new Map(), pos = [], bare = [];   // pos: [index in the email, listing url]; bare: [end of a link written out as text, listing url]
  for (const m of text.matchAll(/https:\/\/[^\s"'<>)]+/g)) { const u = cleanListing(m[0]); if (!u) continue; if (!found.has(u)) found.set(u, ''); pos.push([m.index, u]); if (!/href\s*=\s*["']?$/i.test(text.slice(Math.max(0, m.index - 8), m.index))) bare.push([m.index + m[0].length, u]); }
  // Anchors: the text tells us the address, and lets us follow tracking links that point at a home.
  const tracked = [];
  dbg.links = 0;
  for (const m of text.matchAll(/<a\b[^>]*?\bhref\s*=\s*["'](https?:\/\/[^"']+)["'][^>]*>([\s\S]{0,3000}?)<\/a>/gi)) {
    dbg.links++;
    const href = unwrap(m[1]), label = m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(), u = cleanListing(href);
    const addrLike = /^\d+[a-z]?(?:\s*[\/,&-]\s*\d+[a-z]?)*\s+\S+.*\b(st|street|rd|road|ave|avenue|ct|court|pde|parade|cres|crescent|dr|drive|pl|place|gr|grove|tce|terrace|way|lane|ln|cl|close|bvd|boulevard|hwy)\b/i.test(label) || /,\s*[A-Za-z ]+\b(VIC|NSW|QLD|WA|SA|TAS|ACT|NT)\b/.test(label);
    if (u) { if (addrLike && !found.get(u)) found.set(u, label.slice(0, 120)); continue; }
    // Skip settings links by their words; a tracking link's long random code can contain such letters by chance, so only its readable parts count.
    const readable = href.replace(/[A-Za-z0-9_-]{25,}/g, '');
    if (/unsub|preference|manage|privacy|setting|optout|opt-out|login|account/i.test(readable + ' ' + label)) continue;
    if (addrLike || /^(view|see)\b.*\b(property|listing|home|details)/i.test(label)) tracked.push([href, addrLike ? label.slice(0, 120) : '', m.index]);
  }
  dbg.homeLinks = tracked.length;
  const seen = new Map(), budget = { n: 44, log: [] }, byAddr = new Map();
  // Alert emails list up to about 25 homes. Each tracking link usually takes one hop; keep the total under the Worker's 50 outside calls.
  for (const [href, label, at] of tracked.slice(0, 30)) {
    let u = seen.get(href);
    if (u === undefined) { u = await follow(href, budget); seen.set(href, u); }
    // A link we can't follow still gives the home: its address from the link text, and the link itself opens the listing for the person.
    let c = cleanListing(u);
    if (!c) { if (!label) continue; const k = label.toLowerCase().replace(/[^a-z0-9]/g, ''); c = byAddr.get(k) || href; byAddr.set(k, c); }
    if (!found.get(c)) found.set(c, label);
    pos.push([at, c]);
    // Other links in the email with the same tracking address belong to this home too.
    for (const m of text.matchAll(new RegExp('href="' + href.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '"', 'g'))) pos.push([m.index, c]);
  }
  dbg.hops = budget.log.slice(0, 8).join(',');
  // Each price or inspection time in the email belongs to the home whose link is nearest to it.
  pos.sort((a, b) => a[0] - b[0]);
  const keep = (m, w) => m.replace(/./g, ' ').slice(0, m.length - w.length) + w;   // same length, so positions still line up
  const flat = text.replace(/<(script|style)[\s\S]*?<\/\1>/gi, m => ' '.repeat(m.length)).replace(/<[^>]+>/g, m => ' '.repeat(m.length))
    .replace(/&nbsp;/g, m => keep(m, ' ')).replace(/&amp;/g, m => keep(m, '&')).replace(/&#36;|&dollar;/g, m => keep(m, '$')).replace(/&#8211;|&ndash;/g, m => keep(m, '–'));
  const near = i => { let best = null, d = 1e9; for (const [j, u] of pos) { const e = Math.abs(j - i); if (e < d) { d = e; best = u; } } return d < 4000 ? best : null; };
  const pick = {};
  const claim = (kind, re, val) => { for (const m of flat.matchAll(re)) { const u = near(m.index); if (!u) continue; const k = u + kind, d = Math.min(...pos.filter(p => p[1] === u).map(p => Math.abs(p[0] - m.index))), v = val(m); if (v && (!pick[k] || d < pick[k].d)) pick[k] = { v, d }; } };
  const priceRe = () => new RegExp('(?:(?:reserve price|price guide|auction guide|offers (?:over|above|from)|buyers? (?:range|guide)|guide|price|from)\\s*:?\\s*)?' + PRICE_RE + '|\\b(?:auction(?: [a-z]{3}[a-z]* \\d{1,2} [a-z]{3}[a-z]*)?|contact agent|price on application|expressions of interest|by negotiation|offers invited)\\b', 'gi');
  const priceText = m => m[0].replace(/\s+/g, ' ').trim().replace(/^./, c => c.toUpperCase()).slice(0, 90);
  const timeRe = () => /\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[^\d<]{0,40}?\d{1,2}[:.]\d{2}\s*(?:am|pm)(?:\s*(?:-|–|to)\s*\d{1,2}[:.]\d{2}\s*(?:am|pm))?/gi;
  claim('p', priceRe(), priceText);
  claim('t', timeRe(), m => { const t = timeIn(m[0]); return t.at ? t : null; });
  // A listing link written out as text, with the home's details under it (as in a "New homes" email: link, address, price, inspection,
  // then a blank line). The lines up to the blank line or the next link belong to that link, wherever the next link starts.
  for (const [end, u] of bare) {
    const rest = flat.slice(end, end + 600), stop = rest.search(/\n[ \t]*\n|https?:\/\//), block = stop < 0 ? rest : rest.slice(0, stop);
    if (!/^\s/.test(rest)) continue;   // the details start after the link, not in the same word
    const ps = [...block.matchAll(priceRe())], p = ps.find(m => m[0].includes('$')) || ps[0], t = [...block.matchAll(timeRe())].map(m => timeIn(m[0])).find(x => x.at);
    const a = block.match(/\d+[a-z]?(?:\s*[\/,&-]\s*\d+[a-z]?)*\s+[A-Za-z' .-]+?,\s*[A-Za-z' .-]+?\s+(?:VIC|NSW|QLD|WA|SA|TAS|ACT|NT)\b(?:\s+\d{4})?/);
    if (p && !(pick[u + 'p'] || {}).own) pick[u + 'p'] = { v: priceText(p), d: 0, own: true };
    if (t && !(pick[u + 't'] || {}).own) pick[u + 't'] = { v: t, d: 0, own: true };
    if (a && !found.get(u)) found.set(u, a[0].replace(/\s+/g, ' ').trim().slice(0, 120));
  }
  const order = [...new Set(pos.map(p => p[1]))];
  return order.concat([...found.keys()].filter(u => !order.includes(u))).slice(0, 25).map(url => ({ url, addr: found.get(url) || '', price: (pick[url + 'p'] || {}).v || '', at: ((pick[url + 't'] || {}).v || {}).at || '', mins: ((pick[url + 't'] || {}).v || {}).mins || 15 }));
}
// Who sent this to homes@. A person forwarding by hand sends it from their own address. Automatic forwards don't always:
// - Gmail and Outlook.com put the person's address in front of a tag: anna+caf_=homes=…@gmail.com, anna+SRS=…@outlook.com (Gmail's can be in quotes).
// - Others keep the alert's own sender. Then the person is the one the alert was sent To, but only if Cloudflare says realestate.com.au
//   or Domain really signed it (its Authentication-Results line, added at the top), so nobody else can add homes to someone's list.
function emailHead(raw) { const e = raw.search(/\r?\n\r?\n/); return raw.slice(0, e < 0 ? 20000 : e).replace(/\r?\n[ \t]+/g, ' '); }
async function forwarder(sender, head, env) {
  const s = String(sender || '').trim().toLowerCase().replace(/^"(.*)"@/, '$1@'), own = normEmail(s), u = own && await getUser(env, own);
  if (u) return { u, from: own };
  const tag = s.match(/^([^+@]+)\+(?:caf_|srs)=.*@([^@]+)$/), a = tag && normEmail(tag[1] + '@' + tag[2]), t = a && await getUser(env, a);
  if (t) return { u: t, from: a };
  const auth = (head.match(/^authentication-results:.*$/im) || [''])[0];
  if (/^authentication-results:\s*mx\.cloudflare\.net\b/i.test(auth) && /\bdkim=pass\b[^;]*\bheader\.[di]=@?(?:[a-z0-9-]+\.)*(?:realestate|domain)\.com\.au\b/i.test(auth)) {
    const to = normEmail(((head.match(/^to:\s*(.*)$/im) || [])[1] || '').replace(/^.*<([^<>]+)>.*$/, '$1')), v = to && await getUser(env, to);
    if (v) return { u: v, from: to };
  }
  return { u: null, from: own };
}
// Before Gmail forwards to homes@ it emails us a code the person has to type in. Inspect shows it to the person named in the email (fhcode:<uid>, one day).
async function gmailCode(head, raw, env) {
  if (!/^from:.*\bforwarding-noreply@google\.com\b/im.test(head)) return false;
  const sub = (head.match(/^subject:\s*(.*)$/im) || [])[1] || '', who = normEmail((sub.match(/receive mail from\s+([^\s<>"]+@[^\s<>"]+)/i) || [])[1]), code = (sub.match(/#\s*(\d{5,12})/) || raw.match(/confirmation code:?\s*(\d{5,12})/i) || [])[1];
  const u = who && await getUser(env, who); if (u && code) await env.EB_KV.put('fhcode:' + u.uid, code, { expirationTtl: 86400 });
  return true;
}
async function emailIn(message, env) {
  const raw = await new Response(message.raw).text(), head = emailHead(raw);
  if (await gmailCode(head, raw, env)) return;
  const { u, from } = await forwarder(message.from, head, env);
  const reply = async (subject, text) => { if (env.RESEND_API_KEY && from) await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: env.MAIL_FROM || 'Easy Budgeting <hello@easybudgeting.com.au>', to: [from], subject, text }) }).catch(() => {}); };
  if (!u) { message.setReject('Forward from the email address you use to sign in to Easy Budgeting.'); return; }
  if (await limited(env, 'fhmail', u.uid, 60, 3600)) return;
  const dbg = {}, homes = await listingsIn(mimeText(raw.slice(0, 3000000)), dbg);
  // At most one of these a day: an automatic forward can include emails with no homes in them.
  if (!homes.length) { if (!await limited(env, 'fhnone', u.uid, 1, 86400)) await reply('No homes found in that email', `We couldn't find a realestate.com.au or Domain listing link in the email you forwarded.\n\nTip: open the listing, tap Share, and email it to homes@easybudgeting.com.au. Or copy the link and paste it on https://easybudgeting.com.au/first-home/inspect/\n\nEasy Budgeting\n\n(For support: ${raw.length} bytes, links ${dbg.links || 0}, home links ${dbg.homeLinks || 0}, checks ${dbg.hops || '-'})`); return; }
  const bo = await planOwner(env, { uid: u.uid, email: u.email });   // a joined partner's forwards go into the shared plan
  const k = 'firsthome:' + bo.uid, cur = await env.EB_KV.get(k), rec = cur ? JSON.parse(cur) : { data: {} };
  const d = rec.data || {}, ins = d.inspect = d.inspect || { homes: [] }, inbox = ins.inbox = Array.isArray(ins.inbox) ? ins.inbox : [];
  const key = h => (h.addr || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const have = new Set([...(ins.homes || []), ...inbox].flatMap(h => [h.url, key(h)]).filter(Boolean)), now = new Date().toISOString();
  let n = 0; for (const h of homes) if (!have.has(h.url) && !(key(h) && have.has(key(h)))) { have.add(key(h)); inbox.push({ id: 'm' + Date.now().toString(36) + n, url: h.url, addr: h.addr, price: h.price, at: h.at, mins: h.mins, got: now }); n++; }
  ins.inbox = inbox.slice(-40); ins.mailAt = now; d.at = now; rec.data = d; rec.savedAt = now;
  await env.EB_KV.put(k, JSON.stringify(rec));
}

export default {
  async scheduled(event, env, ctx) { ctx.waitUntil(fridayReminders(env)); },
  async email(message, env, ctx) { await emailIn(message, env); },
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.hostname.startsWith('www.')) { url.hostname = url.hostname.slice(4); return Response.redirect(url.href, 301); }   // one address for search engines
    if (url.pathname === '/app') return Response.redirect(new URL('/app/', req.url).href, 301);
    if (url.pathname === '/app/admin' || url.pathname === '/app/admin.html') {
      // Only the owner gets the page; everyone else sees the ordinary not-found page.
      const s = env.SESSION_SECRET ? await readSession(env, req) : null;
      if (isAdmin(env, s)) return new Response(ADMIN_PAGE, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' } });
      const nf = await env.ASSETS.fetch(new Request(new URL('/404.html', req.url)));
      return new Response(nf.body, { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
    }
    if (url.pathname.startsWith('/app/api/')) {
      try { return await api(req, env, url.pathname.slice('/app/api'.length)); }
      catch (e) { return json({ ok: false, error: 'Something went wrong. Please try again.' }, 500); }
    }
    return env.ASSETS.fetch(req);
  }
};
