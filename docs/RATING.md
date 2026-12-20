# The pace rating card

The **RATING** column sits on the right of the *Best this session* card. It shows where your best lap this session stands against a community reference of lap times for your class and track.

```
RATING
Good              ← your rating, in its colour
1.780             ← seconds to find for the next rating up
to Competitive
102.6% of 1:48.930   ← your best as a % of the alien time, and that time
```

---

## The reference: Ohne Speed's LMU lap-time spreadsheet

The rating uses the **LMU lap-time spreadsheet by Ohne Speed** ([sheet](https://docs.google.com/spreadsheets/d/e/2PACX-1vTN03UvJDm99byA6vQPZHKOCYVvfxLu1zkJAzdaKyROykzEKY2-Xl1rl1q5znZEf36m88dxMKsY2eaO/pubhtml), [YouTube](https://www.youtube.com/@ohne_speed), Discord via the sheet). This project only reads it; all credit for the data goes to its author.

**What the sheet has**
- **A block per class:** LMGT3, LMH (Hypercar), LMP3, LMP2 ELMS, LMP2 WEC, NASCAR and GTE.
- **A row per track layout.**
- **Columns of race-pace lap times at ~100%** (the fastest drivers) **and at 101% to 107%** of that.
- **A category for each column:**

| Sheet column | Rating on the dashboard | Colour |
|---|---|---|
| ~100% | **Alien** | white |
| 101% | **Competitive** | blue |
| 102%, 103% | **Good** | teal, green |
| 104%, 105% | **Midpack** | yellow, orange |
| 106% | **Tail-ender** | red |
| 107% and slower | **Offline** | dark red |

The colours are stronger shades of the sheet's own column colours.

---

## How the dashboard reads it

**The live CSV**
- The dashboard downloads the sheet's **published CSV** (the sheet's *Publish to web, CSV* link, stored in `LMU_SHEET_URL`) straight from Google.
- SimHub's own web request does the download. The helper isn't involved, and nothing is sent: it is a plain download of a public file.

**How often it checks**

| When | What happens |
|---|---|
| The dashboard loads | The sheet is downloaded |
| After that | It is checked again **every 6 hours** while SimHub runs |
| A download fails or comes back empty | It retries after 5 seconds |

**Keeping a copy**
- **The parsed copy is kept in SimHub's memory,** which survives a dashboard reload.
- **No internet, or Google can't be reached:** the dashboard keeps rating with the last copy it read while SimHub has been running.
- **Fresh start with no internet:** after a restart of SimHub, the card says `loading the lap time sheet` until a download works.

**Updates show up by themselves**
- When the sheet's author adds tracks, classes or new times after an LMU update, the dashboard picks them up within 6 hours, or on the next SimHub restart or dashboard reload. **No dashboard update is needed.**
- The reader goes by the sheet's own labels: the class titles (`L M G T 3`, …), the `Track` column and the `~100%` column. Added or moved columns don't break it.
- A class it doesn't know yet starts its own block, so its times never mix into another class.

---

## How your lap is rated

1. **Your lap:** your **best lap this session** (the same as the big number on the card).
2. **Your class:** from LMU. The Chevrolet Camaro (Garage 56) uses the sheet's NASCAR block.
3. **The track:** LMU's track name is matched to the sheet's name, for example `Silverstone Grand Prix Circuit - WEC` becomes `Silverstone (GP)`, and `Autódromo José Carlos Pace` becomes `Interlagos`.
   - A built-in list covers every track and layout in the sheet, including Watkins Glen, Watkins Glen (short) and Indianapolis.
   - A new layout the list doesn't know is matched by its first word and the layout in brackets.
4. **The rating:** the first column, from ~100% to 107%, that your lap is **at or under**. Slower than 107% counts as **Offline**.
5. **Gap to the next rating:** your lap minus the **slowest** time of the next category up, for example the 101% time when you're *Good*. That's the time you need to find.
6. **Bottom line:** your lap ÷ the ~100% time, as a percentage.

---

## Messages on the card

| Message | Meaning |
|---|---|
| `loading the lap time sheet` | No copy of the sheet yet: no internet, or the first download is still running |
| `no lap yet` | You have no timed lap this session |
| `no GT3 times in the sheet` | The sheet has no block for your class |
| `track not in the sheet` | The sheet has no row for this track or layout, yet |

---

## Notes

- **Race pace, not hot laps:** the sheet lists race pace, and your best lap is usually a hot lap. A rating from qualifying flatters you a little.
- **Times can lag behind LMU:** after an LMU update changes performance (BoP, tyres, track limits), the sheet's times can be out of date until its author updates them.
- **Using another sheet:** change `LMU_SHEET_URL` at the top of `pit_wall.js` to any published CSV laid out the same way: class title rows, then a header row with `Track` and `~100%`, then 8 time columns. Ratings and colours are in `LMU_PACE_BANDS`.
- **Ohne Speed's sheet is not part of this project** and isn't covered by its licence. Please respect its author's terms, and credit him when you share screenshots of ratings.
