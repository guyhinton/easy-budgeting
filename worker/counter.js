// Daily visit counts (stat:<day> in KV, shown on /app/admin and to the outside monitor).
// KV can't add one safely: two visits arriving together both read the old total and one is lost. So one Durable Object does the
// adding, one visit at a time, and copies each day's totals to KV a moment later (again if KV refuses).
const TTL = 60 * 60 * 24 * 800, WAIT = 2000;
export class VisitCounter {
  constructor(ctx, env) { this.ctx = ctx; this.env = env; }
  // { day, n: 1 new device | 0 returning | absent, app: true on a device's first app open that day, fh: First Home page | absent }
  async fetch(req) {
    const { day, n, app, fh } = await req.json(), key = 'stat:' + day, store = this.ctx.storage;
    await this.ctx.blockConcurrencyWhile(async () => {
      const cur = await store.get(key) || JSON.parse(await this.env.EB_KV.get(key) || '{"n":0,"r":0,"app":0}');
      if (n === 1) cur.n++; else if (n === 0) cur.r++;
      if (app) cur.app = (cur.app || 0) + 1;
      if (fh) { cur.fh = cur.fh || {}; cur.fh[fh] = (cur.fh[fh] || 0) + 1; }
      await store.put(key, cur);
      if (await store.getAlarm() == null) await store.setAlarm(Date.now() + WAIT);
    });
    return new Response(null, { status: 204 });
  }
  // An error here makes Cloudflare run the alarm again, so a refused write is retried.
  async alarm() {
    const days = [...await this.ctx.storage.list({ prefix: 'stat:' })];
    for (const [key, cur] of days) await this.env.EB_KV.put(key, JSON.stringify(cur), { expirationTtl: TTL });
    // Earlier days are finished once copied; the newest stays here to keep adding to.
    for (const [key] of days.slice(0, -1)) await this.ctx.storage.delete(key);
  }
}
