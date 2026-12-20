# Pit Wall

**Race strategy for Le Mans Ultimate.** A free race engineer: a SimHub dashboard that runs your fuel and virtual-energy strategy live, plus a fuel strategy planner in your browser. It's built and tuned from real online race reviews: wet-to-dry races, early stops, close finishes and multi-class traffic.

> Not affiliated with or endorsed by Le Mans Ultimate, Motorsport Games, Studio 397, SimHub or TinyPedal.
> All trademarks belong to their owners.

![The dashboard in a race](docs/screenshots/dashboard.jpg)

---

## What you get

| Part | What it is | Where it runs |
|---|---|---|
| **Dashboard** | A SimHub dashboard (2560×1440): a live track map plus 14 cards for fuel, energy, pit stops, lap times and pace rating | SimHub, on a second screen, tablet or overlay |
| **Helper** | A small PowerShell program that runs in the background | Your PC, `localhost:8765` only |
| **Strategy page** | A fuel and pit strategy planner that fills itself in from the game | Your browser, at `http://localhost:8765/` |

<p align="center"><img src="docs/screenshots/pit-stop.jpg" width="49%" alt="Pit box guide: stopped in the box"> <img src="docs/screenshots/qualifying.jpg" width="49%" alt="Qualifying, no stop needed"></p>

### Highlights

- **The finish lap the way LMU works it out.** A timed race ends when the *overall leader* crosses the line after the clock runs out. The laps to go, fuel at the finish and pit fill all follow that, and a faster class leader can mean one lap more or less for you.
- **Fuel and virtual energy.** For Hypercar and LMGT3 it plans in energy % and tells you the fuel ratio to set in the car setup. LMP2, LMP3 and GTE plan in litres.
- **Pit stop calls.** The pit lap, the fill to the flag, an estimated pit time and the position you would be in if you pitted now.
- **Changing conditions.** It knows when the track gets wetter or drier, reads LMU's race forecast and shows what a drying track does to your lap count and energy. When you pit, it adds margin to the fill.
- **Learns as you drive.** Fuel and energy per lap come from your clean laps this weekend: practice and qualifying feed the race. It also learns your real pit lane loss per track and remembers where your pit box is.
- **Pace rating.** It rates your best lap against a community lap-time sheet, from Alien to Offline, and shows the gap to the next rating.
- **Lap logs.** The helper writes a CSV log of every session you drive, with what the dashboard predicted at each lap line. You can use it to check the strategy after a race.

---

<p align="center"><img src="docs/screenshots/strategy-page.png" width="60%" alt="The strategy page"></p>

---

## Requirements

| Needed | Why |
|---|---|
| **Windows 10 or 11** | The helper uses Windows PowerShell 5.1, which Windows already has |
| **[Le Mans Ultimate](https://store.steampowered.com/app/2399420/Le_Mans_Ultimate/)** (Steam) | The data source. LMU serves live data at `http://localhost:6397` while it runs; nothing needs switching on |
| **[SimHub](https://www.simhubdash.com/)** (built with 9.11) | Runs the dashboard. The free version works, but a SimHub licence gives smoother map and dashboard updates |
| **A browser** | For the strategy page |
| **[TinyPedal](https://github.com/s-victor/TinyPedal)**, recommended | Its recorded pit lane entry, exit and speed give exact pit lane times and the pit box countdown. Its lap history also fills in fuel per lap for tracks you haven't driven this weekend. Without it, defaults are used |
| **Internet**, optional | Only for the pace rating, which reads the public lap-time sheet every 6 hours |

---

## Quick start

1. **Download** the latest release zip from the [Releases](../../releases) page and unzip it somewhere permanent, for example `C:\Pit Wall\`.
2. **Dashboard:** double-click `Pit Wall.simhubdash`. SimHub imports it, or use *Dash Studio → Import*. Then open it in SimHub and pick the screen to show it on.
3. **Helper:** double-click `helper\Start Pit Wall.bat`. A console window opens and the strategy page opens in your browser. Keep the window open while you race.
   *Optional:* start the helper together with LMU from Steam, so you never have to remember it. See [docs/INSTALL.md](docs/INSTALL.md#start-the-helper-with-the-game).
4. **TinyPedal**, recommended: run it at least once per track and drive through the pit lane, so it records the pit lane.
5. Drive. The dashboard fills in from the first lap; fuel and energy per lap appear after two clean laps, or straight away from this weekend's earlier sessions.

The step-by-step guide, with screenshots, settings and troubleshooting, is in **[docs/INSTALL.md](docs/INSTALL.md)**.

---

## Documentation

| Document | Contents |
|---|---|
| [docs/INSTALL.md](docs/INSTALL.md) | Installing, starting with the game, settings, updating, uninstalling |
| [docs/DASHBOARD.md](docs/DASHBOARD.md) | **Every card and pop-up explained**: what it shows, the colours and how it is calculated |
| [docs/RATING.md](docs/RATING.md) | The pace rating card and the online lap-time sheet behind it |
| [docs/STRATEGY-PAGE.md](docs/STRATEGY-PAGE.md) | The fuel strategy planner in the browser |
| [docs/HELPER.md](docs/HELPER.md) | What the helper does, the files it keeps and the session logs |
| [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) | Common problems and fixes |
| [CHANGELOG.md](CHANGELOG.md) | Version history |

---

## Privacy

Everything stays on your PC:

- **The helper:** it listens on `localhost` only, accepts read requests only and changes nothing in the game.
- **Your data:** session logs, learnt pit lane times and lap history are written next to the helper, on your PC.
- **The only outside connection:** SimHub downloads the public lap-time sheet for the pace rating, at most every 6 hours.

---

## Credits

- **Ohne Speed:** his [LMU lap-time spreadsheet](https://docs.google.com/spreadsheets/d/e/2PACX-1vTN03UvJDm99byA6vQPZHKOCYVvfxLu1zkJAzdaKyROykzEKY2-Xl1rl1q5znZEf36m88dxMKsY2eaO/pubhtml) is the reference for the pace rating ([YouTube](https://www.youtube.com/@ohne_speed)).
- **[TinyPedal](https://github.com/s-victor/TinyPedal)** by s-victor: the dashboard reads the pit lane data it records, and the planner reads its lap history.
- **[SimHub](https://www.simhubdash.com/)** by SHWotever: the dashboard engine.
- **Le Mans Ultimate**: its local data service makes all of this possible.

---

## Licence

Copyright © 2026 Pit Wall contributors.

This is free software under the **GNU General Public License v3.0**: you may use, study, share and change it. If you share a changed version, it must stay under the GPL-3.0 with its source available. There is no warranty. See [LICENSE](LICENSE).

Contributions, bug reports and ideas are welcome. Please open an [issue](../../issues).
