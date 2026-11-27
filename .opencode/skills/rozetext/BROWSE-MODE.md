# browse mode

The second route for the rozetext browser skills. Script mode launches the rozetext Chrome profile with Playwright. browse mode drives the Chrome the user already has, through the browse MCP server: their logins, their tabs, their machine. Same skills, same outputs, different hands on the wheel.

## Pick once per session

A skill whose first step opens a browser asks which route first. Skills that only reach a browser for one optional step (content hunt) say so in that step. Record the answer in the run log and keep it for the session. Do not switch routes mid-run: a half script, half browse run leaves files nobody can trust.

## Preconditions, in order

1. `browse.status` must report `connected: true` with at least one browser. Otherwise stop and say the extension is not paired; `browse pair` prints a fresh code.
2. Pick the browser explicitly when more than one is connected. Page-account work uses the user's normal Chrome. Collector work needs the collector profile paired as its own browser; most setups do not have it, and saying so is a valid answer.
3. Open `https://www.instagram.com/` and read the handle before anything else. `rozetext.ir` for page work, `hosseinheydarpour` for collector work. A login screen, a checkpoint, or any other handle means stop.
4. Never type a password, a 2FA code or a cookie in browse mode. The user is already logged in, or the session stops.

## The rules do not relax

- Read-only by default. Post, comment, DM, follow, like, save, story view: only after explicit approval in the current conversation, and only through the flow the skill describes.
- Every cap, cooldown, pause range, send window and stop-on-challenge rule in the skill still applies. browse is faster to drive; that is not permission to go faster.
- A challenge or a login wall is a stop, not a retry: hand the tab to the user with `handoff()` and wait.
- One tab per task. Reset the session when the run ends, unless the user is watching a page.

## Outputs

- Write the same files, in the same place, with the same shape. Read the existing file first and keep every key.
- Every number carries its source and `fetched_at`. A field you could not read stays out: never guess, never round, never carry a value from an older run.
- Data-only steps stay scripts even in browse mode: `--apply`, the dashboard build, and anything else that only reads and writes local files. Only the browser part moves.
- Screenshots: capture with browse and read them as the script route does, then delete them after the run unless the skill keeps them.

## When browse mode cannot finish

Say it plainly and offer the script route instead. Do not improvise a third way: no cookie imports into the user's own Chrome, no CDP attach to it, no browser profile invented mid-run.
