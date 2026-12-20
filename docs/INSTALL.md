# Installing Pit Wall

This guide covers the whole set-up: the dashboard in SimHub, the helper, the strategy page and TinyPedal. It takes about ten minutes.

- [1. Download](#1-download)
- [2. Install the dashboard in SimHub](#2-install-the-dashboard-in-simhub)
- [3. Set up the helper](#3-set-up-the-helper)
- [4. TinyPedal (recommended)](#4-tinypedal-recommended)
- [5. Optional settings](#5-optional-settings)
- [6. First session: what to expect](#6-first-session-what-to-expect)
- [Updating](#updating)
- [Uninstalling](#uninstalling)

---

## 1. Download

1. Go to the project's **Releases** page on GitHub and download `pit-wall-lmu-vX.Y.Z.zip`.
2. Unzip it to a folder that stays put, for example `C:\Pit Wall\`. Avoid `Downloads`, which tends to get cleaned out.

You'll get:

```
Pit Wall.simhubdash   the dashboard, ready to import into SimHub
helper\                        the helper, the strategy page and the start files
docs\                          these guides
README.md, LICENSE, CHANGELOG.md
```

---

## 2. Install the dashboard in SimHub

1. Install **SimHub** if you don't have it yet ([simhubdash.com](https://www.simhubdash.com/)) and start it once.
2. Double-click **`Pit Wall.simhubdash`**. SimHub asks whether to import it; say yes.
   *Or:* in SimHub, open **Dash Studio**, then **Import dashboard**, and pick the file.
   *Or, by hand:* copy the `dashboard\Pit Wall` folder from the source code into `C:\Program Files (x86)\SimHub\DashTemplates\`.
3. In **Dash Studio**, find *Pit Wall* and choose where to show it:
   - a second monitor or tablet: *Show on screen*, or SimHub's phone/tablet app over your network;
   - a VR or desktop overlay: SimHub's overlay options.
4. In SimHub's game selection, pick **Le Mans Ultimate**.

The dashboard is laid out for **2560 × 1440**. SimHub scales it to any 16:9 screen; other shapes get bars at the sides.

> The dashboard's script lives in the dashboard folder, at `JavascriptExtensions\pit_wall.js`. SimHub loads it by itself. After editing it, reload the dashboard. If you only see the old behaviour, restart SimHub.

---

## 3. Set up the helper

The helper is one PowerShell script, `helper\lmu-fuel-helper.ps1`. It:

- serves the strategy page at `http://localhost:8765/`;
- passes six read-only requests on to LMU's local data service;
- gives the dashboard this weekend's laps, your learnt pit lane times and TinyPedal's track data;
- writes a lap log of every session you drive to `helper\race-logs\`.

The dashboard works without it, but then it has no weekend history, no learnt pit times, no TinyPedal data and no logs.

### Start it by hand

Double-click **`helper\Start Pit Wall.bat`**.

- A console window opens and stays open. Close it to stop the helper.
- The strategy page opens in your default browser.
- If an older copy of the helper is still running, the new one closes it first.

> **Windows SmartScreen or "This file came from another computer".** Files downloaded from the internet are marked by Windows. If the helper doesn't start, right-click each file in `helper\`, choose **Properties**, tick **Unblock** and press **OK**. The `.bat` file starts PowerShell with `-ExecutionPolicy Bypass` for this one script only; it does not change your system settings.

### Start the helper with the game

So you never forget it, Steam can start the helper hidden, without a window, every time you launch LMU. The helper then closes by itself about a minute after you quit the game.

1. In Steam, right-click **Le Mans Ultimate**, then choose **Properties**, then **General**, then **Launch options**.
2. Enter the full path of `Launch LMU with Pit Wall.bat` in quotes, followed by `%command%`:
   ```
   "C:\Pit Wall\helper\Launch LMU with Pit Wall.bat" %command%
   ```
3. Start LMU as usual. Open the strategy page yourself at **http://localhost:8765/** whenever you want it; bookmark it.

### A shortcut to start it (optional)
The first time you start the helper with `Start Pit Wall.bat`, it creates **`Pit Wall.lnk`** next to itself, with the fuel pump icon. Drag that shortcut to the desktop, or right-click it and choose **Pin to taskbar** or **Pin to Start**, to start the helper and open the strategy page with one click.

---

## 4. TinyPedal (recommended)

[TinyPedal](https://github.com/s-victor/TinyPedal) is a free overlay for LMU. This project doesn't need its overlay; it **reads two kinds of data TinyPedal records**:

| TinyPedal data | Used for |
|---|---|
| `settings\tracks.json`: pit entry, pit exit and pit speed limit per track | The pit lane drive-through time in *Estimated pit time* and *Position if pit now*, and the distance countdown and *EARLY BOX* warning in the pit box pop-up |
| `deltabest\<track> - <class>.consumption`: your laps with fuel and energy used | The strategy page's history, and the fuel per lap at the start of a weekend when there are no laps logged for that track yet |

**What to do:**

1. Install or unzip TinyPedal and run it while you drive in LMU.
2. On each track, drive through the pit lane once with TinyPedal running, so it records the pit entry and exit.

The helper finds TinyPedal by itself if its folder is in your **Downloads, Documents or Desktop folder, or directly in your user folder**. A folder called `TinyPedal`, or anything starting with `TinyPedal` such as `TinyPedal-2.51.0-windows`, is found. If yours is somewhere else, see [Optional settings](#5-optional-settings).

Without TinyPedal, the pit lane is assumed to cost 28 s until the dashboard has learnt your real pit time from your own stops. The pit box pop-up then counts down only once your box is known.

### Optional TinyPedal tweak

In TinyPedal's *Relative*, *Rivals* and *Standings* widgets, the "pit stop duration while requested" option replaces other drivers' last lap times with an estimate while you have a pit stop requested. To keep seeing their last laps, set `show_pitstop_duration_while_requested_pitstop` to `false` in those widgets' settings. This is a personal preference; this project doesn't need it.

---

## 5. Optional settings

Everything works with the defaults. Change these only if your set-up differs.

### Helper: `helper\lmu-fuel-helper.ps1`, top of the file

```powershell
$resultsDirSetting = ''     # LMU's result files, if not in a Steam library the helper can find
$tinyPedalDirSetting = ''   # the folder that holds tinypedal.exe, if not in Downloads/Documents/Desktop/your user folder
```

Paste a full path between the quotes, for example `'D:\Games\TinyPedal'`. The helper looks for LMU in the default Steam folder and in every Steam library listed in Steam's `libraryfolders.vdf`.

### Dashboard: `JavascriptExtensions\pit_wall.js`, settings at the top

| Setting | Default | Meaning |
|---|---|---|
| `LMU_TINYPEDAL_DIR` | `''` | Leave empty to get TinyPedal's data through the helper. Or the TinyPedal folder, with double backslashes: `'D:\\Games\\TinyPedal'` |
| `LMU_PIT_LANE_LOSS` | `28` | Pit lane drive-through time (s) when TinyPedal has no data for the track |
| `LMU_RESERVE_LAPS` | `0.5` | Fuel or energy kept in hand at the flag, in laps |
| `LMU_LAP_MARGIN_BASE`, `LMU_LAP_MARGIN_PER_LAP` | `5`, `0.3` | When the lap count is close to changing: 5 s plus 0.3 s per lap to go, doubled when the leader sets the flag. The total laps then turn red or green |
| `LMU_FILL_LAP_MARGIN_BASE`, `LMU_FILL_LAP_MARGIN_PCT` | `15`, `0.01` | A stop's fill adds one lap when your last lap is due to start this close before the flag: 15 s plus 1% of the time left |
| `LMU_TRACK_FLASH_SECS`, `LMU_BOARD_FLASH_SECS`, `LMU_TRACK_SETTLE_SECS` | `15`, `5`, `20` | The flash when track conditions change: Track card, whole board, and the quiet time after a session loads |
| `LMU_WET_LEVELS` | Dry ≤2%, Damp ≤15%, Wet ≤45%, else Very wet | The names on the Track card |
| `LMU_SIMHUB_PALETTE` | SimHub's default folder | Where SimHub keeps its LMU class colours. Change it if SimHub isn't installed in `C:\Program Files (x86)\SimHub` |
| `LMU_LOGO_DIR`, `LMU_LOGOS`, `LMU_LOGO_SCALE` | empty | Optional maker logos; see [DASHBOARD.md → Logos](DASHBOARD.md#maker-logos-optional) |
| `LMU_SHEET_URL` | Ohne Speed's sheet | The lap-time sheet for the rating; see [RATING.md](RATING.md) |

After a change, save the file and reload the dashboard in SimHub. If the change doesn't show, restart SimHub.

---

## 6. First session: what to expect

| When | What the dashboard shows |
|---|---|
| In the garage | The track map, session and clock, track and air temperatures, and fuel and energy on board |
| Lap 1 | The lap counter, and the laps to go in timed sessions |
| After 2 clean laps | Fuel and energy per lap, laps on board, the pit lap, the next stop and fuel at the finish. In a race weekend these come straight away from your practice and qualifying laps |
| Your first lap | Best this session and the pace rating |
| 3 clean laps | Consistency |
| Your first stop | The real pit lane time is learnt for this track and used from then on |
| After the race | A CSV log of the session in `helper\race-logs\` |

---

## Updating

1. Download the new release and unzip it over the old folder. Your logs and learnt data in `helper\` are kept, since the release has no such files.
2. Import the new `.simhubdash` and let SimHub replace the old dashboard.
   - If you set up logos or changed settings in `pit_wall.js`, copy those few lines over again.
   - Your logo PNGs aren't in the release, so keep a copy of them before importing.
3. Restart the helper with `Start Pit Wall.bat`. It closes the old one.

## Uninstalling

1. **Dashboard:** in SimHub's Dash Studio, delete *Pit Wall*, or remove `C:\Program Files (x86)\SimHub\DashTemplates\Pit Wall\`.
2. **Helper:** close its window, or quit LMU if Steam starts it, then delete the folder.
3. **Steam:** remove the launch option from LMU's properties if you added it.

Nothing else is installed or changed on your PC.
