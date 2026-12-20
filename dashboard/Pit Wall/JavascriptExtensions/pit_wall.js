// Pit Wall dashboard: shared functions (SimHub JavaScript, ECMAScript 5.1).
// Copyright (C) 2026 Pit Wall contributors. Free software under the GNU General Public License v3
// (see LICENSE); it comes with ABSOLUTELY NO WARRANTY. Not affiliated with Le Mans Ultimate, SimHub or TinyPedal.
// Reads Le Mans Ultimate's own local data service (localhost:6397) for fuel, virtual energy,
// lap times and the session clock, and the Pit Wall helper (localhost:8765) for the
// all-time best lap of your car model. Nothing here changes anything in the game.

// ---- settings you can change ----
// Pit lane time without any work comes from TinyPedal, the same way its Pit Stop Estimate widget does it:
// pit lane length (pit entry to exit, as TinyPedal recorded them) divided by the pit speed limit it measured.
// Leave LMU_TINYPEDAL_DIR empty: the helper finds TinyPedal by itself (Downloads, Documents, Desktop, your user
// folder, %APPDATA%) and passes its track data on. Set it only if yours is somewhere else, to the folder that
// holds TinyPedal's 'settings' folder, written with double backslashes, e.g. 'D:\\Tools\\TinyPedal'.
var LMU_TINYPEDAL_DIR = '';
var LMU_PIT_LANE_LOSS = 28;     // used only when TinyPedal has no pit lane for this track yet
var LMU_RESERVE_LAPS = 0.5;
// The expected lap count turns red when it is within this many seconds of changing:
// a base of 5 s plus 0.3 s per lap still to go (doubled when the leader's pace sets the flag).
var LMU_LAP_MARGIN_BASE = 5, LMU_LAP_MARGIN_PER_LAP = 0.3;     // laps of fuel/energy kept in hand at the flag
// Fill at a stop: when your last lap is expected to start this close before the flag (15 s plus 1% of the time
// still to go), a slightly quicker stop or pace, or a slower leader, means one more lap, so the fill covers it.
// One lap more costs a couple of seconds in the box; one lap short means backing off to let the leader by.
var LMU_FILL_LAP_MARGIN_BASE = 15, LMU_FILL_LAP_MARGIN_PCT = 0.01;
var LMU_API = 'http://localhost:6397';
var LMU_HELPER = 'http://localhost:8765';

// ---- data access ----
// downloadstringasync returns the last download at once and refreshes in the background.
// A cache time of 1 keeps it fresh whether SimHub counts it in milliseconds or seconds.
// SimHub reads the reply as the Windows code page, so UTF-8 text such as "Autódromo José Carlos Pace" comes
// through as "AutÃ³dromo JosÃ© ...". Read those characters back as the UTF-8 bytes they were.
var LMU_CP1252 = {8364:128,8218:130,402:131,8222:132,8230:133,8224:134,8225:135,710:136,8240:137,352:138,8249:139,338:140,381:142,8216:145,8217:146,8220:147,8221:148,8226:149,8211:150,8212:151,732:152,8482:153,353:154,8250:155,339:156,382:158,376:159};   // Windows-1252 characters for bytes 0x80-0x9F
// Only the garbled sequences are rebuilt (a native regex finds them), so a big reply such as the standings with
// 50 drivers is not walked character by character: doing that on every read froze the dashboard when a driver
// name had an accent in it.
var LMU_MOJI = /[\u00C2-\u00F4][\u0080-\u00BF\u0152\u0153\u0160\u0161\u0178\u017D\u017E\u0192\u02C6\u02DC\u2013-\u203A\u20AC\u2122]{1,3}/g;
function lmuMojiByte(ch) { var x = ch.charCodeAt(0); return x <= 0xFF ? x : (LMU_CP1252[x] || -1); }
function lmuMojiFix(m) {
  var c = lmuMojiByte(m.charAt(0)), b1 = m.length > 1 ? lmuMojiByte(m.charAt(1)) : -1, b2 = m.length > 2 ? lmuMojiByte(m.charAt(2)) : -1,
      b3 = m.length > 3 ? lmuMojiByte(m.charAt(3)) : -1;
  function ok(x) { return x >= 0x80 && x <= 0xBF; }
  if (c >= 0xF0 && ok(b1) && ok(b2) && ok(b3)) {
    var cp = (((c & 0x07) << 18) | ((b1 & 0x3F) << 12) | ((b2 & 0x3F) << 6) | (b3 & 0x3F)) - 0x10000;
    return String.fromCharCode(0xD800 + (cp >> 10), 0xDC00 + (cp & 0x3FF));
  }
  if (c >= 0xE0 && c <= 0xEF && ok(b1) && ok(b2)) return String.fromCharCode(((c & 0x0F) << 12) | ((b1 & 0x3F) << 6) | (b2 & 0x3F)) + m.substring(3);
  if (c >= 0xC2 && c <= 0xDF && ok(b1)) return String.fromCharCode(((c & 0x1F) << 6) | (b1 & 0x3F)) + lmuFixUtf8(m.substring(2));
  return m;
}
function lmuFixUtf8(s) {
  if (!s || !LMU_MOJI.test(s)) { LMU_MOJI.lastIndex = 0; return s; }
  LMU_MOJI.lastIndex = 0;
  return s.replace(LMU_MOJI, lmuMojiFix);
}
function lmuGet(path, base) {
  var url = (base || LMU_API) + path, t = null;
  try { t = downloadstringasync(1, url); } catch (e) { t = null; }
  if (t !== null && t !== undefined && String(t).length > 1) {
    t = String(t);
    // repaired once per new reply, not on every read
    var fc = LMU_LOCAL.fixCache || (LMU_LOCAL.fixCache = {}), e = fc[url];
    if (e && e.raw === t) return e.fixed;
    var fixed = lmuFixUtf8(t);
    fc[url] = { raw: t, fixed: fixed };
    setsharedvalue('lmuRE', 'raw:' + url, fixed);
    return fixed;
  }
  // The last reply kept in SimHub (it outlives a dashboard reload): repaired too, as it can be from before this fix.
  var c = getsharedvalueordefault('lmuRE', 'raw:' + url, null);
  return c === null || c === undefined ? null : lmuFixUtf8(String(c));
}
function lmuJson(path, base) {
  var t = lmuGet(path, base);
  if (!t) return null;
  try { return JSON.parse(t); } catch (e) { return null; }
}
// Fuel and energy levels read at every lap line (full precision from the standings), kept for the session.
// Use per lap = your last green lap (no pit stop, no refuel, not the first lap of a stint), as LMU's own estimate does.
function lmuLapRecord(me, fuelFrac) {
  var key = 'laprec2', rec = null;   // new name: drops readings stored before fuel was read exactly
  try { rec = JSON.parse(getsharedvalueordefault('lmuRE', key, 'null')); } catch (e) {}
  if (!rec || rec.name !== me.driverName || me.lapsCompleted < rec.lc) rec = { name: me.driverName, lc: me.lapsCompleted, pts: [] };
  if (me.lapsCompleted > rec.lc) {
    // Read a moment after the line: add back what the car used since crossing it (share of the last lap).
    var f = fuelFrac, v = me.veFraction, prev = rec.pts.length ? rec.pts[rec.pts.length - 1] : null;
    var tin = me.timeIntoLap || 0, llt = me.lastLapTime > 0 ? me.lastLapTime : 0;
    if (prev && prev.lap === me.lapsCompleted - 1 && llt > 0 && tin > 0 && tin < 5) {
      if (prev.f > f) f += (prev.f - f) * tin / (llt + tin);
      if (prev.v > v) v += (prev.v - v) * tin / (llt + tin);
    }
    rec.pts.push({ lap: me.lapsCompleted, f: f, v: v, pit: !!(me.pitting || rec.pitSeen), t: llt });
    if (rec.pts.length > 12) rec.pts.shift();
    rec.lc = me.lapsCompleted; rec.pitSeen = false;
  } else if (me.pitting) rec.pitSeen = true;
  setsharedvalue('lmuRE', key, JSON.stringify(rec));
  var df = [], dv = [], i, ref = 0;
  // Lap time judged against the median of the 3 laps up to it: a one-off slow lap (cold tyres, an incident) is
  // left out, but a new pace that sticks (rain, a drying track, new tyres) counts from its second lap on.
  function med3(k) {
    var v = [];
    for (var j = k; j >= 0 && v.length < 3; j--) if (rec.pts[j].t > 0 && !rec.pts[j].pit) v.push(rec.pts[j].t);
    if (!v.length) return NaN;
    v.sort(function (x, y) { return x - y; });
    return v[Math.floor((v.length - 1) / 2)];
  }
  // Average of the last 3 clean laps at the current pace: one lap alone swings by a tenth of a litre or so,
  // and laps from before a change of conditions (more than 5% slower or faster) are not mixed in.
  for (i = rec.pts.length - 1; i >= 1 && df.length < 3; i--) {
    var a = rec.pts[i - 1], b = rec.pts[i];
    if (b.lap !== a.lap + 1 || b.pit || a.pit || !(a.f > b.f)) continue;
    var m3 = med3(i);
    if (b.t > 0 && m3 > 0 && b.t > m3 * 1.05) continue;
    if (b.t > 0 && ref > 0 && Math.abs(b.t - ref) / ref > 0.05) break;
    if (b.lap <= 1) continue;                                                                     // standing start lap
    if (i >= 2 && rec.pts[i - 2].lap === a.lap - 1 && rec.pts[i - 2].f < a.f) continue;           // refuelled just before: out-lap
    df.push(a.f - b.f);
    if (a.v > b.v) dv.push(a.v - b.v);
    if (!ref && b.t > 0) ref = b.t;
  }
  function avg(x) { if (!x.length) return NaN; var t = 0; for (var k = 0; k < x.length; k++) t += x[k]; return t / x.length; }
  return { f: avg(df), v: avg(dv), n: df.length };
}
// This weekend's clean-lap numbers for the track and class from the helper's session logs (practice, qualifying
// and earlier laps of this race): fuel and energy per lap, pace, formation-lap fuel and the extra used on lap 1.
function lmuWeekend(track, cls, wet) {
  var w = wet > 0 ? Math.round(wet * 20) / 20 : 0;     // in 5% steps, so it is not asked again for every small change
  var now = new Date().getTime(), k = track + '|' + cls + '|' + w;
  if (!LMU_LOCAL.wkMap) LMU_LOCAL.wkMap = {};
  var c = LMU_LOCAL.wkMap[k];
  if (c && now - c.t < 30000) return c.v;
  var v = c ? c.v : null;
  try { var j = lmuJson('/simhub/weekend?trk=' + encodeURIComponent(track) + '&cls=' + encodeURIComponent(cls) + '&wet=' + w.toFixed(2), LMU_HELPER); if (j) v = j.n > 0 ? j : null; } catch (e) {}
  LMU_LOCAL.wkMap[k] = { t: now, v: v };
  return v;
}
function lmuNum(x) { return (typeof x === 'number' && isFinite(x)) ? x : NaN; }

// Per-lap use from the game's lap log: the latest run of consecutive laps where the level only drops.
function lmuUseRate(log, key, scale) {
  if (!log || !log.length) return NaN;
  var v = [], i, j, single = NaN;
  for (i = 0; i < log.length; i++) if (typeof log[i][key] === 'number') v.push(log[i]);
  i = v.length - 1;
  while (i > 0) {
    j = i;
    while (j > 0 && v[j - 1][key] > v[j][key] && v[j].lap === v[j - 1].lap + 1) j--;
    if (i - j >= 2) return (v[j][key] - v[i][key]) / (i - j) * scale;
    if (i - j === 1 && isNaN(single)) single = (v[j][key] - v[i][key]) * scale;
    i = (j === i) ? i - 1 : j;
  }
  return single;
}

// Average of your recent clean laps (and the leader's), remembered across refreshes.
// In a race, lap 1 (start and first-lap traffic) never counts; until there is a clean lap, 'seed' (this weekend's
// pace from the helper's session logs) is used when given.
function lmuPace(car, race, seed) {
  if (!car) return NaN;
  var key = 'pace:' + car.driverName, rec = null;
  try { rec = JSON.parse(getsharedvalueordefault('lmuRE', key, 'null')); } catch (e) { rec = null; }
  if (!rec) rec = { seen: car.lapsCompleted, laps: [], raw: [] };
  if (!rec.raw) rec.raw = [];
  var best = car.bestLapTime > 0 ? car.bestLapTime : Infinity;
  var lap1 = race && car.lapsCompleted <= 1;
  if (car.lapsCompleted < rec.seen) { rec.laps = []; rec.raw = []; }     // new session
  // laps with time in the pit lane (in-lap, stop, out-lap) never count
  var pitLap = !!rec.pitSeen || !!car.pitting || !!car.inGarageStall;
  if (car.lapsCompleted > rec.seen) rec.pitSeen = !!(car.pitting || car.inGarageStall);
  else if (car.pitting || car.inGarageStall) rec.pitSeen = true;
  if (car.lapsCompleted > rec.seen && car.lastLapTime > 0 && !lap1 && !pitLap) {
    // Every lap time goes into a short raw list; a lap counts towards pace when it is within 7% of the median of
    // the last 3 raw laps (not of your session best), so a one-off slow lap is left out, but a slower or faster
    // track (rain, drying) is followed after a couple of laps instead of being ignored for the rest of the race.
    rec.raw.push(car.lastLapTime);
    if (rec.raw.length > 3) rec.raw.shift();
    var rs = rec.raw.slice().sort(function (x, y) { return x - y; }), rm = rs[Math.floor((rs.length - 1) / 2)];
    if (car.lastLapTime <= rm * 1.07) {
      rec.laps.push(car.lastLapTime);
      if (rec.laps.length > 5) rec.laps.shift();
    }
  }
  rec.seen = car.lapsCompleted;
  setsharedvalue('lmuRE', key, JSON.stringify(rec));
  if (rec.laps.length) {
    var s = 0, i; for (i = 0; i < rec.laps.length; i++) s += rec.laps[i];
    var avg = s / rec.laps.length;
    // Track drying, rain coming or tyres going off: when the last 3 laps are more than 1.5% off the average,
    // go with the last 3 so the lap count follows the change.
    if (rec.laps.length >= 4) {
      var s3 = 0; for (i = rec.laps.length - 3; i < rec.laps.length; i++) s3 += rec.laps[i];
      var a3 = s3 / 3;
      if (Math.abs(a3 - avg) / avg > 0.015) return a3;
    }
    return avg;
  }
  if (seed > 0) return seed;
  if (!lap1 && car.lastLapTime > 0 && car.lastLapTime <= best * 1.07) return car.lastLapTime;
  if (!lap1 && car.bestLapTime > 0) return car.bestLapTime;
  return car.estimatedLapTime > 0 ? car.estimatedLapTime : NaN;
}

// ---- the whole picture, worked out at most twice a second and shared by every text on the dash ----
var LMU_LOCAL = { stateT: 0, state: null, tpT: 0, tpTracks: null, tpClasses: null, carsT: 0, cars: null };
function lmuState() {
  var now = new Date().getTime();
  if (LMU_LOCAL.state && now - LMU_LOCAL.stateT < 250) return LMU_LOCAL.state;
  var cached = getsharedvalueordefault('lmuRE', 'state', null), ts = getsharedvalueordefault('lmuRE', 'stateTs', 0);
  if (cached && now - ts < 500) {
    try { LMU_LOCAL.state = JSON.parse(cached, function (k, v) { return v === '__NaN' ? NaN : v; }); LMU_LOCAL.stateT = now; return LMU_LOCAL.state; } catch (e) {}
  }
  var S = lmuCompute();
  try { lmuSendPred(S, now); } catch (e) {}
  setsharedvalue('lmuRE', 'state', JSON.stringify(S, function (k, v) { return (typeof v === 'number' && !isFinite(v)) ? '__NaN' : v; }));
  setsharedvalue('lmuRE', 'stateTs', now);
  LMU_LOCAL.state = S; LMU_LOCAL.stateT = now;
  return S;
}

// Every 5 s, tell the helper what the dashboard is predicting; it writes the last one before each lap line
// into its session log (race-logs folder) next to what really happened.
function lmuSendPred(S, now) {
  if (!S || !S.ok) return;
  if (now - getsharedvalueordefault('lmuRE', 'predTs', 0) < 5000) return;
  setsharedvalue('lmuRE', 'predTs', now);
  function f(v, d) { return (typeof v === 'number' && isFinite(v)) ? v.toFixed(d) : ''; }
  var q = 'lc=' + (S.lap - 1) + '&cF=' + f(S.cF, 3) + '&cV=' + f(S.cV, 3) + '&on=' + f(S.lapsOn, 2) + '&pace=' + f(S.pace, 3);
  if (S.plan) {
    q += '&togo=' + f(S.lapsToGo, 0) + '&fin=' + f(S.finishLap, 0) + '&stops=' + f(S.stops, 0) + '&spare=' + f(S.spare, 2) +
      '&spareL=' + f(S.spare * S.cF, 1) + (S.stops > 0 ? '&pit=' + f(S.pitLap, 0) + '&save=' + f(S.saveF, 3) : '');
  }
  if (S.nowOk) q += '&nowF=' + f(S.nowFillFuel, 1) + '&nowV=' + f(S.nowFillVe, 0) + '&req=' + (S.pitReq ? 1 : 0);
  if (S.fc) q += '&fcLap=' + f(S.fc.finishLap, 0) + '&fcSpare=' + f(S.fc.spare, 2) + '&fcDry=' + f(S.fc.dryMin, 0);   // forecast drying line
  var car = ''; try { car = lmuCarName(); } catch (e) {}
  q += '&car=' + encodeURIComponent(car || '') + '&t=' + now;
  downloadstringasync(1, LMU_HELPER + '/simhub/pred?' + q);
}

// TinyPedal's tracks.json (pit lane positions and speed limit), re-read every 30 s.
function lmuTinyPedal() {
  var now = new Date().getTime();
  if (now - LMU_LOCAL.tpT > 30000 || (!LMU_LOCAL.tpTracks && now - LMU_LOCAL.tpT > 3000)) {
    LMU_LOCAL.tpT = now;
    var j = null;
    if (LMU_TINYPEDAL_DIR) { try { j = JSON.parse(readtextfile(LMU_TINYPEDAL_DIR + '\\settings\\tracks.json')); } catch (e) { j = null; } }
    // otherwise TinyPedal's tracks.json as the helper found it
    if (!j) { try { var t = downloadstringasync(1, LMU_HELPER + '/simhub/tptracks'); if (t && t.length > 2) j = JSON.parse(t); } catch (e) { j = null; } }
    if (j) LMU_LOCAL.tpTracks = j;
  }
  return LMU_LOCAL;
}
// Pit pass-through time exactly as TinyPedal's Pit Stop Estimate widget works it out.
function lmuPitPass(track, trackLength) {
  var tp = lmuTinyPedal().tpTracks, t = tp && tp[track];
  if (t && t.pit_entry && t.pit_exit && t.pit_speed > 0 && trackLength > 0) {
    var len = t.pit_exit - t.pit_entry;
    if (t.pit_entry > t.pit_exit) len += trackLength;
    if (len > 0) return { secs: len / t.pit_speed, from: 'TinyPedal' };
  }
  return { secs: LMU_PIT_LANE_LOSS, from: 'default' };
}

function lmuCompute() {
  var S = { ok: false };
  var si = lmuJson('/rest/watch/sessionInfo'), st = lmuJson('/rest/watch/standings');
  if (!si || !st || !st.length) { S.msg = 'Waiting for LMU'; return S; }
  var me = null, lead = null, i;
  for (i = 0; i < st.length; i++) { if (st[i].player) me = st[i]; if (st[i].position === 1) lead = st[i]; }
  if (!me) { S.msg = 'Waiting for your car'; return S; }
  if (!lead) lead = me;
  var rr = lmuJson('/rest/garage/UIScreen/RepairAndRefuel') || {};
  var usage = lmuJson('/rest/strategy/usage') || {};
  var fi = rr.fuelInfo || {}, times = (rr.pitStopTimes && rr.pitStopTimes.times) || {};
  var maxFuel = fi.maxFuel > 0 ? fi.maxFuel : NaN;
  // Virtual energy: by class where known (LMP2, LMP3 and GTE run on fuel only), otherwise from the game's data.
  var FUEL_ONLY = { 'LMP2': 1, 'LMP2_ELMS': 1, 'LMP3': 1, 'GTE': 1 };
  var ve = FUEL_ONLY[me.carClass] ? false : (fi.maxVirtualEnergy > 0 || me.veFraction > 0);
  var log = usage[me.driverName];
  // Per-lap use from our own exact readings at each lap line; the game's lap log only as a fallback
  // (it stores levels in 1/255 steps, which skews the energy estimate by a few percent).
  // The standings round fuel to 1/255 of the tank; the garage screen has the exact litres.
  var fuelFrac = (fi.currentFuel >= 0 && maxFuel > 0) ? fi.currentFuel / maxFuel : me.fuelFraction;
  var rec = lmuLapRecord(me, fuelFrac);
  // Per lap: your own clean laps this session first, then this weekend's laps from the helper's logs. The game's
  // own lap log only as a last resort and never in the first two race laps (it counts the formation and start).
  var raceS = /RACE/i.test(si.session || '');
  var wk = lmuWeekend(si.trackName || '', me.carClass || '', si.averagePathWetness);
  var gameOk = !raceS || me.lapsCompleted >= 3;
  var cF = rec.f > 0 ? rec.f * maxFuel : (wk && wk.fuel > 0) ? wk.fuel : gameOk ? lmuUseRate(log, 'fuel', maxFuel) : NaN;
  var cV = !ve ? NaN : rec.v > 0 ? rec.v * 100 : (wk && wk.ve > 0) ? wk.ve : gameOk ? lmuUseRate(log, 've', 100) : NaN;
  S.useFrom = rec.f > 0 ? 'session' : (wk && wk.fuel > 0) ? 'weekend' : 'game';
  var fuelL = fuelFrac * maxFuel, vePct = me.veFraction * 100;
  // Before the green flag the rest of the formation lap, and on lap 1 the extra the start costs, come off what
  // is in the car before counting laps (this weekend's measured amounts, or a quarter lap and a tenth of a lap).
  var preL = 0;
  if (raceS && me.lapsCompleted === 0 && cF > 0) {
    var formL = wk && wk.form > 0 ? wk.form : 0.25 * cF, l1 = wk && typeof wk.lap1 === 'number' ? Math.max(0, wk.lap1) : 0.1 * cF;
    if (si.gamePhase < 5) preL += formL * Math.max(0, 1 - (me.lapDistance > 0 && si.lapDistance > 0 ? me.lapDistance / si.lapDistance : 0));
    preL += l1;
  }
  S.ok = true; S.ve = ve; S.track = si.trackName || ''; S.session = si.session || '';
  S.fuelL = fuelL; S.vePct = ve ? vePct : NaN; S.cF = cF; S.cV = cV; S.wk = wk;
  S.lapsFuel = cF > 0 ? Math.max(0, fuelL - preL) / cF : NaN;
  S.lapsVe = (ve && cV > 0) ? vePct * (cF > 0 ? Math.max(0, fuelL - preL) / Math.max(fuelL, 1e-6) : 1) / cV : NaN;
  var lapsOn = Math.min(isNaN(S.lapsFuel) ? Infinity : S.lapsFuel, isNaN(S.lapsVe) ? Infinity : S.lapsVe);
  S.lapsOn = isFinite(lapsOn) ? lapsOn : NaN;
  S.limit = (ve && S.lapsVe < S.lapsFuel) ? 'energy' : 'fuel';
  S.lap = me.lapsCompleted + 1;
  S.cls = me.carClass || '';
  S.veh = me.vehicleFilename || '';
  S.sessionBest = me.bestLapTime > 0 ? me.bestLapTime : NaN;
  // Fastest lap in your class this session (any driver), to show your best in purple when it is the class best.
  var cb = Infinity;
  for (i = 0; i < st.length; i++) if (st[i].carClass === me.carClass && st[i].bestLapTime > 0 && st[i].bestLapTime < cb) cb = st[i].bestLapTime;
  S.classBest = isFinite(cb) ? cb : NaN;
  // fastest lap in your class by anyone else (to show your margin when you hold the class best)
  var ob = Infinity;
  for (i = 0; i < st.length; i++) if (st[i] !== me && st[i].carClass === me.carClass && st[i].bestLapTime > 0 && st[i].bestLapTime < ob) ob = st[i].bestLapTime;
  S.classOthersBest = isFinite(ob) ? ob : NaN;
  S.lastLap = me.lastLapTime > 0 ? me.lastLapTime : NaN;
  // Fuel ratio from your consumption (fuel+energy cars): energy you set at the stop brings this much fuel.
  // Fuel ratio as LMU shows it: litres of fuel per 1% of energy on your last green lap, to two decimals.
  S.ratio = (ve && cF > 0 && cV > 0) ? Math.round(cF / cV * 100) / 100 : NaN;
  var capL = ve ? Math.min(Math.min(maxFuel, 100 * S.ratio) / cF, 100 / cV) : maxFuel / cF;

  var pass = lmuPitPass(S.track, si.lapDistance);
  // Pass-through as TinyPedal works it out, plus the time it does not include: braking into the box and
  // getting away from it. 2 s to start with; measured at each of your stops and averaged per track.
  var extra = lmuPitExtra(S.track);
  S.passDT = pass.secs; S.passExtra = extra.secs; S.passExtraFrom = extra.from;
  S.pass = pass.secs + extra.secs; S.passFrom = pass.from;
  S.inPit = !!(me.pitting || me.inGarageStall);
  var est = lmuJson('/rest/strategy/pitstop-estimate') || {};
  S.gameStop = est.total > 0 ? est.total : 0;      // the game's estimate for the work in the current pit menu (refuel, tyres, repairs)
  // In a race the clock only starts at the green flag: LMU's session time already runs during the formation lap
  // (and is reset at green), so until then the full race length is left.
  var preGreen = /RACE/i.test(si.session || '') && si.gamePhase >= 0 && si.gamePhase < 5;
  var left = preGreen ? si.maxTime : Math.max(0, si.maxTime - (si.currentEventTime - si.startEventTime));
  S.left = left;
  var race = /RACE/i.test(si.session || '');
  S.race = race;
  var wkPace = wk && wk.pace > 0 && wk.cond !== 'different' ? wk.pace : NaN;
  // The fastest lap anyone set in practice and qualifying (any class), with your own best then. Before the race
  // leader has laps of their own, their race pace is taken as that lap scaled the way your race pace compares with
  // your best: a leader 2 s a lap quicker can mean one more lap for everyone (Spa, 20 minutes: 10 laps, not 9).
  var fbKey = 'fieldbest:' + (si.trackName || ''), fb = null;
  try { fb = JSON.parse(getsharedvalueordefault('lmuRE', fbKey, 'null')); } catch (e) { fb = null; }
  if (!race) {
    var fl = Infinity;
    for (i = 0; i < st.length; i++) if (st[i].bestLapTime > 0 && st[i].bestLapTime < fl) fl = st[i].bestLapTime;
    if (isFinite(fl) && me.bestLapTime > 0) {
      var nowT = new Date().getTime();
      if (!fb || nowT - fb.t > 6 * 3600000 || fl < fb.lead || me.bestLapTime < fb.mine) {
        fb = { lead: fb && nowT - fb.t <= 6 * 3600000 ? Math.min(fb.lead, fl) : fl, mine: fb && nowT - fb.t <= 6 * 3600000 ? Math.min(fb.mine, me.bestLapTime) : me.bestLapTime, t: nowT };
        setsharedvalue('lmuRE', fbKey, JSON.stringify(fb));
      }
    }
  }
  var leadSeed = lead.carClass === me.carClass ? wkPace : NaN;
  if (race && fb && new Date().getTime() - fb.t < 6 * 3600000 && fb.lead > 0 && fb.mine > 0 && wkPace > 0)
    leadSeed = fb.lead * Math.min(1.08, Math.max(1, wkPace / fb.mine));
  var pace = lmuPace(me, race, wkPace), leadPace = race ? (lead === me ? pace : lmuPace(lead, race, leadSeed)) : pace;
  S.pace = pace;
  if (!(pace > 0) || !(leadPace > 0) || isNaN(S.lapsOn) || !(si.maxTime > 0)) { S.plan = false; return S; }

  var r = LMU_RESERVE_LAPS;
  function cross(p, into, until, lost) { var d = Math.max(0, p - into); return d + lost >= until ? 1 : 1 + Math.ceil((until - d - lost) / p); }
  var iLead = !race || lead === me;
  var nL = cross(leadPace, lead.timeIntoLap || 0, left, 0);
  var flag = iLead ? left : Math.max(0, leadPace - (lead.timeIntoLap || 0)) + (nL - 1) * leadPace;
  var frac = Math.min(1, Math.max(0, (me.timeIntoLap || 0) / pace));
  // Refuel speed: litres per second for fuel, share of a full tank per second for energy.
  var fuelRate = times.FuelFillRate > 0 ? times.FuelFillRate : NaN, veRate = times.virtualEnergyFillRate > 0 ? times.virtualEnergyFillRate : NaN;
  function refuelSecs(laps) {
    if (ve && veRate > 0) return Math.min(1, laps * cV / 100) / veRate;
    if (fuelRate > 0) return laps * cF / fuelRate;
    return 0;
  }
  // After the clock runs out the chequered flag falls when the leader next crosses the line (in practice and
  // qualifying, each car's session ends at its own next crossing). Once a car has started its current lap
  // after the clock ran out, it has crossed the line since then. LMU's finishStatus is used too when it is sent.
  var over = Math.max(0, (si.currentEventTime - si.startEventTime) - si.maxTime);
  // Lap counts of every car at the moment the clock ran out: a car whose lap count has gone up since then
  // has crossed the line after the flag. This does not depend on the clock still running after zero
  // or on how LMU reports time into the lap on the cool-down lap.
  var endLaps = null;
  try { endLaps = JSON.parse(getsharedvalueordefault('lmuRE', 'endlaps', 'null')); } catch (e) { endLaps = null; }
  var sessKey = (si.session || '') + '|' + (si.trackName || '') + '|' + si.startEventTime + '|' + si.maxTime;
  if (left > 0) { if (endLaps) { endLaps = null; setsharedvalue('lmuRE', 'endlaps', 'null'); } }
  else if (!endLaps || endLaps.k !== sessKey) {
    endLaps = { k: sessKey, laps: {} };
    for (i = 0; i < st.length; i++) endLaps.laps[lmuCarKey(st[i])] = st[i].lapsCompleted;
    setsharedvalue('lmuRE', 'endlaps', JSON.stringify(endLaps));
  }
  function crossedSinceEnd(c) {
    var fs = c.finishStatus;
    if (fs !== undefined && fs !== null && (fs === 1 || /FINISH/i.test(String(fs)))) return true;
    if (left > 0) return false;
    var k = lmuCarKey(c);
    if (endLaps && endLaps.laps[k] !== undefined && c.lapsCompleted > endLaps.laps[k]) return true;
    return over > 0 && (c.timeIntoLap || 0) < over - 0.5;
  }
  var flagOut = crossedSinceEnd(iLead ? me : lead);
  S.flagOut = flagOut;
  if (flagOut) {
    // You are done once you have crossed the line after the flag fell (or are the one who brought it out).
    // Lap counts at the moment the flag fell: you are done once yours has gone up since.
    if (endLaps && !endLaps.fl) {
      endLaps.fl = {};
      for (i = 0; i < st.length; i++) endLaps.fl[lmuCarKey(st[i])] = st[i].lapsCompleted;
      setsharedvalue('lmuRE', 'endlaps', JSON.stringify(endLaps));
    }
    var myKey = lmuCarKey(me), flLaps = endLaps && endLaps.fl ? endLaps.fl[myKey] : undefined;
    var done = iLead || (flLaps !== undefined && me.lapsCompleted > flLaps)
      || crossedSinceEnd(me) && (me.timeIntoLap || 0) <= (lead.timeIntoLap || 0) + 0.5;
    flag = 0;
    if (done) {
      S.plan = true; S.finished = true; S.lapsToGo = 0; S.finishLap = me.lapsCompleted; S.stops = 0; S.iLead = iLead;
      S.lapMargin = Infinity; S.lapMarginLimit = 0; S.lapsMarginal = false;
      S.spare = S.lapsOn;                      // what is in the car now is what you finished with
      return S;
    }
  }
  var n = cross(pace, me.timeIntoLap || 0, flag, 0), short = 0, stops = 0, g;
  for (g = 0; g < 4; g++) {
    var bare = (n - frac) - S.lapsOn;          // a stop only when you cannot reach the flag at all
    short = bare > 1e-6 ? bare + r : 0;
    stops = short > 1e-6 ? Math.ceil(short / capL - 1e-9) : 0;
    var lost = stops * S.pass + (short > 0 ? Math.max(refuelSecs(short), S.gameStop) : 0);
    var n2 = cross(pace, me.timeIntoLap || 0, flag, lost);
    if (n2 === n) break;
    n = n2;
  }
  S.plan = true; S.lapsToGo = n; S.finishLap = me.lapsCompleted + n; S.stops = stops; S.iLead = iLead;
  // How close the lap count is to changing. You start your last lap before the flag and finish it after:
  // if you lose the time before the flag you finish a lap earlier; gain the time after it and you do one more.
  // Pace varies, and so does the leader's (which moves the flag), so the allowed margin grows with laps to go.
  var lostF = stops * S.pass + (short > 0 ? Math.max(refuelSecs(short), S.gameStop) : 0);
  var tCross = function (k) { return Math.max(0, pace - (me.timeIntoLap || 0)) + lostF + (k - 1) * pace; };
  var before = n >= 2 ? flag - tCross(n - 1) : Infinity, after = tCross(n) - flag;
  S.lapMargin = Math.min(before, after);
  // Only the last 10 laps count towards the allowance: earlier in a long race the total can still move by a
  // lap or two and that is normal, so it should not be red for the whole race.
  S.lapMarginLimit = LMU_LAP_MARGIN_BASE + LMU_LAP_MARGIN_PER_LAP * Math.min(n, 10) * (iLead ? 1 : 2);
  S.lapsMarginal = !flagOut && S.lapMargin < S.lapMarginLimit;
  // Which way it would change: crossing the line only just after the flag means a little more pace (or a slower
  // leader) gets you there before it, and you do one more lap; crossing the lap before only just ahead of the flag
  // means a little less pace (or a faster leader) and the flag falls before you get there, one lap fewer.
  S.lapsUp = S.lapsMarginal && after <= before;
  S.lapsDown = S.lapsMarginal && before < after;
  S.spare = S.lapsOn - (n - frac);             // laps of fuel/energy left at the flag if no stop
  if (stops > 0) {
    // Lap ends you can still reach, counting the end of the lap you are on as the first. Counted from the start
    // of this lap (fuel laps left + the part of this lap already done), so it does not jump a lap early mid-lap.
    var k = Math.max(1, Math.floor(S.lapsOn + frac - 0.05));
    S.pitLap = me.lapsCompleted + k;                          // come in at the end of this lap
    S.pitNow = k <= 1;
    var latest = k - frac;                                    // laps from here to the end of the pit lap
    // Saving needed to stay out one lap longer: use per lap that makes what is in the car last one more lap.
    var nLaps = latest + 1 + 0.05;
    // If one more lap is enough to reach the flag, the saving is the one that skips the last stop.
    S.saveFinish = stops === 1 && (n - frac) <= nLaps;
    if (S.saveFinish) nLaps = n - frac;
    S.saveF = Math.max(0, cF - fuelL / nLaps);
    S.saveV = (ve && cV > 0) ? Math.max(0, cV - vePct / nLaps) : NaN;
    S.saveLap = S.pitLap + 1;
    // Pitting at the end of that lap: what is still in the car, the level to fill to, and what goes in.
    var leftAtStop = Math.max(0, S.lapsOn - latest);
    var plusLap = stops === 1 && after < LMU_FILL_LAP_MARGIN_BASE + LMU_FILL_LAP_MARGIN_PCT * flag;
    S.fillPlusLap = plusLap;
    var fillTo = stops === 1 ? Math.min(capL, (n - frac) - latest + r + (plusLap ? 1 : 0)) : capL;
    var addLaps = Math.max(0, fillTo - leftAtStop);
    S.fillLaps = fillTo; S.addLaps = addLaps;
    S.fillFuel = Math.min(maxFuel, fillTo * cF); S.addFuel = addLaps * cF;
    S.fillVe = ve ? Math.min(100, Math.ceil(Math.max(fillTo * cV, fillTo * cF / S.ratio) - 1e-6)) : NaN;
    S.addVe = ve ? Math.max(0, S.fillVe - leftAtStop * cV) : NaN;
    S.refuel = refuelSecs(addLaps);
    S.work = Math.max(S.refuel, S.gameStop);         // tyres are changed while refuelling, so the longer of the two
    S.pitTime = S.pass + S.work;
  }
  // Pitting now instead of at the planned lap (tyre change, damage, safety car): fill to reach the flag from this
  // stop, plus the reserve, capped at a full tank. Requested or in the pit lane: the stop is this one, so the
  // Next stop and pit time cards switch to it. Otherwise it is shown as a small 'pit now' line.
  var ps = String(me.pitState || 'NONE');
  S.pitReq = ps === 'REQUEST' || ps === 'ENTERING' || ps === 'STOPPED' || (!!me.pitting && !me.inGarageStall && ps !== 'EXITING');
  if (cF > 0 && !isNaN(S.lapsOn)) {
    var inLane = !!me.pitting && !me.inGarageStall;
    // Changing conditions (track wet or its wetness changed in the last 15 min): after a stop you may well be
    // faster (drying track, new tyres), which means more laps and more fuel per lap. Plan this fill with the
    // faster of your pace and this weekend's dry pace (or 3% faster), the higher fuel/energy per lap (dry laps, or
    // 2% more), and a reserve of at least a lap. Being a little heavy is better than running dry.
    var wetC = lmuTrackCond(), wetFl = null;
    try { wetFl = JSON.parse(getsharedvalueordefault('lmuRE', 'wetflash', 'null')); } catch (e) { wetFl = null; }
    var changing = !!(wetC && (wetC.w > 0.02 || (wetFl && wetFl.t > 0 && new Date().getTime() - wetFl.t < 15 * 60000)));
    var cFn = cF, cVn = cV, rN = r, nN = n;
    if (changing && race) {
      var dry = lmuWeekend(si.trackName || '', me.carClass || '', 0);
      dry = dry && dry.cond !== 'different' ? dry : null;
      var pFast = Math.min(pace, dry && dry.pace > 0 ? dry.pace : pace * 0.97);
      cFn = Math.max(cF, dry && dry.fuel > 0 ? dry.fuel : cF * 1.02);
      cVn = ve && cV > 0 ? Math.max(cV, dry && dry.ve > 0 ? dry.ve : cV * 1.02) : cV;
      rN = Math.max(r, 1);
      nN = Math.max(n, cross(pFast, me.timeIntoLap || 0, flag, S.pass + S.gameStop));
    }
    S.nowChanging = changing && race;
    // One lap more if the last lap is expected to start only just before the flag (the stop can be quicker than
    // planned, as at Silverstone: lap 29 planned, the flag fell 10 s after lap 29, so the race was 30 laps).
    var lostN = S.pass + Math.max(refuelSecs(Math.max(0, nN - 1)), S.gameStop);
    var pN = changing && race ? pFast : pace;
    var afterN = Math.max(0, pN - (me.timeIntoLap || 0)) + lostN + (nN - 1) * pN - flag;
    S.nowPlusLap = race && nN > 1 && afterN < LMU_FILL_LAP_MARGIN_BASE + LMU_FILL_LAP_MARGIN_PCT * flag;
    if (S.nowPlusLap) nN += 1;
    var lapsOnN = Math.min(fuelL / cFn, ve && cVn > 0 ? vePct / cVn : Infinity);
    var leftNow = inLane ? lapsOnN : Math.max(0, lapsOnN - (1 - frac));            // left when you reach the box
    var after = Math.max(0, inLane ? nN - frac : nN - 1);                            // laps from the box to the flag
    var needNow = after + (after > 0 ? rN : 0);
    var capN = ve ? Math.min(Math.min(maxFuel, 100 * S.ratio) / cFn, 100 / cVn) : maxFuel / cFn;
    var fillNow = Math.min(capN, needNow);
    S.nowMore = needNow > capN + 1e-6 ? Math.ceil((needNow - capN) / capN - 1e-9) : 0;   // further stops even when full
    S.nowNone = needNow <= leftNow + 1e-6;                                          // enough on board: tyres only
    var addNow = S.nowNone ? 0 : Math.max(0, fillNow - leftNow);
    S.nowFillFuel = Math.min(maxFuel, fillNow * cFn); S.nowAddFuel = addNow * cFn;
    S.nowFillVe = ve && cVn > 0 ? Math.min(100, Math.ceil(Math.max(fillNow * cVn, fillNow * cFn / S.ratio) - 1e-6)) : NaN;
    S.nowAddVe = ve && cVn > 0 ? Math.max(0, S.nowFillVe - leftNow * cVn) : NaN;
    S.nowWork = Math.max(refuelSecs(addNow), S.gameStop);
    S.nowPitTime = S.pass + S.nowWork;
    S.nowOk = true;
  }
  // Wet now and LMU's forecast says the rain stops before the flag: the same race with dry pace and dry use
  // per lap from when it should be dry, to show early what drying does to the lap count and the energy at the flag.
  S.fc = null;
  try { if (race && !stops) S.fc = lmuDryScenario(si, me, pace, frac, flag, cF, cV, ve, fuelL, vePct); } catch (e) { S.fc = null; }
  return S;
}

// LMU's race forecast: five points (start, 25%, 50%, 75%, finish of the race length), each wet or dry.
// Wet: a rain chance of 30% or more, or a sky type with rain (5 and up). Read once a minute.
function lmuRaceForecast() {
  var now = new Date().getTime(), c = LMU_LOCAL.raceFc;
  if (c && now - c.t < 60000) return c.v;
  var v = c ? c.v : null;
  try {
    var w = lmuJson('/rest/sessions/weather'), r = w && (w.RACE || w.Race || w.race);
    if (r) {
      var keys = ['START', 'NODE_25', 'NODE_50', 'NODE_75', 'FINISH'], out = [], i;
      for (i = 0; i < keys.length; i++) {
        var n = r[keys[i]]; if (!n) continue;
        var rain = n.WNV_RAIN_CHANCE ? Number(n.WNV_RAIN_CHANCE.currentValue) : 0, sky = n.WNV_SKY ? Number(n.WNV_SKY.currentValue) : 0;
        out.push({ f: i / 4, wet: rain >= 30 || sky >= 5 });
      }
      v = out.length === 5 ? out : null;
    }
  } catch (e) {}
  LMU_LOCAL.raceFc = { t: now, v: v };
  return v;
}
var LMU_DRYING_SECS = 900;   // after the rain stops, pace and use per lap move to dry over about 15 minutes
function lmuDryScenario(si, me, pace, frac, flag, cF, cV, ve, fuelL, vePct) {
  var c = lmuTrackCond();
  if (!c || c.w < 0.1 || !(pace > 0) || !(cF > 0) || !(si.maxTime > 0)) return null;
  var fc = lmuRaceForecast();
  if (!fc) return null;
  var T = si.maxTime, el = si.gamePhase < 5 ? 0 : si.currentEventTime - si.startEventTime, lw = -1, i;
  for (i = 0; i < fc.length; i++) if (fc[i].wet) lw = i;
  if (lw === fc.length - 1) return null;                         // wet to the end: nothing changes
  // rain ends between the last wet point and the next one (LMU blends between them), then the track dries
  var rainEnd = lw < 0 ? el : (fc[lw].f + fc[lw + 1].f) / 2 * T;
  var from = Math.max(el, rainEnd), dryFrom = from + LMU_DRYING_SECS;
  if (from >= el + flag) return null;                               // not before the flag
  var dw = lmuWeekend(si.trackName || '', me.carClass || '', 0);
  dw = dw && dw.cond !== 'different' ? dw : null;
  // Dry pace on a drying track (and probably still on wets): this weekend's dry laps, but not more than 7% faster
  // than now. Daytona's storm race went from 2:02 in the rain to 1:54 once dry: about 7%.
  var dp = Math.max(pace * 0.93, dw && dw.pace > 0 ? Math.min(pace, dw.pace) : 0);
  var dF = Math.max(cF, dw && dw.fuel > 0 ? dw.fuel : cF * 1.04);
  var dV = ve && cV > 0 ? Math.max(cV, dw && dw.ve > 0 ? dw.ve : cV * 1.04) : NaN;
  var t = Math.max(0, pace - (me.timeIntoLap || 0)), uF = (1 - frac) * cF, uV = ve && cV > 0 ? (1 - frac) * cV : 0, n = 1;
  while (t < flag && n < 300) {
    var k = Math.min(1, Math.max(0, (el + t - from) / LMU_DRYING_SECS));    // 0 wet .. 1 dry, in between while drying
    t += pace + (dp - pace) * k; uF += cF + (dF - cF) * k; if (ve && cV > 0) uV += cV + (dV - cV) * k; n++;
  }
  var spare = (fuelL - uF) / dF;
  if (ve && cV > 0) spare = Math.min(spare, (vePct - uV) / dV);
  return { dryMin: Math.round(from / 60), lapsToGo: n, finishLap: me.lapsCompleted + n, spare: spare };
}

// ---- all-time best with this car model at this track (from the helper's result-file history) ----
function lmuAllTimeBest() {
  var S = lmuState();
  if (!S.ok || !S.track) return NaN;
  var b = lmuJson('/simhub/best?trk=' + encodeURIComponent(S.track) + '&veh=' + encodeURIComponent(S.veh), LMU_HELPER);
  var hist = (b && b.best > 0) ? b.best : NaN;
  var cur = S.sessionBest;
  if (isNaN(hist)) return cur;
  if (isNaN(cur)) return hist;
  return Math.min(hist, cur);
}
function lmuCarModel() {
  var S = lmuState();
  if (!S.ok) return '';
  var b = lmuJson('/simhub/best?trk=' + encodeURIComponent(S.track) + '&veh=' + encodeURIComponent(S.veh), LMU_HELPER);
  return b && b.car ? b.car : '';
}

// ---- formatting for the dashboard texts ----
function lmuLapTime(sec) {
  if (!(sec > 0)) return '-:--.---';
  var m = Math.floor(sec / 60), s = sec - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(3);
}
function lmuNeedColor() { var S = lmuState(); return S.ok && S.pitReq && S.nowOk ? '#FFF0A050' : '#FFE8EDF3'; }
function lmuText(what) {
  var S = lmuState();
  if (!S.ok) return what === 'status' ? (S.msg || '') : '–';
  switch (what) {
    case 'fuel': return isNaN(S.fuelL) ? '–' : S.fuelL.toFixed(1) + ' L' + (isNaN(S.lapsFuel) ? '' : ' (' + S.lapsFuel.toFixed(1) + ' laps)');
    case 'fuelLaps': return isNaN(S.lapsFuel) ? 'measuring after 2 laps' : '';
    case 'fuelPerLap': return isNaN(S.lapsFuel) ? '' : S.cF.toFixed(2) + ' L/lap';
    case 'vePerLap': return S.ve && !isNaN(S.lapsVe) ? S.cV.toFixed(2) + '%/L' : '';
    case 've': return S.ve ? S.vePct.toFixed(1) + ' %' + (isNaN(S.lapsVe) ? '' : ' (' + S.lapsVe.toFixed(1) + ' laps)') : 'n/a';
    case 'veLaps': return !S.ve ? 'fuel-only car' : isNaN(S.lapsVe) ? 'measuring after 2 laps' : '';
    case 'finish':
      if (!S.plan) return 'Need a timed session and a few laps';
      return 'Flag in ' + S.lapsToGo + ' lap' + (S.lapsToGo === 1 ? '' : 's') + ' (lap ' + S.finishLap + ')';
    case 'pitLap':
      if (!S.plan) return '–';
      if (!S.stops) return 'No stop';
      if (S.inPit) return 'IN PIT';
      return S.pitNow ? 'PIT NOW' : 'Lap ' + S.pitLap;
    case 'pitLapSub':
      if (!S.plan) return '';
      if (!S.stops) return (S.spare >= LMU_RESERVE_LAPS ? '' : 'tight: ') + S.spare.toFixed(1) + ' laps spare (' + S.limit + ')';   // short enough for the card
      return S.stops === 1 ? '1 stop to flag' : S.stops + ' stops to flag';
    case 'pitTime':
      // With a stop planned: the planned fill. Otherwise, like TinyPedal's Pit Stop Estimate: what is set in LMU's pit menu now.
      if (S.pitReq && S.nowOk && S.pass > 0) return Math.round(S.nowPitTime) + ' s';
      if (S.plan && S.stops) return Math.round(S.pitTime) + ' s';
      return S.pass > 0 ? Math.round(S.pass + S.gameStop) + ' s' : '–';
    case 'pitTimeSub':
      var work = (S.pitReq && S.nowOk) ? S.nowWork : (S.plan && S.stops) ? S.work : S.gameStop;
      if (!(S.pass > 0)) return '';
      return 'DT ' + (S.passFrom === 'TinyPedal' ? S.passDT.toFixed(1) : '~' + Math.round(S.passDT)) + 's + ' + S.passExtra.toFixed(1) + ' + stop ' + Math.round(work) + 's';   // ~: the default, TinyPedal has no pit lane here yet
    case 'need':
      if (S.pitReq && S.nowOk) return S.nowNone ? 'No fuel' : S.ve ? '\u2192 ' + S.nowFillVe + ' %' : '\u2192 ' + S.nowFillFuel.toFixed(1) + ' L';
      if (!S.plan || !S.stops) return '–';
      return S.ve ? '\u2192 ' + S.fillVe + ' %' : '\u2192 ' + S.fillFuel.toFixed(1) + ' L';
    case 'needNow':   // small, right of the second line: the fill if you pitted at the end of this lap
      if (S.pitReq) return S.nowOk && S.nowChanging ? 'changing track: +margin' : S.nowOk && S.nowPlusLap ? '+1 lap: flag close' : '';
      if (!S.nowOk || !S.plan) return '';
      return 'pit now: ' + (S.nowNone ? 'no fuel' : S.ve ? '\u2192 ' + S.nowFillVe + ' %' : '\u2192 ' + S.nowFillFuel.toFixed(1) + ' L');
    case 'needSub':
      if (S.pitReq && S.nowOk) return 'THIS STOP: ' + (S.nowNone ? 'enough to the flag' : (S.ve ? '+' + S.nowAddVe.toFixed(0) + ' % · ' + S.nowAddFuel.toFixed(1) + ' L' : '+' + S.nowAddFuel.toFixed(1) + ' L') + (S.nowMore ? ' · ' + S.nowMore + ' more stop' + (S.nowMore > 1 ? 's' : '') : ''));
      if (!S.plan || !S.stops) return '';
      return S.ve ? 'adds ' + S.addVe.toFixed(0) + ' % VE · ' + S.addFuel.toFixed(1) + ' L fuel'
                  : 'adds ' + S.addFuel.toFixed(1) + ' L';
    case 'lastLap': return lmuLapTime(S.lastLap);
    case 'sessionBest': return lmuLapTime(S.sessionBest);
    case 'allTimeBest': return lmuLapTime(lmuAllTimeBest());
    case 'carModel': var c = lmuCarModel(); return c ? 'any ' + c : 'strategy helper not running';
    case 'status':
      if (!S.plan) return S.msg || '';
      if (S.fc) return 'Forecast dry ~' + S.fc.dryMin + ' min: lap ' + S.fc.finishLap + ', ' + (S.fc.spare >= 0 ? S.fc.spare.toFixed(1) + ' laps spare' : 'short ' + (-S.fc.spare).toFixed(1) + ' laps');
      return S.useFrom === 'weekend' && S.wk && S.wk.cond === 'different' ? 'Per lap from ' + (S.wk.wetData ? 'wet' : 'dry') + ' laps, track ' + (S.wk.wetNow ? 'wet' : 'dry') + ' now' : '';
    case 'lapLine': return 'Lap ' + S.lap + (S.plan ? ' / ' + S.finishLap : '');
    case 'lapLabel': return S.plan ? 'Flag on lap ' + S.finishLap : '';
    case 'fuelL': return isNaN(S.fuelL) ? '–' : (S.fuelL >= 99.95 ? Math.round(S.fuelL) : S.fuelL.toFixed(1)) + ' L';   // 100 L and over without the decimal, to fit
    case 'fuelLapsOnly': return isNaN(S.lapsFuel) ? '' : S.lapsFuel.toFixed(1) + ' laps';
    case 'vePctOnly': return S.ve ? (S.vePct >= 99.95 ? '100 %' : S.vePct.toFixed(1) + ' %') : '';   // full tank without the decimal, so it fits beside the laps
    case 'veLapsOnly': return S.ve && !isNaN(S.lapsVe) ? S.lapsVe.toFixed(1) + ' laps' : '';
    case 'finFuel': var fe = lmuFinish(); return fe ? fe.fuel.toFixed(1) + ' L' : '–';
    case 'finVe': var fe2 = lmuFinish(); return fe2 && S.ve ? fe2.ve.toFixed(1) + ' %' : (S.ve ? '–' : '');
    case 'finNote': var fe3 = lmuFinish(); return !fe3 ? (S.plan ? '' : 'needs a timed session') : fe3.stops ? 'after the planned stop' + (fe3.stops > 1 ? 's' : '') : (S.lapsUp && !S.fc) ? 'if one lap more: ' + (S.spare - 1 >= 0 ? (S.spare - 1).toFixed(1) + ' laps' : 'short ' + (1 - S.spare).toFixed(1) + ' laps') : S.fc ? 'if it dries: ' + (S.fc.spare >= 0 ? S.fc.spare.toFixed(1) + ' laps' : 'short ' + (-S.fc.spare).toFixed(1) + ' laps') : 'no stop, at the flag';
    case 'saveF': return !S.plan ? '–' : !S.stops ? '' : S.saveF.toFixed(2) + ' L';
    case 'saveV': return (!S.plan || !S.stops || !lmuShowVeSave()) ? '' : S.saveV.toFixed(2) + ' %';
    case 'saveNote': return (!S.plan || !S.stops) ? (S.plan ? 'no stop' : '') : (S.saveFinish ? 'to finish' : 'to pit lap ' + S.saveLap);
    case 'ratio': return S.ve && S.ratio > 0 ? S.ratio.toFixed(2) : '';
    case 'ratioLine': return S.ve && S.ratio > 0 ? 'fuel ratio ' + S.ratio.toFixed(2) : '';
    case 'ratioLabel': return S.ve && S.ratio > 0 ? 'fuel ratio' : '';
    case 'sessionLine':
      var sn = String(S.session || '').toUpperCase(), label = sn, m;
      if ((m = sn.match(/^PRACTICE(\d*)$/))) label = 'PRACTICE' + (m[1] && m[1] !== '1' ? ' ' + m[1] : '');
      else if ((m = sn.match(/^QUALIFY(\d*)$/))) label = 'QUALIFYING' + (m[1] && m[1] !== '1' ? ' ' + m[1] : '');
      else if (/^WARMUP/.test(sn)) label = 'WARM-UP';
      else if ((m = sn.match(/^RACE(\d*)$/))) label = 'RACE' + (m[1] && m[1] !== '1' ? ' ' + m[1] : '');
      return (label ? label + '   ' : '') + lmuText('clock');
    case 'clock':
      if (!(S.left >= 0)) return '--:--:--';
      var t = Math.round(S.left), h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), sec = t % 60;
      return h + ':' + (m < 10 ? '0' : '') + m + ':' + (sec < 10 ? '0' : '') + sec;
  }
  return '';
}
// Colour for the pit call: red when it is this lap, amber when within two laps, else normal.
function lmuPitColor() {
  var S = lmuState();
  if (!S.ok || !S.plan || !S.stops) return '#FFE8EDF3';
  if (S.inPit) return '#FFE8EDF3';
  if (S.pitNow) return lmuPitWarnSince() ? '#FFFFFFFF' : '#FFFF4D4D';
  if (S.pitLap - (S.lap - 1) <= 2) return '#FFFFB547';
  return '#FFE8EDF3';
}

// ---- class colours for the legend (the track map itself is SimHub's own map item) ----
// Class colours: the same ones your SimHub Leaderboard uses (SimHub's LMU class colour palette,
// PluginsData\LMU\ColorPalette.json), read live; these copies are used if the file cannot be read.
// Change the path if SimHub is not installed in its default folder.
var LMU_SIMHUB_PALETTE = 'C:\\Program Files (x86)\\SimHub\\PluginsData\\LMU\\ColorPalette.json';
var LMU_CLASS_COLORS = {"GTE": "#FFFFA500", "LMP2": "#FF0000FF", "Hyper": "#FFFF0000", "GT3": "#FF228B22", "LMP2_ELMS": "#FF0000FF", "LMP3": "#FF8A2BE2", "": "#FF56A2A1"};
function lmuPalette() {
  var now = new Date().getTime(), L = LMU_LOCAL;
  if (!L.palT || now - L.palT > 30000) {
    L.palT = now;
    try {
      var j = JSON.parse(readtextfile(LMU_SIMHUB_PALETTE)), m = {};
      for (var i = 0; i < j.AssignedColors.length; i++) m[j.AssignedColors[i].Target] = j.AssignedColors[i].Color;
      L.palette = m;
    } catch (e) {}
  }
  return L.palette || LMU_CLASS_COLORS;
}
function lmuClassColor(cls) {
  var p = lmuPalette(), c = p[cls] || p[''] || LMU_CLASS_COLORS[cls] || LMU_CLASS_COLORS[''] || '#FF8A97A8';
  c = String(c).replace('#', '');
  return '#' + (c.length === 6 ? 'FF' + c : c).toUpperCase();
}
// Classes in the session, for the legend
function lmuLegend() {
  var st = lmuJson('/rest/watch/standings'), seen = {}, out = [];
  if (!st) return [];
  for (var i = 0; i < st.length; i++) { var c = st[i].carClass; if (c && !seen[c]) { seen[c] = 1; out.push(c); } }
  return out;
}
function lmuLegendItem(i) { var l = lmuLegend(); if (i > l.length) return ''; return l[i - 1]; }
function lmuLegendColor(i) { var l = lmuLegend(); if (i > l.length) return '#00000000'; return lmuClassColor(l[i - 1]); }

// ---- track map drawn from Le Mans Ultimate's own map of the current track (/rest/watch/trackmap) ----
// Racing line (type 0) and pit lane (type 1) in world coordinates; cars are placed by their world position.
var LMU_MAP_BOX = { x: 60, y: 250, w: 1160, h: 1140 };
var LMU_TRACK_DOTS = 420, LMU_PIT_DOTS = 110, LMU_DOT = 46;
function lmuResample(pts, n, closed) {
  if (!pts.length) return [];
  var cum = [0], i;
  for (i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.sqrt(Math.pow(pts[i][0] - pts[i - 1][0], 2) + Math.pow(pts[i][1] - pts[i - 1][1], 2)));
  var total = cum[cum.length - 1], out = [], j = 0;
  for (i = 0; i < n; i++) {
    var d = total * i / (closed ? n : Math.max(1, n - 1));
    while (j < cum.length - 2 && cum[j + 1] < d) j++;
    var k = j + 1 < pts.length ? j + 1 : j, seg = cum[k] - cum[j] || 1, t = Math.max(0, Math.min(1, (d - cum[j]) / seg));
    out.push([pts[j][0] + (pts[k][0] - pts[j][0]) * t, pts[j][1] + (pts[k][1] - pts[j][1]) * t]);
  }
  return out;
}
// The pit lane can come in several pieces (Daytona: lane plus branches). Spread the dots over the pieces
// by length and never draw dots across the gap between two pieces.
function lmuResampleParts(pts, n, gap) {
  var parts = [], cur = [], i, lens = [], total = 0;
  for (i = 0; i < pts.length; i++) {
    if (cur.length && Math.sqrt(Math.pow(pts[i][0] - cur[cur.length - 1][0], 2) + Math.pow(pts[i][1] - cur[cur.length - 1][1], 2)) > gap) { parts.push(cur); cur = []; }
    cur.push(pts[i]);
  }
  if (cur.length) parts.push(cur);
  for (i = 0; i < parts.length; i++) {
    var L = 0, k;
    for (k = 1; k < parts[i].length; k++) L += Math.sqrt(Math.pow(parts[i][k][0] - parts[i][k - 1][0], 2) + Math.pow(parts[i][k][1] - parts[i][k - 1][1], 2));
    lens.push(L); total += L;
  }
  var out = [], left = n;
  for (i = 0; i < parts.length && left > 0; i++) {
    var m = i === parts.length - 1 ? left : Math.max(2, Math.round(n * lens[i] / (total || 1)));
    m = Math.min(m, left);
    if (parts[i].length < 2 || m < 2) continue;
    out = out.concat(lmuResample(parts[i], m, false));
    left -= m;
  }
  return out;
}
function lmuMap() {
  var S = lmuState(), now = new Date().getTime(), L = LMU_LOCAL, key = S.ok ? S.track : '';
  // keep the map for the track, but re-read the game's map every 10 s and rebuild if it changed
  // (on a track change the game can still serve the previous track's map for a moment)
  if (L.map && L.mapKey === key && now - L.mapTry < 10000) return L.map;
  if (!L.map && L.mapTry && now - L.mapTry < 3000) return null;
  L.mapTry = now;
  var txt = null;
  try { txt = downloadstringasync(1, LMU_API + '/rest/watch/trackmap'); } catch (e) { txt = null; }
  if (!txt || String(txt).length < 10) return L.map && L.mapKey === key ? L.map : null;
  txt = String(txt);
  if (L.map && L.mapKey === key && L.mapLen === txt.length) return L.map;
  var raw = null;
  try { raw = JSON.parse(txt); } catch (e) { raw = null; }
  if (!raw || !raw.length) return L.map && L.mapKey === key ? L.map : null;
  L.mapLen = txt.length;
  var line = [], pit = [], i, p, q, minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (i = 0; i < raw.length; i++) {
    p = raw[i];
    if (p.type !== 0 && p.type !== 1) continue;
    q = [p.x, -p.z];
    (p.type === 0 ? line : pit).push(q);
    if (q[0] < minX) minX = q[0]; if (q[0] > maxX) maxX = q[0];
    if (q[1] < minY) minY = q[1]; if (q[1] > maxY) maxY = q[1];
  }
  if (line.length < 10) return null;
  var B = LMU_MAP_BOX, w = maxX - minX || 1, h = maxY - minY || 1, sc = Math.min(B.w / w, B.h / h);
  var tf = { s: sc, ox: B.x + (B.w - w * sc) / 2 - minX * sc, oy: B.y + (B.h - h * sc) / 2 - minY * sc };
  function scr(a) { var o = [], k; for (k = 0; k < a.length; k++) o.push([a[k][0] * tf.s + tf.ox, a[k][1] * tf.s + tf.oy]); return o; }
  L.map = { tf: tf, line: scr(lmuResample(line, LMU_TRACK_DOTS, true)), pit: scr(lmuResampleParts(pit, LMU_PIT_DOTS, 25)) };
  L.mapKey = key; L.sf = null; L.sectors = null; L.lines = {};
  return L.map;
}
function lmuToScreen(x, z) { var m = lmuMap(); return m ? [x * m.tf.s + m.tf.ox, -z * m.tf.s + m.tf.oy] : null; }
function lmuTrackX(i, size) { var m = lmuMap(); return (m && i <= m.line.length) ? m.line[i - 1][0] - size / 2 : -200; }
function lmuTrackY(i, size) { var m = lmuMap(); return (m && i <= m.line.length) ? m.line[i - 1][1] - size / 2 : -200; }
function lmuPitX(i, size) { var m = lmuMap(); return (m && i <= m.pit.length) ? m.pit[i - 1][0] - size / 2 : -200; }
function lmuPitY(i, size) { var m = lmuMap(); return (m && i <= m.pit.length) ? m.pit[i - 1][1] - size / 2 : -200; }
function lmuHasMap() { return lmuMap() !== null; }

// Start/finish: learnt from the cars themselves. When a car has just crossed the line, its position
// moved back by the distance it has covered since gives the line; it is remembered for the track.
function lmuLearnStartLine(car, key) {
  var v = car.carVelocity, pos = car.carPosition;
  if (!pos || !v || !(v.velocity > 10) || !(car.lapDistance >= 0 && car.lapDistance < 40) || car.pitting) return;
  var back = car.lapDistance / v.velocity;
  var sf = [pos.x - v.x * back, pos.z - v.z * back];
  var old = LMU_LOCAL.sf;
  LMU_LOCAL.sf = old ? [old[0] * 0.8 + sf[0] * 0.2, old[1] * 0.8 + sf[1] * 0.2] : sf;
  setsharedvalue('lmuRE', 'sf:' + key, JSON.stringify(LMU_LOCAL.sf));
}
function lmuStartLine() {
  if (!lmuMap()) return null;
  if (!LMU_LOCAL.sf) { try { LMU_LOCAL.sf = JSON.parse(getsharedvalueordefault('lmuRE', 'sf:' + LMU_LOCAL.mapKey, 'null')); } catch (e) {} }
  return LMU_LOCAL.sf ? lmuToScreen(LMU_LOCAL.sf[0], LMU_LOCAL.sf[1]) : null;
}
// Marker lines are drawn across the track: small dots at right angles to the racing line, centred on it.
function lmuLineAt(p, cacheKey) {
  var m = lmuMap(), L = LMU_LOCAL;
  if (!p || !m) return null;
  L.lines = L.lines || {};
  var c0 = L.lines[cacheKey];
  if (c0 && c0.x === p[0] && c0.y === p[1]) return c0;
  var best = 0, bd = Infinity, i, n = m.line.length;
  for (i = 0; i < n; i++) { var d = Math.pow(m.line[i][0] - p[0], 2) + Math.pow(m.line[i][1] - p[1], 2); if (d < bd) { bd = d; best = i; } }
  var a = m.line[(best - 2 + n) % n], b = m.line[(best + 2) % n], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.sqrt(dx * dx + dy * dy) || 1;
  var c = m.line[best];
  L.lines[cacheKey] = { x: p[0], y: p[1], cx: c[0], cy: c[1], nx: -dy / len, ny: dx / len };
  return L.lines[cacheKey];
}
function lmuSFLine() { return lmuLineAt(lmuStartLine(), 'sf'); }
var LMU_SF_DOTS = 11, LMU_SF_STEP = 5;   // 11 dots, 5 px apart: a line about 55 px across the track
function lmuSFVisible() { return lmuSFLine() !== null; }
function lmuSFDot(i, size, axis) {
  var l = lmuSFLine();
  if (!l) return -200;
  var off = (i - (LMU_SF_DOTS + 1) / 2) * LMU_SF_STEP;
  return axis === 0 ? l.cx + l.nx * off - size / 2 : l.cy + l.ny * off - size / 2;
}
function lmuSFX(i, size) { return lmuSFDot(i, size, 0); }
function lmuSFY(i, size) { return lmuSFDot(i, size, 1); }
// "S/F" label just beyond one end of the line
function lmuSFLabelX(w) { var l = lmuSFLine(); return l ? l.cx + l.nx * 52 - w / 2 : -200; }
function lmuSFLabelY(h) { var l = lmuSFLine(); return l ? l.cy + l.ny * 52 - h / 2 : -200; }

// Yellow flag: a car on track that is stopped or crawling (under 50 km/h for over a second) is the cause.
function lmuYellowCause(car, now) {
  var L = LMU_LOCAL, slow = car.carVelocity && car.carVelocity.velocity < 14 && !car.pitting && !car.inGarageStall && car.pitState !== 'ENTERING' && car.pitState !== 'EXITING';
  L.slowSince = L.slowSince || {};
  if (!slow) { delete L.slowSince[car.driverName]; return false; }
  if (!L.slowSince[car.driverName]) L.slowSince[car.driverName] = now;
  return now - L.slowSince[car.driverName] > 1000;
}

function lmuCarKey(c) { return c.slotID !== undefined && c.slotID !== null ? 's' + c.slotID : 'n' + c.driverName; }
// Cars on the map. The game sends positions a few times a second; each dot glides from the previous
// position to the latest one over the time between two updates, so it moves smoothly every frame
// (about one update behind the game, which is not visible on a map this size).
function lmuCars() {
  var now = new Date().getTime(), L = LMU_LOCAL;
  if (L.cars && now - L.carsT < 12) return L.cars;
  var raw = lmuGet('/rest/watch/standings');
  if (raw && raw !== L.stRaw) {
    L.stRaw = raw;
    var st = null;
    try { st = JSON.parse(raw); } catch (e) {}
    if (st && st.length) {
      // Only count it as a new sample when cars actually moved (the same game frame can arrive twice).
      var moved = !L.st, i;
      if (!moved) {
        var old = {};
        for (i = 0; i < L.st.length; i++) old[lmuCarKey(L.st[i])] = L.st[i].carPosition;
        for (i = 0; i < st.length && !moved; i++) {
          var o = old[lmuCarKey(st[i])], n = st[i].carPosition;
          if (!o || !n || o.x !== n.x || o.z !== n.z) moved = true;
        }
      }
      if (moved) {
        L.prev = L.cur || {};
        L.cur = {};
        for (i = 0; i < st.length; i++) if (st[i].carPosition) L.cur[lmuCarKey(st[i])] = [st[i].carPosition.x, st[i].carPosition.z];
        var gap = L.stT ? now - L.stT : 200;
        L.gap = Math.max(40, Math.min(1000, L.gap ? L.gap * 0.7 + gap * 0.3 : gap));   // typical time between game updates
        L.stT = now;
        L.st = st; L.stPrep = null;
      } else {
        // Same positions: keep the timing, refresh the other fields (flags, positions in class).
        for (i = 0; i < st.length; i++) st[i]._same = true;
        L.st = st; L.stPrep = null;
      }
    }
  }
  var out = [], cars = L.st, m = lmuMap();
  if (m && cars && cars.length) {
    if (!L.stPrep) {
      var byClass = {}, c, j;
      for (j = 0; j < cars.length; j++) { c = cars[j].carClass || ''; (byClass[c] = byClass[c] || []).push(cars[j]); }
      for (c in byClass) if (byClass.hasOwnProperty(c)) {
        byClass[c].sort(function (a, b) { return a.position - b.position; });
        for (j = 0; j < byClass[c].length; j++) byClass[c][j]._cp = j + 1;
      }
      for (j = 0; j < cars.length; j++) { cars[j]._yel = lmuYellowCause(cars[j], now); lmuLearnStartLine(cars[j], L.mapKey); lmuLearnSectors(cars[j], L.mapKey, L.cur[lmuCarKey(cars[j])]); }
      L.stPrep = true;
    }
    var f = Math.max(0, Math.min(1, (now - L.stT) / L.gap)), me = null;
    for (var k = 0; k < cars.length; k++) {
      var car = cars[k], cur = L.cur[lmuCarKey(car)], pre = L.prev[lmuCarKey(car)] || cur;
      if (car.inGarageStall || !cur) continue;
      // A big jump (teleport to the pits, reset) is shown at once instead of sliding across the map.
      if (Math.abs(cur[0] - pre[0]) + Math.abs(cur[1] - pre[1]) > 150) pre = cur;
      var p = lmuToScreen(pre[0] + (cur[0] - pre[0]) * f, pre[1] + (cur[1] - pre[1]) * f);
      // Heading on screen (degrees clockwise from straight up), from the last two game updates.
      L.rot = L.rot || {};
      var hx = cur[0] - pre[0], hy = -(cur[1] - pre[1]), ck = lmuCarKey(car);
      if (Math.abs(hx) + Math.abs(hy) > 0.3) L.rot[ck] = Math.atan2(hx, -hy) * 180 / Math.PI;
      var o2 = { rot: L.rot[ck] || 0, x: p[0], y: p[1], color: lmuClassColor(car.carClass), n: String(car._cp), me: !!car.player, pit: !!car.pitting, yel: !!car._yel, lead: car.position === 1 };
      if (car.player) me = o2; else out.push(o2);
    }
    if (me) out.push(me);
  }
  L.cars = out; L.carsT = now;
  return out;
}
function lmuCar(i) { var c = lmuCars(); return (i >= 1 && i <= c.length) ? c[i - 1] : null; }
function lmuCarVisible(i) { return lmuCar(i) !== null; }
function lmuCarX(i, size) { var c = lmuCar(i); return c ? c.x - (size || LMU_DOT) / 2 : -200; }
function lmuCarY(i, size) { var c = lmuCar(i); return c ? c.y - (size || LMU_DOT) / 2 : -200; }
function lmuCarColor(i) { var c = lmuCar(i); return c ? c.color : '#00000000'; }
function lmuCarRing(i) { var c = lmuCar(i); return c ? (c.me ? '#FFFFFFFF' : '#FF0B0F14') : '#00000000'; }
function lmuCarLabel(i) { var c = lmuCar(i); return c ? c.n : ''; }
// Outer ring: flashing yellow on the car causing a yellow flag (your car has the white ring on its dot).
function lmuCarHalo(i) {
  var c = lmuCar(i);
  if (!c) return '#00000000';
  if (c.yel) return (Math.floor(new Date().getTime() / 350) % 2) ? '#FFFFD400' : '#00FFD400';
  return '#00000000';
}

// Overall race leader is drawn as a triangle instead of a round dot (class leaders stay round).
function lmuCarIsLeader(i) { var c = lmuCar(i); return !!(c && c.lead); }
function lmuCarDotVisible(i) { var c = lmuCar(i); return !!(c && !c.lead); }
function lmuCarLeadEdge(i) { var c = lmuCar(i); return c && c.me ? '#FFFFFFFF' : '#FF0B0F14'; }
function lmuCarRotation(i) { var c = lmuCar(i); return c ? c.rot : 0; }

// Sector 1 and 2 ends: learnt from cars moving into the next sector. The crossing seen closest to the
// boundary (smallest distance into the new sector) is kept, so the marker settles within a lap or two.
function lmuLearnSectors(car, key, pos) {
  var L = LMU_LOCAL, k = lmuCarKey(car), sec = car.sector;
  L.secPrev = L.secPrev || {};
  var prev = L.secPrev[k];
  L.secPrev[k] = sec;
  if (!pos || car.pitting || !prev || prev === sec) return;
  var which = (prev === 'SECTOR1' && sec === 'SECTOR2') ? 1 : (prev === 'SECTOR2' && sec === 'SECTOR3') ? 2 : 0;
  if (!which) return;
  if (!L.sectors || L.sectorsKey !== key) { L.sectors = lmuSectorsLoad(key); L.sectorsKey = key; }
  var old = L.sectors[which];
  if (!old || car.lapDistance < old.d) {
    L.sectors[which] = { d: car.lapDistance, x: pos[0], z: pos[1] };
    setsharedvalue('lmuRE', 'sec:' + key, JSON.stringify(L.sectors));
  }
}
function lmuSectorsLoad(key) {
  try { return JSON.parse(getsharedvalueordefault('lmuRE', 'sec:' + key, 'null')) || {}; } catch (e) { return {}; }
}
function lmuSectorLine(which) {
  var L = LMU_LOCAL;
  if (!lmuMap()) return null;
  if (!L.sectors || L.sectorsKey !== L.mapKey) { L.sectors = lmuSectorsLoad(L.mapKey); L.sectorsKey = L.mapKey; }
  var s = L.sectors[which];
  return s ? lmuLineAt(lmuToScreen(s.x, s.z), 's' + which) : null;
}
function lmuSecVisible(which) { return lmuSectorLine(which) !== null; }
function lmuSecX(which, i, size) { var l = lmuSectorLine(which); return l ? l.cx + l.nx * (i - (LMU_SF_DOTS + 1) / 2) * LMU_SF_STEP - size / 2 : -200; }
function lmuSecY(which, i, size) { var l = lmuSectorLine(which); return l ? l.cy + l.ny * (i - (LMU_SF_DOTS + 1) / 2) * LMU_SF_STEP - size / 2 : -200; }
function lmuSecLabelX(which, w) { var l = lmuSectorLine(which); return l ? l.cx + l.nx * 52 - w / 2 : -200; }
function lmuSecLabelY(which, h) { var l = lmuSectorLine(which); return l ? l.cy + l.ny * 52 - h / 2 : -200; }

// ---- pace rating: your best lap this session against Ohne Speed's LMU lap time spreadsheet ----
// The sheet gives, per class and track, lap times at ~100% (alien pace) up to 107%. It is read live
// from its published CSV (re-checked every 6 hours), so updates to the sheet show up by themselves.
var LMU_SHEET_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vTN03UvJDm99byA6vQPZHKOCYVvfxLu1zkJAzdaKyROykzEKY2-Xl1rl1q5znZEf36m88dxMKsY2eaO/pub?output=csv';
// Categories as the sheet labels its percentage columns: Alien ~100%, Competitive 101%, Good 102-103%,
// Midpack 104-105%, Tail-ender 106%, Offline 107% and slower.
// One entry per percentage column of the sheet: its category and a stronger shade of that column's fill colour in the sheet.
var LMU_PACE_BANDS = [
  { col: 0, name: 'Alien', color: '#FFFFFFFF' },
  { col: 1, name: 'Competitive', color: '#FF6D9EEB' },
  { col: 2, name: 'Good', color: '#FF76A5AF' },
  { col: 3, name: 'Good', color: '#FF93C47D' },
  { col: 4, name: 'Midpack', color: '#FFFFD966' },
  { col: 5, name: 'Midpack', color: '#FFF6B26B' },
  { col: 6, name: 'Tail-ender', color: '#FFE06666' },
  { col: 7, name: 'Offline', color: '#FFCC4125' }
];
var LMU_PACE_ORDER = ['Alien', 'Competitive', 'Good', 'Midpack', 'Tail-ender', 'Offline'];
var LMU_SHEET_CLASS = { 'LMGT3': 'GT3', 'LMH': 'Hyper', 'LMP3': 'LMP3', 'LMP2ELMS': 'LMP2_ELMS', 'LMP2WEC': 'LMP2', 'GTE': 'GTE', 'NASCAR': 'NASCAR' };
function lmuCsv(text) {
  var rows = [], row = [], f = '', q = false, i, ch;
  for (i = 0; i < text.length; i++) {
    ch = text.charAt(i);
    if (q) {
      if (ch === '"') { if (text.charAt(i + 1) === '"') { f += '"'; i++; } else q = false; }
      else f += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(f); f = ''; }
    else if (ch === '\n') { row.push(f); rows.push(row); row = []; f = ''; }
    else if (ch !== '\r') f += ch;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  return rows;
}
function lmuLapSecs(t) {
  var m = String(t || '').match(/^\s*(\d+):(\d+(?:\.\d+)?)\s*$/);
  return m ? (+m[1]) * 60 + (+m[2]) : NaN;
}
// { 'GT3': { 'monza': [t100, t101, ... t107], ... }, ... }
function lmuSheet() {
  var L = LMU_LOCAL, now = new Date().getTime();
  if (L.sheet && now - L.sheetT < 6 * 3600 * 1000) return L.sheet;
  if (L.sheetTry && now - L.sheetTry < 5000) return L.sheet || null;
  L.sheetTry = now;
  var text = null;
  try { text = downloadstringasync(1, LMU_SHEET_URL); } catch (e) {}
  if (!text || text.length < 1000) {
    if (!L.sheet) { try { var c = getsharedvalueordefault('lmuRE', 'sheet', null); if (c) L.sheet = JSON.parse(c); } catch (e) {} }
    return L.sheet || null;
  }
  var rows = lmuCsv(String(text)), out = {}, cls = null, iTrack = 1, i100 = 4, r, k, n;
  for (r = 0; r < rows.length; r++) {
    var row = rows[r], title = null, nonEmpty = 0;
    var first = null;
    for (k = 0; k < row.length; k++) if (row[k] !== '') { nonEmpty++; if (first === null) first = row[k].replace(/\s+/g, ''); var t0 = row[k].replace(/\s+/g, ''); if (LMU_SHEET_CLASS[t0]) title = t0; }
    // Block title, e.g. "L M G T 3" (with "Treshold" beside it). A class the dashboard does not know yet starts a
    // block of its own, so its times never end up under the class before it.
    if (!title && nonEmpty <= 2 && /T?h?reshold/i.test(row.join(' ')) && first && !/reshold/i.test(first)) title = first;
    if (title && nonEmpty <= 2) { cls = LMU_SHEET_CLASS[title] || title; out[cls] = out[cls] || {}; continue; }
    var h1 = row.indexOf('Track'), h2 = row.indexOf('~100%');
    if (h1 >= 0 && h2 >= 0) { iTrack = h1; i100 = h2; continue; }                                      // column header row
    if (!cls || !row[iTrack]) continue;
    var times = [];
    for (n = 0; n < 8; n++) times.push(lmuLapSecs(row[i100 + n]));
    if (isNaN(times[0]) || isNaN(times[7])) continue;
    out[cls][row[iTrack].toLowerCase().replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '')] = times;
  }
  L.sheet = out; L.sheetT = now;
  setsharedvalue('lmuRE', 'sheet', JSON.stringify(out));
  return out;
}
// LMU track name -> the sheet's track name.
function lmuSheetTrack(name) {
  var n = String(name || '').toLowerCase();
  var map = [
    [/sarthe.*mulsanne|sarthe.*straight/, 'circuit de la sarthe (straight)'], [/sarthe/, 'circuit de la sarthe'],
    [/bahrain.*outer/, 'bahrain (outer)'], [/bahrain.*paddock/, 'bahrain (paddock)'], [/bahrain.*endur/, 'bahrain (endurance)'], [/bahrain/, 'bahrain (wec)'],
    [/barcelona|catalunya/, 'barcelona'], [/cota.*national|americas.*national/, 'cota (national)'], [/americas|cota/, 'cota'],
    [/daytona/, 'daytona'], [/fuji.*classic/, 'fuji (classic)'], [/fuji/, 'fuji (chicane)'], [/imola|enzo e dino/, 'imola'],
    [/interlagos|carlos pace/, 'interlagos'], [/laguna/, 'laguna seca'], [/long beach/, 'long beach'],
    [/curva grande|curvagrande/, 'monza (curvagrande)'], [/monza/, 'monza'],
    [/ricard.*1a.?v2.*short/, 'paul ricard (1a v2 short)'], [/ricard.*1a.?v2/, 'paul ricard (1a v2)'], [/ricard.*1a/, 'paul ricard (1a)'],
    [/ricard.*3a/, 'paul ricard (3a)'], [/ricard/, 'paul ricard'], [/portim|algarve/, 'portimao'],
    [/lusail.*short|qatar.*short/, 'qatar (short)'], [/lusail|qatar/, 'qatar'], [/road atlanta/, 'road atlanta'],
    [/silverstone.*national/, 'silverstone (national)'], [/silverstone.*international/, 'silverstone (international)'], [/silverstone/, 'silverstone (gp)'],
    [/sebring.*school/, 'sebring (school)'], [/sebring/, 'sebring'], [/spa/, 'spa'],
    // added in LMU 1.5 (US Track Pack 3), not in the sheet yet: picked up by these names once it is
    [/watkins.*short/, 'watkins glen (short)'], [/watkins/, 'watkins glen'], [/indianapolis|indy/, 'indianapolis']
  ];
  for (var i = 0; i < map.length; i++) if (map[i][0].test(n)) return map[i][1];
  return n;
}
function lmuPaceRating() {
  var S = lmuState();
  if (!S.ok) return null;
  var st = lmuJson('/rest/watch/standings'), me = null, i;
  if (st) for (i = 0; i < st.length; i++) if (st[i].player) me = st[i];
  var sheet = lmuSheet();
  if (!sheet) return { msg: 'loading the lap time sheet' };
  if (!me) return { msg: '' };
  var byTrack = sheet[me.carClass] || (/camaro|nascar|garage ?56/i.test((me.vehicleName || '') + ' ' + (me.carClass || '')) ? sheet.NASCAR : null);
  if (!byTrack) return { msg: 'no ' + me.carClass + ' times in the sheet' };
  var key = lmuSheetTrack(S.track), t = byTrack[key];
  if (!t) {
    // The sheet may name a new track a little differently: same first word and the same layout words in brackets.
    var base = key.split(' (')[0].split(' ')[0], lay = (key.match(/\(([^)]*)\)/) || [, ''])[1], kk;
    for (kk in byTrack) {
      var kl = (kk.match(/\(([^)]*)\)/) || [, ''])[1];
      if (kk.split(' ')[0] === base && (kl === lay || (lay === '' && /^(gp|grand prix|full)$/.test(kl)))) { key = kk; t = byTrack[kk]; break; }
    }
  }
  if (!t) return { msg: 'track not in the sheet' };
  var best = S.sessionBest;
  if (!(best > 0)) return { msg: 'no lap yet', ref: t[0], key: key };
  // The column the time falls into (slower than 107% counts as the 107% column).
  var band = LMU_PACE_BANDS[LMU_PACE_BANDS.length - 1];
  for (i = 0; i < LMU_PACE_BANDS.length; i++) if (best <= t[LMU_PACE_BANDS[i].col] + 1e-6) { band = LMU_PACE_BANDS[i]; break; }
  // Gap to the next category up: its slowest column is the time to beat.
  var idx = LMU_PACE_ORDER.indexOf(band.name), next = null, gap = NaN;
  if (idx > 0) {
    var nextName = LMU_PACE_ORDER[idx - 1], lim = -1;
    for (i = 0; i < LMU_PACE_BANDS.length; i++) if (LMU_PACE_BANDS[i].name === nextName) lim = LMU_PACE_BANDS[i].col;
    next = nextName; gap = best - t[lim];
  }
  return { name: band.name, color: band.color, pct: best / t[0] * 100, ref: t[0], key: key, next: next, gap: gap };
}
function lmuPaceText(what) {
  var p = lmuPaceRating();
  if (!p) return what === 'name' ? '–' : '';
  if (what === 'name') return p.name || '–';
  if (what === 'next') return p.next ? p.gap.toFixed(3) : '';
  if (what === 'nextName') return p.next ? 'to ' + p.next : '';
  if (p.msg !== undefined) return p.msg;
  return p.pct.toFixed(1) + '% of ' + lmuLapTime(p.ref);
}
function lmuPaceColor() { var p = lmuPaceRating(); return p && p.color ? p.color : '#FFE8EDF3'; }
// Your session best in purple when it is the fastest lap in your class this session.
// Under your session best: how far off the class best it is, or, when it is the class best, your margin to the next best.
function lmuBestGap() {
  var S = lmuState();
  if (!S.ok || !(S.sessionBest > 0) || !(S.classBest > 0)) return '';
  if (S.sessionBest <= S.classBest + 1e-4) return S.classOthersBest > 0 ? (S.classOthersBest - S.sessionBest).toFixed(3) + ' to 2nd (' + lmuLapTime(S.classOthersBest) + ')' : '';
  return (S.sessionBest - S.classBest).toFixed(3) + ' to best (' + lmuLapTime(S.classBest) + ')';
}
function lmuBestColor() { var S = lmuState(); return (S.ok && S.sessionBest > 0 && S.sessionBest <= S.classBest + 1e-4) ? '#FFB36BFF' : '#FFE8EDF3'; }

// ---- track condition from LMU's racing-line wetness (0 = dry, 1 = flooded) ----
// Change these limits if they do not match what LMU's own screens call the track.
var LMU_WET_LEVELS = [ { upTo: 0.02, name: 'Dry' }, { upTo: 0.15, name: 'Damp' }, { upTo: 0.45, name: 'Wet' }, { upTo: 9, name: 'Very wet' } ];
function lmuTrackCond() {
  var si = lmuJson('/rest/watch/sessionInfo');
  if (!si || !si.trackName) return null;
  // LMU stops sending the wetness once the track is fully dry: no reading in a session means dry, 0%.
  var w = typeof si.averagePathWetness === 'number' ? si.averagePathWetness : 0, name = 'Dry';
  for (var i = 0; i < LMU_WET_LEVELS.length; i++) if (w <= LMU_WET_LEVELS[i].upTo + 1e-9) { name = LMU_WET_LEVELS[i].name; break; }
  return { name: name, w: w, max: typeof si.maxPathWetness === 'number' ? si.maxPathWetness : w, rain: si.raining > 0 ? si.raining : 0 };
}
function lmuTrackText(what) {
  var c = lmuTrackCond();
  if (!c) return what === 'name' ? '–' : '';
  if (what === 'name') return c.name;
  return 'wetness ' + Math.round(c.w * 100) + '%' + (c.max > c.w + 0.01 ? ' (up to ' + Math.round(c.max * 100) + '%)' : '') + (c.rain > 0 ? ' · ' + (c.rain > 0.6 ? 'heavy' : c.rain > 0.3 ? 'moderate' : 'light') + ' rain' : '');
}
// Any change of the wetness shown (in whole %, to or from 0% too) or rain starting/stopping: the card flashes
// yellow for 10 s, then back to normal.
var LMU_TRACK_FLASH_SECS = 15;        // the Track card
var LMU_BOARD_FLASH_SECS = 5;         // the whole board, at the start of it
var LMU_TRACK_SETTLE_SECS = 20;       // after a new session loads, before wetness changes count
function lmuTrackFlashOn() {
  var c = lmuTrackCond(), now = new Date().getTime();
  if (!c) return false;
  // Rain in steps (none, light, moderate, heavy): rain starting flashes even while the track still reads 0%.
  var rl = c.rain > 0.6 ? 3 : c.rain > 0.3 ? 2 : c.rain > 0 ? 1 : 0;
  var pct = Math.round((c.w || 0) * 100), cur = pct + '|' + rl, st = null;
  var label = c.name + ' ' + pct + '%' + (rl ? ', ' + ['', 'light', 'moderate', 'heavy'][rl] + ' rain' : '');
  // New session (or the dashboard just loaded): no comparison with the last session's track. It flashes only if the
  // new session starts with some wetness or rain, so a dry start stays quiet.
  var si = lmuJson('/rest/watch/sessionInfo') || {};
  var sk = (si.session || '') + '|' + (si.trackName || '') + '|' + si.maxTime;
  // When a session loads, LMU can report the previous track's wetness for a few seconds before the real value,
  // so the first 20 s only settle the starting point. After that, a wet start flashes once; a dry one stays quiet.
  try { st = JSON.parse(getsharedvalueordefault('lmuRE', 'wetflash', 'null')); } catch (e) { st = null; }
  if (!st) {                                              // dashboard just loaded: take the track as it is
    st = { k: sk, v: cur, t: 0, l: label, ok: true };
    setsharedvalue('lmuRE', 'wetflash', JSON.stringify(st));
  } else if (st.k !== sk) {                               // new session: start settling
    st = { k: sk, v: cur, t: 0, l: label, ok: false, since: now };
    setsharedvalue('lmuRE', 'wetflash', JSON.stringify(st));
  } else if (!st.ok) {
    if (st.v !== cur || st.l !== label) { st.v = cur; st.l = label; }
    if (now - st.since >= LMU_TRACK_SETTLE_SECS * 1000) { st.ok = true; if (pct > 0 || c.rain > 0) { st.t = now; st.from = null; } }
    setsharedvalue('lmuRE', 'wetflash', JSON.stringify(st));
  } else if (st.v !== cur) {
    st = { k: sk, v: cur, t: now, from: st.l, l: label, ok: true };
    setsharedvalue('lmuRE', 'wetflash', JSON.stringify(st));
  }
  LMU_LOCAL.wetFlash = st;
  return st.t > 0 && now - st.t < LMU_TRACK_FLASH_SECS * 1000;
}
function lmuBoardFlashOn() {
  if (!lmuTrackFlashOn()) return false;
  return new Date().getTime() - LMU_LOCAL.wetFlash.t < LMU_BOARD_FLASH_SECS * 1000;
}
// Whole-board flash: a yellow veil and frame, blinking; plus what changed, e.g. 'TRACK  Wet 40%  →  Damp 12%'.
function lmuBoardFlashColor(alpha) {
  if (!lmuBoardFlashOn()) return '#00000000';
  return (Math.floor(new Date().getTime() / 400) % 2) ? alpha : '#00000000';
}
function lmuBoardFlashText() {
  if (!lmuBoardFlashOn()) return '';
  var st = LMU_LOCAL.wetFlash;
  return 'TRACK  ' + (st.from ? st.from + '  \u2192  ' : '') + st.l;
}
function lmuTrackCardBg() {
  if (!lmuTrackFlashOn()) return '#FF151C26';
  return (Math.floor(new Date().getTime() / 400) % 2) ? '#FFB38F00' : '#FF151C26';
}
function lmuTrackColor() { var c = lmuTrackCond(); return c && (c.name !== 'Dry' || c.rain > 0) ? '#FF4FA3FF' : '#FFFFFFFF'; }

// Fuel and energy left when you take the flag. With no stop: what is left after the laps to go.
// With a stop: the planned fill covers the finish plus the reserve, so the reserve is what is left.
function lmuFinish() {
  var S = lmuState();
  if (!S.ok || !S.plan || !(S.cF > 0)) return null;
  var laps = S.stops ? LMU_RESERVE_LAPS : S.spare;
  return { fuel: laps * S.cF, ve: S.ve && S.cV > 0 ? laps * S.cV : NaN, stops: S.stops };
}
function lmuFinishColor(which) {
  var f = lmuFinish();
  if (!f) return '#FFE8EDF3';
  // Red when less than half a lap's worth is left at the flag.
  var S = lmuState();
  var low = which === 'fuel' ? f.fuel < 0.5 * S.cF - 1e-6 : (f.ve < 0.5 * S.cV - 1e-6);
  return low ? '#FFFF4D4D' : '#FFE8EDF3';
}

// Background of the "Fuel at finish" card: red when fuel or energy at the flag is under half a lap.
// It flashes for the first 5 seconds; after that the card is normal again and the values turn red until the shortfall is gone.
function lmuFinishLow() {
  var f = lmuFinish(), S = lmuState();
  if (!f) return false;
  return f.fuel < 0.5 * S.cF - 1e-6 || (S.ve && f.ve < 0.5 * S.cV - 1e-6);
}
function lmuFinishBg() {
  var now = new Date().getTime(), L = LMU_LOCAL, normal = '#FF151C26', red = '#FFC62828';
  if (!lmuFinishLow()) { L.lowSince = 0; return normal; }
  if (!L.lowSince) L.lowSince = now;
  if (now - L.lowSince < 5000) return (Math.floor((now - L.lowSince) / 400) % 2) ? normal : red;
  return normal;
}

// Energy saving only means something for classes with virtual energy (LMGT3 and Hypercar).
function lmuShowVeSave() { var S = lmuState(); return S.ok && S.ve && (S.cls === 'GT3' || S.cls === 'Hyper' || S.cls === 'Hypercar'); }

// Total laps: red when it is likely to go up by one, green when it is likely to go down, white otherwise.
function lmuLapsColor() {
  var S = lmuState();
  if (!S.ok || !S.plan) return '#FFE8EDF3';
  return S.lapsUp ? '#FFFF4D4D' : S.lapsDown ? '#FF7FD18B' : '#FFE8EDF3';
}
function lmuLapCurrent() { var S = lmuState(); return S.ok ? 'Lap ' + S.lap + (S.plan ? ' /' : '') : '–'; }
// Under the lap counter: '14 to go', and 'Last lap' on the last one (the lap you are on counts).
function lmuLapsToGo() {
  var S = lmuState();
  if (!S.ok || !S.plan || S.finished || !(S.lapsToGo >= 1)) return '';
  return S.lapsToGo === 1 ? 'Last lap' : S.lapsToGo + ' to go';
}
function lmuLapTotal() { var S = lmuState(); return S.ok && S.plan ? String(S.finishLap) : ''; }
// Places "Lap 6 /" just left of the total, whose width depends on how many digits it has.
function lmuLapCurrentLeft(rightEdge, boxW) { var t = lmuLapTotal(); return rightEdge - (t ? t.length * 31 + 14 : 0) - boxW; }   // a space's width between '/' and the total
// Fuel at finish layout: energy on top and fuel below for fuel + energy classes; fuel alone, larger, otherwise.
function lmuFinTop() { var S = lmuState(); return S.ok && S.ve ? lmuText('finVe') : ''; }
function lmuFinBottom() { var S = lmuState(); return S.ok && S.ve ? lmuText('finFuel') : ''; }
function lmuFinSingle() { var S = lmuState(); return S.ok && !S.ve ? lmuText('finFuel') : ''; }
function lmuFinishValColor() {
  var L = LMU_LOCAL, now = new Date().getTime();
  if (lmuFinishLow() && L.lowSince && now - L.lowSince >= 5000) return '#FFFF4D4D';
  var S = lmuState();   // amber: fine as it is, but under the reserve if it dries as forecast
  if (S.ok && S.plan && !S.stops && S.lapsUp && S.spare - 1 < LMU_RESERVE_LAPS) return '#FFF0A050';   // one lap more is likely
  return S.ok && S.fc && S.fc.spare < LMU_RESERVE_LAPS ? '#FFF0A050' : '#FFE8EDF3';
}

// Big one-word call-outs: FULL GAS (no virtual energy in class), SEND IT (no save needed)
function lmuBigWord(which) {
  var S = lmuState(); if (!S || !S.ok) return '';
  if (which === 've') return S.ve ? '' : 'FULL GAS';
  if (which === 'save') return (S.plan && !S.stops) ? 'SEND IT' : '';
  return '';
}

// Position in class, e.g. "P3/20"
function lmuClassPos() {
  var st = lmuJson('/rest/watch/standings'), me = null, i, n = 0, ahead = 0;
  if (!st || !st.length) return '';
  for (i = 0; i < st.length; i++) if (st[i].player) me = st[i];
  if (!me) return '';
  for (i = 0; i < st.length; i++) if (st[i].carClass === me.carClass) { n++; if (st[i].position < me.position) ahead++; }
  return 'P' + (ahead + 1) + '/' + n;
}

// Position in class after a stop taken now: the time lost (pit lane drive-through plus the work set in
// LMU's pit menu right now) against the time gap to each class car behind you. Gaps come from how far
// round the track each car is, at your current pace. Cars already in the pit lane are not counted as
// passing you, since they are losing time too.
function lmuPitPos() {
  var c = LMU_LOCAL.pitPos;
  var now = new Date().getTime();
  if (c && now - c.t < 500) return c.r;
  var r = { ok: false };
  var S = lmuState(), si = lmuJson('/rest/watch/sessionInfo'), st = lmuJson('/rest/watch/standings');
  if (S && S.ok && si && st && st.length && si.lapDistance > 0 && S.pace > 0 && S.pass > 0) {
    var me = null, i;
    for (i = 0; i < st.length; i++) if (st[i].player) me = st[i];
    if (me) {
      // The stop you are planning when there is one (pit lane + planned fill or the pit menu, whichever is longer);
      // otherwise what is set in the pit menu now; with nothing set, the pit lane alone ("DT only").
      var service = (S.plan && S.stops) ? S.work : (S.gameStop || 0);
      var basis = (S.plan && S.stops) ? 'plan' : (S.gameStop > 0.5 ? 'menu' : 'dt');
      var len = si.lapDistance, loss = S.pass + service;
      var prog = function (x) { return (x.lapsCompleted || 0) + Math.max(0, Math.min(1, (x.lapDistance || 0) / len)); };
      var mp = prog(me), ahead = 0, passed = 0, clear = Infinity, closest = Infinity;
      for (i = 0; i < st.length; i++) {
        var o = st[i];
        if (o === me || o.carClass !== me.carClass) continue;
        if (o.position < me.position) { ahead++; continue; }
        if (o.pitting || o.inGarageStall) continue;
        var gap = (mp - prog(o)) * S.pace;                 // seconds this car is behind you
        if (gap < loss) { passed++; if (loss - gap < closest) closest = loss - gap; }
        else if (gap - loss < clear) clear = gap - loss;
      }
      r = { ok: true, pos: ahead + 1 + passed, now: ahead + 1, lost: passed, clear: clear, behind: closest, loss: loss, basis: basis, inPit: !!me.pitting };
    }
  }
  LMU_LOCAL.pitPos = { t: now, r: r };
  return r;
}
function lmuPitPosText(what) {
  var S0 = lmuState();
  if (S0 && S0.ok && !S0.race) return '';         // races only; other sessions show the session name instead
  var p = lmuPitPos();
  if (!p.ok) return what === 'main' ? '–' : '';
  if (what === 'main') return p.inPit ? 'IN PIT' : 'P' + p.pos;
  if (p.inPit) return '';
  if (what === 'sub') {
    var s = p.lost ? (p.lost === 1 ? '1 car passes' : p.lost + ' cars pass') : 'no change';
    if (isFinite(p.clear)) s += ' · ' + p.clear.toFixed(1) + 's clear';
    return s;
  }
  if (what === 'note') return 'from P' + p.now + ' · ' + Math.round(p.loss) + 's ' +
    (p.basis === 'plan' ? 'planned stop' : p.basis === 'menu' ? 'pit menu' : 'DT only');
  return '';
}
// Amber when the car behind would come out within 2 s of you either way: the outcome could go both ways.
function lmuPitPosColor() {
  var p = lmuPitPos();
  if (!p.ok || p.inPit) return '#FFE8EEF5';
  return (p.clear < 2 || p.behind < 2) ? '#FFFFB020' : '#FFE8EEF5';
}

// ---- Race finish message ----
// Shown over the dashboard when you take the flag in a race. Position is in your class: win, P2, P3,
// P4 to P10, P11 and below, and last in class (last wins over the other non-podium groups).
var LMU_FINISH_MSG_SECS = 20;
var LMU_WIN_MSGS = [
  ['FINALLY.', 'Took you long enough.'],
  ['WHO ARE YOU?', 'Someone check the results. Twice.'],
  ['SCREENSHOT IT', 'Nobody will believe you otherwise.'],
  ['WINNER WINNER', 'Enjoy it. Statistically, this won\'t happen again.'],
  ['DID THEY ALL CRASH?', 'Doesn\'t matter. It counts.'],
  ['SPRAY THE CHAMPAGNE', 'Mind the screen.'],
  ['ALIEN DETECTED', 'Ohne Speed\'s sheet needs a new column.'],
  ['TOLD YOU SO', 'Said nobody, ever. Until now.'],
  ["ARE WE SURE?", "Stewards are reviewing it out of pure disbelief."],
  ["HISTORIC", "Mark the date. Frame the timing sheet."],
  ["LUCKY DAY", "Buy a lottery ticket before it wears off."],
  ["PEAK REACHED", "It is all downhill from here."],
  ["NO NOTES", "The race engineer is speechless. Briefly."],
  ["SOMEONE LET YOU WIN", "Be gracious. Pretend otherwise."],
  ["P1. REALLY.", "The leaderboard is not broken. We checked."],
  ["CALL YOUR MOTHER", "She will say she always knew."],
  ["NEW PERSONAL MYTH", "You will be telling this story for years."],
  ["BACK OF THE NET", "Wrong sport. Right feeling."],
  ["TOP STEP", "Try not to trip on the way up."],
  ["NOW DO IT AGAIN", "Once is an accident. Twice is a pattern."],
  ["VICTORY LAP", "Wave. Nobody is watching, but wave."],
  ["THE GRID IS SHOCKED", "So is the dashboard."],
  ["GLITCH IN THE MATRIX", "Restarting reality is not recommended."],
  ["AND THE WINNER IS", "Yes, you. Read it again."],
  ["FLAWLESS-ISH", "We will not mention that one corner."],
  ["TROPHY CABINET", "Finally has something in it."],
  ["UNSTOPPABLE", "For exactly one race."],
  ["HUMBLE BRAG TIME", "Keep it under ten messages."],
  ["FUEL MAN SAYS HI", "Told you the numbers would work."],
  ["THEY NEVER SAW IT", "Mostly because you were ahead."],
  ["WHAT A DRIVE", "The setup did most of it, but sure."],
  ["CHECKERED, FIRST", "Savour it. There is always a next race."],
  ["BEST IN CLASS", "Only took every race before this one."]
];
var LMU_P2_MSGS = [
  ['FIRST LOSER', 'The champagne still tastes the same.'],
  ['SO CLOSE', 'One more lap. There\'s always one more lap.'],
  ['BEST OF THE REST', 'The winner won\'t remember you. We will.'],
  ['SILVER LINING', 'Literally.'],
  ['P2. AGAIN?', 'Second place is a habit, not a result.'],
  ["FIRST OF THE REST", "A very respectable kind of losing."],
  ["ALMOST FAMOUS", "Close enough to watch the winner celebrate."],
  ["RUNNER-UP", "Runner, yes. Up, not quite."],
  ["NEARLY THERE", "Next time, start earlier. Maybe on lap 1."],
  ["SO NEAR, SO FAR", "Measured in tenths. Felt in years."],
  ["GOOD, NOT GREAT", "The winner sends their regards."],
  ["SECOND OPINION", "Still second."],
  ["WATCHED THEM WIN", "Great view from right behind."],
  ["ONE PLACE SHORT", "Blame the traffic. Everyone does."],
  ["THE BRIDESMAID", "Lovely outfit. Not your wedding."],
  ["SILVER IS A METAL", "A perfectly fine metal."],
  ["VERY NEARLY", "History remembers winners. You remember this."],
  ["ALMOST HAD THEM", "Said every second place, ever."],
  ["THE GAP WAS SMALL", "Smaller than the excuses, anyway."],
  ["P2 FEELS FINE", "Keep telling yourself that."],
  ["ONE STEP DOWN", "Still a step. Still a podium."],
  ["LEADER IN WAITING", "Waiting. Still waiting."],
  ["NOT BAD AT ALL", "Not the best either, but who is counting."],
  ["SECOND FASTEST", "Fastest of everyone who did not win."],
  ["SO CLOSE, YET", "The 'yet' is doing a lot of work."],
  ["CONSOLATION PRIZE", "Same podium, smaller grin."],
  ["PRACTICALLY A WIN", "Practically. Not technically."],
  ["SILVER SERVICE", "You served it up. They took it."],
  ["NEXT TIME", "Or the time after. No pressure."]
];
var LMU_P3_MSGS = [
  ['ON THE BOX', 'Look thrilled. They\'re filming.'],
  ['BRONZE IS A COLOUR', 'Technically a metal. Technically a podium.'],
  ['PODIUM!', 'Lowest step, still a step.'],
  ['JUST MADE IT', 'Third. Don\'t ask how.'],
  ['TROPHY UNLOCKED', 'The small one. Still counts.'],
  ["BRONZE AGE", "Humanity started there too."],
  ["LAST ON THE PODIUM", "Still on the podium. Technically."],
  ["THIRD TIME LUCKY", "Lucky enough for a trophy."],
  ["PODIUM. JUST.", "One place lower and nobody would know."],
  ["BRONZED", "Like a tan, but earned."],
  ["THREE IS A CROWD", "You were the crowd."],
  ["SNEAKED IN", "Quietly, hoping nobody would notice. They did."],
  ["P3 IS A PODIUM", "Say it with confidence."],
  ["BRONZE STANDARD", "Lower than gold. Higher than nothing."],
  ["SHOW ME THE MEDAL", "Smaller than you hoped. Still shiny."],
  ["THIRD WHEEL", "On the podium, but still a wheel."],
  ["TROPHY? TROPHY.", "The small one. It counts."],
  ["PHOTO FINISH", "You are at the very edge of the photo."],
  ["HONOURABLE MENTION", "With a trophy attached."],
  ["THE PEOPLE'S THIRD", "Loved by fans. Beaten by two."],
  ["CLOSE ENOUGH", "To hear the anthem clearly."],
  ["NOT FIRST OR SECOND", "But still invited."],
  ["TOP THREE", "Rounding up is allowed."],
  ["BRONZE IT IS", "The winners needed someone to clap."],
  ["MADE THE CUT", "By one place. Barely."],
  ["NICE CAP", "The podium cap suits you."],
  ["TWO TO GO", "Two places to the top. Simple, really."],
  ["STEADY THIRD", "Reliable as a midfield car."],
  ["BEST OF THE PODIUM", "Counting from the bottom."]
];
var LMU_P4_10_MSGS = [
  ['SOLID MIDFIELD', 'The most forgettable place in motorsport.'],
  ['TOP TEN!', 'Lower your expectations and it\'s a podium.'],
  ['RESPECTABLE', 'Your mum would say so, anyway.'],
  ['NOT LAST', 'Put that on your CV.'],
  ['CAR IN ONE PIECE', 'Mostly. Let\'s call it a win.'],
  ['POINTS, PROBABLY', 'Nobody will ask how many.'],
  ["IN THE POINTS", "Probably. Somewhere."],
  ["NOT A PODIUM", "But you could see it from here."],
  ["TOP TEN, BABY", "Lower your voice. It is not that top."],
  ["CLEAN RACE?", "Let us assume so."],
  ["MIDDLE MANAGEMENT", "Of the field. Exactly where expected."],
  ["DECENT EFFORT", "Decent is a compliment. Mostly."],
  ["NOTHING TO SEE", "Move along. Calmly."],
  ["THE QUIET ACHIEVER", "Very quiet. Almost silent."],
  ["SO CLOSE TO THE BOX", "Depending on your definition of close."],
  ["STATISTICALLY FINE", "Within one standard deviation of average."],
  ["NEXT TIME, PODIUM", "Said with confidence. Again."],
  ["IT COUNTS", "For something. Probably."],
  ["CRUISE CONTROL", "Steady, safe and thoroughly unremarkable."],
  ["PACKAGED NEATLY", "Between the fast ones and the crashers."],
  ["CAMERAS MISSED IT", "Your mum would have enjoyed it."],
  ["BUILDING BLOCKS", "Every legend starts somewhere. This is somewhere."],
  ["COULD BE WORSE", "Check the bottom of the table."],
  ["GOOD LEARNING RACE", "Code for: we will talk about it later."],
  ["CONSISTENTLY OK", "An underrated skill."],
  ["FINISHED. WELL DONE.", "Half the grid cannot say that."],
  ["THE GREY ZONE", "Too good to cry, not good enough to brag."],
  ["HONEST DAY'S WORK", "Honest. Day. Work. That is it."],
  ["DATA COLLECTED", "The race engineer is pleased. Nobody else noticed."]
];
var LMU_P11_MSGS = [
  ['YOU FINISHED', 'That\'s technically an achievement.'],
  ['SCENIC ROUTE', 'You saw the whole field. From behind.'],
  ['IT\'S THE SETUP', 'Definitely the setup. Not you.'],
  ['GREAT VIEW', 'Of everyone else\'s rear wing.'],
  ['NEXT TIME', 'There\'s always next time. And the one after.'],
  ['CHARACTER BUILDING', 'You must have loads of character by now.'],
  ["BACK MARKER VIBES", "Blue flags are just decoration, right?"],
  ["THE LONG GAME", "Very long. Maybe next season."],
  ["PARTICIPATION AWARD", "Collect it at the back."],
  ["TRAFFIC EXPERT", "You saw every car. Most of them twice."],
  ["STILL LEARNING", "The track is learning you too."],
  ["NO COMMENT", "The race engineer has left the chat."],
  ["ROOM FOR GROWTH", "Plenty of room. Acres of it."],
  ["MIRROR TIME", "You spent a lot of the race in there."],
  ["POINTS? MAYBE NOT", "But the experience. The experience!"],
  ["A RACE HAPPENED", "And you were in it. Technically."],
  ["HELD THEM UP", "At least you were in someone's way."],
  ["SAFETY FIRST", "Speed was scheduled for later."],
  ["THE VIEW FROM BACK", "Great view of everyone's rear wing."],
  ["MAKING UP NUMBERS", "Every grid needs numbers."],
  ["TOMORROW IS NEW", "Today can be quietly forgotten."],
  ["HOT LAP: MISSING", "Have you checked behind the sofa?"],
  ["DATA IS DATA", "Even the slow kind."],
  ["NOT YOUR DAY", "Or week. Let us not check the month."],
  ["SETUP ISSUES", "Blame the setup. It cannot answer back."],
  ["ENDURANCE TEST", "Mostly for the spectators."],
  ["MIDFIELD DREAMS", "Midfield is right there. Just ahead. Far ahead."],
  ["BRAVE EFFORT", "Bravery noted. Results pending."]
];
var LMU_LAST_MSGS = [
  ['LAST.', 'But first from the back!'],
  ['SOMEBODY HAD TO', 'Thank you for your sacrifice.'],
  ['WOODEN SPOON', 'Collect it from the back of the garage.'],
  ['P-LAST', 'At least nobody passed you on the final lap.'],
  ['HOLDING THE FIELD', 'Together. From the very back.'],
  ['SAFETY CAR MATERIAL', 'You\'d be great at it.'],
  ["SOMEONE HAD TO", "And you volunteered. Generous."],
  ["LAST BUT NOT LEAST", "Actually, yes. Least."],
  ["SWEEPER CAR", "Making sure nobody was left behind."],
  ["LANTERN ROUGE", "In some sports they give a prize for this."],
  ["FIRST FROM THE BACK", "Look at it that way."],
  ["CLOSING THE SHOW", "Somebody has to turn off the lights."],
  ["BEST VIEW, BACK ROW", "The entire field. Every single lap."],
  ["ALL ALONE", "Peaceful back there, was it?"],
  ["DEAD LAST", "At least it is a clear position."],
  ["GUARDING THE REAR", "Nobody got past. Nobody was there."],
  ["PERFECTLY BALANCED", "Someone has to anchor the results."],
  ["UNIQUE RESULT", "Nobody else finished there."],
  ["PLENTY TO IMPROVE", "Good news: up is the only way."],
  ["WHERE WAS EVERYONE?", "Ahead. All of them."],
  ["NO PRESSURE", "Nobody behind you all race."],
  ["BRAVE PIONEER", "Exploring the back so others need not."],
  ["HUMBLE BEGINNINGS", "Every comeback story needs one."],
  ["CLASSIFIED. JUST.", "Which beats a DNF. Barely."],
  ["SPECTATOR MODE", "Best seat to watch everyone else race."],
  ["BOTTOM OF THE SHEET", "Easy to find your name, at least."],
  ["THE ONLY WAY IS UP", "Literally. There is nothing below."],
  ["RESERVE DRIVER VIBES", "Strong reserve driver vibes."],
  ["CHAMPION OF LAST", "Undisputed. Unchallenged. Uncontested."],
  ["SLOW AND STEADY", "Mostly slow."],
  ["WELL, YOU FINISHED", "The car is grateful."]
];
function lmuFinishMsg() {
  var now = new Date().getTime(), F = LMU_LOCAL.finMsg;
  var S = lmuState();
  var si = lmuJson('/rest/watch/sessionInfo') || {};
  var key = (si.session || '') + '|' + (si.trackName || '') + '|' + si.maxTime + '|' + si.startEventTime;
  // Only a race you have actually been racing in: the green flag seen in this very race (LMU resets the session
  // start time at the green flag). When qualifying ends and the race loads, the race session can briefly carry
  // qualifying's finished cars and clock, which looked like a race finish.
  if (S && S.ok && S.race && si.gamePhase >= 5 && si.gamePhase <= 7) setsharedvalue('lmuRE', 'raceGreen', key);
  var greenSeen = getsharedvalueordefault('lmuRE', 'raceGreen', '') === key;
  // The message shown for a race is kept in SimHub's shared values, not just in this dashboard: close and reopen
  // the dashboard while LMU still sits in that finished race and it carries on where it was (or stays gone once
  // its time is up) instead of starting again.
  if (!F || F.key !== key) {
    var saved = null;
    try { saved = JSON.parse(getsharedvalueordefault('lmuRE', 'finmsg', 'null')); } catch (e) { saved = null; }
    if (saved && saved.key === key) F = LMU_LOCAL.finMsg = saved;
  }
  if (S && S.ok && S.race && S.finished && greenSeen) {
    if (!F || F.key !== key) {
      var st = lmuJson('/rest/watch/standings') || [], me = null, i, n = 0, ahead = 0;
      for (i = 0; i < st.length; i++) if (st[i].player) me = st[i];
      if (me) {
        for (i = 0; i < st.length; i++) if (st[i].carClass === me.carClass) { n++; if (st[i].position < me.position) ahead++; }
        var pos = ahead + 1, last = pos === n && n > 3;
        var list = pos === 1 ? LMU_WIN_MSGS : pos === 2 ? LMU_P2_MSGS : pos === 3 ? LMU_P3_MSGS
          : last ? LMU_LAST_MSGS : pos <= 10 ? LMU_P4_10_MSGS : LMU_P11_MSGS;
        F = LMU_LOCAL.finMsg = { key: key, t: now, pos: pos, cls: me.carClass || '', n: n, last: last,
          msg: list ? list[Math.floor(Math.random() * list.length)] : null };
        setsharedvalue('lmuRE', 'finmsg', JSON.stringify(F));
      }
    }
  }
  if (!F || !F.msg || now - F.t > LMU_FINISH_MSG_SECS * 1000) return null;
  return F;
}
function lmuFinishMsgVisible() { try { return !!lmuFinishMsg(); } catch (e) { return false; } }
function lmuFinishMsgText(what) {
  var F = lmuFinishMsg();
  if (!F) return '';
  if (what === 'head') return F.msg[0];
  if (what === 'sub') return F.msg[1];
  if (what === 'pos') return 'P' + F.pos + (F.last ? ' OF ' + F.n : '') + ' IN ' + String(F.cls).replace(/_/g, ' ').toUpperCase();
  return '';
}
// gold, silver, bronze; blue for P4 to P10, grey below that, red for last
function lmuFinishMsgColor() {
  var F = lmuFinishMsg();
  if (!F || F.pos === 1) return '#FFFFD54A';
  if (F.pos === 2) return '#FFD9DEE6';
  if (F.pos === 3) return '#FFE0965A';
  if (F.last) return '#FFFF5A5A';
  return F.pos <= 10 ? '#FF6D9EEB' : '#FF8A97A8';
}

// Track name in the map header: shrinks to fit the space left of the lap counter (54, 44 or 36 px).
function lmuTrackTitle(size) {
  var S = lmuState(), name = S && S.ok && S.track ? lmuFixUtf8(String(S.track)) : 'Waiting for LMU';
  var lapLeft = 1220 - (lmuLapTotal().length * 32 + 2) - lmuLapCurrent().length * 30;
  var room = lapLeft - 60 - 30;
  function fits(f) { return name.length * f * 0.58 <= room; }
  var pick = fits(54) ? 54 : fits(44) ? 44 : 36;
  return pick === size ? name : '';
}

// Your car's model, shown after the session clock: the last part of LMU's car tree
// ("ELMS 2025, LMP3, Duqueine D09 P3" -> "Duqueine D09 P3"). Re-read every 15 s.
function lmuCarName() {
  var now = new Date().getTime(), c = LMU_LOCAL.carName;
  if (c && now - c.t < 15000) return c.v;
  var v = c ? c.v : '';
  try {
    var nav = lmuJson('/navigation/state');
    var ld = nav && nav.loadingStatus && nav.loadingStatus.loadingData ? JSON.parse(nav.loadingStatus.loadingData) : null;
    var car = ld && ld.selectedCar;
    if (car) {
      var tree = String(car.fullPathTree || '').split(',');
      v = String(tree[tree.length - 1] || '').replace(/^\s+|\s+$/g, '') || car.manufacturer || car.desc || v;
    }
  } catch (e) {}
  if (!v) {
    var st = lmuJson('/rest/watch/standings') || [], i;
    for (i = 0; i < st.length; i++) if (st[i].player && st[i].vehicleName) v = st[i].vehicleName;
  }
  LMU_LOCAL.carName = { t: now, v: v };
  return v;
}
// Placed just after the session line, whose width depends on its text.
// ---- manufacturer logo after the session line (optional): your own logo files ----
// No logos come with the dashboard (they are the manufacturers' trademarks). To show one, put a PNG named exactly
// as LMU names the maker (e.g. 'BMW.png', 'Aston Martin.png') in the Logos folder of the dashboard and add the
// maker to LMU_LOGOS below with the image's width divided by its height. See docs/DASHBOARD.md, "Logos".
var LMU_LOGO_DIR = 'C:\\Program Files (x86)\\SimHub\\DashTemplates\\Pit Wall\\Logos\\';
var LMU_LOGO_H = 48;                       // logo height on the map header
var LMU_LOGOS = {};   // maker -> width / height of its PNG, e.g. {"BMW": 1.0, "Porsche": 0.75, "Aston Martin": 4.4}
function lmuCarMaker() {
  var now = new Date().getTime(), c = LMU_LOCAL.carMaker;
  if (c && now - c.t < 15000) return c.v;
  var v = c ? c.v : '';
  try {
    var nav = lmuJson('/navigation/state');
    var ld = nav && nav.loadingStatus && nav.loadingStatus.loadingData ? JSON.parse(nav.loadingStatus.loadingData) : null;
    if (ld && ld.selectedCar && ld.selectedCar.manufacturer) v = String(ld.selectedCar.manufacturer);
  } catch (e) {}
  LMU_LOCAL.carMaker = { t: now, v: v };
  return v;
}
function lmuLogoAspect() { var m = lmuCarMaker(); return LMU_LOGOS[m] || 0; }
function lmuLogoVisible() { return lmuLogoAspect() > 0 && lmuCarName() !== ''; }
function lmuLogoPath() { var m = lmuCarMaker(); return LMU_LOGOS[m] ? LMU_LOGO_DIR + m + '.png' : ''; }
var LMU_LOGO_SCALE = {};   // per-maker size tweaks (1 = full 48 px high), e.g. {"Aston Martin": 0.4} for a very wide logo
var LMU_LOGO_TOP = 126;                    // top of the full-size logo box on the header
function lmuLogoHBase() { var k = LMU_LOGO_SCALE[lmuCarMaker()]; return LMU_LOGO_H * (k || 1); }
// The logo shrinks along with the car name when a long name has to drop to a smaller font.
function lmuLogoH() { return Math.round(lmuLogoHBase() * lmuCarNameSize() / 40); }
// Rough Segoe UI SemiBold width of a text in pixels.
function lmuTextW(t, size) {
  var w = 0, i, ch; t = String(t || '');
  for (i = 0; i < t.length; i++) { ch = t.charAt(i); w += ch === ' ' ? 0.25 : /[.:|]/.test(ch) ? 0.25 : /[0-9]/.test(ch) ? 0.53 : /[MW]/.test(ch) ? 0.85 : /[A-Z]/.test(ch) ? 0.62 : /[mw]/.test(ch) ? 0.8 : /[iljtfr]/.test(ch) ? 0.32 : 0.53; }
  return w * size;
}
// Car name font: 40, or 34 or 28 when the name (with its logo) would run into the laps-to-go counter on the
// right (Aston Martin Vantage AMR GTE). Checked once a second.
function lmuCarNameSize() {
  var now = new Date().getTime(), c = LMU_LOCAL.carNameSize;
  if (c && now - c.t < 1000) return c.v;
  var name = lmuCarName(), a = lmuLogoAspect(), v = 28, sizes = [40, 34, 28], i;
  var right = 1220 - lmuTextW(lmuLapsToGo(), 40) - 40, base = lmuCarNameLeft() + 26;
  for (i = 0; i < sizes.length; i++) {
    var logo = a > 0 ? Math.round(lmuLogoHBase() * sizes[i] / 40 * a) + 12 : 0;
    if (base + logo + lmuTextW(name, sizes[i]) <= right) { v = sizes[i]; break; }
  }
  LMU_LOCAL.carNameSize = { t: now, v: v };
  return v;
}
function lmuCarNameFit(size) { return lmuCarNameSize() === size ? lmuCarName() : ''; }
function lmuLogoTop() { return LMU_LOGO_TOP + Math.round((LMU_LOGO_H - lmuLogoH()) / 2); }   // stays centred on the text line
function lmuLogoW() { return Math.round(lmuLogoH() * lmuLogoAspect()); }
function lmuLogoLeft() { return lmuCarNameLeft() + 26; }                   // just after the "|"
function lmuCarNameTextLeft() { var a = lmuLogoAspect(); return lmuCarNameLeft() + 26 + (a > 0 ? lmuLogoW() + 12 : 0); }
function lmuCarNameLeft() {
  var S = lmuState(), t = S && S.ok ? lmuText('sessionLine') : '', w = 0, i, ch;
  // rough Segoe UI SemiBold widths (in em): spaces and colons are narrow, capitals wide
  for (i = 0; i < t.length; i++) { ch = t.charAt(i); w += ch === ' ' ? 0.25 : ch === ':' ? 0.25 : /[0-9]/.test(ch) ? 0.56 : /[A-Z]/.test(ch) ? 0.6 : 0.5; }
  return 60 + Math.round(w * 44) + 24;   // a clear gap after the clock before the '|'
}
// Position card: in class large ("P3/20"), overall small underneath ("P12/22 overall").
function lmuPosText(what) {
  var st = lmuJson('/rest/watch/standings'), me = null, i;
  if (!st || !st.length) return what === 'class' ? '–' : '';
  for (i = 0; i < st.length; i++) if (st[i].player) me = st[i];
  if (!me) return what === 'class' ? '–' : '';
  if (what === 'class') return lmuClassPos();
  return 'P' + me.position + '/' + st.length + ' overall';
}

// ---- Lap time consistency ----
// Spread of your clean laps this session: the standard deviation of your last 10 clean laps.
// Clean = a green racing lap: not the first lap, not a lap that touched the pit lane (in-lap or out-lap),
// and not more than 3% slower than your session best (an off, a spin, heavy traffic or a yellow).
var LMU_CONS_LAPS = 10, LMU_CONS_SLOW = 1.03;
function lmuConsRecord() {
  var si = lmuJson('/rest/watch/sessionInfo'), st = lmuJson('/rest/watch/standings'), me = null, i;
  if (!si || !st) return null;
  for (i = 0; i < st.length; i++) if (st[i].player) me = st[i];
  if (!me) return null;
  var key = (si.session || '') + '|' + (si.trackName || '') + '|' + si.startEventTime + '|' + (me.driverName || '');
  var R = null;
  try { R = JSON.parse(getsharedvalueordefault('lmuRE', 'cons', 'null')); } catch (e) { R = null; }
  if (!R || R.key !== key || me.lapsCompleted < R.lc) R = { key: key, lc: me.lapsCompleted, laps: [], pitThis: !!(me.pitting || me.inGarageStall) };
  if (me.lapsCompleted > R.lc) {
    var t = me.lastLapTime;
    var clean = t > 0 && me.lapsCompleted > 1 && me.lapsCompleted === R.lc + 1 && !R.pitThis;
    R.laps.push({ n: me.lapsCompleted, t: t > 0 ? t : 0, clean: clean, e: si.currentEventTime });   // e: session clock at the line
    if (R.laps.length > 40) R.laps.shift();
    R.pitThis = false; R.lc = me.lapsCompleted;   // the new lap counts as a pit lap if it starts in the pit lane (checked just below)
  }
  if (me.pitting || me.inGarageStall) R.pitThis = true;
  setsharedvalue('lmuRE', 'cons', JSON.stringify(R));
  try { lmuPitLearn(R, me, si); } catch (e) {}
  return R;
}
function lmuConsistency() {
  var now = new Date().getTime(), c = LMU_LOCAL.cons;
  if (c && now - c.t < 1000) return c.v;
  var R = lmuConsRecord(), v = '';
  LMU_LOCAL.consPct = NaN;
  if (R) {
    var best = Infinity, i, xs = [];
    for (i = 0; i < R.laps.length; i++) if (R.laps[i].clean && R.laps[i].t < best) best = R.laps[i].t;
    for (i = R.laps.length - 1; i >= 0 && xs.length < LMU_CONS_LAPS; i--)
      if (R.laps[i].clean && R.laps[i].t <= best * LMU_CONS_SLOW) xs.push(R.laps[i].t);
    if (xs.length >= 3) {
      var m = 0, s = 0;
      for (i = 0; i < xs.length; i++) m += xs[i];
      m /= xs.length;
      for (i = 0; i < xs.length; i++) s += (xs[i] - m) * (xs[i] - m);
      s = Math.sqrt(s / (xs.length - 1));
      // also as a share of the average lap, so tracks with long and short laps compare fairly
      LMU_LOCAL.consPct = s / m * 100;
      v = 'consistency ±' + s.toFixed(3) + 's (' + (s / m * 100).toFixed(2) + '%) · ' + xs.length + ' laps';
    } else { v = 'consistency after 3 clean laps'; LMU_LOCAL.consPct = NaN; }
  }
  LMU_LOCAL.cons = { t: now, v: v };
  return v;
}
// Colour of the consistency line, in the same soft shades as the lap time rating:
// green under 0.3%, amber 0.3-0.6%, red above 0.6%; grey until there are enough laps.
function lmuConsColor() {
  lmuConsistency();
  var p = LMU_LOCAL.consPct;
  if (!(p >= 0)) return '#FF8A97A8';
  return p < 0.3 ? '#FF7FD18B' : p <= 0.6 ? '#FFF6B26B' : '#FFE06666';
}

// Pit lap card when this is the lap to pit: the card flashes red for 5 s, then stays red with white PIT NOW.
// Back to normal once you are in the pit lane (the card then says IN PIT).
function lmuPitWarnSince() {
  var S = lmuState(), L = LMU_LOCAL, now = new Date().getTime();
  var on = S.ok && S.plan && S.stops && S.pitNow && !S.inPit;
  if (!on) { L.pitWarnSince = 0; return 0; }
  if (!L.pitWarnSince) L.pitWarnSince = now;
  return L.pitWarnSince;
}
function lmuPitCardBg() {
  var since = lmuPitWarnSince(), now = new Date().getTime(), normal = '#FF151C26', red = '#FFC62828';
  if (!since) return normal;
  if (now - since < 5000) return (Math.floor((now - since) / 400) % 2) ? normal : red;
  return red;
}

// ---- Time lost in the pit lane beyond TinyPedal's pass-through ----
// After each stop: (in-lap + out-lap) - 2 x your normal lap = total loss; minus the pass-through and the time
// stood in the box leaves the braking-in and getting-away time. Averaged per track by the helper (pit-extra.json).
var LMU_PIT_EXTRA_DEFAULT = 2.0;
function lmuPitExtraSaved() {
  var now = new Date().getTime(), c = LMU_LOCAL.pitExtraSaved;
  if (c && now - c.t < 30000) return c.v;
  var v = null;
  try { var t = downloadstringasync(1, LMU_HELPER + '/simhub/pitextras'); if (t) v = JSON.parse(t); } catch (e) { v = null; }
  if (!v && c) v = c.v;
  LMU_LOCAL.pitExtraSaved = { t: now, v: v };
  return v;
}
function lmuPitExtra(track) {
  var saved = lmuPitExtraSaved();
  if (saved && saved[track] !== undefined && isFinite(Number(saved[track]))) return { secs: Number(saved[track]), from: 'learnt' };
  var s = getsharedvalueordefault('lmuRE', 'pitExtra:' + track, '');
  if (s !== '' && isFinite(Number(s))) return { secs: Number(s), from: 'learnt' };
  return { secs: LMU_PIT_EXTRA_DEFAULT, from: 'default' };
}
// Watches your stops; called with the consistency record (once a second).
function lmuPitLearn(R, me, si) {
  var P = null;
  try { P = JSON.parse(getsharedvalueordefault('lmuRE', 'pitlearn', 'null')); } catch (e) { P = null; }
  if (P && P.key !== R.key) P = null;
  var et = si.currentEventTime;
  if (me.pitting && !me.inGarageStall) {
    if (!P || P.done) P = { key: R.key, lapIn: me.lapsCompleted + 1, s0: 0, s1: 0, done: false };
    if (me.pitState === 'STOPPED' && !P.out) { if (!P.s0) P.s0 = et; P.s1 = et; }
    if (me.pitState === 'EXITING' && P.s0 && !P.out) { P.s1 = et; P.out = true; }    // released: end of the time stood
  }
  if (P && !P.done && me.lapsCompleted >= P.lapIn + 1) {
    P.done = true;
    // in-lap and out-lap from the session clock at the line (the game can leave a pit lap without a lap time)
    var tin = 0, tout = 0, ref = [], i, eAt = {};
    for (i = 0; i < R.laps.length; i++) eAt[R.laps[i].n] = R.laps[i].e;
    if (eAt[P.lapIn - 1] > 0 && eAt[P.lapIn] > 0) tin = eAt[P.lapIn] - eAt[P.lapIn - 1];
    if (eAt[P.lapIn] > 0 && eAt[P.lapIn + 1] > 0) tout = eAt[P.lapIn + 1] - eAt[P.lapIn];
    for (i = 0; i < R.laps.length; i++) {
      if (!(tin > 0) && R.laps[i].n === P.lapIn) tin = R.laps[i].t;
      if (!(tout > 0) && R.laps[i].n === P.lapIn + 1) tout = R.laps[i].t;
    }
    // your normal lap: the last 3 clean laps before the stop, leaving out any more than 3% off your best
    // (a spin, traffic, or sitting still on track)
    var bestT = Infinity;
    for (i = 0; i < R.laps.length; i++) if (R.laps[i].clean && R.laps[i].t > 0 && R.laps[i].t < bestT) bestT = R.laps[i].t;
    for (i = R.laps.length - 1; i >= 0 && ref.length < 3; i--)
      if (R.laps[i].n < P.lapIn && R.laps[i].clean && R.laps[i].t > 0 && R.laps[i].t <= bestT * 1.03) ref.push(R.laps[i].t);
    var S = lmuState();
    if (tin > 0 && tout > 0 && ref.length && S.ok && S.passDT > 0) {
      var avg = 0; for (i = 0; i < ref.length; i++) avg += ref[i]; avg /= ref.length;
      var loss = tin + tout - 2 * avg, stood = P.s1 > P.s0 ? P.s1 - P.s0 : 0, extra = loss - S.passDT - stood;
      // With TinyPedal's pit lane data the pass-through is known and only a few seconds are left to learn. Without it
      // a default is used and the real pit lane can be much longer, so up to 40 s is learnt from your stops.
      var maxExtra = S.passFrom === 'TinyPedal' ? 12 : 40;
      if (extra > -3 && extra < maxExtra) {
        setsharedvalue('lmuRE', 'pitExtra:' + si.trackName, String(Math.round(extra * 10) / 10));
        try { downloadstringasync(1, LMU_HELPER + '/simhub/pitextra?trk=' + encodeURIComponent(si.trackName) + '&s=' + extra.toFixed(2) +
          '&loss=' + loss.toFixed(1) + '&dt=' + S.passDT.toFixed(1) + '&stood=' + stood.toFixed(1) + '&pred=' + (S.passDT + S.passExtra + stood).toFixed(1)); } catch (e) {}
        LMU_LOCAL.pitExtraSaved = null;
      }
    }
  }
  if (P) setsharedvalue('lmuRE', 'pitlearn', JSON.stringify(P));
}
// Note under "Position if pit now": amber when it only counts the pit lane (no fuel or tyres planned or set).
function lmuPitPosNoteColor() { var p = lmuPitPos(); return p.ok && !p.inPit && p.basis === 'dt' ? '#FFF6B26B' : '#FF8A97A8'; }

// ---- Pit box distance pop-up ----
// Where your box is, as a distance along the lap (the game's lapDistance, which keeps counting in the pit lane):
//  1. learnt: where the car sits in its box when you click Drive, or where it stands during a stop
//     (after the game has nudged it onto the box);
//  2. otherwise from the game's map: the short pit-box markers along the pit lane, yours being the one matching
//     your car's slot; its position on the lap is taken from your own driving samples closest to it.
var LMU_EARLY_BOX_COUNT = 5;     // your box is one of the first boxes after pit entry: warn early
var LMU_EARLY_BOX_LEAD = 300;    // ...starting this many metres before pit entry
function lmuBoxKey() { var si = lmuJson('/rest/watch/sessionInfo') || {}, st = lmuJson('/rest/watch/standings') || [], i;
  for (i = 0; i < st.length; i++) if (st[i].player) return { key: (si.trackName || '') + '|' + st[i].slotID, me: st[i], si: si };
  return null; }
// A new event at the same track gets a new box. Sessions in one event only move forward
// (practice -> qualifying -> warm-up -> race, with their numbers); a new session that is not later than the
// previous one (back to practice, or another race 1 after a race) starts a new event and the learnt box is dropped.
// A different server does the same. (The 6-hour limit stays as a backstop.)
function lmuSessionOrder(name) {
  var n = String(name || '').toUpperCase(), m = n.match(/(\d+)$/), num = m ? Number(m[1]) : 1;
  var stage = /^PRACTICE/.test(n) ? 1 : /^QUALIFY/.test(n) ? 2 : /^WARMUP/.test(n) ? 3 : /^RACE/.test(n) ? 4 : 0;
  return stage * 100 + num;
}
function lmuBoxEventCheck(K) {
  var si = K.si, key = 'boxSess:' + (si.trackName || ''), prev = null;
  try { prev = JSON.parse(getsharedvalueordefault('lmuRE', key, 'null')); } catch (e) { prev = null; }
  var cur = { s: String(si.session || ''), o: lmuSessionOrder(si.session), et: si.currentEventTime || 0, port: si.serverPort || 0 };
  if (prev) {
    var newInstance = cur.s !== prev.s || cur.et + 5 < prev.et;           // another session, or the same one restarted
    var newEvent = cur.port !== prev.port || (newInstance && cur.o <= prev.o);
    if (newEvent) {
      setsharedvalue('lmuRE', 'box:' + K.key, '');
      setsharedvalue('lmuRE', 'boxxz:' + K.key, 'null');
      setsharedvalue('lmuRE', 'boxT:' + K.key, '0');
    }
  }
  setsharedvalue('lmuRE', key, JSON.stringify(cur));
}
function lmuBoxWatch() {
  var K = lmuBoxKey(); if (!K) return null;
  var me = K.me, si = K.si, L = LMU_LOCAL, now = new Date().getTime(), len = si.lapDistance;
  if (!(len > 0)) return K;
  lmuBoxEventCheck(K);
  var v = me.carVelocity ? me.carVelocity.velocity : 99, ld = me.lapDistance;
  // driving samples (x, z -> lap distance), one per 10 m of lap, for placing the map's box markers
  if (!me.pitting && v > 5 && ld >= 0) {
    if (!L.boxSamples || L.boxSamplesTrack !== si.trackName) { L.boxSamples = {}; L.boxSamplesTrack = si.trackName; }
    L.boxSamples[Math.floor(ld / 10)] = [me.carPosition.x, me.carPosition.z, ld];
  }
  // standing in the box: on the Drive screen (EXITING, not moving) or during a stop (STOPPED)
  var still = me.pitting && !me.inGarageStall && v < 0.3 && (me.pitState === 'STOPPED' || me.pitState === 'EXITING');
  // Clicking Drive moves the car from the garage straight onto its box: right after the garage, standing still
  // in the pit lane is the box, even if you drive off within a second. In a stop, wait 3 s for the game to settle
  // the car onto the box.
  if (me.inGarageStall) L.boxGarageAt = now;
  var fromGarage = L.boxGarageAt && now - L.boxGarageAt < 60000 && me.pitState === 'EXITING';
  if (still) {
    if (!L.boxStillSince || L.boxStillKey !== K.key) { L.boxStillSince = now; L.boxStillKey = K.key; }
    if (fromGarage || now - L.boxStillSince > 3000) {
      setsharedvalue('lmuRE', 'box:' + K.key, String(((ld % len) + len) % len));
      setsharedvalue('lmuRE', 'boxxz:' + K.key, JSON.stringify([me.carPosition.x, me.carPosition.z]));
      setsharedvalue('lmuRE', 'boxT:' + K.key, String(now));
    }
  } else L.boxStillSince = 0;
  // Which way the pit lane runs: driving away from your box (after the Drive screen or a stop) you head for the
  // exit, past the higher box numbers. Learnt on every session start, so it is known before your first stop.
  var bxz = null;
  try { bxz = JSON.parse(getsharedvalueordefault('lmuRE', 'boxxz:' + K.key, 'null')); } catch (e) { bxz = null; }
  if (bxz && me.pitting && !me.inGarageStall && me.pitState === 'EXITING' && v > 2) {
    var dx = me.carPosition.x - bxz[0], dz = me.carPosition.z - bxz[1], dd = Math.sqrt(dx * dx + dz * dz);
    if (dd > 15 && dd < 80) setsharedvalue('lmuRE', 'pitdir:' + si.trackName, JSON.stringify([dx / dd, dz / dd]));
  }
  // where you enter the pit lane, to tell which end of the row of boxes is first
  if (me.pitState === 'ENTERING' && L.boxLastState !== 'ENTERING')
    setsharedvalue('lmuRE', 'pitin:' + si.trackName, JSON.stringify([me.carPosition.x, me.carPosition.z]));
  L.boxLastState = me.pitState;
  return K;
}
function lmuBoxFromMap(K) {
  var L = LMU_LOCAL, tm, i;
  if (!L.boxMarks || L.boxMarksTrack !== K.si.trackName) {
    tm = null;
    try { var t = downloadstringasync(1, LMU_API + '/rest/watch/trackmap'); if (t) tm = JSON.parse(t); } catch (e) { tm = null; }
    if (!tm || !tm.length) return null;
    var by = {};
    for (i = 0; i < tm.length; i++) if (tm[i].type >= 2) (by[tm[i].type] = by[tm[i].type] || []).push(tm[i]);
    var marks = [];
    for (var ty in by) { var p = by[ty]; if (p.length !== 2) continue;
      if (Math.sqrt(Math.pow(p[0].x - p[1].x, 2) + Math.pow(p[0].z - p[1].z, 2)) < 1.5)
        marks.push({ t: Number(ty), x: (p[0].x + p[1].x) / 2, z: (p[0].z + p[1].z) / 2 }); }
    marks.sort(function (a, b) { return a.t - b.t; });
    L.boxMarks = marks; L.boxMarksTrack = K.si.trackName;
  }
  var m = L.boxMarks[K.me.slotID];
  if (!m || !L.boxSamples) return null;
  var best = null, bd = 60;
  for (var k in L.boxSamples) { var s = L.boxSamples[k], d = Math.sqrt(Math.pow(s[0] - m.x, 2) + Math.pow(s[1] - m.z, 2)); if (d < bd) { bd = d; best = s; } }
  return best ? best[2] : null;
}
// Lap distance of a map marker, from your own driving samples closest to it (null until you have driven past it).
function lmuMarkLd(m) {
  var L = LMU_LOCAL, best = null, bd = 60;
  if (!L.boxSamples) return null;
  for (var k in L.boxSamples) { var s = L.boxSamples[k], d = Math.sqrt(Math.pow(s[0] - m.x, 2) + Math.pow(s[1] - m.z, 2)); if (d < bd) { bd = d; best = s; } }
  return best ? best[2] : null;
}
// Which box yours is, counting from pit entry (0 = first box): the boxes are put in order by their distance
// from pit entry; without enough driving samples, the marker order is assumed to run from pit entry.
function lmuBoxRank(K, boxLd, entry, len) {
  var now = new Date().getTime(), c = LMU_LOCAL.boxRank, ck = K.key + '|' + Math.round(boxLd || 0);
  if (c && c.k === ck && now - c.t < 5000) return c.v;
  var v = lmuBoxRankCalc(K, boxLd, entry, len);
  LMU_LOCAL.boxRank = { k: ck, t: now, v: v };
  return v;
}
function lmuBoxRankCalc(K, boxLd, entry, len) {
  lmuBoxFromMap(K);
  var marks = LMU_LOCAL.boxMarks || [], i;
  if (!marks.length) return K.me.slotID;
  // the markers in pit-lane order: by their number, reversed if the highest number is the one nearer pit entry
  // The direction you drove away from your box tells which end is box 1; failing that, where you last entered the
  // pit lane. With neither (no box seen yet this time SimHub has been running) the number is left off.
  var order = marks.slice(), pin = null, dir = null, oriented = false;
  try { dir = JSON.parse(getsharedvalueordefault('lmuRE', 'pitdir:' + K.si.trackName, 'null')); } catch (e) { dir = null; }
  try { pin = JSON.parse(getsharedvalueordefault('lmuRE', 'pitin:' + K.si.trackName, 'null')); } catch (e) { pin = null; }
  if (dir && order.length > 1) {
    var p0 = order[0].x * dir[0] + order[0].z * dir[1], p1 = order[order.length - 1].x * dir[0] + order[order.length - 1].z * dir[1];
    if (p1 < p0) order.reverse();
    oriented = true;
  } else if (pin) {
    var d0 = Math.sqrt(Math.pow(order[0].x - pin[0], 2) + Math.pow(order[0].z - pin[1], 2));
    var d1 = Math.sqrt(Math.pow(order[order.length - 1].x - pin[0], 2) + Math.pow(order[order.length - 1].z - pin[1], 2));
    if (d1 < d0) order.reverse();
    oriented = true;
  }
  // your box: the marker under where the car stood in its box (learnt), otherwise your car's slot
  var xz = null;
  try { xz = JSON.parse(getsharedvalueordefault('lmuRE', 'boxxz:' + K.key, 'null')); } catch (e) { xz = null; }
  if (!(new Date().getTime() - Number(getsharedvalueordefault('lmuRE', 'boxT:' + K.key, 0)) < 6 * 3600 * 1000)) xz = null;
  if (!xz) return K.me.slotID;
  var best = -1, bd = 1e9;
  for (i = 0; i < order.length; i++) { var d = Math.sqrt(Math.pow(order[i].x - xz[0], 2) + Math.pow(order[i].z - xz[1], 2)); if (d < bd) { bd = d; best = i; } }
  if (!oriented) return NaN;
  return best >= 0 ? best : K.me.slotID;
}
function lmuPitBox() {
  var now = new Date().getTime(), c = LMU_LOCAL.pitBox;
  if (c && now - c.t < 100) return c.r;
  var r = { show: false }, K = lmuBoxWatch();
  if (K && K.si.lapDistance > 0) {
    var me = K.me, len = K.si.lapDistance, S = lmuState(), L = LMU_LOCAL;
    // A box learnt earlier at this track in the same slot is kept for the rest of the event (practice and
    // qualifying boxes carry over to the race); after 6 hours it is treated as a different event.
    var learnt = getsharedvalueordefault('lmuRE', 'box:' + K.key, '');
    var learntT = Number(getsharedvalueordefault('lmuRE', 'boxT:' + K.key, 0));
    if (learnt !== '' && !(now - learntT < 6 * 3600 * 1000)) learnt = '';
    // Your box is only trusted once seen (Drive screen or a stop): online, the car's slot does not say which box
    // it is. Until then the pop-up is amber PIT LANE with the distance to the end of the pit lane.
    var known = learnt !== '' && isFinite(Number(learnt)), boxLd = known ? Number(learnt) : null;
    var ld = ((me.lapDistance % len) + len) % len;
    var tp = lmuTinyPedal().tpTracks, t = tp && tp[K.si.trackName];
    var entry = t && t.pit_entry > 0 ? t.pit_entry : null, exit = t && t.pit_exit > 0 ? t.pit_exit : null;
    var inLane = me.pitting && me.pitState === 'ENTERING';
    var dist = 0, rank = NaN, early = false, show = false;
    if (known) {
      dist = ((boxLd - ld) % len + len) % len;
      if (dist > len - 30) dist = 0;                                  // just past it
      var entryToBox = entry !== null ? ((boxLd - entry) % len + len) % len : null;
      rank = lmuBoxRank(K, boxLd, entry, len);
      early = entryToBox !== null && rank < LMU_EARLY_BOX_COUNT;
      var heading = me.pitState === 'REQUEST' || (S && S.ok && S.pitNow);
      // EARLY BOX only on the approach, up to pit entry; drive past the entry without going in and it goes away
      // (it comes back on the next lap while the stop is still requested).
      var toEntry = entry !== null ? ((entry - ld) % len + len) % len : null;
      var approaching = toEntry !== null && toEntry < LMU_EARLY_BOX_LEAD;
      show = (inLane && dist < 800) || (early && heading && !me.pitting && approaching);
    } else if (exit !== null) {
      dist = ((exit - ld) % len + len) % len;                         // to the end of the pit lane
      show = inLane && dist < 1500;
    }
    // In the box: stays up while the car is worked on. The length of the stop is LMU's pit estimate at the
    // moment you stop (fuel, tyres, repairs, penalty time); it is then counted down on the clock, because the
    // game's own figure only counts down the refuelling and stands still for tyres.
    // READY in the last 3 s, GO once you are released.
    var phase = known && dist < 8 ? 'stop' : 'run', left = NaN, work = 0;
    if (me.pitting && me.pitState === 'STOPPED') {
      if (!L.boxStop || L.boxStop.key !== K.key || !L.boxStop.t0) {
        var est = lmuJson('/rest/strategy/pitstop-estimate') || {};
        L.boxStop = { key: K.key, t0: now, work: est.total > 0 ? est.total : 0 };
      }
      work = L.boxStop.work;
      left = work > 0 ? Math.max(0, work - (now - L.boxStop.t0) / 1000) : NaN;
      phase = left <= 3 ? 'ready' : 'stop';
      L.boxStop.stoppedAt = now; L.boxGo = 0;
      show = true;
    } else if (L.boxStop && L.boxStop.stoppedAt && me.pitting && me.pitState === 'EXITING') {
      if (!L.boxGo) L.boxGo = now;                      // released: GO until you are away (3 s or 5 m/s)
      var v = me.carVelocity ? me.carVelocity.velocity : 0;
      if (now - L.boxGo < 3000 || v < 5) { phase = 'go'; show = true; }
      else { L.boxStop = null; L.boxGo = 0; }
    } else if (!me.pitting || me.pitState === 'ENTERING') { L.boxStop = null; L.boxGo = 0; }
    r = { show: show, dist: dist, early: early, stop: phase === 'stop', phase: phase, left: left, work: work,
          known: known, inLane: inLane, rank: rank };
  }
  LMU_LOCAL.pitBox = { t: now, r: r };
  return r;
}
function lmuPitBoxVisible() { try { return lmuPitBox().show === true; } catch (e) { return false; } }
function lmuPitBoxText(what) {
  var b = lmuPitBox();
  if (!b.show) return '';
  // box number counted from pit entry, 1 = the first box
  var n = isFinite(b.rank) ? ' ' + (b.rank + 1) : '';
  var laneOnly = !b.known && b.phase === 'run';          // box not known yet: just a big PIT LANE
  if (what === 'title') return laneOnly ? '' : b.known ? (b.early ? 'EARLY BOX' : 'BOX') + n : 'PIT LANE';
  if (what === 'dist' && laneOnly) return 'PIT LANE';
  if (what === 'dist') return b.phase === 'go' ? 'GO' : b.phase === 'ready' ? 'READY' : b.stop ? 'STOP' : Math.round(b.dist) + ' m';
  return '';
}
// Blue for the normal pop-up, red for EARLY BOX and for STOP at the box, green for READY and GO.
function lmuPitBoxColor() {
  var b = lmuPitBox();
  if (!b.show) return '#00000000';
  if (b.phase === 'ready' || b.phase === 'go') return '#FF35E06B';
  if (b.stop || (b.known && b.early)) return '#FFFF4D4D';
  return b.known ? '#FF4F8DFF' : '#FFFFB020';                 // amber while your box is not known yet
}
function lmuPitBoxValueColor() {
  var b = lmuPitBox();
  if (!b.known && b.phase === 'run') return '#FFFFB020';
  return (b.phase === 'ready' || b.phase === 'go') ? '#FF35E06B' : b.stop ? '#FFFF4D4D' : '#FFE8EDF3';
}
// Bar under the distance: full width at 150 m out, shrinking to nothing at the box.
function lmuPitBoxBarW(full) {
  var b = lmuPitBox();
  if (!b.show) return 0;
  if (b.phase === 'go') return full;
  if (!b.known && b.phase === 'run') return 0;
  if (b.phase === 'stop' || b.phase === 'ready') return (b.work > 0 && b.left >= 0) ? Math.max(4, Math.round(full * Math.min(1, b.left / b.work))) : 4;
  return Math.max(4, Math.round(full * Math.min(1, b.dist / 150)));
}
// "Position if pit now" outside races: the session name in place of the numbers.
function lmuPitPosSession() {
  var S = lmuState();
  if (!S || !S.ok || S.race) return '';
  return lmuText('sessionLine').replace(/\s+\d+:\d\d:\d\d$/, '').replace(/\s+$/, '');
}
