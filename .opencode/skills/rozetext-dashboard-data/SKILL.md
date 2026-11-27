---
name: rozetext-dashboard-data
description: "Refresh the rozetext dashboard numbers from Instagram's professional dashboard for the 7, 14, 30 and 90 day ranges. Human-paced, read-only, saves to data/insights-account.json. Load when the user asks for fresh stats or to update the dashboard."
---

# rozetext-dashboard-data

## Browser mode (ask first)

Ask once, before the first page load, unless the user already chose a route this session:

> با کدوم مسیر بریم؟
> 1. اسکریپت: پروفایل اختصاصی Chrome، `npm run dashboard:collect`
> 2. browse: کروم خودت که همین حالا باز است

- **Script**: follow this file as written.
- **browse**: follow the browse route below plus `../rozetext/BROWSE-MODE.md`, and ignore the script commands.

### Browse route

1. Open `https://www.instagram.com/` and read the handle. It must be `rozetext.ir`.
2. For each range in 7, 14, 30 and 90, open `https://www.instagram.com/accounts/insights/?timeframe=<range>` once, and click the seven day tabs once for the active-times chart.
3. Keep the pauses from `Human behaviour` below. Four page loads in total, no range loaded twice.
4. Read the fields listed in `Data captured` and write `data/insights-account.json` in its current shape: `source`, `fetched_at`, `ranges.<days>` with `timeframe_days`, `fetched_at`, `ready`, `parsed`, `raw`. Read the file first and keep every key you are not updating.
5. Screenshot each range before leaving it and read the screenshot, as the script route does. Keep the same `runtime/dashboard-<range>.png` names if you keep them.

## What it does

Opens Instagram's Account insights in the already logged-in Chrome profile, reads the four ranges, and writes them to `data/insights-account.json` for the dashboard. Read-only: it never likes, follows, posts or sends anything.

Ranges, fixed and recorded: **7, 14, 30, 90 days**.

## Run

```bash
npm run dashboard:collect
```

- `--keep-open` keeps Chrome open for 5 minutes so the user can look around.
- `--force` bypasses the 5-minute cooldown.
- Progress is written to `runtime/dashboard-data.json` (`opening`, `range-7`, `range-14`, `range-30`, `range-90`, `done`, `error`).
- Screenshots: `runtime/dashboard-<range>.png`.
- Output: `data/insights-account.json`, one entry per range plus the raw page text and the active times for all seven days.

## Human behaviour (mandatory)

- One page load per range, four in total. Never loop, never reload a range twice in one run.
- For each range, click the seven day tabs once to read the active-times chart; this is not a reload.
- Random pauses of 1.8–4.5 seconds between pages, 2.5–4.5 after each load, 1.2–2.2 seconds between day tabs.
- Headed Chrome only. Do not run headless.
- Do not run two copies at once; one Chrome window per profile.
- The script refuses to run twice within 5 minutes unless `--force`. Respect it.
- No parallel tabs, no rapid range switching.

## Data captured

Per range: views (total, follower/non-follower split, viewers), interactions (total, split, accounts engaged), content views split (reels/stories), content interactions split (reels/stories/posts), profile visits, total followers, top content by interactions, and the active-times bars for all seven days plus the best day and hour.

Not available on this page: audience demographics (age, gender, city) and a follower-growth chart. Those are app-only or need another screen; do not invent them.

## Encoding

Every file here is UTF-8. Windows PowerShell 5.1 decodes UTF-8 as ANSI, so Persian shows as `U_O...`, and the console cannot render Persian glyphs even after `chcp 65001` (it prints `?????`). That is a viewer problem, not a broken file. Never re-save or transcode a file because a shell shows mojibake.

- Check the bytes instead of the console: `node -e "const fs=require('fs');new TextDecoder('utf-8',{fatal:true}).decode(fs.readFileSync(process.argv[1]))" <file>`. It throws on invalid UTF-8 and prints nothing on success.
- Read Persian output in the editor or the dashboard, not in the terminal.
- Scripts write UTF-8 without BOM: `fs.writeFileSync(path, text, 'utf8')`.
- `data/reports/rozetext-reels-*.md` is exported by the dashboard (`buildReportMarkdown` in `dashboard/src/lib/reels.ts`), not by this skill, and is already UTF-8.

## Session

If the page redirects to `/accounts/login`, the session expired. Stop, tell the user, and load `rozetext-login` before running again. Never ask for the password inside this skill.
