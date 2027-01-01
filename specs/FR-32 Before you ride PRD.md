# Before you ride, and bail-out gears – PRD

Dec 27, 2026 · @You

Extends the [MVP PRD](FR-01%20MVP%20PRD.md) (gearing), the [physical gears PRD](FR-17%20Physical%20gears%20PRD.md) (FR-17), and the [par, scores, and ghosts PRD](FR-29%20Par,%20scores,%20and%20ghosts%20PRD.md) (FR-29). Requirement IDs continue the numbering (FR-32, after FR-31).

**Status: implemented in version 0.24.** Not yet ridden on a trainer.

Since [FR-34](FR-34%20Bike%20types%20PRD.md) the dialog also holds the choice of bike, and is always shown for a route or a scored race.

## Overview

Two things make a ride on a trainer harder than it has to be.

- **Forgotten preparations:** no fan, no water, a flat battery, or a gearing that is too hard for the route.
- **No standing up:** a rider cannot stand well on a trainer. On a steep climb they grind in the saddle where on the road they would stand for a few metres.

So the app shows one dialog before a ride, and it has **bail-out gears**: extra easy gears, below the rider's own lowest one, that can be taken on the fly.

Goals:

- The rider has what they need before the clock starts.
- The rider knows before the start that a climb will be hard to turn.
- A rider who did not think of it can still get up the climb.
- It is plain that a bail-out gear is a favour, not part of the bike.

## Scope and non-goals

In scope:

- The **Before you ride** dialog: reminders and the gearing warning
- Bail-out gears with virtual and with physical gears
- The bail-out box in the ride view, the keys, and the handlebar shifter

Out of scope:

- The choice of a bike, which the [bike types PRD](FR-34%20Bike%20types%20PRD.md) (FR-34) adds to the dialog
- Changing to a bail-out gear automatically
- A cadence limit the rider can set
- Reminders during a ride
- Gearing advice for workouts

## The dialog

It opens on **Load ride** for a route, a race, or a workout, before any warm-up, so that there is still time to get off the bike. **Back** returns to where the rider came from, and **Continue** goes on as **Load ride** does today. A coach link (FR-16) selects a route or workout without **Load ride**: the dialog then opens over the ready card, and **Back** goes to the home screen with nothing selected. A free ride has no expected time and no dialog. A reload during a ride does not bring it back.

```
┌────────────────────────────────────────────────┐
│ Before you ride                                │
│ Col de la Madone · about 1:05                  │
│                                                │
│ ⚠ Gearing                                      │
│   Steepest 500 m: about 48 rpm in your lowest  │
│   gear. Bail-out gears help.  [Easier gearing] │
│                                                │
│ Have ready                                     │
│  Fan       Switch it on                        │
│  Water     Fill a bottle                       │
│  Towel     You will sweat                      │
│  Food      Take something to eat               │
│  Power     Plug in your device                 │
│                                                │
│                       [Back]       [Continue]  │
└────────────────────────────────────────────────┘
```

A dialog with neither a warning nor a reminder is not shown. Nothing has to be ticked.

For a route, the dialog also has a **Ride** section, with the choice of **Best effort** or a power zone. A zone ride replaces the gearing warning below ([FR-39](FR-39%20Zone%20rides%20PRD.md)).

### Expected time

| Ride | Expected time |
| ---- | ------------- |
| Scored race | Par (FR-29) |
| Calibration race | The predicted time (FR-28) |
| Route | The estimate of the route list (FR-15) |
| Workout | Its length |

Warm-ups are not counted. A route or race without an estimate (no FTP or ability) has an unknown time.

### Reminders

| Reminder | Shown when the expected time is |
| -------- | ------------------------------- |
| Fan | 5 min or more |
| Water | 10 min or more |
| Towel | 10 min or more |
| Food | 60 min or more |
| Power | 15 min or more, unless the browser reports that the device is charging |

With an unknown time, fan, water, towel, and power are shown.

Power uses the Battery Status API (`navigator.getBattery`). Where the browser does not have it, or the call fails, the reminder is shown from 15 minutes. A desktop computer reports that it is charging, so it gets none.

A setting, **Reminders before a ride**, on by default, hides **Have ready**. The gearing warning stays.

## Gearing warning

For routes and races only.

1. Take the **steepest 500 m** of the route: the stretch with the highest mean gradient, or the whole route if it is shorter. A route ridden below 100 % difficulty uses the eased gradient.
2. Take the rider's steady power for the ride: par power in a scored race, the predicted power in a calibration race, and the power of the estimate on a route.
3. The speed model gives the speed at that power on that gradient, with the headwind there.
4. The **cadence** in a ratio is that speed divided by the ratio and by a wheel circumference of 2.1 m.

A cadence **below 60 rpm** warns. Without a power there is no warning.

### Virtual gears

The warning names the cadence in the lowest gear of the gear preset. **Easier gearing** uses, for this ride only, the preset that reaches 60 rpm with the smallest change, or else the preset with the lowest gear. The setting does not change. The button is shown only if that preset's lowest gear is at least 8 % easier than the current one.

The easiest presets barely go below the default table (0.88 against 0.9), so a rider on the default table gets no button. For them, and whenever no preset is enough, the warning says that bail-out gears help.

### Physical gears

The app does not know the rider's cassette. It warns when 60 rpm needs a ratio below 1.2 (easier than 34×28), and says what is needed, with a 34-tooth ring as the example: "You need 34×32 or easier for 60 rpm on the steepest 500 m." There is no button.

## Bail-out gears

Three steps below the rider's lowest gear:

| Step | Resistance, as a share of the lowest gear (virtual) or of the real gear (physical) |
| ---- | -------------------------------------------------------------------------------- |
| B1 | 87 % |
| B2 | 76 % |
| B3 | 66 % |

With the default table, B3 is a ratio of about 0.59. A rider who turns 46 rpm in gear 1 turns about 69 rpm in B3 at the same power.

A bail-out step lowers the gear factor `k` of the simulation and nothing else. On a route the speed comes from the power (FR-24), so **times, par, scores, and boards are not affected**, and bail-out gears are allowed in races. A rider who cannot hold the power still slows down. Off a route, where the speed comes from the gear, distance grows more slowly in a bail-out gear, in both gearing modes.

A step stays until the rider shifts back. There are no bail-out gears in ERG, in a calibration ride of the gears, or in a trainer test. Every ride starts without one.

### Controls

- **Virtual gears:** **Easier** below gear 1 gives B1, B2, and B3. **Harder** comes back.
- **Physical gears:** **Easier** and **Harder**, on the arrow keys, the on-screen buttons, and the handlebar shifter, step between the real gear, B1, B2, and B3. This changes FR-17.5, which hides these controls outside ERG.

### Look

The gear box shows **B1** to **B3** on an amber (`--warn`) background with the label **Bail out**, so it cannot be taken for a normal gear. With physical gears there is otherwise no gear box: a small one then holds the two buttons and the label, and turns amber while a step is engaged. The change is told by the label, not by colour alone.

## Recording

- The FIT file holds no gear data, and does not change.
- The ride CSV holds the step in its `gear` column (`B1` to `B3`). With physical gears it has no such column (FR-17.11).
- The ride summary holds the seconds spent in bail-out gears.
- Boards do not show it.

## Functional requirements

1. **FR-32 Before you ride, and bail-out gears**
   1. **FR-32.1 Dialog.** When it opens, what it holds, and when it is skipped.
   2. **FR-32.2 Reminders.** A pure function from the expected time and the battery state to the reminders, and the setting.
   3. **FR-32.3 Gearing warning.** A pure function from route, power, setup, and gearing to the cadence and the advice.
   4. **FR-32.4 Easier gearing.** A preset for one ride, without changing the setting.
   5. **FR-32.5 Bail-out gears.** The three steps in both gearing modes, in the simulation and in the gear speed.
   6. **FR-32.6 Controls and look.** Keys, buttons, shifter, and the gear box.
   7. **FR-32.7 Recording.** CSV and ride summary.
   8. **FR-32.8 Documentation.** README, user guide, the coach folder skill, and the privacy notice if it lists what the app reads from the device.

## Non-functional requirements

| Area | Requirement |
| ---- | ----------- |
| Privacy | The battery state is read, used for the reminder, and neither stored nor sent. |
| Accessibility | A real dialog with a focus order. A bail-out step is read as "Bail-out gear 2". Targets are at least 44 px. |
| Offline | Nothing here needs a network. |
| Code | TypeScript in strict mode. Reminders, warning, and steps are pure and unit-tested. |

## Acceptance criteria and test plan

- [x] Each reminder appears at its limit and not one second below it, with a charging, a discharging, and an unreadable battery, and with an unknown time.
- [x] A short route with nothing to say opens no dialog.
- [x] A known route and power give the expected cadence, and the warning appears below 60 rpm only.
- [x] **Easier gearing** changes the ride's table and not the setting, and is absent on the default table.
- [x] B1 to B3 send the expected gradients in both gearing modes, and **Harder** returns.
- [x] The same power gives the same route time with and without bail-out gears.
- [x] ERG, the gear calibration ride, and the trainer test have no bail-out gears.
- [ ] On the trainer: B3 makes a clear difference on a 10 % climb, and the box is read from the bike as something unusual.

## Changes to other documents

When the feature lands: the physical gears PRD (FR-17.5), the style guide (amber on the gear box), README, user guide, coach skill, `RELEASE_HISTORY.md`, `package.json` (MINOR), and the status line here.

## Open questions

- [ ] Are three steps of 87 % each right? They need riding.
- [ ] Is 1.2 the right ratio to warn a rider with physical gears?
- [ ] Is 60 rpm on the steepest 500 m too eager on courses with one short wall?
