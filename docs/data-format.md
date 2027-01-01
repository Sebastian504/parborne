# Parborne data files

This page describes the two files in which Parborne hands you your data. It is written so that a person or an AI agent can use it without reading the source code. Its address is `https://app.parborne.com/data-format.md`.

| File                               | Made by                                | `format`           | Holds                                 |
| ---------------------------------- | -------------------------------------- | ------------------ | ------------------------------------- |
| `parborne-backup-YYYY-MM-DD.json`  | **☰ → Backup data → Download backup** | `parborne-backup`  | What the app keeps in one browser     |
| `parborne-account-YYYY-MM-DD.json` | **☰ → Account → Download my data**    | `parborne-account` | What the server holds about one rider |

Both hold health and weight data.

## Conventions

- Both files are UTF-8 JSON.
- **Units:** power in watts (W), heart rate in beats per minute (bpm), cadence in revolutions per minute (rpm), mass in kilograms (kg), distance and altitude in metres (m), speed in metres per second (m/s), and durations in seconds (s), unless a field says otherwise.
- **Times** are written in one of two ways. A number is **Unix milliseconds** (milliseconds since January 1, 1970, UTC). A string is **ISO 8601**, such as `2026-12-27T18:30:00.000Z`. A few `date` strings are a day only, `YYYY-MM-DD`.
- **Missing values:** a field that is left out, or is `null`, has no value. It is never zero. In a series of one value per second, `null` means that the device sent nothing in that second.

## Working out best efforts

The best power over a duration of N seconds is the highest average of N consecutive values of a ride's power, taken once per second. A `null` counts as 0 W.

- In a **backup**, the values are `history[].samples[].power`, about one sample per second of riding. Pauses leave no samples.
- In an **account export**, `uploads[].efforts` holds the server's best efforts of each upload, each with its `seconds` and `watts`. A course race also has the full series in `uploads[].recording.power`.

A rider's best 20-minute power is the highest value for N = 1200 over all rides. Where `efforts` has an entry with `seconds` 1200, that is the value for that upload. The server only lists efforts of 180, 420, 720, and 1200 s, and of a race also its whole length.

## Account export

| Field            | Meaning                                                                 |
| ---------------- | ----------------------------------------------------------------------- |
| `format`         | `parborne-account`                                                      |
| `version`        | 1                                                                       |
| `made`           | When the file was made (ISO)                                            |
| `describedAt`    | The address of this description                                         |
| `account`        | See below                                                               |
| `passkeys`       | A list, see below                                                       |
| `signIns`        | `sessions` and `log`, see below                                         |
| `uploads`        | A list with one entry for each upload                                   |
| `deletedUploads` | Ride IDs of uploads you deleted. The server keeps nothing else of them. |

Records that the companies running the server (Supabase) and sending the e-mails (Scaleway) keep for themselves are not in the file.

### `account`

| Field         | Meaning                                           |
| ------------- | ------------------------------------------------- |
| `id`          | The account's ID                                  |
| `email`       | The e-mail address                                |
| `signedUp`    | When the account was made (ISO)                   |
| `lastSignIn`  | The last sign-in (ISO)                            |
| `displayName` | The name on the boards; `null` if none was picked |
| `nameSince`   | When the first display name was picked (ISO)      |

### `passkeys`

| Field       | Meaning                                                              |
| ----------- | -------------------------------------------------------------------- |
| `name`      | As the server names it, after the kind of device or password manager |
| `publicKey` | The public key, in base64                                            |
| `created`   | When it was added (ISO)                                              |
| `lastUsed`  | When it last signed you in (ISO)                                     |

### `signIns.sessions`

One entry for each browser still signed in.

| Field       | Meaning                                 |
| ----------- | --------------------------------------- |
| `created`   | When it signed in (ISO)                 |
| `updated`   | When the session last changed (ISO)     |
| `refreshed` | When the sign-in was last renewed (ISO) |
| `ip`        | The IP address                          |
| `browser`   | The browser's user agent text           |

### `signIns.log`

The server's log of what was done with the account.

| Field        | Meaning                                                                            |
| ------------ | ---------------------------------------------------------------------------------- |
| `at`         | When (ISO)                                                                         |
| `ip`         | The IP address                                                                     |
| `action`     | What, such as `login` or `logout`                                                  |
| `logType`    | The server's group for the action                                                  |
| `actorId`    | The ID of the account that did it                                                  |
| `actorEmail` | Its e-mail address                                                                 |
| `details`    | More about the action. Its fields are Supabase's and differ from action to action. |

### `uploads`

The names are those of the server's database. Times (`seconds`, `par`) are in seconds.

| Field             | Meaning                                                                                                                                                               |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rider`           | Your account's ID                                                                                                                                                     |
| `ride_id`         | The ride's ID, the same as in a backup. A test effort has `:short` or `:long` after it.                                                                               |
| `kind`            | `race`, `short` or `long` (a calibration race, or a test effort in its place), or `ride` (any other ride)                                                             |
| `route`           | The course's ID, such as `builtin:montreal` or `builtin:short-test`; `test` for a test effort; `ride` for another ride                                                |
| `course`          | A fingerprint of the course's road and wind; empty without a course                                                                                                   |
| `ridden_at`       | When it was started, or for a test effort when it ended (ISO)                                                                                                         |
| `seconds`         | The time, or the length, as the server worked it out                                                                                                                  |
| `claimed_seconds` | The same as the app sent it                                                                                                                                           |
| `efforts`         | The best efforts: each with `seconds`, `watts` (average), and sometimes `raises` (`cp` or `wprime`: which figure it raises)                                           |
| `par`             | The par time, s; only for a scored race                                                                                                                               |
| `score`           | (time − par) / par; negative is better than par                                                                                                                       |
| `share`           | The steady power of the race time as a share of what your figures allow for that time                                                                                 |
| `equivalent`      | The steady power that gives the race time, W                                                                                                                          |
| `cp`              | Your threshold power (critical power) at the race, W                                                                                                                  |
| `wprime_kj`       | Your W′ at the race, kJ                                                                                                                                               |
| `par_version`     | The version of the par formula                                                                                                                                        |
| `unofficial`      | Why the score does not rank: `provisional` (the figures had declined too long ago) or `far` (far under par)                                                           |
| `model`           | The version of the speed model                                                                                                                                        |
| `rider_mass`      | Your mass, kg                                                                                                                                                         |
| `bike`            | `normal`, `tt`, `climb`, `omafiets`, or `old-standard` (before bike types)                                                                                            |
| `bike_mass`       | The bike's mass, kg                                                                                                                                                   |
| `cda`             | The drag area CdA used, m²                                                                                                                                            |
| `crr`             | The coefficient of rolling resistance used                                                                                                                            |
| `raised`          | This upload raised your threshold power on the server                                                                                                                 |
| `recording`       | Only for a course race or calibration race: `power` (W) and `heartRate` (bpm), one value per second; `heartRate` is left out without consent                          |
| `trace`           | Only for a course race or calibration race: the position on the course in whole metres for every second of race time. Worked out from the recording; it holds no date |
| `par_times`       | Only for a scored race: your par at every 25 m step of the course and at its end, s                                                                                   |
| `uploaded_at`     | When the server received it (ISO)                                                                                                                                     |

## Backup

| Field          | Meaning                                                                 |
| -------------- | ----------------------------------------------------------------------- |
| `format`       | `parborne-backup`                                                       |
| `version`      | 1                                                                       |
| `made`         | When the file was made (ISO)                                            |
| `describedAt`  | The address of this description; absent in older files                  |
| `local`        | Settings and libraries: an object of **strings**, see [`local`](#local) |
| `history`      | The rides, newest first                                                 |
| `races`        | Your times on routes                                                    |
| `board`        | Your scored races                                                       |
| `calibrations` | Your calibration races                                                  |

### `history`: a ride

| Field         | Meaning                                                                                                                                                                                                                                              |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`          | The ride's ID                                                                                                                                                                                                                                        |
| `startedAt`   | Start (Unix ms)                                                                                                                                                                                                                                      |
| `endedAt`     | End (Unix ms)                                                                                                                                                                                                                                        |
| `status`      | `stopped`; anything else is an interrupted ride                                                                                                                                                                                                      |
| `samples`     | About one per second of riding, see below                                                                                                                                                                                                            |
| `events`      | Each with `t` (Unix ms) and `type` (`start` or `stop`, the latter also for a pause)                                                                                                                                                                  |
| `workout`     | The workout ridden: `resolved` (a [workout](#workouts-and-routes) with all numbers filled in), `values` (the parameter values by parameter ID), `skips` (timer seconds at which a step was skipped), and `origin` (`link` for one from a coach link) |
| `route`       | The route ridden, see below                                                                                                                                                                                                                          |
| `ftpResults`  | Results of maximum-effort steps, see below                                                                                                                                                                                                           |
| `zones`       | The zones at Start: `power` (6 boundaries, % of threshold power), `hr` (4 boundaries, % of maximum heart rate), `ftp` (W), and `maxHr` (bpm)                                                                                                         |
| `ability`     | Your figures at Start: `cp` (W), `wprimeKj` (kJ), and `state` (`entered`, `measured`, or `provisional`)                                                                                                                                              |
| `standing`    | Where you stood at Start: `state` (`none`, `entered`, `measured`, or `provisional`), `watts`, `wprime` (kJ), `peak` (highest measured threshold power), and `last` (the last measured one)                                                           |
| `calibration` | A calibration race: `kind` (`short` or `long`), `course` (its ID), `targetW` (suggested power), and `result`, see below                                                                                                                              |
| `scored`      | A scored race: `course` (its ID), `bestGhost` (ID of the board entry raced as your best), and `result`, see below                                                                                                                                    |
| `gearPreset`  | Gears of this ride only                                                                                                                                                                                                                              |
| `bike`        | The bike ridden                                                                                                                                                                                                                                      |
| `omaRatio`    | The ratio of the omafiets' one gear                                                                                                                                                                                                                  |
| `gearing`     | `physical` for the bike's own gears; absent for virtual gears                                                                                                                                                                                        |
| `zoneRide`    | A zone ride, see below                                                                                                                                                                                                                               |

**`samples`:** `t` (Unix ms), `power` (W), `cadence` (rpm), `heartRate` (bpm), `speed` (virtual speed, m/s), `distance` (virtual distance since Start, m), `gear` (virtual gear number), `bailOut` (bail-out step, 1 to 3), `gradient` (the road's, as a fraction: 0.05 is 5 %), `target` (target power, W), `neutral` (`true` in a neutral zone, which counts in no average), and, on a route, `altitude` (m), `lat`, and `lon` (degrees).

**`route`:** `file` (the [route](#workouts-and-routes)), `difficulty` (percent), `eased` (the difficulty was below 100 % at some time), `skipped` (metres skipped), `gaps` (each with `from` and `to` in route metres, `at`, the number of samples before the skip, and `rise`, m), `passes` (neutral zones run into), `passing` (the last is not finished), and `race`.

**`passes`:** `from` and `to` (route metres), `seconds` (the fixed time it takes), `over` (metres past `from` at the last sample before), `t` (Unix ms), `speed` (m/s), `at` (number of samples before), and `rise` (m).

**`route.race`:** the ride against the clock: `course` (fingerprint), `startedAt` (Unix ms), `seconds` (race time), `trace` (route position in metres for every second), `leftOut` (neutral seconds), `limit` (the time a race by time ends at, s), `trainers` (Bluetooth names), `joules` and `powerS` (work and the seconds with power, for the average), `beats` and `heartS` (the same for heart rate), `skipped`, `calibrated` (a calibration ride set the gradient during it), `ghost` (ID of the time raced), `setup` (`riderMass`, `bike`, `bikeMass`, `cda`, `crr`), and `rank`.

**`zoneRide`:** `zone` (1 to 5), `low` (the first watt of the zone; absent for Z1), `high` (the last), `table` (the 24 gear ratios of the ride, with virtual gears), and `ownTable` (`true` when that table was made for this ride, in place of yours).

**`ftpResults`:** `kind` (`ftp`, `ramp`, or `cp`; absent means `ftp`), `name`, `seconds` (ridden), `plannedSeconds`, `avg` (W), `max` (W), `best60` (best minute, W), `estimate` (estimated threshold power, W), and `cpWatts` (the power stored as a test effort).

**`calibration.result`:** `why` (why it does not count), `seconds`, `watts` (average), `metres` (distance covered), `now` and `was` (threshold power after and before, W), `measured`, `kept` (an earlier, stronger effort stands, W), and `problem`.

**`scored.result`:** `why`, `seconds`, `par` (s), `unofficial` (`entered`, `provisional`, or `far`), `place` (on your board), `fieldPlace` and `fieldSize` (your place among the ghosts of other riders and you, and how many that was), and `effort` (`seconds` and `watts` of the race as an effort).

### `races`: your times on routes

`id` (the ride's ID), `course` (fingerprint of road and wind), `model` (version of the speed model), `date` (Unix ms), `seconds`, `power` (average, W), `heartRate` (average, bpm), `trainers`, `riderMass`, `bike`, `bikeMass`, `cda`, `crr`, `trace` (route position in metres for every second), and `zone` (the power zone of a zone ride).

### `board`: your scored races

`id`, `course` (fingerprint), `route` (course ID), `name`, `date` (Unix ms), `seconds`, `par` (s), `score` ((time − par) / par), `equivalent` (W), `share`, `power` (average, W), `model`, `parVersion`, `cp` (W), `wprimeKj` (kJ), `unofficial`, `riderMass`, `bike`, `bikeMass`, `cda`, `crr`, `trace`, `recording` (`power` and `heartRate`, one value per second), `step` (m), `length` (m), and `parTimes` (par at every `step` of the course and at its end, s).

### `calibrations`: your calibration races

`id`, `course`, `route`, `date` (Unix ms), `seconds`, `model`, `riderMass`, `bike`, `bikeMass`, `cda`, `crr`, and `recording` (`power` and `heartRate`, one value per second).

### `local`

Each key starts with `trainer-app.`, and each value is a **string**. Parse it as JSON, except for the values marked as plain text. A key is absent when nothing was kept.

| Key                             | Content                                                                                                                                                                                                         |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `trainer-app.settings`          | [Settings](#settings)                                                                                                                                                                                           |
| `trainer-app.profile`           | [Power profile](#power-profile)                                                                                                                                                                                 |
| `trainer-app.ftp`               | From old versions: `watts` and `testedAt` (ISO)                                                                                                                                                                 |
| `trainer-app.trainers`          | `profiles`, by the trainer's Bluetooth name, each with `trainerMass` (kg), `manufacturer`, `model`, `firmware`, `maxGradient` (`pct`, percent, and `atLeast`), and `testedAt` (Unix ms); and `initialMass` (kg) |
| `trainer-app.workouts`          | Imported workouts: each with `id` and `source` (a [workout](#workouts-and-routes))                                                                                                                              |
| `trainer-app.workout-values`    | Last-used parameter values: by workout ID, then by parameter ID                                                                                                                                                 |
| `trainer-app.favorites`         | IDs of favourite workouts                                                                                                                                                                                       |
| `trainer-app.last-ridden`       | By workout ID, when it was last started (Unix ms)                                                                                                                                                               |
| `trainer-app.routes`            | Imported routes: each with `id` and `file` (a [route](#workouts-and-routes))                                                                                                                                    |
| `trainer-app.route-favorites`   | IDs of favourite routes                                                                                                                                                                                         |
| `trainer-app.route-last-ridden` | By route ID, when it was last started (Unix ms)                                                                                                                                                                 |
| `trainer-app.difficulty`        | Route difficulty, percent                                                                                                                                                                                       |
| `trainer-app.route-effort`      | The effort chosen for routes: `easy`, `steady`, and so on                                                                                                                                                       |
| `trainer-app.getready`          | The first steps on the home screen: `show` (`box`, `line`, or `hidden`), `trainer` (one has connected), and `keys` (the keyboard help was seen)                                                                 |
| `trainer-app.overview-camera`   | The route map's view: `step` (zoom step), `cx`, `cy` (centre, 0 to 1 across the world map), and `back` (the view to return to)                                                                                  |
| `trainer-app.onboarded`         | `1` once the welcome dialog was seen                                                                                                                                                                            |
| `trainer-app.route-view`        | Plain text: `list` or `map`                                                                                                                                                                                     |
| `trainer-app.race-view`         | Plain text: `list` or `map`                                                                                                                                                                                     |
| `trainer-app.map-view`          | Plain text: `follow` or `whole`                                                                                                                                                                                 |
| `trainer-app.focus`             | Plain text: `ride` or `climb`                                                                                                                                                                                   |

### Settings

| Field                                                                                                                                                         | Meaning                                                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `gearing`                                                                                                                                                     | `virtual` or `physical`                                              |
| `chainring`, `cog`                                                                                                                                            | Teeth of the bike's gear in use on the trainer                       |
| `riderMass`, `trainerMass`                                                                                                                                    | kg                                                                   |
| `gearPreset`                                                                                                                                                  | The set of virtual gears                                             |
| `autoPause`, `reminders`, `parborneShifters`, `ghost`, `aheadGhost`, `behindGhost`, `yourGhost`, `parGhost`, `mapBackground`, `hideEmptyFields`, `nextTarget` | On or off                                                            |
| `historyWindowMin`                                                                                                                                            | Length of the small graphs, minutes                                  |
| `fields`                                                                                                                                                      | The ride fields in order, each with `id` and `on`                    |
| `fieldSize`                                                                                                                                                   | `small`, `medium`, or `large`                                        |
| `rideZone`                                                                                                                                                    | The zone of the last zone ride, 1 to 5                               |
| `bikeChainrings`, `bikeCassette`                                                                                                                              | The gears of a bike with physical gears, such as `50/34` and `11-28` |
| `maxHr`                                                                                                                                                       | Maximum heart rate, bpm                                              |
| `zones`                                                                                                                                                       | `power` and `hr` boundaries, in percent                              |

### Power profile

| Field         | Meaning                                                                                                                                                                                                                                            |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ability`     | Your figures now: `cp` (threshold power, W), `wprime` (kJ), `measured` (by both calibration races), `source` (`tested`, `entered`, or `estimated`), `date`, `confirmedAt` (ISO; a decline counts from here), `lastRideAt` (ISO), and `provisional` |
| `calibration` | `short` and `long`: each with `seconds`, `watts`, `raises`, `at` (ISO), and `course` (ID); `useZurich`; and `testsAfter` (ISO: earlier test efforts no longer count)                                                                               |
| `told`        | The threshold power you last saw, W                                                                                                                                                                                                                |
| `efforts`     | Test efforts: `id`, `seconds`, `watts` (average), `at` (ISO), and `source` (`ride` or `entered`)                                                                                                                                                   |
| `log`         | Every change of the figures, oldest first: `at` (ISO), `watts`, `wprime` (kJ), `cause` (`measured`, `raised`, `declined`, or `entered`), and `ride` (its name)                                                                                     |
| `peak`        | The highest measured threshold power, W                                                                                                                                                                                                            |
| `last`        | The measured threshold power as it was last, W                                                                                                                                                                                                     |

### Workouts and routes

A **workout** has `name`, `description`, `category`, `parameters`, and `segments`. The [workout format](https://app.parborne.com/workout-format.html) describes each. In short: a parameter has `id`, `label`, `unit`, `default`, `min`, `max`, `step`, `source`, and `scale`. A segment has `type` (`steady`, `free`, `max`, `ramp`, or `repeat`), `name`, `note`, `seconds`, `watts`, `control` (`erg` or `sim`), `gradient` (percent), `from`, `to`, `perMinute`, `ftpEstimate`, `cpEffort`, and for a repeat `count` and `segments`. Where a number is expected, a workout may give `param` (a parameter's ID) and `factor` instead.

A **route** has `format` (`trainer-app-route`), `version`, `name`, `step` (metres between points), `elevation` (m), `lat`, `lon` (degrees), and `wind` (`from`, degrees clockwise from north, and `speed`, m/s).
