// Household Budget Australia. All money is in AUD. Figures are stored only in this browser.
const KEY = 'budget-au-v1';

// [key, label, default pay frequency]
const EXPENSES = [
  ['rent', 'Rent or mortgage repayments', 'monthly'],
  ['electricity', 'Electricity', 'monthly'],
  ['gas', 'Gas', 'monthly'],
  ['water', 'Water', 'monthly'],
  ['internet', 'Internet and phones', 'monthly'],
  ['groceries', 'Groceries', 'weekly'],
  ['transport', 'Fuel, public transport and tolls', 'weekly'],
  ['car', 'Car registration and servicing', 'quarterly'],
  ['insurance_car', 'Car insurance', 'monthly'],
  ['insurance_health', 'Health insurance', 'monthly'],
  ['insurance_home', 'Home and contents insurance', 'monthly'],
  ['school', 'Childcare and school costs', 'yearly'],
  ['health', 'Medical and pharmacy', 'monthly'],
  ['subs', 'Subscriptions (streaming, apps, memberships)', 'monthly'],
  ['dining', 'Eating out and takeaway', 'monthly'],
  ['personal', 'Clothing and personal care', 'monthly'],
  ['gifts', 'Gifts and holidays', 'yearly'],
  ['other', 'Other', 'monthly']
];

const INCOME = [
  ['income1', 'Your take-home pay'],
  ['income2', "Partner's take-home pay"],
  ['otherIncome', 'Other income (pensions, Centrelink, side income)']
];

// Times per month each pay period occurs, on average.
const PERIODS = { monthly: 1, fortnightly: 26 / 12, weekly: 52 / 12, quarterly: 4 / 12, yearly: 1 / 12 };
const PERIOD_LABELS = { monthly: 'Monthly', fortnightly: 'Fortnightly', weekly: 'Weekly', quarterly: 'Quarterly', yearly: 'Yearly' };
const EXPENSE_FREQS = ['monthly', 'fortnightly', 'weekly', 'quarterly', 'yearly'];

// Frequencies used by saved data from the previous version, which had no frequency field.
// The old single "insurance" amount is moved into insurance_home.
const LEGACY_FREQ = { insurance_home: 'yearly', gifts: 'yearly' };

const DEFAULT_FREQ = {};
INCOME.forEach(([id]) => DEFAULT_FREQ[id] = 'monthly');
EXPENSES.forEach(([k, , f]) => DEFAULT_FREQ[k] = f);

const $ = id => document.getElementById(id);
const num = id => Math.max(0, Number($(id).value) || 0);
const money = v => (v < 0 ? '−' : '') + new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD', maximumFractionDigits: 0 }).format(Math.abs(v));
const isFreq = f => Object.prototype.hasOwnProperty.call(PERIODS, f);

// An amount converted to a monthly figure, using its frequency (defaults to monthly).
function perMonth(s, id) {
  return (s[id] || 0) * (PERIODS[s[id + 'Freq']] || 1);
}

// Pure calculation (also used by the tests). s = plain object of inputs.
function compute(s) {
  const income = INCOME.reduce((a, [k]) => a + perMonth(s, k), 0);
  const spend = EXPENSES.reduce((a, [k]) => a + perMonth(s, k), 0);
  const left = income - spend;
  const savingsRate = income > 0 ? left / income * 100 : null;
  const coverMonths = spend > 0 ? (s.savings || 0) / spend : null;
  return { income, spend, left, savingsRate, coverMonths };
}

// Removes the old rental income row (label, amount and dropdown) if an older index.html still contains it.
function removeOldFields() {
  ['rent_in', 'rent_inFreq'].forEach(id => {
    const el = $(id);
    if (!el) return;
    const row = el.closest('.income-field') || el.closest('label') || el;
    row.remove();
  });
}

function freqOf(id) {
  const sel = $(id + 'Freq');
  return sel && isFreq(sel.value) ? sel.value : 'monthly';
}

function read() {
  const s = { version: 2 };
  INCOME.forEach(([id]) => { s[id] = num(id); s[id + 'Freq'] = freqOf(id); });
  EXPENSES.forEach(([k]) => { s[k] = num(k); s[k + 'Freq'] = freqOf(k); });
  s.savings = num('savings');
  return s;
}

function render() {
  const s = read(), c = compute(s);
  $('kIncome').textContent = money(c.income);
  $('kSpend').textContent = money(c.spend);
  $('kLeftLabel').textContent = c.left >= 0 ? 'Left over each month' : 'Shortfall each month';
  $('kLeft').textContent = money(Math.abs(c.left));
  $('kLeft').className = c.left < 0 ? 'neg' : '';
  $('kRate').textContent = c.savingsRate === null ? '—' : Math.round(c.savingsRate) + '%';
  $('kRate').className = c.savingsRate !== null && c.savingsRate < 0 ? 'neg' : '';

  const alerts = [];
  if (c.income === 0 && c.spend === 0) alerts.push(['warn', 'Start by entering your income and spending above.']);
  if (c.income > 0 && c.left < 0) alerts.push(['bad', `You spend ${money(-c.left)} more than you earn each month.`]);
  else if (c.income > 0 && c.spend > 0) alerts.push(['ok', `You keep ${money(c.left)} a month.`]);
  if (c.coverMonths !== null) {
    if (c.coverMonths < 3) alerts.push(['warn', `Savings cover ${c.coverMonths.toFixed(1)} months of spending. A common rule of thumb is at least 3 months for emergencies.`]);
    else alerts.push(['ok', `Savings cover ${c.coverMonths.toFixed(1)} months of spending.`]);
  }
  $('alerts').innerHTML = '<h2>Checks</h2>' + alerts.map(([k, t]) => `<div class="alert ${k}">${t}</div>`).join('');

  // Each expense as a share of monthly income (bars are capped at 100%).
  const pctOf = v => c.income > 0 ? v / c.income * 100 : null;
  const rows = EXPENSES.map(([k, label]) => [label, perMonth(s, k)])
    .filter(r => r[1] > 0)
    .sort((a, b) => b[1] - a[1]);
  $('breakdown').innerHTML = rows.length
    ? rows.map(([n, v]) => {
        const p = pctOf(v);
        const bar = p === null ? 0 : Math.min(p, 100).toFixed(1);
        const pctText = p === null ? '' : ` (${p.toFixed(1)}%)`;
        return `<div class="bar"><span>${n}</span><progress max="100" value="${bar}" aria-label="${n}"></progress><strong>${money(v)}${pctText}</strong></div>`;
      }).join('') +
      (c.income > 0
        ? `<p class="note">Total spending is ${(c.spend / c.income * 100).toFixed(1)}% of your monthly income.</p>`
        : '<p class="note">Enter your income to see each expense as a percentage of it.</p>')
    : '<p class="note">Your biggest spending categories will appear here.</p>';
  save(s);
}

function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }

function load() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
  apply(saved || {}, !!saved && saved.version !== 2);
}

// Fills the form from saved or restored data. Fields missing from the data are cleared.
// legacy = true when the data came from the previous version and has no frequency fields.
function apply(data, legacy) {
  data = Object.assign({}, data || {});
  // Older data with a single combined "utilities" amount is moved into Electricity.
  if (typeof data.utilities === 'number' && !('electricity' in data)) data.electricity = data.utilities;
  // Older data with a single "insurance" amount is moved into Home and contents insurance.
  if ('insurance' in data && !('insurance_home' in data)) {
    data.insurance_home = data.insurance;
    if (data.insuranceFreq) data.insurance_homeFreq = data.insuranceFreq;
  }
  const ok = v => typeof v === 'number' && isFinite(v) && v >= 0;
  const setAmount = id => { $(id).value = ok(data[id]) ? data[id] : ''; };
  const setFreq = id => {
    const sel = $(id + 'Freq');
    if (!sel) return;
    const f = data[id + 'Freq'];
    sel.value = isFreq(f) ? f : (legacy ? (LEGACY_FREQ[id] || 'monthly') : DEFAULT_FREQ[id]);
  };
  INCOME.forEach(([id]) => { setAmount(id); setFreq(id); });
  EXPENSES.forEach(([k]) => { setAmount(k); setFreq(k); });
  setAmount('savings');
}

function buildForm() {
  removeOldFields();
  const freqOptions = EXPENSE_FREQS.map(v => `<option value="${v}">${PERIOD_LABELS[v]}</option>`).join('');
  $('expenseFields').innerHTML = EXPENSES.map(([k, label]) =>
    `<div class="income-field">` +
      `<label for="${k}">${label}</label>` +
      `<div class="pair">` +
        `<input id="${k}" type="number" min="0" step="0.01" data-money inputmode="decimal">` +
        `<select id="${k}Freq" aria-label="${label}: how often">${freqOptions}</select>` +
      `</div>` +
    `</div>`).join('');
  document.querySelectorAll('input, select').forEach(e => {
    e.addEventListener('input', render);
    e.addEventListener('change', render);
  });
}

$('backup').onclick = () => {
  const blob = new Blob([JSON.stringify({ app: 'budget-au', version: 1, data: read() }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'household-budget-backup.json';
  a.click();
  URL.revokeObjectURL(a.href);
};

$('restore').onchange = async e => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (d.app !== 'budget-au' || !d.data) throw Error('not a budget backup');
    if (!confirm('Replace the figures on this screen with the backup?')) return;
    apply(d.data, d.data.version !== 2);
    render();
  } catch (err) {
    alert('This backup file is not valid.');
  }
  e.target.value = '';
};

$('reset').onclick = () => {
  if (!confirm('Clear all figures? Download a backup first if you want to keep them.')) return;
  apply({}, false);
  render();
};

buildForm();
load();
render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
window.compute = compute;
