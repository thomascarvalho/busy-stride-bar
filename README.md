# Stride Bar

Your running and riding stats on the BUSY Bar: the kilometres of the week against your goal, the year against its pace, and your last run or ride. Compatible with Strava.

Work in progress. This first version runs in demo mode only: it shows every screen with realistic, fixed data, so the layout can be checked on a real bar. Pairing with a Strava account through the Stride Bar backend comes next.

App id: `com.thomascarvalho.stridebar`. Developed and tested on firmware 1.5.1 (HTTP API 27.16.0).

## Screens

| Screen | Front |
| --- | --- |
| Week | the week's kilometres, `WEEK`, `OF 30` and a gauge towards the weekly goal, green once it is reached |
| Year | the year's kilometres, `YEAR`, how far ahead (green) or behind (orange) the goal's pace you are, and a gauge with a white mark where you should be today |
| Last activity | three pages of 3 seconds: distance, pace (`5:06 /km`) or speed (`28 km/h`), climbing (`+85 m`); and when it was (`TODAY`, `FRI`, `21 NOV`) |
| Pairing | the code to type on your phone, then the address to type it at |

The back display spells each one out: `23.4 km of 30 km`, `3 activities, 2h14, +210 m`.

In the demo, turn the wheel to go through the screens: a runner's week, year and last run, the same athlete's last ride, week and year, then the pairing screen. Back quits.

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
