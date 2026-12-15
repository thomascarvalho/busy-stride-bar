# Stride Bar

Your running and riding stats on the BUSY Bar: the week day by day, the last 12 weeks, the month, the year, your streak and your last run or ride with its personal records and kudos. Everything comes from your Strava activities. Compatible with Strava.

No account to create and nothing to copy: the bar shows a code, you type it on your phone and connect Strava, and it is paired in thirty seconds.

[![Stride Bar in 30 seconds: a BUSY Bar on a desk lights up with the week, then the screens one after the other, the pairing from a phone and a new run showing up. Click to play.](docs/film.jpg)](https://stridebar.app/static/stride-bar.mp4)

A 30-second film, no sound: [watch it](https://stridebar.app/static/stride-bar.mp4). Every screen in it is a real capture from the app.

App id: `com.thomascarvalho.stridebar`. It needs a bar with HTTP API 27.12.0 or later, was developed on firmware 1.5.1 (HTTP API 27.16.0) and runs on firmware 1.6.2 (HTTP API 29.1.0).

![The front display with the week and its days, the last 12 weeks, the year, the streak, the last run and its personal records, and the back display with the week and the last run](docs/screens.svg)

These are screen captures taken from the bar, the stats in demo mode, redrawn as LED dots for the front and as pixels for the back. The captures themselves, at the bar's native resolution, are in [`screenshots/`](screenshots/).

> The app talks to the Stride Bar server at `stridebar.app`. To try every screen without a Strava account, set `BASE_URL = "demo"` in `src/config.ts` and build: it then pairs with a simulated server and shows fixed data.

## How it works

The bar never talks to Strava. A small server, the Stride Bar backend, holds the connection to Strava: it signs you in with Strava's own page, keeps your access encrypted, adds up your activities and hands the bar a summary of a few hundred bytes. The bar only knows a random device token, given at pairing.

1. The bar shows a six-letter code, then the address to type it at.
2. On your phone, open the address, type the code and tap Connect with Strava.
3. The bar says hello and shows your stats. It stays paired across restarts, and shows its last stats the moment it starts.

## Screens

Turn the wheel to go from one to the next. Each screen has its own colour: the week orange, the training plan's next workout and race blue, the 12 weeks violet, the month cyan, the year gold, the streak green, the last activity pink.

| Screen | Front |
| --- | --- |
| Week | the week's kilometres, and each day from Monday as a bar, today in white, a dot for a day without |
| Next workout | only with a Runna plan (below): `NEXT`, the workout's distance, or its time for a strength session, with its day and kind (`THU EASY`, `TMRW LONG`); the plan's progress along the bottom |
| Race | only with a Runna plan that has one: the days left until it (`82 days`), `RACE` and its distance |
| 12 weeks | `24 KM` over `WEEKLY AVG`, the average of the complete weeks, and the last 12 weeks as a small chart on the right, the current one in white, over a dim line at the average's height |
| Month | in cyan, three pages of 5 seconds: the month's kilometres and how many runs, the metres climbed, the hours on the move; a dot per day so far along the bottom, cyan on the days with a run, white for today |
| Year | in gold, the same three pages for the year; a segment per month so far along the bottom, gold for the months with a run, white for this one |
| Streak | `9 WEEKS IN A ROW` with at least one run, and the last 12 weeks along the bottom: green when active, white for this week once it counts |
| Last activity | pages of 5 seconds: distance, pace (`5:06 /km`) or speed (`28 km/h`), climbing (`+85 m`), personal records in green (`2 PRs`) and kudos; and when it was (`TODAY`, `FRI`, `21 NOV`) |

"Runs" reads "rides" with the Cycling setting, "outings" with Both. With a weekly or yearly goal set, a gauge towards it runs along the bottom of the week and the year, and the year says how far ahead or behind the goal's pace you are.

The back display spells each one out (`23.4 km`, `3 runs, 2h14, +210 m`), with the controls and the time of the last update.

## Controls

| Key | Does |
| --- | --- |
| Wheel | the next or the previous screen |
| OK | fetch the stats now (a white mark in the top right corner while it does) |
| OK, held | unlink the bar: it asks first, the big button confirms, the wheel or OK cancels |
| Big button | auto rotate on or off, until the app is closed: 15 seconds a screen, the last activity long enough for its three pages |
| Back | quit |

## Updates

The stats are fetched when the app starts and every 10 minutes after that. When the server does not answer, the bar keeps the last stats on screen: an orange mark in the top right corner says they may be stale, and the back says when they are from. Without Wi-Fi the bar says NO WI-FI and checks again every 5 seconds. While the bar is still connecting, after it is switched on, the last stats stay on screen and they are fetched as soon as the Wi-Fi is up.

When a new activity comes in, the bar shows it. The app makes no sound.

## Settings

Changed on the bar (Apps, Stride Bar, Setup) or in its web interface. The app reads them when it starts.

| Setting | Values | Default | |
| --- | --- | --- | --- |
| Sport | Running, Cycling, Both | Running | the activities the stats count |
| Weekly goal (km) | 0 to 2000 | 0 | 0 for no goal and no gauge |
| Yearly goal (km) | 0 to 50000 | 0 | 0 for no goal and no gauge |

Strava's own goals are not available to other apps (its API has no route for them): set the same values here.
| Auto rotate | on/off | off | go through the screens from the start |

The app never changes the bar's volume.

## Your data

The server reads your profile's first name and your activities (distance, moving time, climbing, date, sport, personal records and kudos counts), with Strava's `activity:read_all` permission so that private activities count too. It keeps your Strava access encrypted and the last summary for a few minutes, nothing else. Unlinking the bar (OK held) deletes its link on the server, and the server forgets you when your last bar is unlinked or when you revoke Stride Bar in your Strava settings.

### A Runna training plan

If you train with Runna, the bar can show your next workout and the days left until your race. Copy your calendar's link in the Runna app (Profile, Connected Apps & Devices, Calendars, Other Calendar) and paste it at [stridebar.app/settings](https://stridebar.app/settings), signed in with Strava. Remove it there whenever you like. Without it, the screen does not show.

Stride Bar is not made by or affiliated with Strava or Runna.

## Installation

### From a release

Download `com.thomascarvalho.stridebar-<version>.tgz` from the [latest release](https://github.com/thomascarvalho/busy-stride-bar/releases/latest), then send it to the bar connected over USB:

```sh
npx -p @busy-app/cli busy-cli app install com.thomascarvalho.stridebar-0.3.0.tgz
```

Over Wi-Fi, HTTP API access must be enabled in the bar's web interface (Network, then HTTP API). Add `--addr <host>` to the command, plus `--password <password>` if password protection is on.

### From source

Requires Node 24 (not Node 26), pnpm, and a BUSY Bar connected over USB or reachable over Wi-Fi.

```sh
pnpm install
pnpm build          # produces dist/com.thomascarvalho.stridebar.tgz
pnpm app:install    # uploads the package to the bar (USB, 10.0.4.20)
pnpm app:run        # launches the app
```

## Development

```sh
pnpm test           # unit tests, on Node, no bar needed
pnpm typecheck
pnpm icons          # regenerates the two app icons in src/appmeta/
pnpm screens        # redraws docs/screens.svg from the captures in screenshots/
```

With `BASE_URL = "demo"` in `src/config.ts` the app runs against a simulated server: the code is `K7F29Q` and the pairing goes through by itself after 10 seconds. Set it back to the server's address before committing. There is no secret in this repository; see [`CLAUDE.md`](CLAUDE.md) for the architecture and for trying the app against a local server.

| File | Role |
| --- | --- |
| `src/machine.ts` | the state machine: pairing, hello, loading, stats, offline, unlinking; events and timestamps in, state and one request out |
| `src/api.ts` | the calls to the server, with a timeout; statuses become replies |
| `src/screens/` | state → elements for both displays, and when the picture next changes |
| `src/storage.ts`, `src/settings.ts` | the device token and the last stats; the settings |
| `src/summary.ts`, `src/format.ts`, `src/calendar.ts` | the server's summary, how figures read, local days |
| `src/fonts.ts` | the width of every character in the fonts used, measured on the bar |
| `src/demo.ts` | the simulated server and its data |
| `src/painter.ts` | sends the bar only the elements that changed, one request at a time |
| `src/main.ts` | wiring: input, the one timer, requests, cleanup on exit |
| `shared/device.ts` | HTTP client for the bar |
| `test/` | unit tests for everything above except `main.ts` and `device.ts` |

## License

[MIT](LICENSE)
