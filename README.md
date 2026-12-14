# LeadPredictor

A small dark-themed dashboard that estimates how many **prospects** and **leads** a sales campaign needs to reach a revenue goal.

**Live demo:** https://leadpredictor-funnel-calculator.netlify.app

Built with plain **HTML, CSS and Vanilla JavaScript**. No frameworks and no build step.

## How it works

| Stage     | Formula                                  |
|-----------|------------------------------------------|
| Customers | `Total Revenue / Avg. Order Value`        |
| Leads     | `Customers / Lead Response Rate`          |
| Prospects | `Leads / Prospect Response Rate`          |

* Values are rounded **up**, since you can't have part of a person.
* Card percentages are relative to Prospects (Prospects = 100%).
* The chart splits the campaign (start → end date) into months and shows the cumulative Prospects / Leads / Customers for each month. Hover over a bar, or focus it with the keyboard, to see a tooltip.
* Everything recalculates as you type or move a slider.
* Language (English / Български / Deutsch) and currency (USD, EUR, GBP, BGN) can be switched; the choice is saved in `localStorage`.

## Project structure

```
index.html   – page markup
styles.css   – dark theme and layout
script.js    – calculator, chart, tooltip and i18n
netlify.toml – Netlify configuration (static site, no build)
```

## Run locally

Open `index.html` in a browser, or serve the folder:

```bash
npx serve .
```

## Deployment

The Netlify site is linked to this repository: every merge into `main` triggers a new production deploy automatically (static publish of the repo root, configured in `netlify.toml`).

## Workflow

All changes went through feature branches and pull requests into `main`, including one change that was reverted with `git revert` (see PR #6 and PR #7).
