# Timed calibration races – PRD

Dec 30, 2026 · @You

Changes the calibration races of the [rider ability PRD](FR-28%20Rider%20ability%20PRD.md) (FR-28). Requirement IDs continue the numbering (FR-38, after FR-37).

**Status: implemented in 0.30.** Tested with unit tests and the mock trainer; the check on the trainer is still open. Changed while building: the gradient is a steady 3.8 %, not 3.5 %, on a road the owner drew, with its real elevations replaced. The short course is 4 km and the long one 10 km. The server accepts a recording up to 20 s shorter or longer than the time of the race.

## Overview

The calibration races are measured by time, but ridden over a distance. Tokyo (1.3 km) and Montreal (8 km) therefore take very different times for different riders: about 2 to 3.5 and 13 to 22 minutes. A strong rider can finish the short one in under 2:00, which does not count, and the rider cannot be told how long either will take.

The two races now end by the clock: **3 minutes** and **12 minutes**, on two new courses that are longer than anyone can ride in that time. They stay races, and remain the rider's introduction: "Ride as far as you can."

Goals:

- Every rider makes the same effort, and knows its length before starting.
- No calibration race fails for being too fast.
- The rider sees the progress against the clock, not against a road they are not meant to finish.

## Scope and non-goals

In scope:

- Two calibration courses
- The end of a race by time, and what is shown until then
- The explanation before the races
- The server's check of the new races

Out of scope:

- Races by time on any other course
- Boards, par, scores, and ghosts for the calibration courses
- The threshold test workout, whose efforts still stand in (FR-13.13)
- The formulas of the ability (FR-28.2, FR-28.3)

## The courses

Two built-in routes made by the owner, called **Short test** and **Long test**.

| | Short test | Long test |
| --- | --- | --- |
| Time | 3 min | 12 min |
| Length, at least | 3 km | 9 km |
| Gradient | steady 3.8 % | steady 3.8 % |
| Descents, wind, neutralized zones | none | none |

The gradient is gentle so that a light or weak rider can keep a normal cadence.

The courses are **for calibration only**. They are not in the route list, on the map, among the recent routes, or among the race courses, and a coach link cannot load them. They work offline.

Tokyo, Zurich-short, and Montreal stay as ordinary routes and race courses. Tokyo's handover to Zurich-short (FR-28.5) and the 2:00 minimum are removed.

Implementation can start with placeholders. The real courses must be in place before release, because the server refuses a recording of a course that has changed since.

## The race

The introduction, the warm-up (FR-28.13), the order (short first), and the 20 minutes before the long one stay.

- The race starts when the rider presses **Start** and ends after exactly 180 or 720 s of race time.
- The result is the average power over that time, zeros included. It also shows the distance covered, below the power.
- It counts as in FR-28.7: at 100 % difficulty, with no skip, pause, auto-pause, reload, or gap of more than 5 s in the power readings. Stopping early does not count.
- **A race that can no longer count says so at once,** with why, and offers to start again or to ride on. It does not wait for the end.
- At the end the road turns flat for a cool-down, and one result screen appears. There is no "Route complete".

### During the race

- A large count down of the time left.
- A time bar, divided into the pacing phases.
- The distance covered.
- The course profile, and a map of the road around the rider which follows the position, so that the rider gets used to both.
- Not shown: the distance or climb to go, and the arrival at a finish.

### Pacing coaching

The prompts and target of FR-28.8 stay, with shares of the **time** in place of shares of the distance. The target of the short race is `P(180)` of the entered ability, if there is one. That of the long race stays at 78 % of the short one's average.

## The explanation

Before the first race, the introduction says:

> Two efforts measure your threshold power: as far as you can in **3 minutes**, and on another day in **12 minutes**. The road is longer than anyone can ride in that time, so you don't need to reach the end. Pace yourself by the clock. Don't pause.

It keeps the warning of FR-28 about all-out efforts. The checklist of the home screen (FR-31) says "3 and 12 minutes, on 2 days" instead of "Two short races". The list of races and the ready screen name the time, not the length.

## Riders who have already ridden

A measured rider keeps the result, and meets the new courses only after **Measure again**. A rider with one of the two efforts keeps it and rides the other on the new course. Efforts are stored as time and power, so old and new ones fit together.

## Server

The server replays the recorded power over the course, as before. For a calibration course it requires 180 or 720 s of recording instead of reaching the end, and ranks and scores nothing. It still accepts calibration races on Tokyo, Zurich-short, and Montreal, from rides already recorded and from older versions of the app.

The new server function is deployed before the app. It loads the courses from the app's site, so a new race can be checked only once the courses are there.

## Functional requirements

1. **FR-38 Timed calibration races**
   1. **FR-38.1 Courses.** The two built-in routes, hidden from everything but calibration.
   2. **FR-38.2 End by time.** A pure function for whether a race is over, and counts.
   3. **FR-38.3 Voided race.** The message during the race, and starting again.
   4. **FR-38.4 Display.** Time left, time bar, distance, cool-down, and result.
   5. **FR-38.5 Coaching.** Prompts and target by time.
   6. **FR-38.6 Explanation.** Introduction, checklist, list of races, and ready screen.
   7. **FR-38.7 Server.** The check of a race by time.
   8. **FR-38.8 Documentation.** README, user guide, data format, and coach folder skill.

## Non-functional requirements

| Area | Requirement |
| ---- | ----------- |
| Accessibility | The time left is not announced every second. No meaning by colour alone. |
| Small screens | Time left, prompt, and power fit a phone. |
| Code | TypeScript in strict mode. The end, counting, and prompts are pure and unit-tested. |

## Acceptance criteria and test plan

- [ ] The short race ends at 3:00 and the long one at 12:00, at any power.
- [ ] A race of any speed up to the longest course's length counts.
- [ ] A gap in the power readings, a pause, and a skip are each reported as they happen.
- [ ] The calibration courses are in no list, map, or link.
- [ ] A rider measured before the change keeps the same threshold power.
- [ ] The server accepts a new race of the right length, refuses a shorter one, and still accepts a Tokyo calibration.
- [ ] Against the mock: ride both races and get a measured ability.
- [ ] On the trainer: the time left is readable from the bike, and the gradient can be ridden at a normal cadence.

## Changes to other documents

When the feature lands: the FR-28, FR-29, FR-30, and FR-31 PRDs, `docs/user-guide.md`, `docs/data-format.md`, `README.md`, `RELEASE_HISTORY.md`, `package.json` (MINOR), and the status line here.

## Open questions

- [ ] Deferred: 12 minutes is shorter than most riders' Montreal effort, so some will measure a slightly higher threshold. Does it agree with a CP test to within 5 %?
