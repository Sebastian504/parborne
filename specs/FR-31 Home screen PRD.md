# Home screen – PRD

Dec 27, 2026 · @You

Extends the [MVP PRD](FR-01%20MVP%20PRD.md) (FR-6 and FR-8.3), the [route library PRD](FR-15%20Route%20library%20PRD.md) (FR-15), the [rider ability PRD](FR-28%20Rider%20ability%20PRD.md) (FR-28), and the [accounts and global boards PRD](longterm-v2/FR-30%20Accounts%20and%20global%20boards%20PRD.md) (FR-30). Requirement IDs continue the numbering (FR-31, after FR-30).

**Status: implemented in 0.23.** Not yet tried on a real trainer. Since 0.27 it also shows the next target ([threshold progress PRD](FR-35%20Threshold%20progress%20PRD.md), FR-35.4 and FR-35.5).

Since 0.30 the calibration races are ridden by time, on two courses of their own: see the [timed calibration races PRD](FR-38%20Timed%20calibration%20races%20PRD.md) (FR-38). What this document says of their courses, their length, and the 2:00 minimum is replaced by it.

## Overview

Today the app opens on the free ride view, and almost everything else is behind **Start**. A new rider expects that button to start riding, and does not learn what the app can do, or what to set up first.

The app gets a **home screen**. It shows the four kinds of ride, the state of the hardware, and, until it is done, what a new rider has left to set up.

Goals:

- A new rider sees what to do first: set up the bike, connect the trainer, measure their power, and create an account.
- Every rider sees the four kinds of ride without pressing anything.
- A trainer that is not connected cannot be overlooked.
- A regular rider loses no time: a ride is as few clicks away as before.

## Scope and non-goals

In scope:

- The home screen, and when it shows
- The "Get ready" checklist
- Connecting devices from home
- A link from home to the route map
- Removing the Start dialog, and the claim that no account is needed

Out of scope:

- Changes to the ride view, the ready card (beyond FR-31.8), and the workout, route, and race pickers
- A repeat of the last ride, training statistics, or news on home
- The calibration ride (gear check) and the trainer test as part of the setup
- New data on the server

## When home shows

Home shows whenever no ride is running, paused, chosen, or warming up. It replaces both the idle ride view and the Start dialog.

| Moment | What the rider sees |
| ------ | ------------------- |
| App start | Home. On the first run, the setup dialog (FR-8.3, FR-17) opens over it. |
| A kind of ride is picked | Its picker over home. Free ride has none and goes straight to the ready card. |
| A picker is closed | Home |
| A ride is loaded | The ride view with the ready card, as today |
| The ready card is left with **Back** | Home, with nothing chosen |
| A ride is stopped | The result dialogs over the ride view, as today. After the last one closes, home. |
| A coach link is applied (FR-16) | The ready card, not home |
| An interrupted ride is found | The recovery dialog over home |

## Layout

A new rider, on a wide screen:

```
 Parborne                                                  ☰
 ┌ Get ready ──────────────────────────────── 1 of 4 done ┐
 │ ✓ Set up your bike                                     │
 │   Virtual gears, 75 kg                                 │
 │ ────────────────────────────────────────────────────── │
 │ ○ Connect your trainer                                 │
 │   [ Connect trainer ]                                  │
 │ ────────────────────────────────────────────────────── │
 │ ○ Measure your power                                   │
 │   3 and 12 minutes, on 2 days                           │
 │ ────────────────────────────────────────────────────── │
 │ ○ Create an account                                    │
 │   For global boards                                    │
 └────────────────────────────────────────────────── Hide ┘
 [ Free ride ]  [ Workout ]  [ Route ]  [ Race ]
                              Explore 40 routes on the map →
```

A rider who has finished or hidden the checklist:

```
 Parborne                                                  ☰
 ● Trainer: D100 connected      ○ Heart rate  [ Connect ]
 [ Free ride ]  [ Workout ]  [ Route ]  [ Race ]
                              Explore 40 routes on the map →
```

- In the checklist, a step's note or button stands under its title, and a line parts the steps, so that they are not read as two columns. On a short screen the steps stand two by two.
- From top to bottom: warnings, the checklist or the device strip, the four tiles, and the route link.
- The title bar holds the logo and ☰ only. It has no Start, Skip, Stop, device buttons, or ride name.
- There are no value tiles, gear bar, or gradient panel.
- The four tiles are those of the Start dialog, with their art, tints, and texts, including the **beta** badge on Race.
- On a narrow screen the tiles stand two by two, and the page scrolls. Nothing on home is cut off on a phone in landscape.
- Home follows the [style guide](styleguide.md). The counts and device names above are examples.

## Devices

The device strip shows the trainer, the heart rate strap (marked optional), and, with virtual gears and a shifter known to the app, the shifter.

| Trainer | Home shows |
| ------- | ---------- |
| Not connected | A large **Connect trainer** button, the most prominent control on the screen |
| Connecting or reconnecting | "connecting…" or "reconnecting…", without the large button's emphasis |
| Connected | A green dot and the trainer's name. A click disconnects, as the title bar button does today. |

- While the checklist is shown and the trainer step is open, that step holds the large button, and the strip is left out. Once the step is done, the strip shows below the checklist.
- Remembered devices reconnect by themselves, as today. A first connection always needs the rider's click.
- Picking a ride without a trainer is allowed. The ready card offers to connect one, as today.
- Without Web Bluetooth, the existing warning shows on home and the connect buttons are disabled.

## Get ready

### Steps

A step is open (○), half done (◐), or done (✓). Only done steps count in "n of 4".

**Set up your bike.** Done once the setup dialog was saved or skipped. It shows the gearing and rider mass. A click opens the dialog again.

**Connect your trainer.** Done once a trainer has connected at least once. It stays done when the trainer is switched off later; the device strip shows the current state.

**Measure your power** and **Create an account** depend on each other, because the server ignores a typed threshold power and computes its own from uploaded efforts. A rider is ranked on a global board only once the server has both a short and a long effort.

| Situation | Measure your power | Create an account |
| --------- | ------------------ | ----------------- |
| Nothing yet | ○ "3 and 12 minutes, on 2 days" | ○ "For global boards" |
| Threshold power typed in | ◐ "250 W typed in. Race twice to get ranked." | ○ "For global boards" |
| One effort done | ◐ "1 of 2, next from 18:30" | ○ "For global boards" |
| Measured, not signed in | ✓ "250 W" | ○ "Sign up to get on the global boards" |
| Signed in, efforts not uploaded | ✓ | ◐ "Upload your 2 races to get ranked" |
| Signed in and uploaded | ✓ | ✓ |

- "Effort" is a calibration race or a threshold test that counts (FR-28). Measured means the ability is measured.
- The waiting time before the long race is that of the Race dialog. Once it is over, the step says "1 of 2 done".
- A provisional ability reopens the measuring step as ◐ "Race both again".
- **Signed in** means signed in with a display name.
- A typed value is enough for workout targets and route times. The step stays half done only because it does not rank.

### Actions

| Step | A click does |
| ---- | ------------ |
| Measure your power | Opens the Race picker |
| Create an account | Opens the account dialog |
| Upload | Uploads the measuring efforts that are not on the server, oldest first |

- The upload button stands next to the note on what others see. The upload needs no heart rate consent: without the consent of FR-30 the efforts go up without heart rate, and rank all the same. Automatic upload is not turned on.
- The server can only be given an effort whose second-by-second recording is still on this device. It is gone after the rider deleted the ride from History. If the recordings here and the efforts on the server do not give both a short and a long effort, the account step stays ◐ and says "Race again to get ranked". A click opens the Race picker.
- A failed upload shows its reason in the step and can be tried again.
- On sign-in, the app reads which rides the server already has, so that a rider on a second device is not asked to upload them again. Home itself makes no server request.

### Showing and hiding

- A rider who is new in this version gets the full box.
- A rider who used the app before gets one line instead, "2 things left to set up", which opens into the box. Steps already met count as done.
- **Hide** removes the box or line for good. **☰ → Help → Get ready** shows the box again.
- Once all steps are done, the box disappears and does not come back by itself.
- In a build without a server there is no account step.
- The checklist never blocks anything. Every tile works from the first moment.

### Testing rides stay in History

History keeps the last 30 rides (FR-27). A ride with a calibration race or a counted threshold test effort is never removed by that limit, and does not count towards the 30. So a rider who signs up late still has something to upload. Only the rider can delete such a ride, and then the case above applies. Rides already dropped before this version do not come back. The History dialog counts them apart, as in "12 of 30 rides kept on this device, and 2 testing rides".

## Route link

Below the tiles is **Explore 40 routes on the map →**, with the real number of built-in and own routes. It opens the route picker in the map view (FR-23).

- On a screen smaller than 700 × 500 px, or with **Map background** off, it reads **Browse 40 routes →** and opens the list.
- Home shows no live map: it would load tiles without a click. A drawing shipped with the app is allowed.

## Keys and prompts

| Key | On home |
| --- | ------- |
| Space | Nothing |
| Arrows, Enter, V | Nothing |
| F, D | Full screen and debug drawer, as everywhere |

- Tiles and buttons are reached with Tab and pressed with Enter.
- The prompt after 10 s above 80 W (FR-6.6) is removed. Home already asks.
- On the ready card, Space starts the ride, as today.

## Keyboard help

The keyboard help (**☰ → Help → Controls**) no longer opens after the setup dialog. It opens once, over the first ready card, before the first ride starts. Space does not start the ride while it is open. A rider who was set up before this version does not see it again.

## Account wording

The app no longer advertises that no account is needed. The phrase is removed from the introductions of the README and the user guide. Statements that a particular feature needs none, such as coach links, stay.

## Requirements

1. **FR-31 Home screen**
   1. **FR-31.1 Screen.** Home shows when no ride is running, paused, chosen, or warming up, with the layout above.
   2. **FR-31.2 Tiles.** The four kinds of ride, each opening what its Start dialog choice opened. The Start dialog is removed.
   3. **FR-31.3 Devices.** The device strip and the large connect button.
   4. **FR-31.4 Checklist.** The four steps, their states, and their actions, computed from stored data by a pure function.
   5. **FR-31.5 Upload step.** Upload of the measuring efforts from home, and reading the server's list on sign-in.
   6. **FR-31.6 Showing.** Full box, one line, hide, and bring back.
   7. **FR-31.7 Route link.** Map or list, as above.
   8. **FR-31.8 Ready card.** It shows the route's time estimate (FR-15.11), which the Start dialog showed. **Cancel** and **Change** become one **Back**.
   9. **FR-31.9 Keys and prompts.** As above. FR-6.6 is removed.
   10. **FR-31.10 Coach folder.** The inbox is looked at, and folder permission asked, on the app start and on a click on a tile, as it was on **Start**.
   11. **FR-31.11 Keyboard help.** Shown over the first ready card instead of after the setup.
   12. **FR-31.12 Documentation.** README, user guide, account wording, and style guide.
   13. **FR-31.13 Testing rides.** The history limit never removes them.

## Non-functional requirements

| Area | Requirement |
| ---- | ----------- |
| Privacy | Nothing is downloaded, stored on a server, or sent without the rider's click. |
| Updates | An update still installs only with no ride on. Home counts as no ride. |
| Accessibility | Step states are told by symbol and words, not colour alone. |
| Code | TypeScript in strict mode. The checklist logic is pure and unit-tested. |

## Acceptance criteria and test plan

- [ ] A fresh browser shows the setup dialog, then home with "1 of 4 done".
- [ ] The keyboard help opens over the first ready card, and not a second time.
- [ ] Connecting the mock trainer ticks the trainer step, and it stays ticked after a disconnect.
- [ ] Each row of the steps table is shown for its situation (unit tests).
- [ ] After 30 further rides, a threshold test ride is still in History and its effort can be uploaded (unit test).
- [ ] A rider from the earlier version sees one line, not the box.
- [ ] A hidden checklist stays hidden after a reload, and **☰ → Help** brings it back.
- [ ] Each tile reaches a ready card, and **Back** returns to home.
- [ ] After a ride and its dialogs, home shows.
- [ ] Space on home does nothing, and pedalling hard opens nothing.
- [ ] On a phone the route link opens the list, and on a desktop the map.
- [ ] On the trainer: connect from home, ride each kind once, and stop.

## Changes to other documents

When the feature lands: the MVP PRD (FR-6.6 removed), the route library PRD (FR-15.11 moves to the ready card), the ride history PRD (testing rides are outside the limit of 30), README, user guide, style guide (four tiles on home, not three in the Start dialog), `RELEASE_HISTORY.md`, `package.json` (MINOR), and the status line here.
