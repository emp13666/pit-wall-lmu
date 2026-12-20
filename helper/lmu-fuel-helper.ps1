# Pit Wall helper.
# Copyright (C) 2026 Pit Wall contributors. Free software under the GNU General Public License v3
# (see LICENSE); it comes with ABSOLUTELY NO WARRANTY. Not affiliated with Le Mans Ultimate, SimHub or TinyPedal.
# Serves the strategy page at http://localhost:8765/ and passes six read-only
# requests through to Le Mans Ultimate's own local data service (localhost:6397).
# It also answers the SimHub dashboard's best-lap question (/simhub/best), keeps the pit lane times the dashboard
# learns (/simhub/pitextra), and lets the page read your past results: LMU's result files (UserData\Log\Results)
# and TinyPedal's consumption files (deltabest). Those are read only, never changed.
# It also writes a lap-by-lap log of every session you drive to the 'race-logs' folder next to it, with what the
# SimHub dashboard was predicting at each lap line (/simhub/pred).
# It listens on this computer only, accepts GET requests only, and changes nothing in the game.

# -WithGame: started together with LMU (see 'Launch LMU with Pit Wall.bat'): runs hidden, does not open the
# strategy page, and closes itself once LMU has been closed for a minute.
param([switch]$WithGame)

# Leave these empty to find the folders automatically, or paste a folder path between the quotes:
#   results:   LMU's result files, ...\steamapps\common\Le Mans Ultimate\UserData\Log\Results
#   TinyPedal: the folder that holds tinypedal.exe (with its 'deltabest' and 'settings' folders)
$resultsDirSetting = ''
$tinyPedalDirSetting = ''

$port = 8765
$game = 'http://localhost:6397'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$page = Join-Path $root 'lmu-fuel-strategy.html'
$allowed = @(
  '/rest/watch/sessionInfo',
  '/rest/watch/standings',
  '/rest/strategy/usage',
  '/rest/garage/UIScreen/RepairAndRefuel',
  '/rest/sessions/GetSessionsInfoForEvent',
  '/rest/sessions/weather'
)

# Find LMU's Results folder: the default Steam folder, then every Steam library on this computer.
function Find-ResultsDir {
  if ($resultsDirSetting -and (Test-Path $resultsDirSetting)) { return $resultsDirSetting }
  $tail = 'steamapps\common\Le Mans Ultimate\UserData\Log\Results'
  $cands = @()
  if (${env:ProgramFiles(x86)}) { $cands += (Join-Path ${env:ProgramFiles(x86)} "Steam\$tail") }
  try {
    $sp = (Get-ItemProperty 'HKCU:\Software\Valve\Steam' -ErrorAction Stop).SteamPath
    if ($sp) {
      $cands += (Join-Path $sp $tail)
      $vdf = Join-Path $sp 'steamapps\libraryfolders.vdf'
      if (Test-Path $vdf) {
        foreach ($m in [regex]::Matches((Get-Content $vdf -Raw), '"path"\s+"([^"]+)"')) {
          $cands += (Join-Path ($m.Groups[1].Value -replace '\\\\', '\') $tail)
        }
      }
    }
  } catch {}
  foreach ($c in $cands) { if (Test-Path $c) { return $c } }
  return $null
}
# Find TinyPedal's deltabest folder: next to this helper, or a TinyPedal folder in Downloads or Documents.
function Find-TinyPedalDir {
  if ($tinyPedalDirSetting -and (Test-Path (Join-Path $tinyPedalDirSetting 'deltabest'))) { return (Join-Path $tinyPedalDirSetting 'deltabest') }
  if ($tinyPedalDirSetting -and (Test-Path $tinyPedalDirSetting)) { return $tinyPedalDirSetting }
  $cands = @((Join-Path $root 'TinyPedal\deltabest'), (Join-Path (Split-Path -Parent $root) 'TinyPedal\deltabest'))
  foreach ($base in @((Join-Path $env:USERPROFILE 'Downloads'), (Join-Path $env:USERPROFILE 'Documents'), (Join-Path $env:USERPROFILE 'Desktop'), $env:USERPROFILE)) {
    if (Test-Path $base) {
      $cands += (Join-Path $base 'TinyPedal\deltabest')
      Get-ChildItem $base -Directory -Filter 'TinyPedal*' -ErrorAction SilentlyContinue | ForEach-Object {
        $cands += (Join-Path $_.FullName 'TinyPedal\deltabest'); $cands += (Join-Path $_.FullName 'deltabest')
      }
    }
  }
  foreach ($c in $cands) { if (Test-Path $c) { return $c } }
  return $null
}
$resultsDir = Find-ResultsDir
$tpDir = Find-TinyPedalDir
function Json-Str($t) { return '"' + ($t -replace '\\', '\\' -replace '"', '\"') + '"' }
function File-List($dir, $pattern) {
  if (-not $dir) { return '[]' }
  $items = Get-ChildItem -LiteralPath $dir -File -ErrorAction SilentlyContinue | Where-Object { $_.Name -match $pattern } |
    ForEach-Object { '{"n":' + (Json-Str $_.Name) + ',"s":' + $_.Length + '}' }
  return '[' + ($items -join ',') + ']'
}
$resultsPattern = '^[0-9_]+-[0-9]+[A-Z]+[0-9]*\.xml$'
$tpPattern = '^[^\\/:*?"<>|]+\.consumption$'

# Best lap history for the SimHub dashboard: one small summary per LMU result file,
# kept in lap-history-cache.json next to this helper so only new files are read.
$inv = [System.Globalization.CultureInfo]::InvariantCulture
$cacheFile = Join-Path $root 'lap-history-cache.json'
$histCache = @{}
$vehModel = @{}
if (Test-Path $cacheFile) {
  try {
    $j = Get-Content -LiteralPath $cacheFile -Raw | ConvertFrom-Json
    foreach ($p in $j.files.PSObject.Properties) { $histCache[$p.Name] = $p.Value }
    foreach ($p in $j.veh.PSObject.Properties) { $vehModel[$p.Name] = $p.Value }
  } catch { $histCache = @{}; $vehModel = @{} }
}
function Get-Tag($text, $name) { return ([regex]::Match($text, "<$name>([^<]*)</$name>")).Groups[1].Value.Trim() }
$lastScan = [datetime]::MinValue
function Update-History {
  if (-not $resultsDir) { return }
  if (((Get-Date) - $script:lastScan).TotalSeconds -lt 20) { return }
  $script:lastScan = Get-Date
  $files = Get-ChildItem -LiteralPath $resultsDir -File -ErrorAction SilentlyContinue | Where-Object { $_.Name -match $resultsPattern }
  $todo = @($files | Where-Object { -not $histCache.ContainsKey($_.Name) -or $histCache[$_.Name].s -ne $_.Length })
  if ($todo.Count -eq 0) { return }
  if ($todo.Count -gt 20) { Write-Host "Reading lap history from $($todo.Count) result files (only the first time takes a while)..." }
  foreach ($f in $todo) {
    $entry = [pscustomobject]@{ s = $f.Length; trk = ''; venue = ''; car = ''; best = 0.0 }
    try {
      $t = [System.IO.File]::ReadAllText($f.FullName)
      $entry.trk = Get-Tag $t 'TrackCourse'; $entry.venue = Get-Tag $t 'TrackVenue'
      foreach ($m in [regex]::Matches($t, '(?s)<Driver>(.*?)</Driver>')) {
        $d = $m.Groups[1].Value
        $vf = (Get-Tag $d 'VehFile') -replace '\.VEH$', ''
        $ct = Get-Tag $d 'CarType'
        if ($vf -and $ct) { $vehModel[$vf.ToUpperInvariant()] = $ct }
        if ($d -match '<isPlayer>1</isPlayer>') {
          $entry.car = $ct
          $b = 0.0
          if ([double]::TryParse((Get-Tag $d 'BestLapTime'), [System.Globalization.NumberStyles]::Float, $inv, [ref]$b) -and $b -gt 0) { $entry.best = $b }
        }
      }
    } catch {}
    $histCache[$f.Name] = $entry
  }
  try { (@{ files = $histCache; veh = $vehModel } | ConvertTo-Json -Depth 4 -Compress) | Set-Content -LiteralPath $cacheFile -Encoding UTF8 } catch {}
}
# All-time best lap for a car model at a track. The model comes from the game's vehicle file name,
# so every livery and car number of that model counts together.
# Query string as UTF-8. HttpListener decodes %XX as the Windows code page, so an accented track name
# (Autodromo Jose Carlos Pace with its accents) arrived garbled and matched nothing in the logs. Text that
# was already garbled before it was sent (UTF-8 read as Latin-1) is repaired as well.
function Get-Query($rawUrl) {
  $c = New-Object System.Collections.Specialized.NameValueCollection
  $i = $rawUrl.IndexOf('?'); if ($i -lt 0) { return ,$c }   # the comma keeps PowerShell from unrolling the collection
  foreach ($pair in $rawUrl.Substring($i + 1).Split('&')) {
    if (-not $pair) { continue }
    $kv = $pair.Split('=', 2)
    $k = [Uri]::UnescapeDataString($kv[0].Replace('+', ' '))
    $v = if ($kv.Count -gt 1) { [Uri]::UnescapeDataString($kv[1].Replace('+', ' ')) } else { '' }
    if ($v -match '[\u00C2-\u00F4][\u0080-\u00BF]') {
      try { $fx = [System.Text.Encoding]::UTF8.GetString([System.Text.Encoding]::GetEncoding(28591).GetBytes($v)); if ($fx -notmatch [char]0xFFFD) { $v = $fx } } catch {}
    }
    $c[$k] = $v
  }
  return ,$c
}
# TinyPedal's track data (pit entry, pit exit and pit speed per track, settings\tracks.json) for the SimHub
# dashboard, so the dashboard needs no folder setting of its own.
function Get-TpTracksJson {
  if (-not $tpDir) { return '{}' }
  $f = Join-Path (Split-Path -Parent $tpDir) 'settings\tracks.json'
  if (-not (Test-Path -LiteralPath $f)) { return '{}' }
  try { return [System.IO.File]::ReadAllText($f, [System.Text.Encoding]::UTF8) } catch { return '{}' }
}
function Get-BestJson($trk, $veh, $car) {
  Update-History
  $model = $car
  if (-not $model -and $veh) { $model = $vehModel[$veh.ToUpperInvariant() -replace '\.VEH$', ''] }
  if (-not $model) { return '{"ok":false,"why":"car model not found in your results yet"}' }
  $rows = @($histCache.GetEnumerator() | Where-Object { $_.Value.car -eq $model -and $_.Value.best -gt 0 })
  $hit = @($rows | Where-Object { $_.Value.trk -and $_.Value.trk -ieq $trk })
  if ($hit.Count -eq 0) { $hit = @($rows | Where-Object { $_.Value.venue -and $_.Value.venue -ieq $trk }) }
  if ($hit.Count -eq 0) { return '{"ok":true,"car":' + (Json-Str $model) + ',"best":0,"sessions":0}' }
  $top = $hit | Sort-Object { $_.Value.best } | Select-Object -First 1
  return '{"ok":true,"car":' + (Json-Str $model) + ',"best":' + $top.Value.best.ToString('0.000', $inv) + ',"sessions":' + $hit.Count + ',"date":' + (Json-Str $top.Name.Substring(0, 10).Replace('_', '-')) + '}'
}
Update-History

# Pit lane time beyond the pass-through (braking into the box, getting away), learnt by the SimHub dashboard at each
# stop. Every stop is logged to pit-stops-log.csv; the value per track is the median of its last 5 normal stops
# there (stood no more than 45 s: longer is repairs or a penalty), so one odd stop cannot move it much.
$pitFile = Join-Path $root 'pit-extra.json'
$pitLog = Join-Path $root 'pit-stops-log.csv'
$pitAvg = @{}; $pitN = @{}
if (Test-Path $pitFile) {
  try {
    $j = Get-Content -LiteralPath $pitFile -Raw | ConvertFrom-Json
    foreach ($p in $j.PSObject.Properties) { $pitAvg[$p.Name] = [double]$p.Value.avg; $pitN[$p.Name] = [int]$p.Value.n }
  } catch { $pitAvg = @{}; $pitN = @{} }
}
function Get-PitJson {
  $parts = @($script:pitAvg.GetEnumerator() | ForEach-Object { (Json-Str $_.Key) + ':' + $_.Value.ToString('0.00', $inv) })
  return '{' + ($parts -join ',') + '}'
}
function Update-PitFromLog {
  $by = @{}; $lastDt = @{}
  if (Test-Path $pitLog) {
    try {
      foreach ($r in (Import-Csv -LiteralPath $pitLog)) {
        $st = 0.0; $ex = 0.0; $dt = 0.0
        if (-not $r.track) { continue }
        [void][double]::TryParse([string]$r.pass_through_s, [System.Globalization.NumberStyles]::Float, $inv, [ref]$dt)
        if (-not [double]::TryParse([string]$r.stood_s, [System.Globalization.NumberStyles]::Float, $inv, [ref]$st)) { continue }
        if (-not [double]::TryParse([string]$r.extra_s, [System.Globalization.NumberStyles]::Float, $inv, [ref]$ex)) { continue }
        if ($st -gt 45) { continue }
        # Kept as the whole pit lane time (pass-through + extra), so it stays right whichever pass-through was used.
        if (-not $by.ContainsKey($r.track)) { $by[$r.track] = New-Object System.Collections.ArrayList; $lastDt[$r.track] = 0.0 }
        [void]$by[$r.track].Add($ex + $dt); $lastDt[$r.track] = $dt
      }
    } catch {}
  }
  $script:pitAvg = @{}; $script:pitN = @{}
  foreach ($k in @($by.Keys)) {
    $l = @($by[$k]); $last = @($l | Select-Object -Last 5) | Sort-Object
    $m = [math]::Floor($last.Count / 2)
    $lane = if ($last.Count % 2) { [double]$last[$m] } else { ([double]$last[$m - 1] + [double]$last[$m]) / 2 }
    # The dashboard adds this to the pass-through it uses now (TinyPedal's or the default, as at the latest stop).
    $script:pitAvg[$k] = $lane - [double]$lastDt[$k]
    $script:pitN[$k] = $l.Count
  }
  try {
    $parts = @($script:pitAvg.Keys | ForEach-Object { (Json-Str $_) + ':{"avg":' + $script:pitAvg[$_].ToString('0.00', $inv) + ',"n":' + $script:pitN[$_] + '}' })
    ('{' + ($parts -join ',') + '}') | Set-Content -LiteralPath $pitFile -Encoding UTF8
  } catch {}
}
function Set-PitExtra($q) {
  $trk = $q['trk']; $v = 0.0
  if (-not $trk -or $trk.Length -gt 120) { return '{"ok":false}' }
  if (-not [double]::TryParse($q['s'], [System.Globalization.NumberStyles]::Float, $inv, [ref]$v) -or $v -le -3 -or $v -ge 40) { return '{"ok":false}' }
  try {
    if (-not (Test-Path $pitLog)) { 'time,track,loss_s,pass_through_s,stood_s,extra_s,predicted_s' | Set-Content -LiteralPath $pitLog -Encoding UTF8 }
    $line = (Get-Date -Format 'yyyy-MM-dd HH:mm') + ',"' + $trk + '",' + $q['loss'] + ',' + $q['dt'] + ',' + $q['stood'] + ',' + $v.ToString('0.00', $inv) + ',' + $q['pred']
    Add-Content -LiteralPath $pitLog -Value $line -Encoding UTF8
  } catch {}
  Update-PitFromLog
  return '{"ok":true}'
}

# ---- Session log: one CSV per session in 'race-logs', a row at every lap line, written whether or not
# the strategy page or SimHub is open. The SimHub dashboard also sends what it is showing (/simhub/pred),
# and each lap row carries the dashboard's last prediction from before that line, to check it against
# what really happened.
$logDir = Join-Path $root 'race-logs'
$script:pred = $null
$script:LG = @{ key = $null; file = $null; lc = -1; lineFuel = $null; lineVe = $null; pit = $false; refuel = $false;
  lastF = $null; formF = $null; greenDone = $false; finDone = $false; maxFuel = 0.0; car = ''; lastPoll = [datetime]::MinValue }
$logCols = 'time,session,track,car,class,event,lap,lap_time,elapsed_s,time_left_s,class_pos,overall_pos,fuel_L,fuel_used_L,ve_pct,ve_used_pct,pit,refuelled,' +
  'pred_on_lap,pred_fuel_per_lap,pred_ve_per_lap,pred_laps_on_board,pred_laps_to_go,pred_finish_lap,pred_stops,pred_pit_lap,pred_spare_laps,pred_spare_L,pred_save_L,pred_pace,wet,raining,pred_now_fill_L,pred_now_fill_ve,pit_requested,pred_fc_dry_min,pred_fc_finish_lap,pred_fc_spare_laps'
# One request to LMU's data service. Every answer is closed, error answers included: .NET allows only a couple
# of open connections per server, and an error answer left open used to hold one for good, until every request
# to the game timed out (no session log, and the strategy page and dashboard lost the game).
[System.Net.ServicePointManager]::DefaultConnectionLimit = 16
function Invoke-Game($p, $ms) {
  $r = $null
  try {
    $w = [System.Net.HttpWebRequest]::Create($game + $p)
    $w.Method = 'GET'; $w.Timeout = $ms; $w.ReadWriteTimeout = $ms; $w.Proxy = $null; $w.KeepAlive = $false
    $r = $w.GetResponse()
    $buf = New-Object System.IO.MemoryStream
    $r.GetResponseStream().CopyTo($buf)
    return ,$buf.ToArray()
  } catch [System.Net.WebException] {
    if ($_.Exception.Response) { try { $_.Exception.Response.Close() } catch {} }
    return $null
  } catch { return $null
  } finally { if ($r) { try { $r.Close() } catch {} } }
}
function Get-GameJson($p) {
  try {
    $b = Invoke-Game $p 1500
    if (-not $b) { return $null }
    $t = [System.Text.Encoding]::UTF8.GetString($b)
    if (-not $t -or $t -eq 'null') { return $null }
    return ($t | ConvertFrom-Json)
  } catch { return $null }
}
function Num($v, $fmt) { if ($v -eq $null -or $v -eq '') { return '' }; try { return ([double]$v).ToString($fmt, $inv) } catch { return '' } }
function Csv($s) { return '"' + ([string]$s -replace '"', "'") + '"' }
$script:preds = New-Object System.Collections.ArrayList
function Set-Pred($q) {
  $h = @{}; foreach ($k in $q.AllKeys) { if ($k) { $h[$k] = $q[$k] } }
  $script:pred = @{ t = Get-Date; q = $h }
  [void]$script:preds.Add($script:pred); while ($script:preds.Count -gt 8) { $script:preds.RemoveAt(0) }
  return '{"ok":true}'
}
# The dashboard's last prediction made before this lap line (one sent just after the line is skipped).
function Find-Pred($lap) {
  for ($i = $script:preds.Count - 1; $i -ge 0; $i--) {
    $p = $script:preds[$i]
    if (((Get-Date) - $p.t).TotalSeconds -gt 30) { break }
    $lc = 0; if (-not [int]::TryParse([string]$p.q['lc'], [ref]$lc)) { continue }
    if ($lap -lt 0 -or $lc -lt $lap) { return $p }
  }
  return $null
}
# Car name as LMU's menus show it (same as the dashboard header).
function Get-CarName {
  try {
    $nav = Get-GameJson '/navigation/state'
    if (-not $nav -or -not $nav.loadingStatus -or -not $nav.loadingStatus.loadingData) { return '' }
    $c = ($nav.loadingStatus.loadingData | ConvertFrom-Json).selectedCar
    if ($c) {
      $t = ([string]$c.fullPathTree).Split(','); $v = $t[$t.Length - 1].Trim()
      if (-not $v) { $v = [string]$c.manufacturer }
      return $v
    }
  } catch {}
  return ''
}
function Write-LogRow($ev, $si, $me, $st, $fuel, $used, $ve, $veUsed) {
  $L = $script:LG
  if (-not $L.file) { return }
  $el = [double]$si.currentEventTime - [double]$si.startEventTime
  $left = [math]::Max(0, [double]$si.maxTime - $el)
  $cp = 1; foreach ($c in $st) { if ($c.carClass -eq $me.carClass -and [int]$c.position -lt [int]$me.position) { $cp++ } }
  $p = @('', '', '', '', '', '', '', '', '', '', '', ''); $nw = @('', '', '', '', '', '')
  $pr = Find-Pred $(if ($ev -eq 'lap') { [int]$me.lapsCompleted } else { -1 })
  if ($pr) {
    $q = $pr.q
    $p = @($q['lc'], (Num $q['cF'] '0.000'), (Num $q['cV'] '0.000'), (Num $q['on'] '0.00'), $q['togo'], $q['fin'], $q['stops'], $q['pit'], (Num $q['spare'] '0.00'), (Num $q['spareL'] '0.0'), (Num $q['save'] '0.000'), (Num $q['pace'] '0.000'))
    $nw = @((Num $q['nowF'] '0.0'), $q['nowV'], $q['req'], $q['fcDry'], $q['fcLap'], (Num $q['fcSpare'] '0.00'))
  }
  $lt = if ($ev -eq 'lap' -and [double]$me.lastLapTime -gt 0) { Num $me.lastLapTime '0.000' } else { '' }
  $row = @((Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $si.session, (Csv $si.trackName), (Csv $L.car), $me.carClass, $ev, $me.lapsCompleted, $lt,
    (Num $el '0.0'), (Num $left '0.0'), $cp, $me.position, (Num $fuel '0.00'), (Num $used '0.000'), (Num $ve '0.00'), (Num $veUsed '0.00'),
    $(if ($L.pit) { 1 } else { 0 }), $(if ($L.refuel) { 1 } else { 0 })) + $p + @((Num $si.averagePathWetness '0.000'), (Num $si.raining '0.00')) + $nw
  try { Add-Content -LiteralPath $L.file -Value ($row -join ',') -Encoding UTF8 } catch {}
}
# This weekend's numbers for a track and class, from the session logs of the last 30 hours: fuel and energy per
# clean lap (no pit lane, no refuel, not lap 1, within 107% of the best), the pace of those laps, fuel on the
# formation lap and the extra used on race lap 1. Laps in the car you are driving now count first; other cars of
# the same class only when there are none.
function Median($a) { $v = @($a | Sort-Object); if ($v.Count -eq 0) { return $null }; $m = [math]::Floor($v.Count / 2); if ($v.Count % 2) { return $v[$m] } else { return ($v[$m - 1] + $v[$m]) / 2 } }
# No laps logged here yet in this class: TinyPedal's lap history for the track and class (its deltabest
# '<track> - <class>.consumption' file) - fuel and energy per valid lap and lap times. Laps more than 7% off the
# best are left out, which also leaves out wet laps; so it only counts as matching conditions on a dry track.
function Get-TpWeekendJson($trk, $cls, $wetNow) {
  if (-not $tpDir -or -not $trk -or -not $cls) { return '{"n":0}' }
  $f = Join-Path $tpDir ($trk + ' - ' + $cls + '.consumption')
  if (-not (Test-Path -LiteralPath $f)) { return '{"n":0}' }
  $rows = @()
  try {
    foreach ($r in (Import-Csv -LiteralPath $f)) {
      $t = 0.0; $fu = 0.0; $en = 0.0
      if ($r.isValidLap -ne '1' -or [int]$r.lapNumber -lt 2) { continue }
      if (-not [double]::TryParse([string]$r.lapTimeLast, [System.Globalization.NumberStyles]::Float, $inv, [ref]$t) -or $t -le 0) { continue }
      if (-not [double]::TryParse([string]$r.lastLapUsedFuel, [System.Globalization.NumberStyles]::Float, $inv, [ref]$fu) -or $fu -le 0) { continue }
      [void][double]::TryParse([string]$r.lastLapUsedEnergy, [System.Globalization.NumberStyles]::Float, $inv, [ref]$en)
      $rows += ,@($t, $fu, $en)
    }
  } catch { return '{"n":0}' }
  if ($rows.Count -lt 3) { return '{"n":0}' }
  $best = ($rows | ForEach-Object { $_[0] } | Measure-Object -Minimum).Minimum
  $clean = @($rows | Where-Object { $_[0] -le $best * 1.07 })
  if ($clean.Count -lt 3) { return '{"n":0}' }
  $fuel = Median ($clean | ForEach-Object { $_[1] })
  $pace = Median ($clean | ForEach-Object { $_[0] })
  $ens = @($clean | ForEach-Object { $_[2] } | Where-Object { $_ -gt 0 })
  $veReal = $ens.Count -ge 3 -and (($ens | Measure-Object -Maximum).Maximum - ($ens | Measure-Object -Minimum).Minimum) -gt 0.01   # a fixed 3.33 means no energy data
  $ve = if ($veReal) { (Median $ens).ToString('0.000', $inv) } else { 'null' }
  return '{"n":' + $clean.Count + ',"fuel":' + $fuel.ToString('0.000', $inv) + ',"pace":' + $pace.ToString('0.000', $inv) + ',"ve":' + $ve +
    ',"form":null,"lap1":null,"car":"","from":"TinyPedal history","cond":"' + $(if ($wetNow -gt 0.1) { 'different' } else { 'match' }) +
    '","wetData":false,"wetNow":' + $(if ($wetNow -gt 0.1) { 'true' } else { 'false' }) + '}'
}
function Get-WeekendJson($trk, $cls, $wetQ) {
  if (-not $trk -or -not (Test-Path $logDir)) { return '{"n":0}' }
  $car = $script:LG.car; $since = (Get-Date).AddHours(-30)
  $all = New-Object System.Collections.ArrayList
  foreach ($f in @(Get-ChildItem -LiteralPath $logDir -Filter '*.csv' -ErrorAction SilentlyContinue | Where-Object { $_.LastWriteTime -gt $since })) {
    try { foreach ($r in (Import-Csv -LiteralPath $f.FullName)) { if ($r.track -eq $trk -and (-not $cls -or $r.class -eq $cls)) { [void]$all.Add($r) } } } catch {}
  }
  $mine = @($all | Where-Object { $car -and $_.car -eq $car })
  $rows = if (@($mine | Where-Object { $_.event -eq 'lap' -and $_.fuel_used_L -ne '' }).Count -gt 0) { $mine } else { @($all) }
  $d = { param($x) $v = 0.0; if ([double]::TryParse([string]$x, [System.Globalization.NumberStyles]::Float, $inv, [ref]$v)) { $v } else { $null } }
  $laps = @($rows | Where-Object { $_.event -eq 'lap' -and $_.pit -eq '0' -and $_.refuelled -eq '0' -and [int]$_.lap -ge 2 -and $_.fuel_used_L -ne '' -and $_.lap_time -ne '' })
  if ($laps.Count -eq 0) {
    $w0 = 0.0; [void][double]::TryParse([string]$wetQ, [System.Globalization.NumberStyles]::Float, $inv, [ref]$w0)
    return (Get-TpWeekendJson $trk $cls $w0)
  }
  # Track conditions: laps from a track as wet as now (within 10% wetness) when there are any. Logs from before
  # wetness was recorded count as dry.
  $wetNow = 0.0; [void][double]::TryParse([string]$wetQ, [System.Globalization.NumberStyles]::Float, $inv, [ref]$wetNow)
  $wetOf = { param($r) $v = 0.0; if ($r.PSObject.Properties['wet'] -and [double]::TryParse([string]$r.wet, [System.Globalization.NumberStyles]::Float, $inv, [ref]$v)) { $v } else { 0.0 } }
  $same = @($laps | Where-Object { [math]::Abs((& $wetOf $_) - $wetNow) -le 0.1 })
  $cond = 'match'
  if ($same.Count -gt 0) { $laps = $same } else { $cond = 'different' }
  $wetData = (Median ($laps | ForEach-Object { & $wetOf $_ })) -gt 0.1
  $best = ($laps | ForEach-Object { & $d $_.lap_time } | Measure-Object -Minimum).Minimum
  $clean = @($laps | Where-Object { (& $d $_.lap_time) -le $best * 1.07 })
  $fu = Median ($clean | ForEach-Object { & $d $_.fuel_used_L })
  $veL = @($clean | Where-Object { $_.ve_used_pct -ne '' } | ForEach-Object { & $d $_.ve_used_pct })
  $ve = Median $veL
  # Fuel ratio (litres per 1% energy) as total fuel / total energy over the laps whose own ratio is within 3% of
  # the median one: a lap with an odd fuel reading (the first lap after leaving the pits: 0.73 when the others
  # were 0.79-0.81) is left out. The fuel per lap then follows from it, so fuel / energy gives this same ratio
  # everywhere (planner, live panel, dashboard).
  $ratio = $null
  $rl = @($clean | Where-Object { $_.ve_used_pct -ne '' -and (& $d $_.ve_used_pct) -gt 0 -and (& $d $_.fuel_used_L) -gt 0 })
  if ($rl.Count -ge 2) {
    $rm = Median ($rl | ForEach-Object { (& $d $_.fuel_used_L) / (& $d $_.ve_used_pct) })
    $ok = @($rl | Where-Object { [math]::Abs((& $d $_.fuel_used_L) / (& $d $_.ve_used_pct) / $rm - 1) -le 0.03 })
    if ($ok.Count -ge 2) {
      $sf = ($ok | ForEach-Object { & $d $_.fuel_used_L } | Measure-Object -Sum).Sum
      $sv = ($ok | ForEach-Object { & $d $_.ve_used_pct } | Measure-Object -Sum).Sum
      if ($sv -gt 0) { $ratio = $sf / $sv }
    }
  }
  if ($ratio -ne $null -and $ve -ne $null) { $fu = $ve * $ratio }
  $pace = Median ($clean | ForEach-Object { & $d $_.lap_time })
  $form = @($rows | Where-Object { $_.event -eq 'green' -and $_.fuel_used_L -ne '' } | ForEach-Object { & $d $_.fuel_used_L })
  $l1 = @($rows | Where-Object { $_.event -eq 'lap' -and $_.lap -eq '1' -and $_.session -match 'RACE' -and $_.pit -eq '0' -and $_.fuel_used_L -ne '' } | ForEach-Object { (& $d $_.fuel_used_L) - $fu })
  $sess = @($clean | ForEach-Object { $_.session } | Group-Object | ForEach-Object { $_.Name + ' ' + $_.Count }) -join ', '
  $j = '{"n":' + $clean.Count + ',"fuel":' + $fu.ToString('0.000', $inv) + ',"pace":' + $pace.ToString('0.000', $inv) +
    ',"ve":' + $(if ($ve -ne $null -and $veL.Count -ge [math]::Ceiling($clean.Count / 2)) { $ve.ToString('0.000', $inv) } else { 'null' }) +
    ',"form":' + $(if ($form.Count) { ($form | Measure-Object -Average).Average.ToString('0.000', $inv) } else { 'null' }) +
    ',"ratio":' + $(if ($ratio -ne $null) { $ratio.ToString('0.0000', $inv) } else { 'null' }) +
    ',"lap1":' + $(if ($l1.Count) { ($l1 | Measure-Object -Average).Average.ToString('0.000', $inv) } else { 'null' }) +
    ',"car":' + (Json-Str $(if ($mine.Count) { $car } else { '' })) + ',"from":' + (Json-Str $sess) +
    ',"cond":"' + $cond + '","wetData":' + $(if ($wetData) { 'true' } else { 'false' }) + ',"wetNow":' + $(if ($wetNow -gt 0.1) { 'true' } else { 'false' }) + '}'
  return $j
}
function Poll-Log {
  $L = $script:LG
  if (((Get-Date) - $L.lastPoll).TotalMilliseconds -lt 900) { return }
  $L.lastPoll = Get-Date
  $si = Get-GameJson '/rest/watch/sessionInfo'
  if (-not $si) { return }
  $ph = [int]$si.gamePhase
  if ($ph -lt 3 -or $ph -gt 8) { return }
  $st = Get-GameJson '/rest/watch/standings'
  if (-not $st) { return }
  $me = $null; foreach ($c in $st) { if ($c.player) { $me = $c; break } }
  if (-not $me) { return }
  $key = [string]$si.session + '|' + $si.trackName + '|' + $si.maxTime + '|' + $me.driverName
  $lc = [int]$me.lapsCompleted
  if ($L.key -ne $key -or $lc -lt $L.lc) {
    # New session (or a restart): new file.
    $L.key = $key; $L.lc = $lc; $L.lineFuel = $null; $L.lineVe = $null; $L.pit = $false; $L.refuel = $false
    $L.lastF = $null; $L.formF = $null; $L.greenDone = ($ph -ge 5 -and $lc -gt 0); $L.finDone = $false; $L.maxFuel = 0.0
    $L.car = Get-CarName; if (-not $L.car) { $L.car = [string]$me.vehicleFilename }
    try {
      if (-not (Test-Path $logDir)) { New-Item -ItemType Directory -Path $logDir | Out-Null }
      $safe = ([string]$si.trackName -replace '[\\/:*?"<>|]', '') + ' ' + $si.session
      $L.file = Join-Path $logDir ((Get-Date -Format 'yyyy-MM-dd HHmm') + ' ' + $safe + '.csv')
      if (-not (Test-Path -LiteralPath $L.file)) { $logCols | Set-Content -LiteralPath $L.file -Encoding UTF8 }
    } catch { $L.file = $null }
  }
  # Fuel: the garage screen has exact litres (the standings round to 1/255 of the tank).
  $rr = $null
  $needExact = ($lc -gt $L.lc) -or ($ph -eq 3 -and $L.formF -eq $null) -or ($ph -ge 5 -and -not $L.greenDone) -or ($L.maxFuel -le 0)
  if ($needExact) { $rr = Get-GameJson '/rest/garage/UIScreen/RepairAndRefuel' }
  if ($rr -and $rr.fuelInfo -and [double]$rr.fuelInfo.maxFuel -gt 0) { $L.maxFuel = [double]$rr.fuelInfo.maxFuel }
  $fuel = if ($rr -and $rr.fuelInfo -and [double]$rr.fuelInfo.maxFuel -gt 0) { [double]$rr.fuelInfo.currentFuel } elseif ($L.maxFuel -gt 0) { [double]$me.fuelFraction * $L.maxFuel } else { $null }
  $ve = if ([double]$me.veFraction -gt 0) { [double]$me.veFraction * 100 } else { $null }
  # Pit lane and refuelling during this lap.
  # Only time in the pit lane counts: a stop that is just requested (REQUEST) is still a normal lap.
  $psNow = [string]$me.pitState
  if ($psNow -eq 'ENTERING' -or $psNow -eq 'STOPPED' -or $psNow -eq 'EXITING' -or $me.pitting -or $me.inGarageStall) { $L.pit = $true }
  if ($fuel -ne $null -and $L.lastF -ne $null -and $fuel -gt $L.lastF + 0.5) { $L.refuel = $true }
  if ($fuel -ne $null) { $L.lastF = $fuel }
  # Pit requested and car stopped in the box: a row each, with what the dashboard was showing then.
  $ps = [string]$me.pitState
  if ($ps -ne $L.lastPs) {
    if ($ps -eq 'REQUEST') { Write-LogRow 'pit_request' $si $me $st $fuel $null $ve $null }
    if ($ps -eq 'STOPPED') { Write-LogRow 'pit_stopped' $si $me $st $fuel $null $ve $null }
    if ($ps -eq 'EXITING' -and $L.lastPs -eq 'STOPPED') { Write-LogRow 'pit_released' $si $me $st $fuel $null $ve $null }
    $L.lastPs = $ps
  }
  $isRace = [string]$si.session -match 'RACE'
  if ($isRace -and $ph -eq 3 -and $L.formF -eq $null -and $fuel -ne $null) {
    $L.formF = $fuel; Write-LogRow 'formation' $si $me $st $fuel $null $ve $null
  }
  if ($isRace -and $ph -ge 5 -and -not $L.greenDone) {
    $L.greenDone = $true
    $u = if ($L.formF -ne $null -and $fuel -ne $null) { $L.formF - $fuel } else { $null }
    Write-LogRow 'green' $si $me $st $fuel $u $ve $null
    $L.lineFuel = $fuel; $L.lineVe = $ve; $L.pit = $false; $L.refuel = $false
  }
  if ($lc -gt $L.lc) {
    # Polled about once a second, so the car is already a little past the line: add back what it used since.
    $tin = [double]$me.timeIntoLap; $llt = [double]$me.lastLapTime
    if ($fuel -ne $null -and $L.lineFuel -ne $null -and $llt -gt 0 -and $tin -gt 0 -and $tin -lt 5 -and $fuel -lt $L.lineFuel) {
      $fuel = $fuel + ($L.lineFuel - $fuel) * $tin / ($llt + $tin)
    }
    if ($ve -ne $null -and $L.lineVe -ne $null -and $llt -gt 0 -and $tin -gt 0 -and $tin -lt 5 -and $ve -lt $L.lineVe) {
      $ve = $ve + ($L.lineVe - $ve) * $tin / ($llt + $tin)
    }
    $used = $null; $veUsed = $null
    if (-not $L.pit -and -not $L.refuel -and $L.lineFuel -ne $null -and $fuel -ne $null -and $lc -eq $L.lc + 1) { $used = $L.lineFuel - $fuel }
    if (-not $L.pit -and $L.lineVe -ne $null -and $ve -ne $null -and $lc -eq $L.lc + 1) { $veUsed = $L.lineVe - $ve }
    Write-LogRow 'lap' $si $me $st $fuel $used $ve $veUsed
    $L.lc = $lc; $L.lineFuel = $fuel; $L.lineVe = $ve; $L.pit = $false; $L.refuel = $false
  }
  $fs = [string]$me.finishStatus
  if (-not $L.finDone -and ($fs -match 'FINISH' -or $fs -eq '1')) {
    $L.finDone = $true
    Write-LogRow 'finish' $si $me $st $fuel $null $ve $null
  }
}

# Keep a proper Windows shortcut (with the fuel pump icon) next to this helper, for pinning to the taskbar.
function Update-Shortcut {
  try {
    $lnk = Join-Path $root 'Pit Wall.lnk'
    $ps = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
    $cmdArgs = '-NoProfile -ExecutionPolicy Bypass -WindowStyle Minimized -File "' + (Join-Path $root 'lmu-fuel-helper.ps1') + '"'
    $ico = Join-Path $root 'pit-wall.ico'
    $sh = New-Object -ComObject WScript.Shell
    $sc = $null
    try { $sc = $sh.CreateShortcut($lnk); [void]$sc.TargetPath } catch { $sc = $null }
    if (-not $sc) { Remove-Item -LiteralPath $lnk -Force -ErrorAction SilentlyContinue; $sc = $sh.CreateShortcut($lnk) }
    if ($sc.TargetPath -ne $ps -or $sc.Arguments -ne $cmdArgs -or $sc.IconLocation -ne "$ico,0") {
      $sc.TargetPath = $ps; $sc.Arguments = $cmdArgs; $sc.WorkingDirectory = $root
      $sc.IconLocation = "$ico,0"; $sc.Description = 'Pit Wall'; $sc.WindowStyle = 7
      $sc.Save()
    }
  } catch {}
}
if (-not $WithGame) { Update-Shortcut }
Update-PitFromLog

# An older copy of this helper still running (started before this file was last updated) is stopped, so an
# update takes over without closing LMU or the old window first.
try {
  $self = (Get-Item -LiteralPath $MyInvocation.MyCommand.Path).LastWriteTime
  $old = @(Get-CimInstance Win32_Process -ErrorAction Stop | Where-Object {
    ($_.Name -eq 'powershell.exe' -or $_.Name -eq 'pwsh.exe') -and $_.ProcessId -ne $PID -and
    $_.CommandLine -like '*lmu-fuel-helper.ps1*' -and $_.CreationDate -lt $self })
  foreach ($o in $old) { Stop-Process -Id $o.ProcessId -Force -ErrorAction SilentlyContinue }
  if ($old.Count) { Start-Sleep -Milliseconds 800 }
} catch {}

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$port/")
try {
  $listener.Start()
} catch {
  if ($WithGame) { exit 0 }      # already running: nothing to do
  # Already running (for example started together with LMU): just open the strategy page.
  try {
    $w = [System.Net.HttpWebRequest]::Create("http://localhost:$port/history/list"); $w.Timeout = 2000; $w.Proxy = $null
    $w.GetResponse().Close()
    Start-Process "http://localhost:$port/"
    exit 0
  } catch {}
  Write-Host "Could not start on port $port. Is the helper already running?" -ForegroundColor Yellow
  Write-Host $_.Exception.Message
  Read-Host 'Press Enter to close'
  exit 1
}

Write-Host "Pit Wall is running at http://localhost:$port/"
Write-Host ('LMU results folder: ' + $(if ($resultsDir) { $resultsDir } else { 'not found (set it at the top of this file)' }))
Write-Host ('TinyPedal consumption folder: ' + $(if ($tpDir) { $tpDir } else { 'not found (set it at the top of this file)' }))
Write-Host 'Keep this window open while you race. Close it to stop.'
if (-not $WithGame) { Start-Process "http://localhost:$port/" }

# Started with the game: close once LMU's data service has been gone for a minute
# (or never appeared within ten minutes of starting).
$started = Get-Date; $gameSeen = $false; $gameLast = Get-Date; $gameCheck = [datetime]::MinValue
function Test-Game {
  try {
    $w = [System.Net.HttpWebRequest]::Create($game + '/rest/watch/sessionInfo'); $w.Timeout = 1500; $w.Proxy = $null; $w.KeepAlive = $false
    $w.GetResponse().Close(); return $true
  } catch [System.Net.WebException] {
    $ok = $_.Exception.Response -ne $null        # an error answer still means LMU is running
    if ($ok) { try { $_.Exception.Response.Close() } catch {} }
    return $ok
  } catch { return $false }
}

while ($listener.IsListening) {
  try { Poll-Log } catch {}
  $pending = $listener.GetContextAsync()
  while (-not $pending.Wait(1000)) {
    try { Poll-Log } catch {}
    if ($WithGame -and ((Get-Date) - $gameCheck).TotalSeconds -ge 15) {
      $gameCheck = Get-Date
      if (Test-Game) { $gameSeen = $true; $gameLast = Get-Date }
      elseif (($gameSeen -and ((Get-Date) - $gameLast).TotalSeconds -gt 60) -or (-not $gameSeen -and ((Get-Date) - $started).TotalMinutes -gt 10)) {
        $listener.Stop(); exit 0
      }
    }
  }
  $ctx = $pending.Result
  $req = $ctx.Request
  $res = $ctx.Response
  try {
    $path = $req.Url.AbsolutePath
    $qs = Get-Query $req.RawUrl
    $bytes = $null
    if ($req.HttpMethod -ne 'GET') {
      $res.StatusCode = 405
    } elseif ($path -eq '/' -or $path -eq '/index.html') {
      $bytes = [System.IO.File]::ReadAllBytes($page)
      $res.ContentType = 'text/html; charset=utf-8'
    } elseif ($allowed -contains $path) {
      $bytes = Invoke-Game $path 3000
      if ($bytes -eq $null) { $res.StatusCode = 502 }
      $res.ContentType = 'application/json; charset=utf-8'
    } elseif ($path -eq '/simhub/tptracks') {
      $bytes = [System.Text.Encoding]::UTF8.GetBytes((Get-TpTracksJson))
      $res.ContentType = 'application/json; charset=utf-8'
    } elseif ($path -eq '/simhub/best') {
      $bytes = [System.Text.Encoding]::UTF8.GetBytes((Get-BestJson $qs['trk'] $qs['veh'] $qs['car']))
      $res.ContentType = 'application/json; charset=utf-8'
    } elseif ($path -eq '/simhub/pitextras') {
      $bytes = [System.Text.Encoding]::UTF8.GetBytes((Get-PitJson))
      $res.ContentType = 'application/json; charset=utf-8'
    } elseif ($path -eq '/simhub/weekend') {
      $bytes = [System.Text.Encoding]::UTF8.GetBytes((Get-WeekendJson $qs['trk'] $qs['cls'] $qs['wet']))
      $res.ContentType = 'application/json; charset=utf-8'
    } elseif ($path -eq '/simhub/pred') {
      $bytes = [System.Text.Encoding]::UTF8.GetBytes((Set-Pred $qs))
      $res.ContentType = 'application/json; charset=utf-8'
    } elseif ($path -eq '/simhub/pitextra') {
      $bytes = [System.Text.Encoding]::UTF8.GetBytes((Set-PitExtra $qs))
      $res.ContentType = 'application/json; charset=utf-8'
    } elseif ($path -eq '/history/list') {
      $json = '{"resultsDir":' + $(if ($resultsDir) { 'true' } else { 'false' }) + ',"tpDir":' + $(if ($tpDir) { 'true' } else { 'false' }) +
        ',"results":' + (File-List $resultsDir $resultsPattern) + ',"tp":' + (File-List $tpDir $tpPattern) + '}'
      $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
      $res.ContentType = 'application/json; charset=utf-8'
    } elseif ($path -eq '/history/file') {
      # Only a plain file name from one of the two folders, never a path.
      $kind = $qs['k']; $name = $qs['n']
      $dir = $null
      if ($kind -eq 'r' -and $name -match $resultsPattern) { $dir = $resultsDir }
      if ($kind -eq 't' -and $name -match $tpPattern) { $dir = $tpDir }
      $file = if ($dir) { Join-Path $dir $name } else { $null }
      if ($file -and (Test-Path -LiteralPath $file -PathType Leaf)) {
        $bytes = [System.IO.File]::ReadAllBytes($file)
        $res.ContentType = 'text/plain; charset=utf-8'
      } else {
        $res.StatusCode = 404
      }
    } else {
      $res.StatusCode = 404
    }
    $res.Headers.Add('Cache-Control', 'no-store')
    if ($bytes -ne $null) {
      $res.ContentLength64 = $bytes.Length
      $res.OutputStream.Write($bytes, 0, $bytes.Length)
    }
  } catch {
    try { $res.StatusCode = 502 } catch {}
  } finally {
    try { $res.Close() } catch {}
  }
}
