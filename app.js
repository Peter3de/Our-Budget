// Household Budget Australia. All money is in AUD. Figures are stored only in this browser.
const KEY = 'budget-au-v1';
const EXPENSES = [
  ['rent', 'Rent or mortgage repayments', false],
  ['electricity', 'Electricity', false],
  ['gas', 'Gas', false],
  ['water', 'Water', false],
  ['internet', 'Internet and phones', false],
  ['groceries', 'Groceries', false],
  ['transport', 'Fuel, public transport and tolls', false],
  ['car', 'Car running costs (registration, servicing)', true],
  ['insurance', 'Insurance: home, contents, car, health (yearly)', true],
  ['school', 'Childcare and school costs', false],
  ['health', 'Medical and pharmacy', false],
  ['subs', 'Subscriptions (streaming, apps, memberships)', false],
  ['dining', 'Eating out and takeaway', false],
  ['personal', 'Clothing and personal care', false],
  ['gifts', 'Gifts and holidays (yearly)', true],
  ['other', 'Other', false]
];
const INCOME = [['income1', 'Your take-home pay'], ['income2', "Partner's take-home pay"], ['otherIncome', 'Other income (pensions, Centrelink, side income)']];
// Times per month each pay period occurs, on average. Each income field has a matching "<id>Freq" select.
const PERIODS = { monthly: 1, fortnightly: 26 / 12, weekly: 52 / 12 };
const PERIOD_LABELS = { monthly: 'Monthly', fortnightly: 'Fortnightly', weekly: 'Weekly' };
const SAVINGS = ['savings', 'rate', 'taxRate', 'inflation'];
const $ = id => document.getElementById(id);
const num = id => Math.max(0, Number($(id).value) || 0);
const money = v => (v < 0 ? '−' : '') + new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD', maximumFractionDigits: 0 }).format(Math.abs(v));

// An income amount converted to a monthly figure, using its pay frequency (defaults to monthly).
function perMonth(s, id) {
  return (s[id] || 0) * (PERIODS[s[id + 'Freq']] || 1);
}

// Pure calculation (also used by the tests). s = plain object of inputs.
function compute(s) {
  const income = INCOME.reduce((a, [k]) => a + perMonth(s, k), 0);
  const spend = EXPENSES.reduce((a, [k, , yearly]) => a + (s[k] || 0) / (yearly ? 12 : 1), 0);
  const left = income - spend;
  const savingsRate = income > 0 ? left / income * 100 : null;
  const netRate = (s.rate || 0) * (1 - (s.taxRate || 0) / 100);
  const interestMonth = (s.savings || 0) * netRate / 100 / 12;
  const coverMonths = spend > 0 ? (s.savings || 0) / spend : null;
  const real = s.inflation > 0 ? ((1 + netRate / 100) / (1 + s.inflation / 100) - 1) * 100 : null;
  return { income, spend, left, savingsRate, netRate, interestMonth, coverMonths, real, leftWithInterest: left + interestMonth };
}

// Removes the rental income row (label, amount and dropdown) in case the HTML still contains it.
function removeOldFields() {
  ['rent_in', 'rent_inFreq'].forEach(id => {
    const el = $(id);
    if (!el) return;
    const row = el.closest('.income-field') || el.closest('label') || el;
    row.remove();
  });
}

// Creates the Monthly / Fortnightly / Weekly dropdown beside each income field.
// Built here so it appears even if the HTML does not contain it.
function ensureFrequencySelects() {
  INCOME.forEach(([id, label]) => {
    if ($(id + 'Freq')) return;
    const input = $(id);
    if (!input) return;
    const sel = document.createElement('select');
    sel.id = id + 'Freq';
    sel.setAttribute('aria-label', 'How often is paid: ' + label);
    Object.keys(PERIOD_LABELS).forEach(v => {
      const o = document.createElement('option');
      o.value = v;
      o.textContent = PERIOD_LABELS[v];
      sel.appendChild(o);
    });
    sel.value = 'monthly';
    sel.style.marginLeft = '0.5rem';
    sel.style.padding = '0.3rem';
    sel.style.font = 'inherit';
    const row = document.createElement('label');
    row.className = 'freq';
    row.style.display = 'block';
    row.style.margin = '0.25rem 0 0.75rem';
    row.appendChild(document.createTextNode('How often is this paid?'));
    row.appendChild(sel);
    const host = input.closest('label') || input;
    host.insertAdjacentElement('afterend', row);
  });
}

function read() {
  const s = {};
  INCOME.forEach(([id]) => {
    s[id] = num(id);
    const f = $(id + 'Freq');
    s[id + 'Freq'] = f && PERIODS[f.value] ? f.value : 'monthly';
  });
  EXPENSES.forEach(([k]) => s[k] = num(k));
  SAVINGS.forEach(id => s[id] = num(id));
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
  else if (c.income > 0 && c.spend > 0) alerts.push(['ok', `You keep ${money(c.left)} a month before savings interest.`]);
  if (c.coverMonths !== null) {
    if (c.coverMonths < 3) alerts.push(['warn', `Savings cover ${c.coverMonths.toFixed(1)} months of spending. A common rule of thumb is at least 3 months for emergencies.`]);
    else alerts.push(['ok', `Savings cover ${c.coverMonths.toFixed(1)} months of spending.`]);
  }
  if (c.real !== null && c.real < 0) alerts.push(['warn', `After tax, interest of ${c.netRate.toFixed(2)}% is below inflation of ${s.inflation}%, so your savings lose buying power.`]);
  $('alerts').innerHTML = '<h2>Checks</h2>' + alerts.map(([k, t]) => `<div class="alert ${k}">${t}</div>`).join('');

  $('savingsResult').innerHTML =
    `<div class="row"><span>Interest each month, after tax</span><strong>${money(c.interestMonth)}</strong></div>` +
    `<div class="row"><span>Interest rate after tax</span><strong>${c.netRate.toFixed(2)}%</strong></div>` +
    `<div class="row"><span>Left over, including savings interest</span><strong class="${c.leftWithInterest < 0 ? 'neg' : ''}">${money(c.leftWithInterest)}</strong></div>` +
    (c.real !== null ? `<div class="row"><span>Real return after inflation</span><strong class="${c.real < 0 ? 'neg' : ''}">${c.real.toFixed(1)}%</strong></div>` : '');

  const rows = EXPENSES.map(([k, label, yearly]) => [label.replace(/ \(yearly\)/, ''), s[k] / (yearly ? 12 : 1)]).filter(r => r[1] > 0).sort((a, b) => b[1] - a[1]);
  $('breakdown').innerHTML = rows.length
    ? rows.map(([n, v]) => `<div class="bar"><span>${n}</span><progress max="100" value="${(v / c.spend * 100).toFixed(1)}" aria-label="${n}"></progress><strong>${money(v)}</strong></div>`).join('')
    : '<p class="note">Your biggest spending categories will appear here.</p>';
  save(s);
}

function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)) } catch (e) {} }
function load() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY) || 'null') } catch (e) {}
  apply(saved || {});
}
// Fills the form from saved or restored data. Fields missing from the data are cleared, so a restore replaces everything.
// Older data with a single combined "utilities" amount is moved into Electricity, so you can split it into gas and water.
function apply(data) {
  data = Object.assign({}, data || {});
  if (typeof data.utilities === 'number' && !('electricity' in data)) data.electricity = data.utilities;
  const ok = v => typeof v === 'number' && isFinite(v) && v >= 0;
  const ids = [...INCOME.map(x => x[0]), ...EXPENSES.map(x => x[0]), ...SAVINGS];
  for (const id of ids) $(id).value = ok(data[id]) ? data[id] : '';
  for (const [id] of INCOME) {
    const f = data[id + 'Freq'];
    const sel = $(id + 'Freq');
    if (sel) sel.value = Object.prototype.hasOwnProperty.call(PERIODS, f) ? f : 'monthly';
  }
}

function buildForm() {
  removeOldFields();
  $('expenseFields').innerHTML = EXPENSES.map(([k, label]) =>
    `<label>${label} <input id="${k}" type="number" min="0" step="0.01" data-money inputmode="decimal" value=""></label>`).join('');
  ensureFrequencySelects();
  document.querySelectorAll('input').forEach(e => e.addEventListener('input', render));
  document.querySelectorAll('select').forEach(e => e.addEventListener('change', render));
  $('rate').value = ''; $('taxRate').value = ''; $('inflation').value = '';
}

$('backup').onclick = () => {
  const blob = new Blob([JSON.stringify({ app: 'budget-au', version: 1, data: read() }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'household-budget-backup.json'; a.click();
  URL.revokeObjectURL(a.href);
};
$('restore').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (d.app !== 'budget-au' || !d.data) throw Error('not a budget backup');
    if (!confirm('Replace the figures on this screen with the backup?')) return;
    apply(d.data); render();
  } catch (err) { alert('This backup file is not valid.'); }
  e.target.value = '';
};
$('reset').onclick = () => {
  if (!confirm('Clear all figures? Download a backup first if you want to keep them.')) return;
  document.querySelectorAll('input[type=number]').forEach(e => e.value = '');
  render();
};

buildForm();
load();
render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
window.compute = compute;
