# Stride Bar

Your running and riding stats on the BUSY Bar: the kilometres of the week against your goal, the year against its pace, and your last run or ride. Compatible with Strava.

Work in progress. For now the app runs in demo mode: it pairs with a simulated backend and shows realistic, fixed data, so everything can be checked on a real bar. The Stride Bar backend, which does the Strava side, is being built alongside.

## Pairing

No account to create and nothing to copy: the bar shows a six-letter code and an address. Open the address on your phone, type the code, connect your Strava account, and the bar says hello and shows your stats. The bar stays paired across restarts, and shows its last stats the moment it starts.

In the demo, the code is `K7F29Q` and the pairing goes through by itself after 10 seconds.

App id: `com.thomascarvalho.stridebar`. Developed and tested on firmware 1.5.1 (HTTP API 27.16.0).

## Screens

| Screen | Front |
| --- | --- |
| Week | the week's kilometres, `WEEK`, `OF 30` and a gauge towards the weekly goal, green once it is reached |
| Year | the year's kilometres, `YEAR`, how far ahead (green) or behind (orange) the goal's pace you are, and a gauge with a white mark where you should be today |
| Last activity | three pages of 3 seconds: distance, pace (`5:06 /km`) or speed (`28 km/h`), climbing (`+85 m`); and when it was (`TODAY`, `FRI`, `21 NOV`) |
| Pairing | the code to type on your phone for 3 seconds, then the address to type it at, scrolling |
| Race | the days left to your race (`134 days`), `RACE` and its name, scrolling if it is long; `RACE DAY` on the day. Only with a race date in the settings, and gone the day after |
| Hello | `HI ALEX!` for 2 seconds once the pairing goes through |

The back display spells each one out: `23.4 km of 30 km`, `3 activities, 2h14, +210 m`.

## Controls

| Key | Does |
| --- | --- |
| Wheel | the next or the previous screen |
| OK | fetch the stats now (a white mark in the top right corner while it does) |
| OK, held | unlink the bar: it asks first, the big button confirms, the wheel or OK cancels |
| Big button | auto rotate on or off, until the app is closed: 8 seconds a screen, the last activity long enough for its three pages |
| Back | quit |

Unlinking tells the server to forget the bar; the bar forgets the account and shows a new pairing code.

## Updates

The stats are fetched when the app starts and every 10 minutes after that. The bar shows the last ones it had the moment it starts, and keeps them on screen when the server does not answer: an orange mark in the top right corner says they may be stale, and the back says when they are from. Without Wi-Fi the bar says NO WI-FI and checks again every 30 seconds.

When a new activity comes in, the bar plays a short chime and shows it.

## Settings

Changed on the bar (Apps, Stride Bar, Setup) or in its web interface. The app reads them when it starts.

| Setting | Values | Default | |
| --- | --- | --- | --- |
| Sport | Running, Cycling, Both | Running | the activities the stats count |
| Weekly goal (km) | 0 to 2000 | 30 | 0 for no goal and no gauge |
| Yearly goal (km) | 0 to 50000 | 1500 | 0 for no goal and no gauge |
| Race name | text | empty | shown under the countdown |
| Race date | YYYY-MM-DD | empty | the race screen shows only with a valid date |
| Sound | on/off | on | a chime when a new activity comes in |
| Auto rotate | on/off | off | go through the screens at startup |

The race name and date are text: the bar's own Setup cannot edit them, set them in the bar's web interface.

## From source

Requires Node 24 (not Node 26), pnpm, and a BUSY Bar connected over USB or reachable over Wi-Fi.

```sh
pnpm install
pnpm build          # produces dist/com.thomascarvalho.stridebar.tgz
pnpm app:install    # uploads the package to the bar (USB, 10.0.4.20)
pnpm app:run        # launches the app
pnpm test           # unit tests, on Node, no bar needed
pnpm typecheck
```

## License

[MIT](LICENSE)
