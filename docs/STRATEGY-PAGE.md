# The strategy page

Open **http://localhost:8765/** in any browser while the helper runs. `Start Pit Wall.bat` opens it for you. The page has three parts:

1. **Live from LMU:** what's happening in your session right now.
2. **From your history:** your past sessions at this track in this car.
3. **The planner:** inputs on the left, and the plan for the race on the right: *Race start*, *Expected race* and *Strategy options*.

The page needs no internet. It talks only to the helper, which passes read-only requests on to LMU.

---

## Live from LMU

The panel at the top appears once the game is running and fills in by itself.

**Header:** the session, track, time left and the scheduled race length, for example `QUALIFY1 · Autodromo Nazionale Monza · 0:07:12 left · race 0:30`.

| Tile | Meaning |
|---|---|
| **On board** | Energy % (Hypercar and LMGT3), or fuel in litres |
| **Use per lap** | Your consumption, with where it comes from (below) |
| **Laps on board** | How far that lasts; and what a full tank lasts |
| **Laps to go** (races) | Your laps to the flag, and the leader's |
| **Still to add** (races) | The fuel or energy still needed to finish, and the number of stops |
| **Your pace** (other sessions) | Your pace, and the fastest car's |

**Where "Use per lap" comes from, in this order:**
1. **Measured this session:** your last 3 clean laps.
2. **This weekend:** your clean laps in earlier sessions at this track and class, logged by the helper.
3. **TinyPedal's history:** when nothing is logged here yet.
4. **The game's estimate:** LMU's own lap log. It is never used in the first two race laps.
5. **Your inputs:** what you typed into the planner.

**Notes under the tiles**
- **In a race:**
  - `No stop needed`, with what's expected left at the flag.
  - Or `Pit within N laps`, with the fill if you stop at the last moment and how much more to add per lap if you stop earlier.
- **Fuel ratio (Hypercar and LMGT3)**
  - **Matches:** `Fuel ratio from your consumption: 0.80, same as your car setup.`
  - **Doesn't match:** an alert: `Update your car setup: fuel ratio 0.85 → 0.80`.
  - **The same number everywhere:** the ratio shown is the same one the planner uses. It's worked out from this weekend's clean laps, or from your last 3 laps when there's nothing for this weekend yet.
  - **Recent laps that disagree:** if your last laps here burn differently, that's shown beside it.
- **Track condition:** a warning when the track is wet and your per-lap numbers are from dry laps, or the other way round.
- **Race forecast:** LMU's forecast for the race at start, 25%, 50%, 75% and finish (sky, chance of rain, temperature). It is green when dry and blue when rain is expected.
- **Planner mismatch:**
  - **Different fuel per lap:** `The planner uses 3.10 L per lap, but you are using 2.95 L`, with a button to plan with the measured number.
  - **Another track or car class:** `The planner still has the numbers from <track> (<class>)` when the planner was last filled for something else.
- **Fill the planner from this session:** copies into the planner the car type, tank size, use per lap, fuel ratio, refuel time, your pace, the fastest car's pace and the race length.

### The planner fills itself in

**When you change track or class, or more laps get logged,** the planner takes this weekend's numbers. They come from the helper's logs of your earlier sessions this weekend; with no laps there it falls back to TinyPedal's history.

| What it fills in | Notes |
|---|---|
| Car type | Fuel only, or fuel + energy |
| Tank | From the game |
| Fuel and energy per lap | Your clean laps here |
| Your pace | Only when the conditions match: wet laps aren't used for a dry race |
| Leader's pace | From the fastest car this session |
| Formation lap fuel | Measured |
| Lap 1 extra | Measured |

The race length is read from the event's schedule.

**With nothing logged for this track and class yet** (a new track, or the very first session of a weekend), the planner fills itself from this session once you have measured laps. It never plans a new track with numbers left over from the last one.

Your own edits stay until the data changes.

---

## From your history

**What it reads**
- Your past sessions from LMU's result files (`UserData\Log\Results`), plus TinyPedal's lap history.
- They're grouped by **track and car model**, so every livery and number of the same car counts together.
- It follows the game: it shows the track and car you're in. To look at others, pick from the list.

| Tile | Meaning |
|---|---|
| **Your race pace** | The middle value of your last 5 races here |
| **Leader's pace** | The overall winner's |
| **Lap 1 slower by** | The standing start and first-lap traffic, against your normal lap |
| **A stop cost you** | In-lap + out-lap against two normal laps; with the pit lane part when known |
| **Fuel ratio** | **This weekend's** ratio when you're following the game, the same as the planner. Otherwise from races, then practice and qualifying (marked when based on fewer than 5 laps), then TinyPedal |

**Under the tiles**
- Logged consumption per lap, races against practice and qualifying. LMU only logs fuel per lap in recent versions.
- TinyPedal's recent laps here, for any car of your class.
- Your last 8 races here: date, race length, your laps, the leader's laps, stops, your pace, and how much slower lap 1 was.

**Use these in the plan:** copies your pace, the leader's pace, the lap 1 loss, the pit lane loss, and the race margin (how much more races burned than practice) into the planner.

---

## The planner

Type in the boxes on the left; the plan on the right updates as you type. Everything you enter is kept in your browser for next time. **Reset to example numbers** starts over.

### Inputs

**Car type**
- **Fuel only:** LMP2, LMP3, GTE.
- **Fuel + Virtual Energy:** Hypercar, LMGT3. The planner then works in energy % and fuel ratio.

**Race**
| Input | Meaning |
|---|---|
| Scheduled race duration | Hours and minutes; read from the game when available |
| Your race pace | `m:ss.s`, at the fuel load set under *Fuel weight* |
| Leader's race pace | The overall leader, any class: this decides when the flag falls |
| Leader's stint length (laps) | If the leader is in another class with longer or shorter stints. Leave empty if in your class |
| Standing start: lap 1 slower by | Seconds lost on lap 1 by you and the leader. 0 switches it off |
| Formation lap before the start | Whether there is one |
| Formation lap fuel / Extra fuel on lap 1 | Fuel before and at the start; filled in once measured in your races |

**Consumption per lap**
| Input | Meaning |
|---|---|
| Fuel / Energy in practice / qualifying | Your use per lap in each session. TinyPedal's widgets or the in-game MFD show them |
| Fuel ratio used | Shown, not entered: your consumption in L per 1% energy, **always rounded up** to the setup's 0.01 steps so fuel never runs out before energy |
| Ratio in car setup | The ratio in your car setup, **only checked** against yours, never used |
| Plan with | Practice, qualifying, the average, or the higher of the two (safest) |
| Race margin over that number (%) | Race laps in traffic burn more than clean practice laps; it is added to fuel and energy alike, so the ratio stays the same |
| Fuel tank (L) / Reserve at finish (laps) | Tank size, and what you want left at the flag |

**Fuel weight**
| Input | Meaning |
|---|---|
| Lap time cost (s per 10 L) | How much a heavier car costs per lap. 0 switches it off |
| Fuel at your race pace (L) | The fuel on board when you set that pace. Leave empty and your pace counts as your average over the race |
| Work it out from two laps | Enter a heavy-tank lap and a near-empty lap (fuel and time) on similar tyres, then press **Use this value** |

**Pit stop**
| Input | Meaning |
|---|---|
| Pit lane time loss (s) | Drive-through against staying out |
| Empty-to-full refuel (s) | Time one in practice; filled from the game's refuel rate |
| Tyres and other work (s) | And whether it happens **during** or **after** refuelling |

### Race start
What to put in the car for the start, with LMU's race forecast first when the game has one.

**Consumption from:** practice, qualifying, the average or the higher number, with the per-lap values of each.

| Tile | Meaning |
|---|---|
| **First stint load** | Energy % (and the fuel it brings) or litres to start with |
| **First stint** | Laps until the first stop, or `no stop` |
| **Race laps** | Your laps, and the leader's |
| **Race duration** | When you'll take the flag, against the scheduled time |
| **Fuel ratio** | From your consumption |

**Under the tiles**
- **What the load covers:** laps × use, plus the lap 1 extra, plus the reserve, and the margin used.
- **The fuel ratio check:**
  - Your burn in L per 1% energy, and the ratio to set.
  - Whether your setup's ratio would run the fuel dry before the energy, or carry fuel you never burn.
  - Whether your tank is too small for 100% energy.

### Expected race
| Tile | Meaning |
|---|---|
| **Your laps** | And whether you're on the lead lap, laps down, or the one who takes the flag first |
| **Leader's laps** | And when the flag falls |
| **Your stops** | And total time in the pits |
| **Max stint** | Laps a full tank lasts, and whether fuel or energy limits it |
| **Race total** | Energy % or fuel for the whole race |

**Race picture:** bars for you and the leader. The numbers are laps per stint, gaps are pit stops, and a line marks the scheduled end.

**Notes**
- **When the leader laps you,** and how stops shift it.
- **Extra-lap risk:** how many seconds after the flag you finish your last lap. A little more pace (or a slower leader) means one more lap, and the note shows what that costs.
- **A pace check** when your pace is far off the leader's (usually an out-lap typed in as pace), or when the leader's pace equals yours (then you're treated as the leader).

### Strategy options
| Option | Idea |
|---|---|
| **Full tanks, short last fill** | Start full and fill to the brim at every stop; the last stop adds only what the finish needs. Fewest seconds refuelling, most flexible for safety cars and rain |
| **Equal stints** | The same laps and fill every stint; no stint starts on a full tank. Lighter on average, but more refuelling time |
| **Save fuel, skip a stop** | The saving per lap needed to do the same laps with one stop fewer, the time it saves, and the break-even pace loss per lap. It rates the saving: realistic (≤4%), hard (≤8%), or unlikely |

With fuel weight on, **"Does a lighter car pay off?"** compares the time equal stints gain on track (lighter car) against the time they lose refuelling, and shows the fuel weight cost at which they'd win.

### How the planner calculates
- The race ends when the **leader** first crosses the line after the scheduled time; you finish the lap you're on.
- Your lap time changes with fuel on board (Fuel weight); the leader's pace is constant.
- Tyre wear, traffic, weather and safety cars aren't modelled. Amounts are rounded up.
