// Asks the real AI for one "Buy, rent or wait?" answer from made-up figures and today's headlines, and fails if none comes back.
// Run by .github/workflows/check-guidance.yml when the guidance code changes. Costs about the same as one answer on the site.
import { cleanFigures, facts, guidance } from '../../worker/guide.js';

const figures = cleanFigures({ st: 'VIC', fhb: true, isNew: false, two: true, promised: true, buyBy: '2027-12', price: 650000, top: 650000, loan: 577800, maxLend: 610000, rate: 6.5, rep: 3652, repTest: 4858, stress: 27, cash: 90000, saveM: 1800, earn: 5, growth: 4, months: 12,
  dutyNow: 16216, dutyLater: 4923, priceUp: 26000, earned: 4991, waitNet: 14822, waitFlat: 40826, waitFall: 73331, rentW: 380, ownLess: 24538, own5: 15548, own10: -32541, own5Flat: 155019,
  home: { suburb: 'Kew', lo: 600000, hi: 650000, dep: 72200, need: 32500, guar: false } });
if (!figures) throw new Error('The sample figures no longer fit the checks in worker/guide.js');
if (!process.env.ANTHROPIC_API_KEY) throw new Error('ANTHROPIC_API_KEY is not set');
let items = []; try { items = (await (await fetch('https://easybudgeting.com.au/app/api/market?st=VIC')).json()).items || []; } catch (e) { console.log('No headlines:', e.message); }
console.log(facts(figures) + '\n\n' + items.length + ' headlines\n');
const start = Date.now(), r = await guidance(process.env, figures, items);
console.log(((Date.now() - start) / 1000).toFixed(1) + ' seconds, tokens ' + JSON.stringify(r.used) + '\n' + JSON.stringify(r.guide || r.why, null, 2));
if (!r.guide) process.exit(1);
