# Neutralized descents – PRD

Dec 27, 2026 · @You

Extends the [route library PRD](FR-15%20Route%20library%20PRD.md) (FR-15), the [wind and route speed PRD](FR-24%20Wind%20and%20route%20speed%20PRD.md) (FR-24), the [route races PRD](FR-25%20Route%20races%20PRD.md) (FR-25), and the [par, scores, and ghosts PRD](FR-29%20Par,%20scores,%20and%20ghosts%20PRD.md) (FR-29). Requirement IDs continue the numbering (FR-33, after FR-32).

**Status: implemented in 0.25 (FR-33.1 to FR-33.8), tested with unit tests and the mock trainer only. The server is not yet deployed with it; that waits for FR-34. The check on the trainer is still to do.** Choices made while building:

- Stretches exactly 100 m apart are joined, which is what the table below was worked out with.
- On the road a zone is jumped at once, keeping the metres ridden into it, and the clock then stands for the fixed time. The marker runs through it for show. The app, par, and the server ride it the same way.
- The ride image and the history graph draw the road of a zone at its width, so their distance axis is longer than the ride's distance.
- The CSV of a ride with zones has one more column, `neutral`, and the summary `route.neutralSeconds`.

## Overview

A long or steep descent on a trainer is dull: there is nothing to steer, and pedalling hardly changes the time. So such stretches are **neutralized**: they do not count, and they pass in a short, fixed time.

Goals:

- No minutes of pedalling that makes no difference.
- Hilly roads can become race courses.
- Nobody gains or loses time on a neutralized stretch, and nobody gets unlimited rest.

## Scope and non-goals

In scope:

- Finding the sections, the fast-forward, how they look, and their effect on times, par, ghosts, ability, recording, and the server's check
- All routes, built-in and imported

Out of scope:

- A switch to ride the descents after all
- Choosing sections by hand
- Adding race courses, which becomes possible but is a choice of its own

## Which stretches

A section belongs to the road, not to the rider, so that everyone gets the same ones.

A **reference rider** of 75 kg on the normal bike (8 kg, CdA 0.32, crr 0.004) is neutralized where, **coasting**, they would hold more than **40 km/h** in the end, on the route's gradient and headwind. That is about −3.3 % without wind. Stretches no more than 100 m apart are one, and only a stretch of **500 m or more** counts.

Such a stretch then takes in **the whole descent it is part of**: all adjoining road before and after it with a gradient below 0 %, however shallow. A flat or rise of up to 100 m does not end the descent, a longer one does. So two stretches on one descent become one section, and a gentle descent with no such stretch in it is ridden. The difficulty does not move the sections.

The reference figures are constants of this feature. A change of a rider's setup or of a bike does not move the sections.

On the built-in routes of today:

| Route | Sections | Length |
| ----- | -------- | ------ |
| Wuling Pass | 7 | 9.9 km |
| Petersberg | 3 | 6.6 km |
| Tuscany | 2 | 6.1 km |
| Lanzarote | 3 | 2.8 km |
| Mt Blue Sky | 1 | 2.1 km |
| Etna | 1 | 2.1 km |
| Col des Borderes | 1 | 0.7 km |

None of them is a race course, so no board of today changes.

## The fast-forward

A section passes in **20 s plus 10 s per kilometre, at most 90 s**.

- The trainer is set to 0 %. The rider may pedal or rest.
- The marker and the profile run through the section, and the bar counts down: "Neutral zone · 0:42".
- **The clock:** exactly the fixed time of the section is left out of the race time. The clock of the ride goes on. A pause inside a section does not add to what is left out, so a rest there is as long as the section and no longer.
- **Speed after it:** the rider leaves with the speed they entered with. Sprinting into a section is neither rewarded nor wasted.
- **Auto-pause** is off during a section, as coasting would otherwise set it off after 5 s.
- A section at the finish: the race ends at its start, and the rest is fast-forwarded.
- A reload during a section resumes it.

A warning is shown 200 m before a section. On the profile and the map, sections are grey and hatched, so they read without colour and are not taken for the blue of an ordinary descent.

## Times, par, and ghosts

- **Race time** (FR-25) and **par** (FR-29) leave sections out. Par's time does not advance over a section, and its speed after it is the speed before it.
- **Ghosts** and gaps work on the counted time, and jump the section with the rider.
- **Courses:** the course fingerprint (FR-25.1) includes the sections, if there are any. So a route with sections starts a new table, and every other route keeps its times. The versions of the speed model and of the par formula do not change.
- **Estimates** in the route list count the ridden road plus the fixed time of each section, as that is how long the rider will be on the bike.
- **Race courses** (FR-29.2) may now have descents, as long as they are neutralized.

## Ability

- A race with a section in it is not one effort of its own length (FR-28.3, FR-28.7). The best averages over 3, 7, 12, and 20 minutes still count, as they can only raise the ability.
- A calibration race takes its average power from the counted seconds only.
- "Far under par" (FR-29.3) compares counted time with the course without its sections.

## Recording and Strava

The recorder keeps a section as it was ridden: a few dozen seconds of power, heart rate, and cadence, which add no distance. The ride's distance, total descent, and averages leave them out.

An activity file cannot hold that, as it would show a gap in the track or an impossible speed. So the **FIT file is filled in** when it is built, as if the rider had coasted each section:

- In place of the section's samples come samples down the road at the reference rider's coasting speed, from the speed at the entry, with positions, altitude, and distance.
- Their power and cadence are 0, and they have no heart rate.
- This takes longer than the fast-forward. So the file's **start time moves earlier** by the difference, and everything before a section moves with it. The file then ends when the ride ended.

The track has no gap, Strava draws the map, and the climbs keep their real times. The activity looks a little longer than the session, and its average power a little lower.

A ride that is saved without positions anyway (eased or skipped, `savedWithoutPosition`) is filled in the same way, without them. The CSV and the ride summary are not filled in.

## The server

The check (FR-30.6) finds the sections on its own copy of the course, with the same code. When the replayed power reaches a section, the server passes over the fixed number of seconds and keeps the speed. An app that does not know of sections has another course fingerprint, and is told to update.

## Functional requirements

1. **FR-33 Neutralized descents**
   1. **FR-33.1 Sections.** A pure function from a route to its sections and their fixed times.
   2. **FR-33.2 Fast-forward.** Trainer, position, countdown, warning, auto-pause, and reload.
   3. **FR-33.3 Times.** Race clock, speed model, par, ghosts, fingerprint, and estimates.
   4. **FR-33.4 Ability.** Efforts and calibration as above.
   5. **FR-33.5 Display.** Profile, map, thumbnails, and the ride image.
   6. **FR-33.6 Recording.** Samples, totals, the filled-in FIT file, CSV, and ride summary.
   7. **FR-33.7 Server.** The check, with shared code.
   8. **FR-33.8 Documentation.** README, user guide, and the coach skills.

## Non-functional requirements

| Area | Requirement |
| ---- | ----------- |
| Shared code | Finding the sections has no browser dependencies. |
| Speed | Under 20 ms for a 100 km route on a mid-range phone. |
| Accessibility | The start and end of a section are announced once. The countdown is text. With reduced motion, the marker jumps instead of running. |
| Code | TypeScript in strict mode, pure and unit-tested. |

## Acceptance criteria and test plan

- [x] Made-up routes at, just under, and just over the limits of speed, length, and gap give the expected sections.
- [x] The built-in routes give the sections of the table above, and no race course has one.
- [x] A ride with a section has a race time short by exactly the fixed time, also with a pause inside the section.
- [x] The speed after a section is the speed before it, in the ride, in par, and in the server's check.
- [x] A route without sections keeps its fingerprint.
- [x] Coasting through a section does not auto-pause.
- [x] A reload in a section keeps the clock and the position.
- [x] A FIT file of a ride with sections has no gap in its track, ends when the ride ended, and is longer by the difference between coasting and fast-forward.
- [x] The server's time of a race with a section is within 0.5 % of the app's.
- [ ] On the trainer: the fast-forward on Tuscany feels like a break and not like a fault.

## Changes to other documents

When the feature lands: the route races PRD, the par PRD (race courses), the climbs and route library PRDs, the style guide (the hatching), README, user guide, coach skills, `RELEASE_HISTORY.md`, `package.json` (MINOR), and the status line here.

## Open questions

- [ ] Does Strava take a filled-in file as expected, also one uploaded right after the ride?
- [ ] Are 40 km/h, 500 m, and the fixed times right? Col des Borderes is only just in.
- [ ] Would some riders want to ride the descents on routes they are not racing?
