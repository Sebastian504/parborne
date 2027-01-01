# Zone rides – PRD

Jan 1, 2027 · @You

Extends the [route library PRD](FR-15%20Route%20library%20PRD.md), the [before you ride PRD](FR-32%20Before%20you%20ride%20PRD.md), and the [zones PRD](FR-22%20Zones%20PRD.md). Requirement IDs continue the numbering (FR-39, after FR-38).

**Status: implemented in version 0.31, tested with unit tests and the mock trainer only. Not yet ridden on a trainer.** Choices made while building:

- With virtual gears, the gearing is worked out on the road at the rider's current difficulty, which a zone ride does not change.
- The gearing follows the bike chosen in the dialog, whose weight and drag change the speed on the climb.
- The post-ride dialog of a zone ride shows the race time, but no table of times and no rank.
- A difficulty changed with physical gears on the ready card counts for the ride, like a change during it.

## Overview

A route ride has one aim today: to be faster than your earlier times. This feature adds a second way to ride a route: **hold a power zone** from start to finish. The road stays as it is, the rider shifts and pedals, and the app sets up the gearing so that the zone can be held on the climbs at a sensible cadence.

Goals:

- Ride any route as a training ride in a chosen zone, for example Z2.
- Keep the climbs turnable: 80 rpm on the steepest part, without the rider setting anything up.
- See during and after the ride how well the zone was held.

## Scope and non-goals

In scope:

- The choice between **Best effort** and **Zone** for a route
- Zone target on the ride view, and time on target after the ride
- Gearing for the ride with virtual gears, difficulty for the ride with physical gears
- A setting for the chainrings and cassette of a physical-gears bike

Out of scope:

- Zone rides in **Race**, calibration rides, free rides, and workouts
- Heart rate zones as a target
- Targets that change along the route. A rider who wants that uses a structured workout.
- ERG on a route. The rider holds the power.
- Changes to descents
- Automatic shifting

## Choosing

The **Before you ride** dialog of a route gets a **Ride** section:

```
│ Ride                                           │
│  (•) Best effort                               │
│  ( ) Zone      [Z2 · 139–188 W ▾]              │
```

- **Best effort** is the route ride as it is today, and is chosen every time the dialog opens.
- **Zone** offers Z1 to Z5 of the rider's power zones (FR-22), each with its range in watts. Z2 is preselected, and later the zone chosen last.
- Without a threshold power there is no **Ride** section. An estimated threshold power counts.
- The omafiets cannot be chosen for a zone ride: it has one gear.

The expected time, the reminders, and the gearing follow the choice at once. The ready card names it ("Zone 2 · 139–188 W · ≈ 1 h 25 min").

## The power the ride is planned with

The app plans with the **middle of the zone**. For Z1, which has no lower end, it takes 90 % of its upper boundary. With a threshold of 250 W and the default boundaries, Z2 is 139 to 188 W and the planning power is 163 W.

The planning power gives the expected time and the gearing below. The target shown to the rider is the whole zone.

The app aims at **80 rpm** on the steepest 500 m of the route (as in FR-32, with its headwind). This replaces the 60 rpm warning for zone rides only.

## Virtual gears: gearing for the ride

When the lowest gear of the rider's gear table gives less than 80 rpm at the planning power on the steepest 500 m, the app builds a table of its own for this ride. Otherwise the rider's table is used unchanged.

- **Lowest gear:** the ratio that gives 80 rpm there.
- **Highest gear:** the lowest gear times the span of the rider's table, so that the steps stay as large as usual. It is never below the ratio that gives 80 rpm at the planning power on a calm −2 % road, and never above the rider's highest gear.
- **The gears between:** 24 in all, spread geometrically.

The ratios need not match any real drivetrain. Descents get slower with an easier highest gear, which is accepted for a zone ride.

Example, default table, 75 kg rider, Z2 with a threshold of 250 W, a route whose steepest 500 m is 12 %: the table runs from about 0.56 to about 4.2, in steps of about 9 % instead of 7.5 %.

The dialog says so: "Gears set up for Z2 on this route, for this ride only." The rider's settings do not change. Bail-out gears remain below gear 1. The ride starts in the gear nearest to 80 rpm at the planning power on the flat.

## Physical gears: difficulty for the ride

The app cannot change the rider's cassette, so it eases the road instead.

- The difficulty of the ride is the highest step of 5 %, up to 100 %, at which the lowest gear gives 80 rpm at the planning power on the steepest 500 m.
- If not even the lowest difficulty (10 %) is enough, which headwind can cause, it is 10 % and the dialog says that bail-out gears help.
- The dialog says what it did and why: "Difficulty 40 % for this ride, so that you can hold Z2 at 80 rpm in 34×28."
- The rider can change the difficulty during the ride, as on any route. Neither the app's choice nor such a change alters the difficulty stored for later rides.

The difficulty works as it always does (FR-11.7): it also flattens descents, shortens the time, and keeps a ride below 100 % out of the route's table. The cut can be large: with 34×28, Z2 on a 12 % climb needs about 40 % (same rider as above).

### Chainrings and cassette

A new setting for physical gears, **Your bike's gears**, in **☰ → Settings** under **Gearing**:

| Field | Choices | Default |
| ----- | ------- | ------- |
| Chainrings | 53/39, 50/34, 46/30 | 50/34 |
| Cassette | 11-28, 11-30, 11-32, 11-34, 10-32 | 11-28 |

The **Ride** section shows them too when **Zone** is chosen ("Your lowest gear: 34×28"), so that a rider who never opened the setting is asked there. A change in the dialog is saved to the setting.

The virtual gearing's chainring, cog, and gear table are separate, and are not touched.

## During the ride

- The target zone and its range are shown beside the power ("Z2 · 139–188 W"), with **Below**, **On target**, or **Above**. It is judged on the 3 s average, as the zone mark is (FR-22.5), and told by the word, not by colour alone.
- The target stays on descents and in neutralized stretches.
- There is no ghost and no gap, whatever the **Ghost** setting.
- The zone cannot be changed during the ride.
- After the end of the route, the target goes. The ride's gearing or difficulty stays until **Stop**.

## After the ride

The route-complete message and the post-ride dialog show the share of the time below, in, and above the zone, for example "72 % in Z2 · 18 % below · 10 % above". It counts the recorded per-second power over the route, as time in zone does (FR-22.8): seconds without a reading and pauses do not count.

A zone ride that counts by the rules of the [route races PRD](FR-25%20Route%20races%20PRD.md) (FR-25) still enters the route's table, where it is marked with its zone. No rank is announced, and the ride is not compared with the best time.

The ride card (FR-18) of a zone ride names the zone and its range, and shows the share of the time in the zone in place of the average speed. The Strava description follows the card.

## Recording

- The ride keeps the zone, its boundaries in watts, and its own gear table or difficulty, so that a reload restores them and later changes of settings do not alter the ride.
- The ride summary holds the zone, the range, and the shares below, in, and above. Its setup holds the gear table the ride was ridden with.
- The FIT file does not change.

## Functional requirements

1. **FR-39 Zone rides**
   1. **FR-39.1 Choice.** The **Ride** section, when it is offered, and what follows it.
   2. **FR-39.2 Planning power.** A pure function from zone, boundaries, and threshold power.
   3. **FR-39.3 Virtual gearing.** A pure function from route, planning power, setup, and gear table to the table of the ride.
   4. **FR-39.4 Difficulty.** A pure function from route, planning power, setup, and lowest real gear to the difficulty of the ride.
   5. **FR-39.5 Bike gears.** The setting, its default, and its line in the dialog.
   6. **FR-39.6 Ride view.** The target, the state, and no ghost.
   7. **FR-39.7 Result.** Shares of time, and the route's table.
   8. **FR-39.8 Recording.** Ride, reload, ride summary, and coach folder.
   9. **FR-39.9 Documentation.** README, user guide, and the coach folder skill.

## Non-functional requirements

| Area | Requirement |
| ---- | ----------- |
| Accessibility | The choice is a real radio group. Below, on target, and above are words. Targets are at least 44 px. |
| Compatibility | Best effort rides, races, and earlier rides behave and load as before. |
| Code | TypeScript in strict mode. Planning power, gear table, difficulty, and shares are pure and unit-tested. |

## Acceptance criteria and test plan

- [ ] Without a threshold power, and in **Race**, there is no zone choice.
- [ ] A route on which the rider's lowest gear gives 80 rpm or more leaves the gear table unchanged.
- [ ] On a steeper route, gear 1 gives 80 rpm at the planning power on the steepest 500 m, the table rises to gear 24, and the highest gear is within its two limits.
- [ ] With physical gears, the difficulty is the highest step that gives 80 rpm, and the stored difficulty is the same after the ride.
- [ ] The default bike gears are 50/34 and 11-28, and a change in the dialog shows in Settings.
- [ ] A reload in mid-ride keeps the zone, the gearing, and the difficulty.
- [ ] The shares add up to 100 %, and a zone ride shows no ghost, gap, or rank.
- [ ] Against the mock: a Z2 ride on a hilly route from choice to result, with virtual and with physical gears.
- [ ] On the trainer: a Z2 ride up a climb of 10 % or more holds the zone at a cadence that feels right.

## Changes to other documents

When the feature lands: the route races PRD (the zone mark in the table), the before you ride PRD (the **Ride** section), the physical gears PRD (the setting), README, user guide, coach skill, `specs/ideas.md`, `RELEASE_HISTORY.md`, `package.json` (MINOR), and the status line here.

## Open questions

- [ ] Is 80 rpm right on the steepest stretch, or does it make the rest of the climb too light?
- [ ] Is a highest gear set by a −2 % road high enough in practice?
- [ ] Should riders with a single chainring or another cassette be able to enter their lowest gear by its teeth?
