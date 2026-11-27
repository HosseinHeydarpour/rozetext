---
name: rozetext
description: "Core skill for the rozetext.ir Instagram page: identity, data rules, and routing to its sub-skills. Load when working on rozetext content, the site, the dashboard, or account access."
---

# rozetext

Page: @rozetext.ir — Persian poetry (دلنوشته) and typography.
Domain: rozetext.ir
Repo: HosseinHeydarpour/rozetext (private)

## Browser modes

The browser skills run one of two ways and ask before the first browser step:

1. **Script**: Playwright on the rozetext Chrome profiles, the `npm run ...` commands. Required for anything that logs in, imports cookies, or uses the collector profile.
2. **browse**: the user's own Chrome through the browse MCP server. Same skills, same outputs, their existing logins, no separate profile.

Rules for route 2 live in `.opencode/skills/rozetext/BROWSE-MODE.md`. A run never mixes the two routes, and the route goes in the run report. Collector work on browse needs the collector profile paired as its own browser; without it, the script route is the only one.

## Sub-skills

- `rozetext-login` — authenticated Instagram session. Load before any task that needs private account data (insights, inbox, comments).
- `rozetext-data-collect-account-login` — separate session for the data-collection burner account. Load when a task could risk the page account. Never replaces the page session.
- `rozetext-dashboard-data` — read the Instagram professional dashboard into `data/insights-account.json`.
- `rozetext-meta-suite` — export posts, insights, audience and content tables from Meta Business Suite into `data/exports/`.
- `rozetext-data` — one daily collection run, dashboard first and Meta exports second, filed under `data/runs/<date>/`.
- `rozetext-database-updator` — fill the empty `content` of reels from their frames, with the collector account.
- `rozetext-hunt-benchmark-accounts` — verify and discover benchmark accounts with the collector account. Stores profile stats and avatars in `data/benchmark-accounts/`.
- `rozetext-content-hunt` — hunt proven texts from benchmark accounts, hashtags and explore, copy the exact on-screen text, score it, and queue the high-probability ones in `data/main-database/reels_database.json`.
- `rozetext-planner` — schedule confirmed texts into the follower-active windows by score and mood archetype.
- `rozetext-direct-admin`: cautious inbox replies. Scans threads read-only, drafts warm Persian replies, and sends only after explicit approval.

## Where things live

- Repo rules: `AGENTS.md`
- Architecture: `docs/ARCHITECTURE.md`
- Visual direction: `dashboard/DESIGN.md`
- Delivery gate: `dashboard/DELIVERY-GATE.md`
- Data: `data/`

## Rules

- No invented, estimated, rounded-up or undated metric. Every public number comes from `data/` and carries its date.
- Never post, comment, DM, follow or unfollow without explicit approval in the current conversation.
- Credentials live in `.env` only. Never write a password into a skill, a data file, a dashboard file or a commit.
- The dashboard is Persian RTL with self-hosted fonts. No CDN.
- When a task touches UI or copy, follow antislop.

## Account access

Private data needs `rozetext-login`. Public profile and post metrics come from BeatAPI and do not need a browser.

## Open work

The public media-kit site and the manual media-kit editor are not built. `dashboard/DESIGN.md` is the only design source. Last collection run: 2026-11-13.
