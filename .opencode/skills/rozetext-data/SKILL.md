---
name: rozetext-data
description: "Run the daily rozetext data collection: the dashboard snapshot first, then the Meta Business Suite exports, all saved under data/runs/<date>/dashboard and /meta-suite. Load when the user asks to collect or refresh all page data for today."
---

# rozetext-data

One command for the daily snapshot. It runs the other skills' scripts in order and files the results by date.

## Browser mode (ask first)

Ask once, before the first step, unless the user already chose a route this session:

> با کدوم مسیر بریم؟
> 1. اسکریپت: `npm run data:collect` که هر دو مهارت را با پروفایل اختصاصی اجرا می‌کند
> 2. browse: هر دو مهارت را در حالت browse روی کروم خودت اجرا کن

- **Script**: follow this file as written.
- **browse**: run `rozetext-dashboard-data` and then `rozetext-meta-suite`, each in its own browse route, in the same order. Follow `../rozetext/BROWSE-MODE.md` for the shared rules.

Browse route additions:

1. One date folder per local day, same as the script: `data/runs/<date>/dashboard/` and `data/runs/<date>/meta-suite/`. After both skills finish, copy their outputs the way `collect-data.mjs` does: `data/insights-account.json` → `dashboard/insights-account.json`; the newest `Aug-*.csv` and `content-table.csv|json` → `meta-suite/`; `exports/insights/*` → `meta-suite/insights/`; `exports/audience/*` → `meta-suite/audience/`; `exports/ranges/*` → `meta-suite/ranges/`.
2. Write `data/runs/<date>/manifest.json` with the same keys as the script writes: `date`, `started_at`, `full`, `steps` (`name`, `code`, `at`), `files`, `finished_at`. Use `code: 0` for a step that finished and `code: 1` for one that failed; never drop the field.
3. A step that stopped on a challenge is a failure in the manifest, with the reason in the run report. Do not fill its files from an older run.
4. With `--full`, also collect the seven date ranges from `rozetext-meta-suite` and add a `meta-ranges` step to the manifest.

## Run

```bash
npm run data:collect
```

- `--full` also runs `meta:ranges` (the seven date ranges). It adds roughly ten minutes.
- Status: `runtime/collect-data.json`.
- Manifest: `data/runs/<date>/manifest.json`.

## Order

1. `rozetext-dashboard-data` → `scripts/dashboard-data.mjs` (7/14/30/90 account insights)
2. `rozetext-meta-suite`:
   - `meta-export` (posts CSV)
   - `meta-insights` (four Results charts)
   - `meta-audience` (demographics, trends, top content formats)
   - `meta-content` (watch time table)
   - `meta-ranges` only with `--full`

## Output

```
data/runs/2026-11-12/
├─ manifest.json
├─ dashboard/
│  └─ insights-account.json
└─ meta-suite/
   ├─ Aug-01-2026_Nov-11-2026_<id>.csv
   ├─ content-table.json
   ├─ content-table.csv
   ├─ insights/
   ├─ audience/
   └─ ranges/        (only with --full)
```

- One folder per local date. Running twice on the same day replaces the files in the same folder and updates the manifest.
- `manifest.json` lists every step, its exit code, and every saved file.

## Preconditions

- Instagram session valid for the dashboard (run `rozetext-login` if it expired).
- Facebook session valid for Meta (cookies imported or logged in).
- If a step exits with code `3`, the run stops with `needs_session`, naming the step.

## Human behaviour

- Sequential only, one Chrome profile at a time, never parallel.
- Pauses between steps; the child scripts already pace their own pages.
- One collection per day unless the user asks again.
