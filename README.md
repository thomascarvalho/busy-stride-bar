# Stride Bar

Your running and riding stats on the BUSY Bar: the kilometres of the week against your goal, the year against its pace, your last run or ride, and the days left to your next race. Compatible with Strava.

No account to create and nothing to copy: the bar shows a code, you type it on your phone and connect Strava, and it is paired in thirty seconds.

App id: `com.thomascarvalho.stridebar`. It needs a bar with HTTP API 27.12.0 or later, and was developed and tested on firmware 1.5.1 (HTTP API 27.16.0).

![The front display with the week, the year against its goal, the last run, the countdown to a race, the pairing code and the hello, and the back display with the week and the last run](docs/screens.svg)

These are screen captures taken from the bar, the stats in demo mode, redrawn as LED dots for the front and as pixels for the back. The captures themselves, at the bar's native resolution, are in [`screenshots/`](screenshots/).

> The app talks to the Stride Bar server at `stridebar.carvalho-thomas.workers.dev`. To try every screen without a Strava account, set `BASE_URL = "demo"` in `src/config.ts` and build: it then pairs with a simulated server and shows fixed data.

## How it works

The bar never talks to Strava. A small server, the Stride Bar backend, holds the connection to Strava: it signs you in with Strava's own page, keeps your access encrypted, adds up your activities and hands the bar a summary of a few hundred bytes. The bar only knows a random device token, given at pairing.

1. The bar shows a six-letter code, then the address to type it at.
2. On your phone, open the address, type the code and tap Connect with Strava.
3. The bar says hello and shows your stats. It stays paired across restarts, and shows its last stats the moment it starts.

## Screens

Turn the wheel to go from one to the next.

| Screen | Front |
| --- | --- |
| Week | the week's kilometres, `WEEK` and how many runs (`3 runs`, `1 ride`, `5 outings` for both sports); with a weekly goal, `OF 30` and a gauge towards it instead, green once it is reached |
| Year | the year's kilometres, `YEAR` and how many runs; with a yearly goal, how far ahead (green) or behind (orange) its pace you are instead, and a gauge with a white mark where you should be today |
| Last activity | three pages of 3 seconds: distance, pace (`5:06 /km`) or speed (`28 km/h`), climbing (`+85 m`); and when it was (`TODAY`, `FRI`, `21 NOV`) |
| Race | the days left to your race (`134 days`), `RACE` and its name, scrolling if it is long; `RACE DAY` on the day. Only with a race date in the settings, and gone the day after |

The back display spells each one out (`23.4 km of 30 km`, `3 activities, 2h14, +210 m`), with the controls and the time of the last update.

## Controls

| Key | Does |
| --- | --- |
| Wheel | the next or the previous screen |
| OK | fetch the stats now (a white mark in the top right corner while it does) |
| OK, held | unlink the bar: it asks first, the big button confirms, the wheel or OK cancels |
| Big button | auto rotate on or off, until the app is closed: 8 seconds a screen, the last activity long enough for its three pages |
| Back | quit |

## Updates

The stats are fetched when the app starts and every 10 minutes after that. When the server does not answer, the bar keeps the last stats on screen: an orange mark in the top right corner says they may be stale, and the back says when they are from. Without Wi-Fi the bar says NO WI-FI and checks again every 30 seconds.

When a new activity comes in, the bar plays a short chime and shows it.

## Settings

Changed on the bar (Apps, Stride Bar, Setup) or in its web interface. The app reads them when it starts.

| Setting | Values | Default | |
| --- | --- | --- | --- |
| Sport | Running, Cycling, Both | Running | the activities the stats count |
| Weekly goal (km) | 0 to 2000 | 0 | 0 for no goal and no gauge |
| Yearly goal (km) | 0 to 50000 | 0 | 0 for no goal and no gauge |

Strava's own goals are not available to other apps (its API has no route for them): set the same values here.
| Race name | text | empty | shown under the countdown |
| Race date | YYYY-MM-DD | empty | the race screen shows only with a valid date |
| Sound | on/off | on | a chime when a new activity comes in |
| Auto rotate | on/off | off | go through the screens from the start |

The race name and date are text: the bar's own Setup cannot edit them, set them in the bar's web interface. The app never changes the bar's volume.

## Your data

The server reads your profile's first name and your activities (distance, moving time, climbing, date, sport), with Strava's `activity:read_all` permission so that private activities count too. It keeps your Strava access encrypted and the last summary for a few minutes, nothing else. Unlinking the bar (OK held) deletes its link on the server, and the server forgets you when your last bar is unlinked or when you revoke Stride Bar in your Strava settings.

Stride Bar is not made by or affiliated with Strava.

## Installation

### From a release

Download `com.thomascarvalho.stridebar-<version>.tgz` from the [latest release](https://github.com/thomascarvalho/busy-stride-bar/releases/latest), then send it to the bar connected over USB:

```sh
npx -p @busy-app/cli busy-cli app install com.thomascarvalho.stridebar-0.1.0.tgz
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
pnpm sounds         # regenerates src/sounds/activity.snd
pnpm icons          # regenerates the two app icons in src/appmeta/
pnpm screens        # redraws docs/screens.svg from the captures in screenshots/
```

With `BASE_URL = "demo"` in `src/config.ts` the app runs against a simulated server: the code is `K7F29Q` and the pairing goes through by itself after 10 seconds. Set it back to the server's address before committing. There is no secret in this repository; see [`CLAUDE.md`](CLAUDE.md) for the architecture and for trying the app against a local server.

| File | Role |
| --- | --- |
| `src/machine.ts` | the state machine: pairing, hello, loading, stats, offline, unlinking; events and timestamps in, state, one request and a sound out |
| `src/api.ts` | the calls to the server, with a timeout; statuses become replies |
| `src/screens/` | state → elements for both displays, and when the picture next changes |
| `src/storage.ts`, `src/settings.ts` | the device token and the last stats; the settings |
| `src/summary.ts`, `src/format.ts`, `src/calendar.ts` | the server's summary, how figures read, local days |
| `src/fonts.ts` | the width of every character in the fonts used, measured on the bar |
| `src/demo.ts` | the simulated server and its data |
| `src/painter.ts` | sends the bar only the elements that changed, one request at a time |
| `src/main.ts` | wiring: input, the one timer, requests, sounds, cleanup on exit |
| `shared/device.ts` | HTTP client for the bar |
| `test/` | unit tests for everything above except `main.ts` and `device.ts` |

## License

[MIT](LICENSE)
