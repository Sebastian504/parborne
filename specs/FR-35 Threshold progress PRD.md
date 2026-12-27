# Threshold progress – PRD

Dec 27, 2026 · @You

Extends the [rider ability PRD](FR-28%20Rider%20ability%20PRD.md) (FR-28), the [par, scores, and ghosts PRD](FR-29%20Par,%20scores,%20and%20ghosts%20PRD.md) (FR-29), and the [accounts and global boards PRD](longterm-v2/FR-30%20Accounts%20and%20global%20boards%20PRD.md) (FR-30). Requirement IDs continue the numbering (FR-35, after FR-34).

**Status: implemented in 0.27. The celebration is not yet tried on the trainer.**

## Overview

Scores and boards measure riders against their own threshold power, so they are only as fair as that number is current. This PRD makes raising it something to look forward to: the app celebrates it, shows what to do next, and keeps its history. It also closes the main gap through which a stronger rider can keep a low number on the server.

Goals:

- Finishing the measurement and raising the number are the high points of the app.
- A rider always knows the effort that would raise it next.
- A number that has declined is not bad news for good: winning it back is celebrated too.
- The server learns of hard efforts from every kind of ride, not only races and tests.

## Scope and non-goals

In scope:

- Celebrations of a measurement, a rise, a comeback, a larger W′, and a result far under par
- The next target, a notice before decline, and the history of the threshold power
- A picture of a rise to share
- Upload of other rides, and a mark on the global boards

Out of scope:

- Badges and streaks. They get their own PRD.
- A "most improved" board, or any ranking by watts gained. It would reward a weak first measurement.
- Push notifications
- Anything shown over a ride while it runs
- A change to how the ability is measured, raised, or declines (FR-28)

## Terms

| Term | Meaning |
| ---- | ------- |
| Rise | The shown threshold power, in whole watts, is higher than before |
| Peak | The highest measured threshold power the rider has had |
| New best | A rise above the peak |
| Comeback | A rise that ends at or below the peak |

## Celebrations

Only a **measured** ability is celebrated. An entered one can be typed to any value, and keeps the plain messages of today.

| Occasion | Title | What it shows |
| -------- | ----- | ------------- |
| Measurement complete | "Your threshold power" | The number, W/kg, and your par on three race courses: a short, a middle, and a long one |
| New best | "New best" | The old number counting up to the new one, and the watts gained |
| Comeback | "Welcome back" | The same, and how far it is to the peak, or "Back to your best" |
| Larger W′ only | "Your sprint reserve grew" | W′ before and after, as a short message in the ride's result, without the full screen |
| Race more than 5 % above expected | Part of New best or Comeback | "Too strong for this par. Your next race ranks." |

**Comebacks are celebrated as much as new bests.** Decline is what keeps the number true after a break or an illness. A rider who only ever hears bad news about it has a reason to avoid it, for example by riding nothing hard, or by not uploading. A rider who can look forward to winning it back can accept the lower number. A rider could let the number fall on purpose to earn a comeback, and this is accepted: there is nothing to collect from it.

A measurement after **Measure again** or after a provisional period is celebrated as a measurement. If it is higher than before, it also says by how much. If it is lower, it says nothing about the old number.

**Measure again** is for a number that came out wrong, so it also forgets the peak. The history keeps the old values.

### How it looks

- A full screen with a large milestone (styleguide), the number on its chalk body. On a rise, the number counts up over about 2 seconds and the contour lines draw themselves behind it. No sound.
- With "reduce motion" set, everything is shown at once, without movement.
- One button, **Continue**, leads to the ride's result. **Share** stands beside it.
- A rise also says what changes: "Workout targets and zones follow. Par is now harder: Albispass 31:10 (was 31:42)." The course is the one last raced, else a middle one.
- It appears only after a ride has ended, never during a running or paused ride. It counts as part of the post-ride dialog for app updates.
- If one ride gives several occasions, one screen shows them.
- A rise is celebrated whether or not the ride counts as a race. The wording of the screen never says that a race counted.
- A celebration that was not seen, for example because the app was closed, is not replayed. The history has it.

### Sharing

**Share** makes a picture in the style of the ride image (FR-18): the milestone, the old and new number in W, the title, and the date. It holds no W/kg and no weight. It is shared or downloaded only on the rider's click.

## The next target

The home screen of a rider with a measured ability shows the effort that would raise the number by 5 W, about 2 %:

> **Next: 249 W**
> Hold 270 W for 12 min. **Ride the test**

- The power for `T` seconds is `(shown threshold + 5) + W′ / T`, rounded up. It is a goal, not a condition: a smaller rise counts and is celebrated all the same.
- The line shows the 12 minute effort. The Power profile shows it for 7, 12, and 20 minutes. Efforts of 3 minutes raise W′, not the threshold power, and are not offered.
- **Ride the test** opens the 12 minute threshold test effort (FR-13.13).
- Below the peak, the line reads "Your best is 250 W. Next step back: 249 W". The step ends at the peak where that is closer than 5 W.
- It can be hidden, and shown again under **☰ → Settings**.

## Defend it

Decline starts to lower the values 120 days after the last confirmation (FR-28.4). From 14 days before, the home screen says:

> Ride one hard effort before 14 May to keep 244 W.

- It takes the place of the next target, and names the efforts that would confirm: 97 % of the curve at 3, 7, 12, or 20 minutes.
- Once the value has fallen, the existing message about the decline adds "Win it back", and the next target returns.

## History

The power profile keeps a log: date, threshold power, W′, the cause (measured, raised, declined, or entered), and the name of the ride where there is one.

- The **Power profile** dialog shows the threshold power over time as a step line, with the peak marked, and a list of the changes below it. A rise names its ride, also after that ride has left the history.
- The log starts with this version, with the value of that day. Earlier changes are not rebuilt, and the peak starts there.
- The log is part of the backup and of `profile.json` in the coach folder. It is not uploaded.

## Upload of other rides

Today the server accepts races and test efforts only, so a maximal effort in a workout, a route, or a free ride never reaches it. FR-30 already plans these uploads; this PRD builds them.

- Any recorded ride of at least 3 minutes can be uploaded, from its result and from **History**. It changes the server's ability and goes on no board.
- The upload holds the power of every second and the date. It holds **no heart rate**, since the server keeps no seconds of these rides.
- The server keeps the best efforts at 3, 7, 12, and 20 minutes, the date, and the length, and discards the rest. These rides raise and confirm the ability (FR-28.3), and never stand in for a calibration effort.
- Automatic upload covers them too, also where it was ticked before this version: the app does not ask again, since the owner is the only rider so far. The setting then reads **Upload my rides automatically**.
- Before a race goes up, automatic upload sends the rides ridden before it, so that the race is scored against them.
- A ride already uploaded as a race is not sent again.
- A score already computed does not change when an older ride arrives later.

A rider who does not tick automatic upload can still hold efforts back. The app does not prevent that.

## Mark on the boards

A line on a global board shows **▲**, read as "raised threshold power in the last 30 days", when an upload of that rider raised the server's ability in that time. New bests and comebacks count alike. It shows no amount, and changes no place.

The privacy notice names the mark, since other signed-in riders see it.

## Functional requirements

1. **FR-35 Threshold progress**
   1. **FR-35.1 History and peak.** The log, and a pure function that tells a new best from a comeback.
   2. **FR-35.2 Celebrations.** The full screen for measurement, new best, and comeback, the message for W′, and the breakthrough text.
   3. **FR-35.3 Share.** The picture of a rise.
   4. **FR-35.4 Next target.** A pure function from the ability to the efforts, and the line on the home screen.
   5. **FR-35.5 Defend it.** The notice before decline, and "Win it back".
   6. **FR-35.6 History view.** The graph and list in the Power profile.
   7. **FR-35.7 Upload of other rides.** App, server, and database.
   8. **FR-35.8 Board mark.**
   9. **FR-35.9 Documentation.** README, user guide, privacy notice, coach folder skill, style guide (the celebration as the one exception to "nothing moves for show"), and in `CLAUDE.md` the wording of the upload exception.

## Non-functional requirements

| Area | Requirement |
| ---- | ----------- |
| Privacy | Nothing is sent or shared without the rider's click, or the tick for automatic upload. |
| Offline | Celebrations, targets, and history work offline and without an account. |
| Accessibility | The celebration is announced once, with the final numbers. Focus goes to **Continue**. No meaning by colour or movement alone. |
| Small screens | The celebration and the target line fit a phone without scrolling. |
| Storage | The log stays under 100 KB; the oldest declines are dropped first. |
| Code | TypeScript in strict mode. Peak, occasion, target, and notice dates are pure and unit-tested. |

## Acceptance criteria and test plan

- [ ] A first measurement shows the number and three pars.
- [ ] A rise above the peak shows New best, and a rise up to the peak shows Welcome back.
- [ ] A declined value that a ride raises by 1 W is celebrated as a comeback.
- [ ] An entered value raised by a ride gets no full screen.
- [ ] After **Measure again** with weaker races, the celebration names no old number.
- [ ] Nothing is shown while a ride runs or is paused.
- [ ] With "reduce motion", nothing moves.
- [ ] Riding the next target's power for its time raises the shown threshold power by at least 5 W, or to the peak.
- [ ] The notice appears on day 106 without a confirmation, and goes after a confirming effort.
- [ ] A rise stays in the history after its ride is deleted.
- [ ] With automatic upload on, a workout and a free ride go up by themselves.
- [ ] After a ride's upload, the server holds its best efforts and no second-by-second data, and the next race is scored with the raised ability.
- [ ] An uploaded ride never completes a measurement on the server.
- [ ] On the trainer: the celebration reads well from the bike.

## Changes to other documents

When the feature lands: those of FR-35.9, the FR-28, FR-30, and FR-31 PRDs, `RELEASE_HISTORY.md`, `package.json` (MINOR), and the status line here.

## Decisions

- **Every rise gets the full screen,** also one of 1 W. Rises are rare enough, and a small one is often a comeback.
- **The next step is 5 W for every rider,** not a share. It asks more of a weaker rider, who also tends to improve faster, and it is easy to understand.
- **The next target does not wait after a hard ride.** It is a goal, not a prompt to ride today, and judging recovery would need rules that would be guesses. The test already advises against two test efforts within 24 hours.
- **Single history entries cannot be removed.** **Measure again** is enough for a number that came out wrong: it resets the peak, while removing entries would let a rider edit the record.
