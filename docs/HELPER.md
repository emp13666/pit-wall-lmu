# The helper

The helper, `helper\lmu-fuel-helper.ps1`, is a small Windows PowerShell program. It connects the game, the dashboard and the strategy page, and keeps what they learn.

**What it can't do**
- It listens on **`http://localhost:8765/` only**, so other computers can't reach it.
- It answers **read requests (GET) only**.
- It **changes nothing in the game** and nothing on your PC outside its own folder.

## What it does

| Job | Details |
|---|---|
| **Serves the strategy page** | `http://localhost:8765/` is `lmu-fuel-strategy.html` |
| **Passes on game data** | Six read-only LMU requests, so the page in your browser can read them: session info, standings, strategy usage, garage (refuel) screen, event schedule, weather |
| **This weekend's laps** | For the dashboard and the page: your clean laps at this track and class from the last 30 hours of logs. It works out fuel and energy per lap, the fuel ratio, pace, formation lap fuel and the lap 1 extra, matching wet or dry laps to the track now. If nothing is logged, it uses TinyPedal's lap history for the track and class |
| **Fuel ratio** | Total fuel ÷ total energy over those laps, leaving out any lap whose own ratio is more than 3% off the others (for example the first lap after leaving the pits) |
| **Learnt pit lane times** | After each of your stops, the dashboard measures the time lost beyond the drive-through. The helper keeps the middle value of the last 5 normal stops per track |
| **TinyPedal track data** | Passes TinyPedal's `settings\tracks.json` (pit entry, exit and speed limit) to the dashboard |
| **Your history** | Reads LMU's result files and TinyPedal's lap files for the page's *From your history* |
| **Session logs** | Writes one CSV per session you drive (below) |

## How it finds things

| What | Where it looks | Setting to override |
|---|---|---|
| LMU's result files | The default Steam folder, then every Steam library in Steam's `libraryfolders.vdf`, under `steamapps\common\Le Mans Ultimate\UserData\Log\Results` | `$resultsDirSetting` |
| TinyPedal | Next to the helper; then a `TinyPedal` or `TinyPedal*` folder in Downloads, Documents, Desktop or your user folder | `$tinyPedalDirSetting`: the folder with `tinypedal.exe` |

Both settings are at the top of `lmu-fuel-helper.ps1`.

## Files it keeps

All are written next to the helper. They're yours: they stay on your PC, are never uploaded, and are listed in `.gitignore`, so they don't end up on GitHub by accident.

| File | Contents |
|---|---|
| `race-logs\<date> <time> <track> <session>.csv` | One log per session you drive (below) |
| `pit-extra.json` | The learnt pit lane extra per track |
| `pit-stops-log.csv` | Every stop measured: track, total loss, drive-through, time stood, extra, predicted |
| `lap-history-cache.json` | A summary of each LMU result file already read, so only new ones are read |

Deleting any of them is safe; the helper starts over.

## Session logs

**When and where a row is written**
- A row at **every lap line**, plus rows for the formation lap, green flag, finish and pit events (request, stopped, released).
- Rows are written whether or not the dashboard is open.
- The dashboard sends what it predicted at that moment, so after a race you can check its predictions against what really happened.

| Columns | Meaning |
|---|---|
| `time, session, track, car, class` | When, and what |
| `event` | `formation`, `green`, `lap`, `pit_request`, `pit_stopped`, `pit_released`, `finish` |
| `lap, lap_time, elapsed_s, time_left_s` | Lap number, lap time, session time since green, time left |
| `class_pos, overall_pos` | Your position |
| `fuel_L, fuel_used_L, ve_pct, ve_used_pct` | On board at the line, and used on the lap |
| `pit, refuelled` | Whether the lap touched the pit lane, and whether fuel went in |
| `pred_*` | The dashboard's prediction at that moment: use per lap, laps on board, laps to go, finish lap, stops, pit lap, spare laps and litres, saving needed, pace, pit-now fill, and the drying forecast (`pred_fc_*`) |
| `wet, raining` | Track wetness and rain |

The logs open in Excel or any spreadsheet program. They also feed *this weekend's laps* above: practice and qualifying laps set the race's numbers.

## Starting and stopping

| How | Behaviour |
|---|---|
| `Start Pit Wall.bat` | A window you can see. Opens the strategy page. Runs until you close the window |
| `Launch LMU with Pit Wall.bat` (Steam launch option) | Hidden (through `start-helper-hidden.vbs`). Doesn't open the page. **Closes itself about a minute after LMU closes**, or after 10 minutes if LMU never starts |

**Only one copy runs at a time.** A new copy closes any older one first, so double-clicking the start file again always switches to the version in that folder.

## Requests it answers

For anyone reading the code or building on it:

| Path | Answer |
|---|---|
| `/` | The strategy page |
| `/rest/watch/sessionInfo`, `/rest/watch/standings`, `/rest/strategy/usage`, `/rest/garage/UIScreen/RepairAndRefuel`, `/rest/sessions/GetSessionsInfoForEvent`, `/rest/sessions/weather` | Passed on to LMU as they are |
| `/simhub/weekend?trk=&cls=&wet=` | This weekend's numbers (JSON) |
| `/simhub/best?trk=&veh=&car=` | Your all-time best lap at the track in that car model |
| `/simhub/pred?...` | The dashboard's prediction, for the session log |
| `/simhub/pitextra?trk=&s=...`, `/simhub/pitextras` | Store a measured stop, and read the learnt values |
| `/simhub/tptracks` | TinyPedal's `tracks.json` |
| `/history/list`, `/history/file?k=&n=` | The lists of result and TinyPedal files, and one file, for the page's history |

Track names are read as UTF-8, so tracks with accents in their names work, for example *Autódromo José Carlos Pace*.
