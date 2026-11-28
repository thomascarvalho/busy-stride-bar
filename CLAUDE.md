# Stride Bar

A BUSY Bar app (`com.thomascarvalho.stridebar`) that shows a runner's or a rider's Strava stats: kilometres this week and this year, the last activity, a countdown to a race. It runs on the bar in the firmware's JerryScript runtime: not Node, not a browser.

All the Strava work (OAuth, tokens, API calls, sums) happens in the backend (private repo `stridebar-backend`), on Cloudflare Workers at its workers.dev address for now. The bar only talks to that backend and gets a JSON summary of a few hundred bytes. **There is no secret in this repository, and it is public.** The only credential is the device token the backend hands out at pairing, kept in `localStorage`.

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
```

Run `pnpm test`, `pnpm typecheck` and `pnpm build` before every commit. Commits follow Conventional Commits.

## Architecture

- `src/config.ts`: `BASE_URL`, the backend's address, in one place. `"demo"` runs the app on a simulated backend, to check every screen on the bar without the backend. For now (step 1) the app is a showcase: the wheel goes through every screen with the demo data.
- `src/main.ts`: boot, timers, input listener, cleanup. The only file with I/O, with `shared/device.ts` (and, from step 2, `src/api.ts` for the backend and `src/storage.ts` for the one `localStorage` value `{ device_token, last_activity_id, last_summary }`).
- `src/screens/`: pure functions, data → display elements, for both displays. `stats.ts` (week, year, last activity), `pairing.ts`, `showcase.ts` (the demo's screens, and when each one next changes), `common.ts` (layout helpers and the overlap check).
- `src/summary.ts` (the backend's summary, as typed data), `src/demo.ts` (the fixed demo summaries), `src/calendar.ts` (days as whole numbers, the bar's local day), `src/format.ts`, `src/fonts.ts` (character widths and rows measured on the bar), `src/painter.ts` (sends only what changed, one request at a time).

The backend API is fixed: `POST /pair`, `GET /pair/status`, `GET /bar/summary?sport=run|ride|all`, `DELETE /bar/device`, with `Authorization: Bearer <device_token>`. Do not depend on a field the contract does not list.

## Front layout

The big figure in `extra_large` on the left (rows 2 to 11), its unit in `tiny` right after it (rows 8 to 11), the screen's name in `bold` top right (rows 2 to 8, or `tiny` rows 2 to 5 when there is no room), a context line in `tiny` low on the right (rows 10 to 13), a gauge on row 15. `firstFitting()` in `src/screens/common.ts` places the label and the context line only where they stay 3 columns clear of everything else, trying shorter wordings in turn; `test/screens.test.ts` runs every screen over extreme figures and fails if a text leaves the 72 columns or touches another. On a screen with pages (the last activity), the label and the line are the same on every page.

Long texts (the pairing address) scroll by themselves: a text element with `width` and `scroll_rate` is animated by the firmware, with no redraw from the app.

## Constraints

- Front 72×16 RGB, back 160×80 greyscale (keep x ≤ 144). Text is printable ASCII only. `extra_large` has no lowercase.
- 128 KiB heap: parse only the fields used, keep only the last summary.
- One draw request in flight at most; redraw only when the picture changes.
- Network: the summary every 10 minutes, no more; pairing status at the backend's `poll_interval`; Wi-Fi checked every 30 s while offline. Every request has a timeout and a bounded backoff.
- Never call Strava from the bar, never log the device token.
- The runtime's `Date` knows the bar's time zone (checked on firmware 1.5.1: same offset as `GET /api/time`); the app still reads `/api/time` once at startup.
- Only `console.log`, `console.info` and `console.error` exist; `test/runtime.test.ts` enforces it.
- Strava brand rules: "Strava" never appears in the app's name or icon; the description may say "Compatible with Strava".

Conventions and the bar's quirks are those of `../busy-gym-bar` and `../busy-chess-clock`: read their AGENTS.md / CLAUDE.md before changing timing or drawing code.
