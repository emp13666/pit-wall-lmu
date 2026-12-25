# Changelog

## Unreleased

- Strategy page, history: in online result files LMU marks every human driver as a player, so the history could pick up another driver's car and laps. Your own entry is now found by your driver name. If nothing is logged yet for the track and car you are in, the page says so instead of showing another track or car.

## 1.0.0: first public release

**SimHub dashboard**
- **Track map** from LMU's own map, with cars by class colour and class position. The overall leader is a triangle, your car has a white ring, and slow cars on track flash yellow. The start/finish and sector lines are learnt.
- **Header:**
  - The track and car names, sized to fit.
  - The session clock, which in a race holds until the green flag.
  - The lap counter, with the flag lap and laps to go, coloured when the total is about to change.
- **Conditions:** air and track temperature. The track condition card shows wetness and rain, and the whole board flashes when conditions change.
- **Fuel strategy:**
  - Fuel and virtual energy on board, with laps and use per lap.
  - Saving needed per lap.
  - Fuel at the finish.
  - Position if you pitted now, and your position.
  - The pit lap, the next stop's fill and fuel ratio, and the estimated pit time.
  - The fill adapts when you pit early, when the track is changing and when the flag is close.
- **Lap times:** last lap with consistency, best this session against the class best, and a pace rating from Ohne Speed's online lap-time sheet, checked every 6 hours.
- **Pop-ups:** the pit box guide (distance, EARLY BOX, STOP countdown, READY, GO).
- **Drying forecast** from LMU's race weather.
- **Learnt per track:** the pit lane loss beyond the drive-through, and your pit box.

**Helper**
- Serves the strategy page.
- Gives the dashboard and the page this weekend's laps, with an outlier-filtered fuel ratio, learnt pit times and TinyPedal's track data.
- Writes a lap-by-lap log of every session.
- Finds LMU's results and TinyPedal by itself.

**Strategy page**
- **Live panel** with its own plan for the session in progress.
- **Planner:** race start load, the expected race with the leader, and the strategy options (full tanks, equal stints, save to skip a stop) with fuel weight.
- **Fills itself in** from this weekend or this session.
- **History** from LMU's result files and TinyPedal.
- **Fuel ratio:** one ratio everywhere, always rounded up.
