# Rival ghosts – PRD

Dec 27, 2026 · @You

Extends the [par, scores, and ghosts PRD](FR-29%20Par,%20scores,%20and%20ghosts%20PRD.md) (FR-29), the [accounts and global boards PRD](longterm-v2/FR-30%20Accounts%20and%20global%20boards%20PRD.md) (FR-30), and the [your data PRD](FR-36%20Your%20data%20PRD.md) (FR-36). It replaces FR-30.8. Requirement IDs continue the numbering (FR-37, after FR-36).

**Status: implemented in 0.29. Tested with unit tests and the mock trainer, and the database functions against a local Postgres that imitates Supabase's `auth` schema. Not yet verified on `parborne-dev`, not tried with real accounts, and the check on the trainer is still open.** Choices made while building:

- Earlier uploads are filled in by the upload function, the first time a field needs them: 20 rows at most in a call.
- The trace and par times are kept packed, as the recording is.
- Your best from your uploads is your best ranked race, of any age, or a provisional one when none ranks.
- The **Best score ghost** setting starts afresh, so that it is on for riders who had it off by default.
- The gaps of a scored race have a row of their own above the profile.
- A field of more than 100 riders is not cut down yet (first open question).
- Up to four riders ahead ride along on the profile and the map. The bar shows the gap to the next one, large, and as many of the others as fit, smaller (on a phone, none).
- On the profile and the map, the other riders are small white triangles pointing up at their spot, without names.
- The climb view's map has a third view, **Action**, three times as close as the follow view (FR-20.3), for close fields.
- On the profile, the par and best ghosts are stacked where they would cover each other.
- On a phone the other riders are not drawn on the profile or the map: their gaps and the place stay.

## Overview

In a race the rider sees other riders on the road: the next one ahead, to catch, and the next one behind, to stay away from. Each rides with the pacing of their real ride, scaled to the rider's own par. Your best score and par ride along as before.

Goals:

- Always have a real person to chase or to hold off, also on a course ridden for the first time.
- A rival's ghost surges and fades where the rival did.
- A rider of 180 W and one of 300 W make a close race.
- Riding never waits for the server.

## Scope and non-goals

In scope:

- Rivals on race courses, in a race started from **Race**
- Your best ghost from your uploads, on any device
- Your live place among the rivals
- The privacy notice

Out of scope:

- Rivals on other routes, free rides, and workouts: they have no shared course on the server
- Choosing a rival by name, or following certain riders
- Live rides with others
- The route ghost of your fastest time (FR-25.6), which stays as it is

## The ghosts

| Ghost | Who | Changes during the ride |
| ----- | --- | ----------------------- |
| Ahead | The rival next ahead of you | Yes |
| Behind | The rival next behind you | Yes |
| Your best | Your best score on the course, as in FR-29, now on by default | No |
| Par | The par ride, as in FR-29 | No |

Each can be switched off. **Ghost** in **☰ → Settings** still switches off all of them.

Ahead and behind are always other riders. Your best and par never fill these slots.

## The field

The field is fixed at Start: one ride for each other rider, their best score on the course. It holds the rides that the global board would rank (same course, speed model, and par formula, and not unofficial), from the last 24 months. All of them count, not only the top 10.

Each ride is scaled to your par position by position, by the conversion of FR-29:

```
ghost time(x) = their time(x) · your par(x) / their par(x)
```

A rider who was 2 % under their par at a point has a ghost 2 % under yours there, and it finishes with exactly their score. Their pacing is that of the recording, second by second.

## Ahead and behind

With your race time `t` at position `x`, each rival has the time `T(x)` at which their ghost passed or will pass `x`.

- **Ahead** is the rival with the latest `T(x)` before `t`: the last one to pass where you are.
- **Behind** is the rival with the earliest `T(x)` after `t`: the next one to reach it.
- The gap is `t − T(x)`, as for the other ghosts: "+4 s" to the rider ahead, "−7 s" to the rider behind.
- When you pass the rider ahead, they become the rider behind, and the next one appears ahead. A change of role needs 1 s, so that two level riders do not flicker.
- A rival who has finished waits at the end and can still be the rider ahead.
- Leading, there is no rider ahead; last, none behind. The slot says so.
- Over the first 100 m all ghosts are level, so the two slots stay empty.

**Place.** "4th of 12" is one more than the number of rivals ahead, out of the field and you. It updates during the ride and is shown with the result. It rests on the par in the app, while the board rests on the server's ability (FR-30.6), which can differ. The board is what counts.

## Display

- All four ghosts are on the elevation profile and on the map. They are told apart by more than colour, and ahead and behind carry the rider's display name.
- The gaps to the riders ahead and behind are large, with the name. The gaps to your best and to par are small.
- The place is shown with them.
- On a phone, in both the ride view and the climb view, the readouts do not cover the gradient or the route.
- A change of rider ahead or behind is announced politely to screen readers, and does not move the layout.

## Who gets rivals

| Rider | Rivals |
| ----- | ------ |
| Signed in, with a threshold power (measured, provisional, or entered) | Yes |
| Signed in, without one | None. The ready screen points to the calibration races. |
| Signed out, or a build without a server | None. The ready screen says that signing in shows other riders. |

Nothing has to be uploaded to see rivals. A rider appears as a rival by uploading a race that ranks.

## Loading

- The field is fetched when the race is chosen, so it is there before Start.
- Start never waits for it. A field that arrives late joins the ride; without one the race goes on with your best and par, and a note says that the other riders could not be loaded.
- The field stays the same for the whole ride, also after a reload. It is kept apart from the ride, so that others' data is not in the history, the backup, or the coach folder. It is removed when the ride ends.
- A ride that no longer counts (a skip, or a difficulty below 100 %) loses all ghosts, as in FR-25.6.

**Your best.** It is the better of your best ride in this browser and your best upload of the course, so it is there on a new device.

## Server

- For each ride on a course the server keeps its **trace**, the position in whole metres for every second of race time, and its **par times** at every route step. It works both out from the power recording, which it keeps as before.
- A trace holds no date and no time of day.
- Both can be rebuilt from the recording at any time. Rows uploaded before this feature are filled in that way; nothing is uploaded again.
- A signed-in rider gets the field of a course from a database function: display name, score, trace, and par times. No power, heart rate, mass, or date.
- The board function (`course_board`) gives the date of a race, no longer its time of day.

## Privacy

The notice says, under **Global boards**:

> Other signed-in riders can race against your best ranked race on a course. They see your display name beside a figure that moves as you rode: how far you were after each second. From this your power during the race can be estimated. It carries no date or time of day.

The note at **Upload** says the same in one sentence. There is no separate consent: a ranked race is on the board and in the field. It is taken out of both by deleting it (FR-36.2) or by deleting the account. A ghost already fetched for a ride stays until that ride ends.

At the time of writing only the owner has uploads, so no rider has to be asked again.

The account export (FR-36.3) includes the trace and par times, and the [format description](../docs/data-format.md) describes them.

## Keeping the data

Uploads should not have to be deleted again.

- New SQL only adds. Deployed files are not edited.
- What can be worked out from a recording is filled in or rebuilt, never asked for again.
- There are no copies of the database yet (FR-30.9). They are not part of this PRD, but should be built before other riders are invited.

## Functional requirements

1. **FR-37 Rival ghosts**
   1. **FR-37.1 Trace.** The server works out and keeps the trace and par times, also for earlier uploads.
   2. **FR-37.2 Field.** The database function, fetching, and keeping it for the ride.
   3. **FR-37.3 Ahead and behind.** Pure functions for the two riders, the gaps, and the place.
   4. **FR-37.4 Display.** Four ghosts, their gaps and names, the place, and the switches.
   5. **FR-37.5 Your best.** On by default, and from your uploads.
   6. **FR-37.6 Privacy and documentation.** Privacy notice, upload note, the date in the board function, format description, user guide, and README.

## Non-functional requirements

| Area | Requirement |
| ---- | ----------- |
| Offline | Riding never needs the server, and Start never waits for it. |
| Smoothness | All ghosts glide like the rider's marker. A change of rival does not slide the marker across the course. |
| Size | A field of 100 riders on a course of 1 hour is under 1 MB to fetch. |
| Security | Only signed-in riders get a field. Row level security stays on, and riders still cannot read each other's rows. |
| Accessibility | Ghosts are told apart without colour. Gaps are read as "4 seconds behind Anna". Targets are at least 44 px. |
| Code | TypeScript in strict mode. Choice of rivals, scaling, gaps, and place are pure and unit-tested. |

## Acceptance criteria and test plan

- [ ] A scaled rival finishes with their score on your par.
- [ ] Passing the rider ahead makes them the rider behind, and brings up the next one.
- [ ] Two level riders do not swap back and forth.
- [ ] Leading, last, alone on the course, and behind a finished rival are each shown correctly.
- [ ] With the server slow or unreachable, Start works at once and the race runs.
- [ ] A reload in mid-ride keeps the field.
- [ ] A signed-out caller of the new function gets nothing.
- [ ] The field holds no power, heart rate, mass, or date.
- [ ] A deleted upload is not in the next field.
- [ ] An upload from before this feature appears as a rival.
- [ ] Against the mock, with a field made for the test: the four ghosts, gaps, and place.
- [ ] On the trainer: the gaps and names are readable from the bike on a laptop and a phone.

## Changes to other documents

When the feature lands: the FR-29, FR-30, and FR-36 PRDs, `docs/privacy.md`, `docs/data-format.md`, `docs/user-guide.md`, `README.md`, `RELEASE_HISTORY.md`, `package.json` (MINOR), and the status line here.

## Open questions

- [ ] Which riders should a field of more than 100 hold? Those nearest your own best score are the likely choice.
- [ ] A new speed model or par formula empties the boards, and so the field. Should the server then score the old recordings again? It has what it needs for that.
