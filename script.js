'use strict';

/* =========================================================
   LeadPredictor – sales funnel calculator
   Customers = Total Revenue / Avg. Order Value
   Leads     = Customers / Lead Response Rate
   Prospects = Leads / Prospect Response Rate
   ========================================================= */

const $ = (id) => document.getElementById(id);

const els = {
  language: $('language'),
  currency: $('currency'),
  start: $('campaign-start'),
  end: $('campaign-end'),
  revenue: $('total-revenue'),
  orderValue: $('avg-order-value'),
  leadRate: $('lead-rate'),
  prospectRate: $('prospect-rate'),
  leadRateValue: $('lead-rate-value'),
  prospectRateValue: $('prospect-rate-value'),
};

const STAGES = ['prospects', 'leads', 'customers'];

// Guards against float noise such as 10 / 0.1 = 100.00000000000001.
const EPSILON = 1e-9;

/** You can't have a fraction of a person, so every stage is rounded up. */
const ceilPeople = (value) => Math.max(0, Math.ceil(value - EPSILON));

/**
 * Computes the funnel. Rates are fractions (0.4 = 40%).
 * Returns zeros when any input is missing or not positive.
 */
function calculateFunnel({ revenue, orderValue, leadRate, prospectRate }) {
  const valid = [revenue, orderValue, leadRate, prospectRate].every(
    (n) => Number.isFinite(n) && n > 0
  );
  if (!valid) return { prospects: 0, leads: 0, customers: 0 };

  const customers = ceilPeople(revenue / orderValue);
  const leads = ceilPeople(customers / leadRate);
  const prospects = ceilPeople(leads / prospectRate);
  return { prospects, leads, customers };
}

/** Each stage as a percentage of prospects (prospects = 100%). */
function toPercentages(funnel) {
  const base = funnel.prospects;
  return Object.fromEntries(
    STAGES.map((stage) => [stage, base > 0 ? (funnel[stage] / base) * 100 : 0])
  );
}

/* ---------- Monthly breakdown (chart data) ---------- */

const DAY_MS = 24 * 60 * 60 * 1000;
const AVG_MONTH_DAYS = 365.25 / 12;
const MAX_MONTHS = 24;

/** Number of (started) months in the campaign, at least 1. */
function monthsBetween(start, end) {
  if (!(start instanceof Date) || !(end instanceof Date) || end <= start) return 1;
  const days = (end - start) / DAY_MS;
  return Math.min(MAX_MONTHS, Math.max(1, Math.ceil(days / AVG_MONTH_DAYS - EPSILON)));
}

/** Cumulative people per stage at the end of each month (linear ramp). */
function monthlyBreakdown(funnel, months) {
  return Array.from({ length: months }, (_, i) => {
    const share = (i + 1) / months;
    return {
      month: i + 1,
      prospects: Math.round(funnel.prospects * share),
      leads: Math.round(funnel.leads * share),
      customers: Math.round(funnel.customers * share),
    };
  });
}

/**
 * Smallest "nice" axis step (1, 2, 5 × 10^n) that covers `max` in at most
 * `maxIntervals` intervals, so the tick labels are guaranteed to fit.
 */
function niceStep(max, maxIntervals = 6) {
  if (max <= 0) return 1;
  const rough = max / maxIntervals;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const norm = rough / magnitude;
  const nice = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10;
  return Math.max(1, nice * magnitude);
}

/* ---------- i18n: language & currency ---------- */

const TRANSLATIONS = {
  en: {
    locale: 'en-US',
    language: 'Language',
    currency: 'Currency',
    campaignStart: 'Campaign Start',
    campaignEnd: 'Campaign End',
    totalRevenue: 'Total Revenue',
    avgOrderValue: 'Avg. Order Value',
    chartTitle: 'Funnel by month',
    months: 'Months',
    people: 'people',
    month: 'Month',
    prospects: 'Prospects',
    leads: 'Leads',
    customers: 'Customers',
    leadRate: 'Lead Response Rate',
    prospectRate: 'Prospect Response Rate',
    rates: 'Response rates',
  },
  bg: {
    locale: 'bg-BG',
    language: 'Език',
    currency: 'Валута',
    campaignStart: 'Начало на кампанията',
    campaignEnd: 'Край на кампанията',
    totalRevenue: 'Общи приходи',
    avgOrderValue: 'Средна стойност на поръчка',
    chartTitle: 'Фуния по месеци',
    months: 'Месеци',
    people: 'души',
    month: 'Месец',
    prospects: 'Потенциални',
    leads: 'Лийдове',
    customers: 'Клиенти',
    leadRate: 'Отговор на лийдове',
    prospectRate: 'Отговор на потенциални',
    rates: 'Нива на отговор',
  },
  de: {
    locale: 'de-DE',
    language: 'Sprache',
    currency: 'Währung',
    campaignStart: 'Kampagnenstart',
    campaignEnd: 'Kampagnenende',
    totalRevenue: 'Gesamtumsatz',
    avgOrderValue: 'Ø Bestellwert',
    chartTitle: 'Trichter nach Monat',
    months: 'Monate',
    people: 'Personen',
    month: 'Monat',
    prospects: 'Interessenten',
    leads: 'Leads',
    customers: 'Kunden',
    leadRate: 'Lead-Antwortrate',
    prospectRate: 'Interessenten-Antwortrate',
    rates: 'Antwortraten',
  },
};

const STORAGE_KEY = 'leadpredictor:prefs';

const state = {
  lang: 'en',
  currency: 'USD',
};

const t = (key) => TRANSLATIONS[state.lang][key] ?? TRANSLATIONS.en[key] ?? key;
const locale = () => t('locale');

/** Narrow currency symbol for the current locale, e.g. "$", "€", "лв.". */
function currencySymbol(code) {
  const parts = new Intl.NumberFormat(locale(), {
    style: 'currency',
    currency: code,
    currencyDisplay: 'narrowSymbol',
  }).formatToParts(0);
  return parts.find((part) => part.type === 'currency')?.value ?? code;
}

function applyLanguage() {
  document.documentElement.lang = state.lang;
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  document.querySelector('.rates').setAttribute('aria-label', t('rates'));

  // Currency option labels in the selected language, e.g. "€ Euro" / "€ евро".
  const names = new Intl.DisplayNames([locale()], { type: 'currency' });
  for (const option of els.currency.options) {
    const name = names.of(option.value);
    option.textContent = `${currencySymbol(option.value)} ${name.charAt(0).toUpperCase()}${name.slice(1)}`;
  }
}

function applyCurrency() {
  const symbol = currencySymbol(state.currency);
  document.querySelectorAll('[data-currency-symbol]').forEach((el) => {
    el.textContent = symbol;
  });
}

function loadPreferences() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)) ?? {};
    if (saved.lang in TRANSLATIONS) state.lang = saved.lang;
    if ([...els.currency.options].some((o) => o.value === saved.currency)) {
      state.currency = saved.currency;
    }
  } catch {
    /* ignore corrupt or unavailable storage */
  }
  els.language.value = state.lang;
  els.currency.value = state.currency;
}

function savePreferences() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* storage may be disabled – preferences just won't persist */
  }
}

els.language.addEventListener('change', () => {
  state.lang = els.language.value;
  applyLanguage();
  applyCurrency();
  savePreferences();
  update();
});

els.currency.addEventListener('change', () => {
  state.currency = els.currency.value;
  applyCurrency();
  savePreferences();
});

/* ---------- Formatting ---------- */

function formatNumber(value) {
  return new Intl.NumberFormat(locale()).format(value);
}

function formatPercent(value, digits = 0) {
  return new Intl.NumberFormat(locale(), {
    style: 'percent',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits === 0 ? 1 : digits,
  }).format(value / 100);
}

/* ---------- Reading inputs ---------- */

function readNumber(input) {
  const value = input.valueAsNumber;
  const invalid = input.value !== '' && !(value >= 0);
  input.setAttribute('aria-invalid', String(invalid));
  return value;
}

function readDate(input) {
  return input.value ? new Date(`${input.value}T00:00:00`) : null;
}

function readInputs() {
  return {
    start: readDate(els.start),
    end: readDate(els.end),
    revenue: readNumber(els.revenue),
    orderValue: readNumber(els.orderValue),
    leadRate: Number(els.leadRate.value) / 100,
    prospectRate: Number(els.prospectRate.value) / 100,
  };
}

/* ---------- Rendering ---------- */

function renderSlider(slider, output) {
  const { min, max, value } = slider;
  const fill = ((value - min) / (max - min)) * 100;
  slider.style.setProperty('--fill', `${fill}%`);
  output.textContent = formatPercent(Number(value), 2);
}

function renderStats(funnel, percentages) {
  for (const stage of STAGES) {
    $(`${stage}-value`).textContent = formatNumber(funnel[stage]);
    $(`${stage}-percent`).textContent = formatPercent(percentages[stage]);
    $(`${stage}-fill`).style.width = `${percentages[stage]}%`;
  }
}

/* ---------- Chart ---------- */

const chart = {
  area: $('chart-area'),
  grid: $('chart-grid'),
  rows: $('chart-rows'),
  xAxis: $('chart-x-axis'),
  tooltip: $('chart-tooltip'),
  data: [],
};

const pct = (value, max) => `${max > 0 ? (value / max) * 100 : 0}%`;

/**
 * How many axis intervals fit without the tick labels overlapping, based on
 * the current axis width (fewer ticks on phones, more on wide screens).
 */
function maxAxisIntervals(maxValue) {
  const width = chart.xAxis.clientWidth;
  if (!width) return 6;

  // Measure a worst-case label with the real tick styles.
  const probe = document.createElement('span');
  probe.className = 'chart__tick';
  probe.style.visibility = 'hidden';
  probe.textContent = `${formatNumber(Math.ceil(maxValue * 2))} ${t('people')}`;
  chart.xAxis.append(probe);
  const labelWidth = probe.offsetWidth + 12; // + minimum gap between labels
  probe.remove();

  return Math.max(2, Math.floor(width / labelWidth));
}

function renderAxis(axisMax, step) {
  chart.grid.replaceChildren();
  chart.xAxis.replaceChildren();

  for (let value = 0; value <= axisMax + EPSILON; value += step) {
    const line = document.createElement('span');
    line.className = 'chart__gridline';
    line.style.left = pct(value, axisMax);
    chart.grid.append(line);

    const tick = document.createElement('span');
    tick.className = 'chart__tick';
    tick.style.left = pct(value, axisMax);
    tick.textContent = `${formatNumber(value)} ${t('people')}`;
    chart.xAxis.append(tick);
  }
}

function renderChart(funnel, months) {
  chart.data = monthlyBreakdown(funnel, months);

  const step = niceStep(funnel.prospects, maxAxisIntervals(funnel.prospects));
  const axisMax = Math.max(step, Math.ceil(funnel.prospects / step) * step);
  renderAxis(axisMax, step);

  chart.rows.replaceChildren(
    ...chart.data.map((row, index) => {
      const item = document.createElement('div');
      item.className = 'chart__row';
      item.setAttribute('role', 'listitem');
      item.tabIndex = 0;
      item.dataset.index = String(index);
      item.setAttribute('aria-label', tooltipText(row).join(', '));

      const label = document.createElement('span');
      label.className = 'chart__month';
      label.textContent = String(row.month);

      const track = document.createElement('div');
      track.className = 'chart__track';
      for (const stage of STAGES) {
        const bar = document.createElement('span');
        bar.className = `chart__bar chart__bar--${stage}`;
        bar.style.width = pct(row[stage], axisMax);
        track.append(bar);
      }

      item.append(label, track);
      return item;
    })
  );
  hideTooltip();
}

/* ---------- Tooltip ---------- */

function tooltipText(row) {
  return [
    `${t('month')} #${row.month}`,
    `${t('prospects')}: ${formatNumber(row.prospects)}`,
    `${t('leads')}: ${formatNumber(row.leads)}`,
    `${t('customers')}: ${formatNumber(row.customers)}`,
  ];
}

function showTooltip(rowEl, clientX) {
  const row = chart.data[Number(rowEl.dataset.index)];
  if (!row) return;

  chart.tooltip.replaceChildren(
    ...tooltipText(row).map((line) => {
      const div = document.createElement('div');
      div.textContent = line;
      return div;
    })
  );
  chart.tooltip.hidden = false;

  // Position next to the cursor (or the bar end when focused via keyboard),
  // clamped so the tooltip never leaves the chart area.
  const area = chart.area.getBoundingClientRect();
  const rowBox = rowEl.getBoundingClientRect();
  const barEnd = rowEl.querySelector('.chart__bar--prospects').getBoundingClientRect().right;
  const anchorX = (clientX ?? barEnd) - area.left + 12;
  const maxX = area.width - chart.tooltip.offsetWidth - 4;
  const top = rowBox.top - area.top + rowBox.height / 2 - chart.tooltip.offsetHeight / 2;
  const maxY = area.height - chart.tooltip.offsetHeight - 4;

  chart.tooltip.style.left = `${Math.max(0, Math.min(anchorX, maxX))}px`;
  chart.tooltip.style.top = `${Math.max(0, Math.min(top, maxY))}px`;
}

function hideTooltip() {
  chart.tooltip.hidden = true;
}

chart.rows.addEventListener('pointermove', (event) => {
  const rowEl = event.target.closest('.chart__row');
  if (rowEl) showTooltip(rowEl, event.clientX);
  else hideTooltip();
});
chart.rows.addEventListener('pointerleave', hideTooltip);
chart.rows.addEventListener('focusin', (event) => showTooltip(event.target));
chart.rows.addEventListener('focusout', hideTooltip);

/* ---------- Update cycle ---------- */

function update() {
  renderSlider(els.leadRate, els.leadRateValue);
  renderSlider(els.prospectRate, els.prospectRateValue);

  const inputs = readInputs();
  const funnel = calculateFunnel(inputs);
  renderStats(funnel, toPercentages(funnel));
  renderChart(funnel, monthsBetween(inputs.start, inputs.end));
}

/* ---------- Init ---------- */

document.querySelectorAll('input').forEach((control) => {
  control.addEventListener('input', update);
});

// Re-render when the chart width changes (rotation, window resize) so the
// number of axis ticks always fits the available space.
let lastAxisWidth = 0;
new ResizeObserver(() => {
  const width = chart.xAxis.clientWidth;
  if (width !== lastAxisWidth) {
    lastAxisWidth = width;
    update();
  }
}).observe(chart.xAxis);

loadPreferences();
applyLanguage();
applyCurrency();
update();
