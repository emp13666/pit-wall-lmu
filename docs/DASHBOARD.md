# The dashboard, card by card

The dashboard is one 2560 × 1440 screen. **The left half is the track map**, with the session header above it. **The right half is the cards**: conditions on top, fuel strategy in the middle, lap times at the bottom. **Pop-ups** appear over everything when they matter: a track-condition change and the pit box.

```
┌──────────────────────────────────┬──────────────┬──────────────┬──────────────┐
│ Track name            Lap 6 / 21 │ AIR TEMP     │ TRACK TEMP   │ TRACK        │
│ RACE 0:24:10 | logo  Car  14 to go├──────────────┴──────────────┴──────────────┤
│ ● Hyper  ● LMP2  ● GT3           │ FUEL STRATEGY                  status line │
│                                  ├──────────────┬──────────────┬──────────────┤
│                                  │ FUEL         │ VIRTUAL      │ SAVE NEEDED  │
│          track map               │              │ ENERGY       │ PER LAP      │
│   (cars, S/F line, sectors,      ├──────────────┼──────────────┼──────────────┤
│    pit lane)                     │ FUEL AT      │ POSITION IF  │ POSITION     │
│                                  │ FINISH       │ PIT NOW      │              │
│                                  ├──────────────┼──────────────┼──────────────┤
│                                  │ PIT LAP      │ NEXT STOP    │ ESTIMATED    │
│                                  │              │              │ PIT TIME     │
│                                  ├──────────────┴─┬────────────┴──────────────┤
│                                  │ LAST LAP       │ BEST THIS SESSION  RATING │
└──────────────────────────────────┴────────────────┴───────────────────────────┘
```

![The dashboard in a race](screenshots/dashboard.jpg)

Colours used throughout: **white** = normal, **amber** = watch this, **red** = act now, **green** = good or improving, **purple** = fastest in class.

- [Header](#header)
- [Track map](#track-map)
- [Conditions: Air temp, Track temp, Track](#conditions)
- [Fuel strategy cards](#fuel-strategy-cards)
- [Lap times and rating](#lap-times-and-rating)
- [Pop-ups](#pop-ups)
- [How the strategy is worked out](#how-the-strategy-is-worked-out)
- [Maker logos (optional)](#maker-logos-optional)
- [Where the data comes from](#where-the-data-comes-from)

---

## Header

**Track name**
- LMU's name for the current track, accents included.
- The font shrinks for long names so the name never runs into the lap counter.

**Session line:** for example `RACE   0:24:10`.
- **The session:** practice, qualifying, warm-up or race.
- **The time left on the session clock.** In a race the clock holds at the full race length during the formation lap and starts at the green flag. LMU's own clock already runs during the formation lap and resets at green; the dashboard doesn't show that.

**Car:** after the `|`, the car you're driving, as LMU names it, for example *BMW M4 LMGT3*.
- An optional maker logo can sit in front of the name; see [Maker logos](#maker-logos-optional).
- Long names, such as *Aston Martin Vantage AMR* in an hour-long practice, drop to a smaller font, and the logo shrinks with them, so they never touch the laps-to-go counter.

**Lap counter:** `Lap 6 / 21`.
- **First number:** the lap you're on.
- **Second number:** the lap on which you'll take the chequered flag. It is worked out for the session's time and the leader's pace; see [How the strategy is worked out](#how-the-strategy-is-worked-out).
- **Red total:** the race is likely to be **one lap longer**. You'd cross the line only just after the flag is due, so a little more pace (or a slower leader) brings one more lap.
- **Green total:** the race is likely to be **one lap shorter**.
- **"Likely"** means within 5 s plus 0.3 s for each of the last 10 laps to go, doubled when the leader's pace sets the flag.

**Laps to go:** under the counter.
- `14 to go`, then `Last lap` on the last one. The lap you're on counts.
- It has the same colour as the total.

**Class legend:** the classes in the session, each with its map colour.

---

## Track map

LMU's own map of the current track: the racing line, with the pit lane as a separate, thinner line. It is scaled to fit the left half of the screen.

| On the map | Meaning |
|---|---|
| **Coloured dot with a number** | A car. The colour is its class, the number its **position in class** |
| **Dot with a white ring** | Your car. It is always drawn on top |
| **Triangle** | The **overall leader**, pointing the way it's driving. Class leaders stay round dots with a 1 |
| **Flashing yellow ring** | A car that has been slower than about 50 km/h on track for over a second: most likely the cause of a yellow flag |
| **S/F** | The start/finish line, learnt from where cars' lap counts go up |
| **S1, S2** | Sector lines, learnt the same way from cars' sector changes |

- **Smooth movement:** cars move every frame. Each dot glides from the game's previous position to the latest one.
- **Teleports:** a car sent back to the pits jumps there at once instead of sliding across the map.
- **Class colours:** the same palette as SimHub's own LMU leaderboard, read live from SimHub's `PluginsData\LMU\ColorPalette.json`. If that file can't be read, Hypercar is red, LMP2 blue, LMP3 purple, GT3 green and GTE orange.

---

## Conditions

### AIR TEMP and TRACK TEMP
The air and track temperatures in °C, from SimHub's own game data.

### TRACK
**Big word:** the track condition from LMU's racing-line wetness. The limits are a setting (`LMU_WET_LEVELS`).

| Wetness | Shown |
|---|---|
| 0–2% | **Dry** (white) |
| up to 15% | **Damp** (blue) |
| up to 45% | **Wet** (blue) |
| above 45% | **Very wet** (blue) |

**Small line:** for example `wetness 12% (up to 20%) · light rain`.
- The average wetness on the racing line.
- The wettest part of the track, when it's wetter than the average.
- Rain falling: light, moderate or heavy.
- LMU stops sending wetness once a track is fully dry, so no reading means dry, 0%.

**Change flash:** when the wetness changes by a whole percent, rain starts or stops, or the track goes from dry to wet or back, the **Track card flashes yellow for 15 s**. **The whole board flashes for the first 5 s**; see [Track change](#track-change).

---

## Fuel strategy cards

The header line **FUEL STRATEGY** has a **status line** on the right. It shows one of these, when one applies:

- **The drying forecast,** while the track is wet and LMU's forecast has the rain stopping before the flag: for example `Forecast dry ~12 min: lap 24, 0.8 laps spare`. That's what a drying track does to the lap count and to your energy at the flag.
- **A condition warning,** when the per-lap numbers come from laps on a different track condition: for example `Per lap from dry laps, track wet now`.

### FUEL
| Line | Meaning |
|---|---|
| Big number | Fuel on board in litres, exact to 0.1 L. It comes from the garage screen data, not the 1/255 steps in the standings |
| `5.9 laps` | Laps that fuel lasts at your current use |
| `3.57 L/lap` | Fuel per lap: the average of your last 3 clean laps |

- **Clean lap:** not lap 1 of the race, no pit stop or refuelling, and not slower than the others by more than an odd slow lap would be.
- **A sudden change** in use (rain, drying, fuel saving) is followed after a lap or two instead of being averaged away.
- **Before you have 2 clean laps,** fuel per lap comes from your earlier sessions **this weekend**, logged by the helper. With none logged at this track, it comes from **TinyPedal's history**, and as a last resort from LMU's own lap log.

### VIRTUAL ENERGY
For **Hypercar and LMGT3**, the classes with a virtual energy limit:
- **Big number:** energy left in %.
- **Laps:** how many laps that lasts.
- **% per lap:** your energy use per lap, worked out the same way as fuel.

For **LMP2, LMP3 and GTE**, which have no virtual energy, the card shows **FULL GAS**.

Whichever runs out first, fuel or energy, sets your laps on board. That's how every other card works too.

### SAVE NEEDED PER LAP
- **Big word SEND IT:** no stop is needed to reach the flag.
- **With a stop planned:**
  - **First line:** the fuel you'd need to save per lap to stay out **one lap longer** before your stop.
  - **When one more lap is all you're short to the flag:** the first line is instead the saving that reaches the finish **without stopping at all**. The note under it then reads `to finish`; otherwise it reads `to pit lap N`.
  - **Second line:** the same in energy %, shown for Hypercar and LMGT3.

### FUEL AT FINISH
What's left when you take the flag.

| Shown | Meaning |
|---|---|
| Two values (energy %, fuel L) | Hypercar and LMGT3: energy on top, fuel below |
| One value (L) | Fuel-only classes |

| Note under the values | Meaning |
|---|---|
| `no stop, at the flag` | You make it on what's in the car |
| `after the planned stop` | With a stop planned, the fill is sized so the reserve (half a lap) is what's left |
| `if one lap more: 0.3 laps` / `short 0.4 laps` | The race is close to one lap longer: what would be left then |
| `if it dries: …` | The drying forecast's result |

| Colour | Meaning |
|---|---|
| Card **flashes red for 5 s**, then the values stay **red** | Less than half a lap of fuel or energy left at the flag. You need to save or stop |
| Values **amber** | Fine as it stands, but under the reserve if the race goes one lap longer, or if the track dries as forecast |

### POSITION IF PIT NOW
**Races only.** In other sessions the card shows the session's name.

**Big number:** your **class position after a stop taken now**.
- **Time lost:** the pit lane drive-through plus the work.
- **Against:** the time gap to each car in your class behind you, at your pace.
- **Cars already in the pit lane** don't count as passing you.

| Line | Meaning |
|---|---|
| `2 cars pass · 3.1s clear` | How many class cars would get by, and how far ahead of the next one you'd come out |
| `from P5 · 46s planned stop` | Your position now, the time lost used, and what it is based on (below) |

**What the time lost is based on:**
- `planned stop`: the stop the dashboard is planning, with its fill.
- `pit menu`: what's set in LMU's pit menu right now (fuel, tyres, repairs).
- `DT only`: the pit lane alone, with nothing set. **This note is amber.**

**The big number turns amber** when the car behind would come out **within 2 s of you** either way, so it could go either way.

**While you're in the pit lane** the card shows `IN PIT`.

### POSITION
- **Big:** your position **in class**, for example `P3/20`.
- **Small:** your overall position, for example `P12/38 overall`.

### PIT LAP
The lap to pit on, for example `Lap 18`:
- It is the **last lap you can finish** on the fuel and energy you have.
- You come in at the end of that lap.

| Shown | Meaning |
|---|---|
| `Lap N` (white) | The stop is more than two laps away |
| `Lap N` (**amber**) | The stop is within two laps |
| **PIT NOW**: the card **flashes red for 5 s**, then stays red | This is the lap to pit |
| `IN PIT` | You're in the pit lane |
| `No stop` | You reach the flag |

**Under it:**
- `1 stop to flag` or `2 stops to flag`.
- With no stop: `1.4 laps spare (fuel)`. It is prefixed `tight:` when that's under the reserve, and names whether fuel or energy is the limit.

### NEXT STOP
**What to fill at the next stop.**

| Line | Meaning |
|---|---|
| `→ 46 %` or `→ 38.5 L` | **The level to fill to**: energy % for Hypercar and LMGT3, litres otherwise. It reaches the flag plus the reserve, capped at a full tank |
| `fuel ratio 0.88` | Hypercar and LMGT3: the fuel ratio from your consumption (L per 1% energy) |
| `adds 42 % VE · 36.8 L fuel` | How much goes in, energy and fuel |
| `pit now: → 52 %` (small, top right) | The fill if you pitted at the end of **this** lap instead |

**When you request a pit stop**, or enter the pit lane, the card switches to **this stop**:
- The fill turns **amber**.
- The bottom line reads `THIS STOP: +45 % · 38.0 L`, plus `1 more stop` if one fill can't reach the flag.
- `No fuel` means you only need tyres.

**Margin added in two cases**, shown in the small line:
- **`changing track: +margin`:** the track is wet, or its wetness changed in the last 15 minutes. After a stop you may be faster on a drying track or new tyres, so the fill is planned with this weekend's dry pace (or 3% faster), the higher use per lap (dry laps, or 2% more) and at least a lap of reserve.
- **`+1 lap: flag close`:** your last lap is due to start only just before the flag (within 15 s plus 1% of the time left). A slightly quicker stop or a slower leader would mean one more lap, so the fill covers it. One lap more costs a couple of seconds in the box; one lap short means backing off to let the leader by.

### ESTIMATED PIT TIME
The total time a stop costs, for example `46 s`.
- **With a stop requested:** the stop you've requested.
- **With a stop planned:** the planned fill.
- **Otherwise:** what's set in LMU's pit menu now.

**Under it,** for example `DT 25.7s + 2.0 + stop 18s`:

| Part | What it is |
|---|---|
| **DT** | The pit lane drive-through: TinyPedal's pit lane length ÷ pit speed limit, the way TinyPedal's own *Pit Stop Estimate* works it out. Shown as `DT ~28s` (rounded, with `~`) when TinyPedal has no data for the track and the default is used |
| **+ 2.0** | Braking into the box and getting away. 2 s at first, then **learnt from your own stops** at each track: in-lap + out-lap − 2 × your normal lap − DT − time stood. The helper keeps the middle value of your last 5 stops |
| **stop** | Refuelling time at LMU's refuel rate, or the pit menu's work (tyres, repairs) if that takes longer. Tyres are changed while you refuel |

---

## Lap times and rating

### LAST LAP
Your last lap time, big.

**Under it, consistency:** `consistency ±0.214s (0.17%) · 10 laps`.
- **What it measures:** the spread (standard deviation) of your last 10 clean laps.
- **Which laps count:** green laps, not lap 1, not touching the pit lane, and within 3% of your best.
- **Colours:** green under 0.3%, amber 0.3–0.6%, red above 0.6%. Grey until you have 3 clean laps.

### BEST THIS SESSION
- **Big:** your best lap this session. It is **purple** when it's the fastest lap in your class.
- **Under it:**
  - `0.412 to best (1:52.388)`: your gap to the class best.
  - Or, when you hold it: `0.215 to 2nd (1:52.603)`, your margin to the next fastest.

### RATING
Your best lap rated against a community lap-time reference: **Alien, Competitive, Good, Midpack, Tail-ender or Offline**.
- **Gap to the next rating:** for example `1.780` and `to Competitive`.
- **Bottom line:** your lap as a % of the alien time, for example `102.6% of 1:48.930`.

**The full explanation, including the online sheet it reads and how often, is in [RATING.md](RATING.md).**

---

## Pop-ups

### Track change
When the track gets wetter or drier, or rain starts or stops:
- **For 5 s:** the **whole board** blinks a yellow veil and frame, with what changed in the middle, for example `TRACK  Wet 40%  →  Damp 12%`.
- **For 15 s:** the **Track card** keeps flashing yellow.
- **Even at 0%:** rain starting counts while the track still reads 0%.
- **When a session loads:** the first **20 s** only settle the starting point, because LMU can briefly report the previous session's wetness. After that, a wet start flashes once and a dry start stays quiet.

### Pit box
It appears while you're in the pit lane, and as a warning on the way in.

<p><img src="screenshots/pit-lane.jpg" width="32%" alt="PIT LANE: box not known yet"> <img src="screenshots/pit-box.jpg" width="32%" alt="BOX with distance"> <img src="screenshots/pit-stop.jpg" width="32%" alt="STOP with countdown"></p>

| Shown | When |
|---|---|
| **PIT LANE** (amber) | Your box isn't known yet. It shows the distance to the pit exit |
| **BOX 4 · 230 m** (blue) | The distance to your box, with a bar that shrinks from 150 m out |
| **EARLY BOX 2** (red) | Your box is among the first 5 after pit entry. It shows up to 300 m before pit entry while a stop is requested, so you don't overshoot |
| **STOP** (red) | You're at your box. The bar counts down the stop length (LMU's estimate when you stop: fuel, tyres, repairs, penalties) |
| **READY** (green) | The last 3 s of the stop |
| **GO** (green) | Released: until at least 3 s have passed and you're above 18 km/h |

**How the box is learnt:**
- Where your car stands when you click **Drive**, or during a stop.
- Online, your car's slot doesn't say which box is yours, so it is only trusted once seen.
- Your box carries over from practice and qualifying to the race of the same event.

**The box number** counts from pit entry. Which end is box 1 is learnt from the way you drive away from your box.

---

## How the strategy is worked out

**When the race ends**
- A timed race ends when the **overall leader** first crosses the line after the clock has run out. You then finish the lap you're on.
- So your laps to go depend on the **leader's pace, not only yours**. A class leader 2 s a lap faster can mean one lap more for everyone.

**Pace**
- Your pace: the average of your recent clean laps.
  - Pit laps and odd slow laps (more than 7% off the middle of your last 3) are left out.
  - When your last 3 laps move more than 1.5% from the average (rain, drying, tyres), the last 3 are used.
- The leader's pace: worked out the same way.
- Before the leader has race laps: their best lap from practice and qualifying, slowed down by as much as your race pace is slower than your own best.

**Stops**
- **When a stop is needed:** only when you can't reach the flag on what's in the car. The reserve is added to the fill, but never forces a stop.
- **The time a stop takes** (pit lane, refuel, work) is taken off the race before the lap count is worked out.
- **The fill:** reaches the flag plus `LMU_RESERVE_LAPS` (0.5 laps), capped at a full tank. More stops follow if one tank isn't enough.

**Fuel and energy**
- Fuel-only classes are planned in litres.
- Hypercar and LMGT3 are planned in energy %, with the fuel your fuel ratio brings along. Whichever runs out first sets the stint.

**Start of a race**
- Before the green flag, the rest of the formation lap is taken off what's in the car.
- On lap 1, the extra fuel the start uses is taken off too. Both are measured from your own races; until then the defaults are ¼ lap and ⅒ lap.

**Recalculation:** everything is worked out again twice a second.

---

## Maker logos (optional)

No logos come with the dashboard, because they're the manufacturers' trademarks. You can add your own:

1. **Make one PNG per maker,** with a transparent background, about 48 px high or larger. Name it **exactly as LMU names the maker**, for example `BMW.png`, `Porsche.png`, `Aston Martin.png` or `Mercedes-AMG.png`.
2. **Put the files in the dashboard's `Logos` folder:** `C:\Program Files (x86)\SimHub\DashTemplates\Pit Wall\Logos\`. If SimHub is installed elsewhere, change `LMU_LOGO_DIR` in `pit_wall.js`.
3. **Add each maker to `LMU_LOGOS`** with its image's **width ÷ height**:
   ```js
   var LMU_LOGOS = {"BMW": 1.0, "Porsche": 0.75, "Aston Martin": 4.4};
   ```
4. **Optionally, shrink very wide logos** with `LMU_LOGO_SCALE`, where 1 = full 48 px high:
   ```js
   var LMU_LOGO_SCALE = {"Aston Martin": 0.4};
   ```
5. **Save, then reload the dashboard.** Makers not listed show the car name only.

LMU's maker name is the `manufacturer` of the selected car in the game's own data. It is usually what you'd expect (Ferrari, Toyota, Cadillac and so on).

---

## Where the data comes from

| Source | Used for |
|---|---|
| LMU's local data service `localhost:6397`: session info, standings, garage screen, pit stop estimate, strategy usage, track map, weather, event schedule | Almost everything |
| SimHub's game data | Air and track temperature |
| The helper `localhost:8765` | This weekend's laps, learnt pit times, TinyPedal's track data, session logs |
| TinyPedal's `settings\tracks.json` | Pit entry, exit and speed limit |
| SimHub's LMU class colour palette | Map and legend colours |
| [Ohne Speed's lap-time sheet](RATING.md) | The rating card |

The dashboard **reads only**. It never changes anything in the game.
