# Bike types – PRD

Dec 27, 2026 · @You

Extends the [wind and route speed PRD](FR-24%20Wind%20and%20route%20speed%20PRD.md) (FR-24), the [par, scores, and ghosts PRD](FR-29%20Par,%20scores,%20and%20ghosts%20PRD.md) (FR-29), the [accounts and global boards PRD](longterm-v2/FR-30%20Accounts%20and%20global%20boards%20PRD.md) (FR-30), and the [before you ride PRD](FR-32%20Before%20you%20ride%20PRD.md) (FR-32). Requirement IDs continue the numbering (FR-34, after FR-33).

**Status: implemented in 0.26.** Not yet tried on the trainer.

## Overview

The rider picks a bike for each route and race. A light bike helps uphill, a slippery one on the flat. **Judging which is faster on a given road is part of the rider's skill**, so the app does not tell.

Goals:

- A choice that matters: no bike is best everywhere.
- A score that rewards choosing well, as on the road.
- Times that cannot be improved by typing in a better bike.

## Scope and non-goals

In scope:

- Four bikes, the choice, par on the normal bike, the boards, and the server's check

Out of scope:

- Telling or hinting at the time a bike would give
- Bikes of the rider's own making
- Changing bikes during a ride
- Drafting

## The bikes

| Bike | Weight | CdA | crr | Text in the ⓘ |
| ---- | ------ | --- | --- | ------------- |
| Normal | 8 kg | 0.32 | 0.004 | A good all-round road bike. Nothing special, and nothing wrong. |
| TT | 10 kg | 0.28 | 0.004 | Slips through the air well, but is heavy. |
| Hill-climb | 6 kg | 0.42 | 0.004 | Very light, and catches the wind. |
| Omafiets | 19 kg | 0.55 | 0.008 | Grandma's bike: heavy, upright, soft tyres, and one gear. A joke, mostly. |

The ⓘ shows the text and the figures, on hover and on a tap.

A fifth entry, **old standard** (10 kg, 0.32, 0.004), holds the values the bike settings had by default. It stands for rides from before bike types, and cannot be chosen.

With these figures, at a threshold of 220 W and 75 kg, the fastest of the first three over the 29 built-in routes is TT on 13, hill-climb on 10, and normal on 6. The normal bike's wins are narrow, as an all-rounder's are. With neutralized descents (FR-33) the counts are: hill-climb 11, TT 11, normal 7.

## Choosing

The **Before you ride** dialog (FR-32) gets a **Bike** section for routes and scored races:

```
│ Bike                                           │
│  (•) Normal       ⓘ                            │
│  ( ) TT           ⓘ                            │
│  ( ) Hill-climb   ⓘ                            │
│  ( ) Omafiets     ⓘ                            │
```

The normal bike is chosen every time. The dialog is then always shown for a route or a scored race.

Nothing may reveal which bike is faster before the ride:

- The expected time in the dialog, the reminders that follow from it, and the estimates of the route list always assume the **normal bike**, and do not change with the choice.
- Par and the par ghost are those of the normal bike.

The gearing warning uses the chosen bike, which moves the cadence only slightly.

Calibration races are ridden on the normal bike, as they measure the rider. So are workouts and free rides.

## The bike replaces the bike settings

**Bike mass**, **CdA**, and **rolling resistance** leave Settings, and bike mass leaves onboarding. Rider mass stays. Everything that used these settings uses the chosen bike, or the normal bike where there is no choice. Saved values are ignored.

## Times and scores

- The speed model rides the chosen bike.
- **Par** is always that of the normal bike, and the score is the time against it. So a good choice gives a better score.
- **Equivalent power** and "far under par" (FR-29.3) use the **chosen** bike, or a well-chosen bike would look like a rider who is stronger than thought.
- Ghost conversion (FR-29.6) is unchanged, as every par is of the same bike.

The normal bike is 2 kg lighter than the old default of 10 kg, so par gets faster on climbs. The **par formula version is raised**: old scores are kept and marked, and no longer rank, and the global boards start afresh. The speed model version does not change, so the personal tables of FR-25 keep their times, with the setup each was ridden with.

## Omafiets

The omafiets has **one gear, chosen for the course**. A fixed ratio cannot serve every road: in the wind of the Dutch Headwind Championships a ratio of 2.0 needs about 600 W for 60 rpm, and a ratio low enough for that wind spins out on a calm flat road.

- **The gear:** the ratio that gives 60 rpm (wheel circumference 2.1 m) at the rider's average speed on this course: the speed model's ride of the omafiets at the expected power of FR-32 (par power, predicted power, or the power of the estimate). Neutralized sections (FR-33) do not count. The ratio is held between 0.6 and 3.5. Without a power it is 2.0.
- It is set at **Start** and does not change during the ride. Climbs and gusts are still hard, as they should be.
- **Virtual gears:** **Easier** and **Harder** do nothing, and there are no bail-out gears (FR-32). The gear box names the one gear.
- **Physical gears:** the app cannot hold the rider's gear, so the dialog names the nearest one, with a 34-tooth ring below a ratio of 2 and a 50-tooth ring from there, and asks to keep it: "Omafiets: take about 34×28 and don't shift." Where the cog would be over 36, the gear is named "above 34×36". There are no bail-out gears.
- The gearing warning of FR-32 names the cadence in this gear on the steepest 500 m, and offers nothing.

It can be chosen for every route and race. The gear is the same whatever the other bikes would do, so it tells nothing about them.

## Boards

One board per course, for all bikes, and each entry shows its bike: on the personal table (FR-25), the race board (FR-29), and the global board (FR-30).

## The server

An upload names the bike. The server takes mass, CdA, and crr from its own list, which it shares with the app, and ignores any figures sent. Today a made-up CdA gains nothing, as par uses it too. With par on the normal bike it would be an easy cheat. Rider mass is still what the rider says.

The races table gets the bike, and the board function returns it. Uploads of an older par version are refused with a note to update.

A calibration race from before bike types is uploaded as on the old standard, so that it still counts for the ability. It is refused if it was ridden with other bike settings, as its time then does not fit. Scored races from before are not offered for upload.

## Functional requirements

1. **FR-34 Bike types**
   1. **FR-34.1 Bikes.** One shared list of the four and their figures.
   2. **FR-34.2 Choice.** The section in the dialog, with the ⓘ texts.
   3. **FR-34.3 Speed model.** The chosen bike in the ride, and the normal bike in par, estimates, and expected time.
   4. **FR-34.4 Settings.** Bike mass, CdA, and crr are removed.
   5. **FR-34.5 Scores.** Equivalent power, the new par version, and old entries.
   6. **FR-34.6 Omafiets.** A pure function for the one gear of a course, and no shifting.
   7. **FR-34.7 Boards.** The bike on all three.
   8. **FR-34.8 Server.** Migration, check, and board function.
   9. **FR-34.9 Recording.** The bike in the ride, the CSV header, and the ride summary.
   10. **FR-34.10 Documentation.** README, user guide, coach skills, and the privacy notice.

## Non-functional requirements

| Area | Requirement |
| ---- | ----------- |
| Accessibility | The choice is a radio group. The ⓘ works with keyboard, touch, and screen reader. |
| Security | The server never takes bike figures from an upload. |
| Code | TypeScript in strict mode, shared code unit-tested. |

## Acceptance criteria and test plan

- [x] On the built-in routes, each of the normal, TT, and hill-climb bikes is the fastest of the three on at least three.
- [x] Changing the bike in the dialog changes no time and no reminder.
- [x] The same power on TT and on normal gives different times against the same par.
- [x] A ride on a well-chosen bike at the expected power is not "far under par".
- [x] The omafiets gets a low gear on the Dutch Headwind courses and a high one on a flat calm course, within 0.6 to 3.5, and 2.0 without a power.
- [x] The omafiets cannot be shifted with virtual gears, and has no bail-out gears.
- [x] An upload with made-up bike figures is judged with the list's figures.
- [ ] Old scores are marked and do not rank, in the app and on the global board.
- [ ] On the trainer: the omafiets on a climb is as absurd as intended.

## Changes to other documents

When the feature lands: the MVP PRD (settings), the physical gears PRD, the route races, par, and accounts PRDs, the before you ride PRD (dialog), README, user guide, coach skills, privacy notice, `RELEASE_HISTORY.md`, `package.json` (MINOR), and the status line here.

## Open questions

- [ ] Should free rides and workouts keep a bike of the rider's own? This PRD says no, so that there is one setting less.
- [ ] Is 60 rpm at the average speed the right aim for the omafiets gear?
- [x] Do the figures still give each bike its roads once descents are neutralized? Yes, see [The bikes](#the-bikes).
