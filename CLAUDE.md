# Stride Bar

A BUSY Bar app (`com.thomascarvalho.stridebar`) that shows a runner's or a rider's Strava stats: the week day by day, the last 12 weeks, the month, the year, the streak, the last activity with its PRs and kudos. Everything shown comes from the athlete's Strava activities; the only settings are the sport, optional goals and auto rotate. It runs on the bar in the firmware's JerryScript runtime: not Node, not a browser.

All the Strava work (OAuth, tokens, API calls, sums) happens in the backend (private repo `stridebar-backend`), on Cloudflare Workers at https://stridebar.app. The bar only talks to that backend and gets a JSON summary of a few hundred bytes. **There is no secret in this repository, and it is public.** The only credential is the device token the backend hands out at pairing, kept in `localStorage`.

## Commands

```sh
pnpm install
pnpm test           # unit tests on Node, no bar needed
pnpm typecheck
pnpm build          # dist/com.thomascarvalho.stridebar.tgz
pnpm app:install    # to the bar over USB (10.0.4.20); over Wi-Fi add --addr <host> --password <password>
pnpm app:run
pnpm app:stop
pnpm icons          # regenerates the two icons in src/appmeta/
pnpm screens        # redraws docs/screens.svg from screenshots/
```

`screenshots/` holds native captures (`GET /api/screen`, 72×16 and 160×80), used by the README and the BUSY Apps Catalog: the stats in demo mode (no one's real data), the pairing address from the real backend.

Run `pnpm test`, `pnpm typecheck` and `pnpm build` before every commit. Commits follow Conventional Commits.

## Architecture

- `src/config.ts`: `BASE_URL`, the backend's address, in one place (the production Worker in every commit). `"demo"` runs the app on a simulated backend (`demoBackend()` in `src/demo.ts`, a fake `fetch` that keeps the API contract: code K7F29Q, linked after 10 s, a fixed summary), to check every screen on the bar without the backend.
- `src/machine.ts`: the state machine, pure. Views `pairing`, `hello`, `loading`, `stats`, `confirm` and `unlinking` (OK held, then the big button: `DELETE /bar/device`), plus `offline` over any of them; events `tick`, `reply`, `wifi`, `wheel`, `refresh` (OK), `unlink` (OK held), `start` (big button: auto rotate on or off, or confirm), `rotate`. The stats index runs without bound over `STATS` (week, next, race, weeks, month, year, streak, last); `screenAt()` in `screens/app.ts` skips a screen whose data the summary lacks (one cached before the charts' fields existed, or no Runna plan), and the wheel and the rotation step past such screens (`shows()` in the machine), so every turn shows another one; out comes the new state, the one request to send (never two at a time, the Wi-Fi check included), and what to store. `wanted()` says which backend request the state calls for (a code, the pairing's status, the summary), `dueAt` when, with a backoff after failures. A request that got no answer at all (`network` on the reply) makes the bar ask `GET /api/wifi/status`: down, the app shows NO WI-FI and checks every 5 s; connecting (the bar just woke up), the screen stays and it checks every 2 s, NO WI-FI only after 20 s; no backend request until it is up, then one at once; up from the start, the backoff goes on. A summary whose last activity differs from `lastActivityId` shows the last activity, except the first one after a pairing.
- `src/api.ts`: `call()` makes one request with a 10 s timeout and always resolves with a reply; `readPair`, `readStatus` and `readSummaryReply` turn statuses and bodies into replies (401 unauthorized, 409 not linked, anything else not 200 failed).
- `src/storage.ts`: one `localStorage` value `{ device_token, last_activity_id, last_summary }`, read field by field, written only when it changes. The token is stored once the pairing is linked, not before.
- `src/settings.ts` and `src/appmeta/settings.json` (version 4): sport, weekly and yearly goals (0, none, by default), auto rotate. The app makes no sound. Read once at startup; the machine starts only once they are in. Changing the fields means a new `version`, and the firmware then resets every value to its default.
- `src/main.ts`: wiring: input, the one timer (the next frame change or the machine's next wake-up, whichever comes first), requests, saves, cleanup. The only file with I/O, with `shared/device.ts`.
- `src/screens/`: pure functions, state → display elements for both displays. `stats.ts` has every stats screen; `bars()` in `common.ts` draws the week's days and the 12 weeks as columns, scaled to the largest, a dim dot for an empty slot. `app.ts` (the frame for a state, and when it next changes; the mark in the top right corner, white while fetching and orange after a failure; the back's "Updated 10:42" line), `stats.ts` (week, the plan's next workout and race, year, last activity), `pairing.ts`, `messages.ts` (hello, loading, retrying, no Wi-Fi, the unlink confirmation), `common.ts` (layout helpers and the overlap check).
- `src/summary.ts` (the backend's summary and its strict reader), `src/demo.ts`, `src/calendar.ts` (days as whole numbers, the bar's local day), `src/format.ts`, `src/fonts.ts` (character widths and rows measured on the bar), `src/painter.ts` (sends only what changed, one request at a time).

The backend API: `POST /pair`, `GET /pair/status`, `GET /bar/summary?sport=run|ride|all`, `DELETE /bar/device`, with `Authorization: Bearer <device_token>`. The summary's chart fields (`days`, `weeks`, `streak`, `month`, `ytd.elev_m/longest_km/longest_date`, `last.pr_count/achievements/kudos`) came after 0.1.0: `readSummary()` keeps each one only if it is well formed, and every screen works without them. `plan` (the athlete's Runna plan, read from their Runna calendar by the backend, absent or null without one: `next` workout with `date`, `week`, `type` as Runna names it, `km` and `duration_s`, each possibly null; `race` with `date`, `km`, `days` left; `week` `index`/`total`; `progress` `done`/`total`) is kept only when whole and well formed; the next workout's screen shows when it has one, the race's when it has one.

## Front layout

The big figure in `extra_large` on the left (rows 2 to 11), its unit in `tiny` right after it (rows 8 to 11), the screen's name in `bold` top right (rows 2 to 8, or `tiny` rows 2 to 5 when there is no room), a context line in `tiny` low on the right (rows 10 to 13), a gauge on row 15. `firstFitting()` in `src/screens/common.ts` places the label and the context line only where they stay 3 columns clear of everything else, trying shorter wordings in turn; `test/screens.test.ts` runs every screen over extreme figures and fails if a text leaves the 72 columns or touches another. On a screen with pages (the last activity), the label and the line are the same on every page.

Two pages of one screen should share an element id where they can (the pairing's code and hint do): the painter clears what left the frame before it draws, and a page whose every id changes leaves the front blank for a moment in between.

Long texts (the pairing address) scroll by themselves: a text element with `width` and `scroll_rate` is animated by the firmware, with no redraw from the app.

## Constraints

- Front 72×16 RGB, back 160×80 greyscale (keep x ≤ 144). Text is printable ASCII only. `extra_large` has no lowercase.
- 128 KiB heap: parse only the fields used, keep only the last summary.
- One draw request in flight at most; redraw only when the picture changes. A refused draw is sent again after 1 s; one refused with 409 (the display is held: a Draw tool status, priority 55 since firmware 1.6.2, or a BUSY or CUSTOM session, during which no draw is accepted) after 5 s, twice as long each time up to a minute, said once in the log; meanwhile the pages and screens still turn but only the retry asks the device, and after a refused frame the painter clears, with the next one, every element of the last two frames it lacks.
- Network: the summary every 10 minutes, no more; pairing status at the backend's `poll_interval`; Wi-Fi checked every 5 s while down, every 2 s while connecting. Every request has a timeout and a bounded backoff.
- Never call Strava from the bar, never log the device token.
- The runtime's `Date` knows the bar's time zone (checked on firmware 1.5.1: same offset as `GET /api/time`); the app still reads `/api/time` once at startup.
- Only `console.log`, `console.info` and `console.error` exist; `test/runtime.test.ts` enforces it.
- Strava brand rules: "Strava" never appears in the app's name or icon; the description may say "Compatible with Strava".

## Trying it on the bar

- Against a local backend: run `pnpm dev --ip 0.0.0.0` in `stridebar-backend`, set `BASE_URL` to `http://<the Mac's LAN address>:8787` (the bar on the same Wi-Fi), build and install. Set it back to the production address before committing.
- `POST /api/input` only sends short presses: OK held (unlinking) can only be tried by hand.
- `tiny` digits are hard to tell apart on a scaled-down capture (8 looks like 6): check them at full size before suspecting the clock.
- To see a new activity without the backend, write a stored value whose `last_activity_id` differs from the demo's (`POST /api/storage/write?path=...`, the firmware's format: `{"format_version":1,"data":{"state":"<the JSON, as a string>"}}`), with the app stopped.
- The app's `localStorage` survives an uninstall. It lives in `/ext/apps_data/jsrunner/com.thomascarvalho.stridebar.localstorage.json`; with the app stopped, `DELETE /api/storage/remove?path=...` starts it from scratch.

Conventions and the bar's quirks are those of `../busy-gym-bar` and `../busy-chess-clock`: read their AGENTS.md / CLAUDE.md before changing timing or drawing code.
