'use strict';

/* =========================================================
   LeadPredictor – sales funnel calculator
   Customers = Total Revenue / Avg. Order Value
   Leads     = Customers / Lead Response Rate
   Prospects = Leads / Prospect Response Rate
   ========================================================= */

const $ = (id) => document.getElementById(id);

const els = {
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

/** "Nice" axis step (1, 2, 5 × 10^n) so we get about `target` ticks. */
function niceStep(max, target = 6) {
  if (max <= 0) return 1;
  const rough = max / target;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const norm = rough / magnitude;
  const nice = norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10;
  return Math.max(1, nice * magnitude);
}

/* ---------- Formatting ---------- */

function formatNumber(value) {
  return new Intl.NumberFormat('en-US').format(value);
}

function formatPercent(value, digits = 0) {
  return new Intl.NumberFormat('en-US', {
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
    tick.textContent = `${formatNumber(value)} people`;
    chart.xAxis.append(tick);
  }
}

function renderChart(funnel, months) {
  chart.data = monthlyBreakdown(funnel, months);

  const step = niceStep(funnel.prospects);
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
    `Month #${row.month}`,
    `Prospects: ${formatNumber(row.prospects)}`,
    `Leads: ${formatNumber(row.leads)}`,
    `Customers: ${formatNumber(row.customers)}`,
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

  chart.tooltip.style.left = `${Math.max(0, Math.min(anchorX, maxX))}px`;
  chart.tooltip.style.top = `${Math.max(0, top)}px`;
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

document.querySelectorAll('input, select').forEach((control) => {
  control.addEventListener('input', update);
});

update();
