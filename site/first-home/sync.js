/* First home pages: keep "what I can afford" and "what I want" in the person's Easy Budgeting account,
   so they see the same thing on every device. Works without an account too (this device only). */
window.FH = (() => {
  const KEYS = { afford: 'eb.firsthome.v1', prefs: 'eb.firsthome.prefs.v1', alerts: 'eb.firsthome.alerts.v1', inspect: 'eb.firsthome.inspect.v1', rent: 'eb.firsthome.rent.v1' }, AT = 'eb.firsthome.at';
  let signed = false, timer = null, last = '';
  const read = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const mine = () => ({ afford: read(KEYS.afford), prefs: read(KEYS.prefs), alerts: read(KEYS.alerts), inspect: read(KEYS.inspect), rent: read(KEYS.rent) });
  async function push() {
    const body = JSON.stringify({ data: Object.assign(mine(), { at: localStorage.getItem(AT) || '' }) });
    try { const r = await fetch('/app/api/firsthome', { method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-EB': '1' }, body, keepalive: true }); if (r.status === 401) signed = false; } catch (e) { }
  }
  // Fetch the account copy; the newer of the account and this device wins.
  async function pull() {
    try {
      const r = await fetch('/app/api/firsthome', { credentials: 'same-origin' }); if (!r.ok) return false;
      signed = true; const j = await r.json(), d = j.data, here = localStorage.getItem(AT) || '';
      if (d && (d.at || '') > here) {
        Object.keys(KEYS).forEach(k => { if (d[k]) localStorage.setItem(KEYS[k], JSON.stringify(d[k])); else localStorage.removeItem(KEYS[k]); });
        localStorage.setItem(AT, d.at || '');
      } else if (here && (!d || here > (d.at || ''))) push();
      last = JSON.stringify(mine());
      return true;
    } catch (e) { return false; }
  }
  // Call after saving to this device: sends changes to the account a moment later.
  function touch() {
    const now = JSON.stringify(mine()); if (now === last) return; last = now;
    try { localStorage.setItem(AT, new Date().toISOString()); } catch (e) { }
    if (signed) { clearTimeout(timer); timer = setTimeout(push, 800); }
  }
  addEventListener('pagehide', () => { if (timer) { clearTimeout(timer); timer = null; push(); } });
  return { pull, touch, signed: () => signed };
})();
// Phones: the step pills scroll sideways, so bring the current step into view.
addEventListener('DOMContentLoaded', () => { const s = document.querySelector('.stepper'), on = s && s.querySelector('.on'); if (on && s.scrollWidth > s.clientWidth) s.scrollLeft = on.offsetLeft - 20; });
