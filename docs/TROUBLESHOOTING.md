# Troubleshooting

### The dashboard shows "Waiting for LMU"
- **Is LMU running and in a session?** The dashboard needs to be at least in the garage. LMU's data service at `http://localhost:6397` only answers while the game is running.
- **Is SimHub's game set to Le Mans Ultimate?**

### Fuel per lap says "measuring after 2 laps" for a long time
- **Laps that don't count:** lap 1 of a race, laps with a pit stop or refuelling, and the first lap after leaving the pits. You need two clean laps in a row.
- **Start the helper before driving.** With it running, numbers from earlier sessions this weekend appear straight away.

### No pit lane time from TinyPedal: "DT ~28s" under Estimated pit time
- **Has TinyPedal recorded this track's pit lane?** Run TinyPedal and drive through the pit lane once at that track.
- **Is the Pit Wall helper running?** It passes TinyPedal's data to the dashboard. An older helper copy from somewhere else doesn't, so start `Start Pit Wall.bat` from the release folder.
- **Is TinyPedal somewhere else?** If it isn't in Downloads, Documents, Desktop or your user folder, set `$tinyPedalDirSetting` in the helper, or `LMU_TINYPEDAL_DIR` in the dashboard script. See [INSTALL.md](INSTALL.md#5-optional-settings).

### The strategy page doesn't open, or says "Game not reachable"
- **Is the helper running?** Its console window, or with the Steam launch option, LMU itself.
- **Go to the page directly:** **http://localhost:8765/**.
- **"Game not reachable"** means the page reaches the helper but the game isn't running.

### The helper window closes straight away
- **Windows may have blocked the downloaded files.** Right-click each file in `helper\`, choose **Properties**, tick **Unblock** and press **OK**.
- **To see the error,** start it from a command prompt in the `helper` folder:
  ```
  powershell -NoProfile -ExecutionPolicy Bypass -File lmu-fuel-helper.ps1
  ```

### Port 8765 is already in use
- Another program uses that port. Change `$port` in the helper and `LMU_HELPER` in the dashboard script to the same new port. Then open the page on the new port.

### The rating card says "loading the lap time sheet"
- **The online sheet couldn't be downloaded yet.** Check the internet connection. Firewalls that block SimHub from going online prevent it too.
- **It retries by itself.** See [RATING.md](RATING.md).

### The rating card says "track not in the sheet"
- The sheet has no times for this track or layout yet. That's common for tracks just added to LMU. It updates by itself once the sheet's author adds them.

### Track names with accents look garbled
- That was fixed in 1.0.0: replies from LMU are read as UTF-8.
- **If you still see it,** restart SimHub fully. SimHub keeps the last replies in memory across dashboard reloads.

### Lap count or fuel at the finish changes by one late in the race
- That's expected near the boundary: the race ends when the **overall leader** crosses the line after the clock runs out.
- **Red or green total:** a red total means one more lap is likely, green one fewer.
- **At your stop:** the Next stop card adds a lap to the fill when it's close (`+1 lap: flag close`).

### Map colours differ from my SimHub leaderboard
- The dashboard reads SimHub's LMU palette from `C:\Program Files (x86)\SimHub\PluginsData\LMU\ColorPalette.json`. If SimHub is installed elsewhere, change `LMU_SIMHUB_PALETTE` in the dashboard script.

### Still stuck?
Open an issue on GitHub with:
- your SimHub and LMU versions;
- what you expected and what you saw;
- a screenshot;
- if the strategy is involved, the session's CSV from `helper\race-logs\`. The logs contain your driver name and lap times only; remove the `car` column if you prefer.
