# rozetext

Repo rules for agents working on this project.

## What this repo is

One data model, four working parts:

- `dashboard/` — Next.js App Router dashboard (Persian RTL, light and dark): stats, content, analyzer, benchmark, schedule, audience, Telegram.
- `scripts/` — Node + Playwright collectors and data builders that fill `data/`; run through the root `npm run ...` commands.
- `bot/` — Telegram bot, skill buttons and the miniapp.
- `.opencode/skills/rozetext/` — the page's content skills.

There is no `site/`, `server/` or `lib/` directory. The public media-kit site is not built.

Read `docs/ARCHITECTURE.md` before structural changes. Read `dashboard/DESIGN.md` and the page skill before any UI or copy work.

## Stack rules

- Node 22+, ES modules. Scripts and bot have no build step; the dashboard does (`next build`).
- Dashboard: Next.js App Router, React, TypeScript strict, MUI. Keep it Persian RTL.
- No new runtime dependencies without asking first. The root package has `playwright-core` only.
- Dashboard APIs read `../data` relative to `dashboard/`; run `next dev` and `next start` from `dashboard/`.
- One data store: `data/`. Do not create a second one.
- No CDN. Fonts are self-hosted.

## Data rules

- Every metric carries its source and `fetched_at`. No invented, estimated or undated numbers.
- Writes are atomic: write `*.tmp`, then rename.
- A collection run lives in `data/runs/<date>/{dashboard,meta-suite}`. `data/exports` is built from the newest run; never hand-edit it.
- `data/main-database/reels_database.json` is edited only through the analyzer and `/api/reels`; its shape is `active_account` + `accounts.<name>.items.<reelCode>`.
- Missing private metrics stay missing. Do not fill them with guesses.

## Secrets

- Keys come from env only; `.env.example` documents the names.
- Never put a key in `dashboard/`, `bot/`, `data/` or the miniapp output.
- `.env` is gitignored.

## Commands

```
rozetext.cmd             # double-click: start the dashboard and open it
npm run dashboard:dev    # dashboard on localhost:3000
npm run dashboard:build  # type-check + production build
npm run dashboard:data   # rebuild the dashboard snapshot from data/exports
npm run data:collect     # daily collection into data/runs/<date> (--full for all ranges)
npm run creator:videos   # download the 30 creator backgrounds (PEXELS_API_KEY)
npm run creator:import   # trim runtime/pexels-videos.json into the creator folder
npm run bot              # Telegram bot: skill buttons -> opencode run
npm run direct:admin     # DM scan/send/inspect on the page profile
```

The full list is in `package.json` and `docs/ARCHITECTURE.md`.

## Docs stay current

Docs are part of the task, not a follow-up. A task that changes a folder, route, command, flag, data file or skill step is not finished until the matching doc is updated in the same commit.

- `docs/ARCHITECTURE.md` — what exists: structure, data flow, routes, commands, data shapes. Its «وضعیت فعلی» table carries the date and the state of each part; update it when a phase moves.
- `dashboard/README.md` — dashboard routes and where each number comes from.
- `dashboard/DESIGN.md` and `dashboard/DELIVERY-GATE.md` — visual rules, gate status and known gaps.
- `.opencode/skills/*/SKILL.md` and `BROWSE-MODE.md` — each skill's steps, flags, files, caps and statuses.
- `AGENTS.md` — these rules.

Docs describe the repo as it is. Planned work is labelled `planned`; never write a folder, route, command or flag as current unless it exists. When a name or command changes, grep the docs for the old one before committing.

## Style

- Dashboard: Persian RTL, self-hosted fonts, no CDN.
- Follow antislop while writing UI or copy; the skill is installed globally.

## Commits

- The moment the user approves a finished change, commit and push it. Do not wait to be asked again.
- Stage only the files that change touched. The same working tree may hold other agents' edits and the user's own work; never include them.
- Run `git status` first, then add paths explicitly. Never use `git add -A` or `git commit -a`.
- Commit messages: `area: what changed` (bot, data, dashboard, docs, script, skill).
- Push to `main` and report the result. If the push fails, say so plainly; do not retry with force.
