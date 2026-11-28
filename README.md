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
| Hello | `HI ALEX!` for 2 seconds once the pairing goes through |

The back display spells each one out: `23.4 km of 30 km`, `3 activities, 2h14, +210 m`.

Turn the wheel to go from one screen to the next. Back quits.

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
