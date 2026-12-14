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

function readInputs() {
  return {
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

function update() {
  renderSlider(els.leadRate, els.leadRateValue);
  renderSlider(els.prospectRate, els.prospectRateValue);

  const funnel = calculateFunnel(readInputs());
  renderStats(funnel, toPercentages(funnel));
}

/* ---------- Init ---------- */

document.querySelectorAll('input, select').forEach((control) => {
  control.addEventListener('input', update);
});

update();
