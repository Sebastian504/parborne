# Parborne: user guide

Parborne turns a smart trainer into a bike you can ride at home, in your browser. It needs no extra hardware, and it sends nothing about your rides to a server (the maps are loaded from OpenTopoMap, and you can turn them off). It can simulate 24 virtual gears on a trainer with one sprocket, or leave the shifting to your own bike and only simulate the road. It runs structured workouts, rides real roads from GPX files, and records a `.fit` file for Strava.

It is also in the app, under **Help** in the **☰** menu. This guide covers the first ride, the main features, and how a coach or an AI agent can work with the app. The README and the PRDs in the project hold the details.

> **For your coach or AI assistant:** give it one of these two instruction files. Each page has a link to the plain file to download.
>
> - [**Coach folder skill**](../skills/parborne-coach-folder/SKILL.md): for an agent on your computer that reads your rides and writes workouts into a shared folder. ([plain file](skill-coach-folder.md))
> - [**Coach links skill**](../skills/parborne-coach-links/SKILL.md): for a coach in a chat window that sends you a link to ride a workout or route now. ([plain file](skill-coach-links.md))

## Quick start

**What you need**

- A smart trainer that speaks Bluetooth FTMS (made for a Van Rysel D100, D500, or RCR with a Zwift Cog, but others work).
- Chrome or Chromium on Linux or Android. Web Bluetooth does not exist on iOS, Safari, or Firefox.
- Optional: a Bluetooth heart-rate strap.
- Optional: [two handlebar buttons](#handlebar-shifter-optional) to shift with.

**Your first ride**

1. Open the app.
2. **First-run questions.** Choose how you shift: **virtual gears** (the app shifts for you, with the arrow keys or on-screen buttons) or **physical gears** (you shift your bike, and the app only simulates the road). Then enter your weight and, with virtual gears, the chainring and cog you ride in. You can change all of it later in **☰ → Settings**.
3. On the [home screen](#the-home-screen), press **Connect trainer**, and optionally **Connect heart rate**, and pick the device in the browser's dialog. If a connection drops, the app reconnects by itself.
4. Choose **Free ride**, **Structured workout**, **Route**, or **Race**. A workout or route has **Load ride**. The app shows your choice with a big **Start ▶** button, so you can switch on the fan and clip in. Nothing is recorded until you press it (or Space). **Back** returns to the home screen. The app shows the keys after you set up your bike, and once more before the warm-up of your first race. Starting a ride also switches to full screen; press F or Esc to leave it.
5. Ride. Shift with → and ←, change the gradient with ↑ and ↓ (virtual gears), pause with Space.
6. Press **Stop** and confirm. A dialog offers **Download .fit only** and a picture of the ride with **Download PNG** (and **Share** on phones).
7. Press **Download .fit and open Strava**, choose the file on Strava's upload page, and paste the description from **Copy description**. See [Putting a ride on Strava](#putting-a-ride-on-strava).

The screen stays on while a ride is running. If the page closes mid-ride, the app offers to resume, export, or discard the ride when you open it again.

**Installing it.** In Chrome, use **Install app** (or **Add to Home screen** on Android) for a full-screen app that also works offline. The app checks for a new version by itself and tells you in a snack bar ("Version 0.10.60 is available"). It installs with one reload when no ride is on. Your version is in **☰ → About**.

## The home screen

The app opens on the home screen, and returns to it after a ride. It shows:

- **The four kinds of ride**: **Free ride**, **Structured workout**, **Route**, and **Race**.
- **Your devices**: the trainer, the heart rate strap, and the [shifter](#handlebar-shifter-optional). A green dot and a name mean connected; press it to disconnect.
- **Explore routes on the map**, which opens the route picker on its world map. On a small screen, or with **Map background** off, it opens the list.
- **Get ready**, for a new rider: what is left to set up. Nothing there is required, and every kind of ride works from the start.

| Step                 | Done when                                                                                                                                                                            |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Set up your bike     | You saved or skipped the first-run questions.                                                                                                                                        |
| Connect your trainer | A trainer has connected once.                                                                                                                                                        |
| Measure your power   | Your threshold power is [measured](#races-and-your-threshold-power-beta). A value you typed in counts as half done: it is enough for workouts and route times, but it does not rank. |
| Create an account    | You are signed in with a display name, and the server has a short and a long effort of yours. If they are only on this device, press **Upload** in the step.                         |

**Hide** removes the checklist, and **☰ → Help → Get ready** shows it again. Once every step is done, it goes by itself. If you used the app before the home screen came, you see one line instead, which opens into the list.

Keys do nothing on the home screen, except F and D. Use Tab and Enter to reach and press a button.

## The ride view

| Part     | What it shows                                                                                                                                                                                                                                 |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fields   | The values you chose: by default power, 3 s power, cadence, heart rate, speed, distance, time, and more where there is room.                                                                                                                  |
| Zones    | A label such as **Z4** and a row of boxes across the top of power and heart rate fields, one per zone, filled up to the current one, once the app knows your threshold power or maximum heart rate.                                           |
| Graphs   | Behind the power, cadence, heart rate, and speed fields, the last 1, 3, 5, or 10 minutes. A missing reading is a gap, never 0.                                                                                                                |
| Gear     | The virtual gear (1 to 24) and its ratio. In an ERG step it shows the target power instead. In a [bail-out gear](#bail-out-gears) it turns amber and shows B1 to B3. With physical gears, a small box for the bail-out gears takes its place. |
| Gradient | The base gradient, from −5 % to +15 %.                                                                                                                                                                                                        |
| Buttons  | Easier, Harder, Start / Pause / Resume, Skip (in a workout or on a route), and Stop.                                                                                                                                                          |

| Key          | Action                                                                                                                                        |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| → / ←        | Harder / easier gear, or bail-out gear (in an ERG step: target power ±5 W)                                                                    |
| ↑ / ↓        | Gradient +0.5 % / −0.5 %                                                                                                                      |
| Space        | Start, pause, or resume                                                                                                                       |
| Enter, Enter | Skip to the next workout step, or on a route to the next gradient change. The first press frames **Skip**, the second one, within 3 s, skips. |
| F            | Full screen on or off                                                                                                                         |
| D            | Show or hide the debug drawer                                                                                                                 |

### Choosing your fields

**☰ → Settings → Ride fields** lists every field. Switch them on and off and move them up and down; the top one is shown large. The screen shows as many as fit, from the top of the list, and the list marks where the room ends. **Field size** (small, medium, or large) sets how big the numbers are. With **Hide fields without data** on, a field appears once there is something to show, such as heart rate once your strap sends it.

| Field                                        | What it is                                                                                                                       |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Power, W/kg                                  | Now, over 3, 15, or 60 s, or the ride average. W/kg uses your own weight, without the bike.                                      |
| Normalized power, % of threshold, step power | Step power is the average of the current workout step.                                                                           |
| Cadence, heart rate, speed                   | Now or averaged. Cadence averages leave out the time you are not pedaling.                                                       |
| VAM, climbed                                 | On routes only, from the route’s elevation. VAM is metres climbed per hour.                                                      |
| Work, energy                                 | Work in kJ. Energy in kcal assumes that 24 % of what you burn reaches the pedals, so it is approximate.                          |
| W′ left, above threshold                     | How much you have left above your threshold power, and how much you have used. They need a threshold power in the power profile. |

**W′ left** also says whether it will last to the end of a route or workout. **Amber** means you finish with less than 20 % to spare, and **red** means you run out before the end, with a line saying where. On a route it assumes that you keep the power and speed of the last minute. It is a rough guide, only as good as your threshold power and W′. A free ride has no end, so it shows the time until W′ is empty, without a color.

### Zones

There are seven **power zones**, from your threshold power in the power profile, and five **heart rate zones**, from your maximum heart rate, which you enter in **☰ → Settings → Zones**. The same dialog shows both tables and lets you change the boundaries. Without a threshold power or a maximum heart rate, there are simply no zones of that kind.

- During the ride, power and heart rate fields carry their zone (except the whole-ride averages and normalized power), and so does the target power of a workout step. The zone of the power now comes from the 3 s average, so it does not flicker.
- After the ride, the ride dialog shows the time in each zone. A ride keeps the zones it started with, so a new threshold power does not change old rides.
- If a ride held a higher heart rate than your stored maximum for 5 s, the ride dialog offers to use it.
- The default boundaries are Strava’s. The zones agree with Strava only if the FTP and maximum heart rate set there are your threshold power and maximum heart rate here; Strava may estimate FTP by itself.

With **auto-pause** on (the default), the ride pauses after 5 s of no power and no cadence, and resumes when you pedal. It is off in a neutral zone.

## Main features

### Virtual and physical gears

With **virtual gears** the bike stays in one gear and the app shifts 24 gears by changing the resistance the trainer applies. With **physical gears** you shift your own bike, and the app sends the road unscaled. You choose at the first run and can change it in the settings, but not during a ride. Everything else works the same in both.

### Before you ride

**Load ride** for a route, a race, or a workout first shows what to have ready, so that there is still time to get off the bike. A [coach link](#coach-links-for-a-coach-in-a-chat-window) shows it too. **Continue** loads the ride, and **Back** returns to where you were (after a link, the home screen). Nothing has to be ticked.

| Reminder | Shown when the ride is expected to take                |
| -------- | ------------------------------------------------------ |
| Fan      | 5 min or more                                          |
| Water    | 10 min or more                                         |
| Towel    | 10 min or more                                         |
| Food     | 1 h or more                                            |
| Power    | 15 min or more, unless your device is already charging |

The expected time is par in a race, 3 or 12 minutes in a calibration race, the estimate of the route list on a route, and the length of a workout. Without a threshold power, the time of a route is not known, and the fan, water, towel, and power reminders are shown. Turn the reminders off with **☰ → Settings → Reminders before a ride**.

The dialog also warns when a route or race has a climb that is hard to turn: under 60 rpm on its steepest 500 m at your power for the ride. With virtual gears, **Easier gearing** may offer an easier gear table for this ride only; your setting stays. With physical gears, it says which cassette you would need. A free ride has no dialog.

A route ride can also be a [zone ride](#zone-rides), which you choose in this dialog.

### Zone rides

A route ride normally has one aim: to be faster than before. As a **zone ride** it is a training ride: you hold a power zone from start to finish, and the app sets up the gearing so that you can do so on the climbs too.

**Choosing.** In the **Before you ride** dialog of a route, under **Ride**, take **Zone** and one of Z1 to Z5 of your [power zones](#zones). **Best effort** is chosen every time the dialog opens. A zone ride needs a threshold power (an estimated one will do), and cannot be ridden on the omafiets, in a race, or in a workout. The expected time and the reminders follow your choice.

**Gearing.** The app plans with the middle of the zone (90 % of the upper boundary for Z1) and aims at 80 rpm on the steepest 500 m.

- **Virtual gears:** if your lowest gear is too hard for that, the app sets up 24 gears for this ride only. Descents are slower if the highest gear is easier than usual. Your setting stays.
- **Physical gears:** the app cannot change your cassette, so it lowers the [difficulty](#routes) for this ride, which also flattens descents and shortens the time. Tell it the chainrings and cassette of your bike, in the dialog or under **☰ → Settings → Gearing**. If even 10 % is not enough, use the bail-out gears. A change of difficulty, by the app or by you, does not stay for later rides.

**During the ride** the zone and its watts stand beside your power, with **Below**, **On target**, or **Above**, judged on the last 3 seconds. There is no ghost, and the zone cannot be changed.

**After the ride** you see how the time was split, such as **72 % in Z2 · 18 % below · 10 % above**. A zone ride that [counts](#racing-your-own-times) (which with physical gears means at 100 % difficulty) goes into the route’s table, marked with its zone. No rank is given. The ride picture names the zone and shows your share of time in it in place of the average speed.

### Bikes

**Load ride** on a route or a scored race also asks which bike you take. The **normal** bike is chosen every time; the **ⓘ** beside each shows what it is like, with its weight, drag (CdA), and rolling resistance (crr):

- **Normal** (8 kg): a good all-round road bike.
- **TT** (10 kg): slips through the air well, but is heavy.
- **Hill-climb** (6 kg): very light, and catches the wind.
- **Omafiets** (19 kg): grandma’s bike, heavy, upright, soft tyres, and one gear. A joke, mostly.

Which is faster on a given road is for you to judge. The app does not say: the expected time, the reminders, the times of the route list, and par are always those of the normal bike. In a race a good choice therefore gives a better score. All bikes share one table and one board for each course, and each entry shows its bike.

**The omafiets** has one gear, chosen for the course, so that it turns at 60 rpm at your average speed there (about 2.0 without a threshold power). With virtual gears, **Easier** and **Harder** do nothing. With physical gears, the dialog names the gear to take on your bike (“above 34×36” where it would take a cog larger than 36), and asks you not to shift. It has no bail-out gears.

Free rides, workouts, and calibration races are ridden on the normal bike. Times and scores from before bike types are on the **old standard** bike (10 kg, CdA 0.32, crr 0.004). Old scores are kept, but no longer rank.

### Bail-out gears

You cannot stand well on a trainer, so there are three extra easy steps below your lowest gear, for the climb where on the road you would stand for a few metres. Press **Easier** (or ←) below gear 1, or, with physical gears, at any time. **B1**, **B2**, and **B3** need about 87, 76, and 66 % of the force of gear 1, or of the gear you are in on your bike. **Harder** (or →) comes back. The box turns amber and says **Bail out**, so that you know it is a favour and not part of the bike.

On a route and in a race your speed comes from your power, so bail-out gears do not change your time or score. If you cannot hold the power, you still slow down. Elsewhere, distance grows more slowly in a bail-out gear. There are none in ERG, and every ride starts without one.

### Handlebar shifter (optional)

You can shift with two buttons on the handlebars instead of the keyboard. They keep working while another window (a video, say) has focus. You build it yourself from an Arduino-type board and two momentary buttons, and it connects to the computer with a USB cable. It needs Chrome or Chromium on a computer.

1. **Wire the buttons.** One between pin 2 and GND (harder), and one between pin 3 and GND (easier). No resistors are needed. Sealed buttons cope better with sweat. STL files for a printable case and button are in `hardware/shifter/case/`.
2. **Put the program on the board.** Upload `hardware/shifter/shifter.ino` from the app's source code with the Arduino IDE or `arduino-cli`. For a Nano clone, you may have to choose the old bootloader if the upload fails with `not in sync`.
3. **Connect it.** Close any serial monitor, switch on **Have Parborne shifters** under **☰ → Settings**, press **Connect shifter** on the home screen, and pick the board. On Linux, your user must be in the `dialout` or `uucp` group.

If you unplug the board, press **Connect Shifter** again after plugging it back in (on the home screen, or in the title bar of the ride view). The app does not reconnect it by itself.

In an ERG step, the buttons raise and lower the target power, as the arrow keys do. With physical gears, they take and leave the [bail-out gears](#bail-out-gears). The shifter is never needed for a ride: the keyboard and the on-screen buttons keep working.

### Connecting by itself at the next start

The app remembers the trainer and heart-rate strap you connect, and connects them again when you open it, as far as the browser lets it. Where it cannot, or a device is switched off, nothing happens, and you connect with the button as usual. Press a connected device's button to disconnect it, and the app no longer connects it by itself. The shifter is always connected with its button.

Chrome does not do this out of the box. Open `chrome://flags/#enable-web-bluetooth-new-permissions-backend` (in Chromium, the same address), set it to **Enabled**, restart the browser, and connect each device once. The setting is per browser and computer, and it is experimental, so it may change with a browser update.

### Your trainer

The app remembers each trainer by its Bluetooth name, and uses its values as soon as it connects. You can ride at once. If climbs or gears feel clearly too heavy or too light, run a test under **☰ → Settings → Trainer test**, with the trainer connected and no ride running. It does not change your power, times, or scores. There are two, and you run each on its own:

1. **Assumed weight.** Shift your bike to an easy gear and keep the wheel at about 18 km/h. For about four minutes the gradient rises from 1 to 4 % and falls again. To set how hard a climb feels, your trainer assumes how heavy the rider is. This test finds that figure, and the app corrects for it. It is not your weight.
2. **Highest gradient.** Shift to your easiest gear and pedal slowly. The gradient rises in steps of 2 % until the resistance stops rising. The steps get hard; the large **Stop** button ends them, and the result is then “at least” the last step.
   After either test, press **Save** to keep the result, or **Discard** to change nothing.

A test is not saved as a ride. It changes how a ride feels, not your time on a route. **☰ → Settings** shows the profile of the connected trainer, where you can type in another assumed weight or delete the profile.

### Structured workouts

A workout is a list of timed steps: **steady** at a power target, **free** (you shift), **ramp**, **max** effort, and **repeat**. A steady step runs in **ERG** (the trainer holds the power) or in **simulation** (you shift to reach the target shown).

- 17 workouts are built in, in eight types: tests, recovery, endurance, tempo and sweet spot, threshold, VO2max, sprint, strength and climbing.
- Powers are shares of your **power profile** (**☰ → Power profile**), so one workout fits any rider. With no threshold power set, an easy example value is used and you can ride at once.
- During a workout the view shows the whole plan with a "now" marker, a countdown, and the next step. **Skip** ends a step at once.
- ERG eases in from a standstill, so you can get going from rest. The shift buttons become **−5 W** and **+5 W**, and change the target for the step. Test steps cannot be changed, so results stay comparable.
- **Tests:** the 20 minute threshold test, the ramp test, and the threshold test series end with a result card. After the 20 minute and ramp tests nothing is set until you press **Set as my threshold power**. An effort of the series fills one of the two efforts that measure your threshold power (see [Races](#races-and-your-threshold-power-beta)). A measured threshold power (see [Races](#races-and-your-threshold-power-beta)) is only raised by a test, like by any other ride.
- You can add your own workouts: **Workout → Add your own workout**, then paste the text or choose a file. The format is in the [workout format](workout-format.html) page.

### Routes

Choose **Route…** to ride a real road from a GPX file. The app sets the gradient from the road's profile, scaled by the **difficulty** (10 to 100 %, so a steep climb can be made gentler).

- The route list has search, filters for length, climb, and time, sorting, favorites, and your recent routes (shown while the list is in its order by name, with no search or filter). Sorting by length, ascent, or time puts the smallest first, and by steepness the steepest; favorites stay on top. Each row shows a profile, the length, the ascent, and the average gradient.
- **Map** (on a screen of at least 700 × 500 px) shows the same routes on a world map, at their starts. Drag to move, and zoom with **+** and **−**, the wheel, a pinch, or a double-click. A number stands for several routes close together. Pick a marker to zoom in on the route, with its line and **Load ride**, and close its card to go back; **Details** takes you to its row in the list. Search and filters work on the map too.
- With a threshold power in your power profile, each route shows an **estimated time** at an easy, steady, or hard effort. It is a planning aid, not a promise.
- On a route your **speed comes from your power**, not from how fast the wheel turns: your weight, the [bike](#bikes), the road, and the wind decide it, as outside. The gear makes no difference to your time. Speed builds up, carries over a crest, and starts from 0 after a pause. The top speed is 70 km/h.
- A route can have a **wind**, which you feel in the legs: a headwind or a tailwind as the road turns. An arrow on the map shows where it blows, and the figures beside it show the headwind or tailwind right now. It comes with the GPX file and cannot be changed in the app.
- Several routes are built in. Add your own with **Add a route**, in the list.
- The route is drawn on a topographic map, north up. In the climb view the map follows you, about 5 km across, with most of it showing the road ahead; a button switches between this **Follow** view, **Action**, which is three times as close, and the **Whole route**. Without a connection you see the line, and the map where your browser still has it.
- The maps come from OpenTopoMap, whose server sees your IP address and which area you look at (in the route overview, every area you move to), which for a loop from home can be where you live. To stop that, switch off **Map background** in **☰ → Settings**.
- **Skip** (Enter twice) jumps to the next change of colour in the profile. The part you skipped turns grey, and its ascent does not count as climbed. When you reach the end of the route, the ride goes on as a free ride.

### Neutralized descents

A long or steep descent on a trainer is dull: there is nothing to steer, and pedalling hardly changes the time. Such stretches are **neutral zones**, grey and hatched on the profile and the map. They do not count, and pass in a short, fixed time.

- **Which stretches.** Those where a 75 kg rider on an ordinary road bike would coast faster than 40 km/h for 500 m or more, with the route’s wind. That is about −3.3 % without wind. The zone then takes in the whole descent around it, including gentler parts before, after, or between, up to where the road is flat or climbs for more than 100 m. Everyone gets the same zones, whatever their weight, bike, or difficulty.
- **In a zone.** A warning comes 200 m before. The trainer goes flat, and the bar counts down, such as **Neutral zone · 0:42**: 20 s plus 10 s per kilometre, at most 90 s. Pedal or rest, as you like. Auto-pause is off, and a pause does not make the zone any longer.
- **After it** you ride on at the speed you entered it with, so there is nothing to gain by sprinting into it.
- **What counts.** Your time, par, and the ghosts leave the zone out. So do the ride’s distance, descent, and averages. Route time estimates include the zones’ fixed times, as that is how long you are on the bike.
- **A zone at the finish** ends your race where it begins.
- **The `.fit` file** shows the zone as if you had coasted it, without power or heart rate, so that Strava draws the whole road. This takes longer than the countdown, so the activity starts a little earlier than your ride did, and looks a little longer.

### Racing your own times

Every route has a table of your 10 fastest times, and the fastest one rides with you as a **ghost**.

**Which rides count.** You ride the route from its start to its end, at 100 % difficulty all the way, and without a **Skip**. Virtual and physical gears share the table, as the gear does not change your time. A ride that does not count says why when it ends.

**The clock** starts when you press **Start** and stops when you cross the end of the route. It is a real clock: pauses, auto-pauses, a dropped trainer, and a reload all count, so a rest halfway up a climb is not free. Only the fixed time of a neutral zone is left out.

**The table** is in the expanded row of the route list, before the ride, and in the **Route complete** message and the ride dialog after it, with your new time highlighted. It shows rank, time, date, average power while moving, W/kg, heart rate, trainer, bike, and setup (rider and bike weight, CdA, and rolling resistance). On a narrow screen, tap a row for the rest. **≠** marks a time ridden with another rider weight than in your settings now, or on another trainer than the connected one. **×** deletes a time, after asking.

**The ghost** replays your fastest time, pauses included, on the elevation profile and the map. The figure beside the gradient is the gap: **−8 s** in green means you are 8 seconds ahead of it, **+12 s** in red that you are behind. The ghost leaves when the ride no longer counts, and says why. To ride without it, switch off **Ghost** in **☰ → Settings**.

**A new table** starts when the road or the wind of a route is different, or when it gets neutral zones. The name does not matter: delete a route and import the same file again, and its times are back. Changes of your weight or bike keep the table. The times are kept on this device only, and clearing the browser's data removes them.

### Races and your threshold power (beta)

Your **threshold power** is the one number for training and racing: roughly the power you can hold for a long, hard effort. It sets the power of your workouts, your power zones, and the route time estimates.

**Choose Race.** Two races measure it, both all-out: ride as far as you can in **3 minutes**, then on another day in **12 minutes** (the long one opens 20 minutes after the short one). Both are on a steady 3.8 % climb that is longer than anyone can ride in that time, so you don’t need to reach the end. If you have been advised against hard exercise, do not ride them.

- Every race starts with a 3 minute **warm-up** on a flat road, which is not recorded. A graph suggests the effort: build up gently, one short push, then ease off. The road stays flat, and you shift as you like. **Skip** in the title bar (or Enter twice) ends it early. The race starts only when you press **Start**.
- The screen counts down the time left, with a bar of the pacing phases the distance you have covered, the course profile, and a map that follows you. A prompt in large type paces you, and in the first half a target power says how hard to start.
- When the time is up, the road turns flat for a cool-down, and the result shows your average power and the distance. Press **Stop** when you are done. In any race, the figures, zone times, and picture of the ride end at the finish: the cool-down counts in none of them, while the .fit file keeps the whole ride.
- A race counts only in one piece: the whole time at 100 % difficulty, without a skip, a pause, a reload, or a gap of more than 5 seconds in the power readings. As soon as it can no longer count, the screen says why, and you can **Start again** or **Ride on**.
- If you measured your threshold power on the earlier courses, it stands. The new courses are used when you measure again, or for the one effort you still miss.

**After that, every ride can raise it.** When your best 3, 7, 12, or 20 minutes are above what your threshold power predicts, it goes up. It cannot be edited once measured.

**It is celebrated.** After the ride in which your threshold power is measured or goes up, a full screen shows the new number before the ride’s result:

- **Your threshold power** after a measurement, with W/kg and your par on a short, a middle, and a long course.
- **New best** when you are above the highest you have measured, your **peak**.
- **Welcome back** when you win back some of what had declined, with how far it is to your peak.
- When only **W′** grows, your sprint reserve, the ride’s result says so.

**Share** makes a picture of a rise, with the old and new number and the date, and without your weight or W/kg. A screen you did not see is not shown again; the history has the change. A value you typed in is not celebrated.

**What to ride next.** The home screen shows the effort that would raise your measured threshold power by 5 W, or back to your peak, for example “Hold 270 W for 12 min”, and **Ride the test** opens that test. **Hide** puts it away; **☰ → Settings** brings it back. The power profile shows it for 7, 12, and 20 minutes.

**It declines** if nothing confirms it: after 90 days without an effort close to your limit, by 1 % for every further 30 days, so first on day 120. In the two weeks before that, the home screen says by when to ride one hard effort, and which efforts count. After 180 days without a ride it is **provisional**, and both races measure it afresh.

**Tests instead of races.** An effort of the **Threshold test series** ridden in the last 180 days counts: one of 2 to 5 minutes replaces the short race, one of 10 to 20 minutes the long one. With both you are measured without racing.

**☰ → Power profile** shows your threshold power and W′, a curve of what they predict from 2 minutes to 3 hours with your best efforts as dots, and, until you are measured, which of the two efforts are done. Below, **History** shows your threshold power over time, with the peak, and every change with its ride. If a number came out wrong, press **Measure again**, which also forgets the peak.

Once your value is measured, **Race** lists the race courses instead.

### Racing against par (beta)

**Par** is the time you should need on a course: the time the app’s speed model gives at the one steady power your threshold power predicts for that long. Your **score** is how far from par you finish, such as **−0:48 · −2.1 %**. Under par is better. So a strong rider and a weak one can compare scores, although their times are far apart.

- **Choose Race.** Eight courses, from a few minutes to well over an hour, each with its length, ascent, your par, and your best effort. Only races started here are scored; the same road chosen under **Route** keeps its table of times. On a computer or tablet, **Map** shows the courses where they are, each with your predicted time; press one to choose it. It needs **Map background** in the settings.
- Every race starts with the warm-up. The ready screen shows par.
- **Ghosts.** Four can ride with you, each with its gap above the profile:
  - **The rider ahead** and **the rider behind** are other riders, each riding their best ranked race of this course, with their pacing, scaled to your par. They have their name. Their gaps are large: **+4 s** to the rider ahead, **−7 s** to the rider behind. Pass the rider ahead and they become the rider behind, and the next one appears. Over the first 100 m all are level. Where the screen has room, the gaps to riders further ahead follow the next one, smaller. Up to four riders ahead ride along, and the one behind: small white triangles on the profile and the map. The par and best ghosts are stacked on the profile when close together. On a phone the other riders are not drawn: their gaps and your place are shown.
  - **Your best** (★) is your best effort on the course, converted to today’s par, from this browser or your uploads.
  - **The par ghost** (P) rides the par ride: **8 s under par** in green, **12 s over par** in red.
- **Your place**, such as **4th of 12**, is among the riders of the course and you. It goes by the par in the app; the global board goes by the server’s figures, and is what counts.
- **Who sees rivals.** Sign in under **☰ → Account** and have a threshold power; nothing has to be uploaded. You appear as a rival to others by uploading a race that ranks. Without a connection the race runs with your best and par.
- Switch each ghost off by itself in **☰ → Settings**, or all of them with **Ghost**.
- A race counts from start to finish at 100 % difficulty without a skip. The clock runs through pauses.
- **It ranks** when your threshold power is measured. With an entered or provisional one, the score is **unofficial**. Without one there is no par, only your time.
- **Far under par** (more than 5 % above the power your threshold power predicts) does not rank either: you are stronger than we thought, and the ride raises your threshold power.
- A race in one piece, without a pause, also counts toward your threshold power at its own length.
- **Your efforts** keeps your 10 best ranked scores of each course, with the unofficial ones below. Deleting a race does not lower your threshold power. Each of these races, and each calibration race that counted, also keeps your power and heart rate for every second, on this device only.
- **Race form** in the **Race** dialog is the average of your best 5 of the last 10 ranked races, as a share of what your threshold power predicts. It needs 3.

Nobody holds the same power for an hour as for 20 minutes, so beyond 20 minutes the expected power keeps falling, and par on a long climb allows for it. The values behind par are a first guess and may still change.

You do not have to race. Enter a value in **☰ → Power profile**, or ride with none at all.

### Recording, `.fit` file, and ride picture

- One sample per second: power, cadence, heart rate, speed, distance, gradient, and (in a workout) the target.
- **Stop** saves the ride to the history (the last 30 are kept on this device, and also every ride with a calibration race or a counted threshold test effort, which you can still upload later) and opens the ride dialog. **☰ → History** shows past rides as cards, each with its figures and a graph of your power: over the plan for a workout, over the elevation for a route, and coloured by zone for a free ride. Press a card to open its ride dialog, where **Delete ride** removes it from the history. Files you downloaded or that are in the coach folder stay, and so do your route race times and board entries. What was kept of a calibration race is deleted with its ride.
- **Download .fit only** gives the file for Strava, named like `2026-12-21-1000-col-de-la-madone.fit`. In a workout it has one lap per step.
- **Download PNG** gives a 1080 × 698 px picture, the shape Strava’s website shows. A **route card** shows the profile you rode, coloured by gradient, with distance and ascent on two milestones, and time, power, speed, and heart rate below. A **workout card** shows the planned steps (steps you did not reach are dimmed), with duration and TSS on the milestones; after a test, one milestone shows the result. A **free ride card** shows your power over time in the colours of your zones, with time and distance on the milestones. Figures with no value are left out, and the card shows no threshold power or personal detail.
- Nothing downloads without a click.

### Backup data

**☰ → Backup data** keeps your data safe, or takes it to another computer. **Download backup** gives one file with your rides, settings, power profile, race times and efforts, trainer profiles, and imported workouts and routes. It holds your heart rate and weight, so keep it to yourself.

To bring it in, open **☰ → Backup data** there, or **Import a backup** on the first-run screen, and choose the file. Its rides and race times are added to those already there, and its settings, profile, and libraries replace them. Tick **Delete the rides, race times, and boards here** to take over only those of the file, for example to get rid of test rides. The history keeps the newest 30 rides, so without the tick older rides of the file may not fit. The app then restarts. The coach folder and the paired devices are not in the file: choose them again. The [data format](data-format.html) describes what the file holds.

**Delete all data in this browser**, in the same dialog, removes your rides, race times and boards, settings, power profile, libraries, trainer profiles, paired devices, the chosen coach folder, and your sign-in. Download a backup first if you may want them again: this cannot be undone. It does not touch your account and uploads on the server (delete them under **Account** first), the files in the coach folder, or files you downloaded. Other open tabs of the app are left, and the app starts as on your first visit. It is not available while a ride runs or is paused.

### Putting a ride on Strava

A route ridden with the **difficulty below 100 %**, even for part of the ride, or with a **Skip**, is saved without positions. Strava then shows no map for it, and it cannot take a segment record with a gentler climb or a shortcut.

Every file is marked as a **virtual ride**. Strava keeps virtual rides off the public segment leaderboards of real roads, but they count towards your power records.

The app is compatible with Strava, with no account link and no setup. It sends nothing to Strava; your browser only opens Strava's page. The ride dialog has the buttons for it, and the **(i)** next to the Strava button gives the steps:

1. Press **Download .fit and open Strava**. The file downloads and Strava's upload page opens in a new tab. If the browser blocks the tab, the dialog shows the address as a link.
2. Press **Copy description** (a short text with the figures of the ride, and the test result of a test workout). If the browser refuses the clipboard, the text appears in a box to copy by hand.
3. On Strava's page, choose the downloaded file and paste the description. Strava names the activity itself, and you can edit it there.
4. Save the activity.
5. To add the picture of the ride, press **Download PNG** and attach it on Strava, or press **Share** on a phone. Strava has no way for an app to add a picture.

Strava's help describes the [file upload](https://support.strava.com/hc/en-us/articles/216917947-Uploading-and-Importing-Activities). The upload page is made for a computer; whether it takes a file on a phone is not yet confirmed.

### Settings and other tools

- **☰ → Settings:** gearing, your weight, the trainer’s profile and test, the graph window, auto-pause, the map background, the ghost, the ride fields, the zones, and the two entries below.
- **☰ → About:** the version, the user guide, the privacy notice, the source code, and the licences.
- **☰ → Power profile:** your threshold power, measured in two races, from a test, entered by hand, or a rough estimate.
- **☰ → Settings → Calibration ride** (virtual gears only): steps through all 24 gears so you can check that each one changes the power sensibly.
- **☰ → Settings → Show debug drawer** (or D): raw readings and the last commands, for when something does not connect.

## Working with a coach or an AI agent

A coach needs no server and no account. A coach, human or AI, can still work with it in two ways. Both leave you in control: nothing is added to your library or started without your click.

### The coach folder (for an agent on your computer)

**☰ → Coach folder…** shares one folder on your computer with the app. It needs Chrome, Edge, or Chromium on a computer.

- **In:** the agent writes workout files or GPX routes into the folder's `inbox/`. When you start the app or choose a kind of ride, it asks "2 new items in the coach folder" with **Add to my library** or **Later**. A file that is not valid moves to `inbox/rejected/` with a note that says why.
- **Out:** when you press **Stop**, the app writes the ride to `rides/` as `.fit`, `.csv` (one row per second), and `.json` (a summary with power, normalized power, heart rate, per-step results, route, and difficulty). It also keeps `profile.json` (threshold power, W′, test efforts), `library.json` (everything you can ride), and session logs up to date.
- The app writes a `SKILL.md` into the folder (the [coach folder skill](../skills/parborne-coach-folder/SKILL.md)) that tells an agent how all of this works, so you can point an agent such as Claude Code at the folder and ask it to look at your last ride or build you a training week.
- After a restart the browser may ask once more for permission. Open the Coach folder dialog and choose **Allow access**.

### Coach links (for a coach in a chat window)

A coach that cannot see your folder can give you a link. Clicking it opens the app with one workout or route selected, and you press **Start** as usual.

- A link can name a built-in workout or route, set a workout's parameters for this ride only, or carry a one-off workout inside it.
- A link never starts a ride, and never changes your library, saved values, or profile. It waits while a dialog is open, and is ignored with a message during a ride.
- If a link does not work, the app says why in plain words and offers a text block to **Copy** and paste back to the coach.
- Give your coach the [coach links skill](../skills/parborne-coach-links/SKILL.md). It is also in the coach folder as `coach-links/SKILL.md`, and any chat assistant can use it.

### Account

An account is optional. It is for the global boards: upload your races, and compare your score against par with other riders.

- **Sign up:** **☰ → Account**, enter your e-mail address, and type the code that is mailed to you. Then pick a display name.
- **Passkey:** while signed in, **Add a passkey** lets you sign in later with your fingerprint, face, screen lock, or password manager. An e-mail code always works too.
- **Upload:** nothing goes to the server until you say so. While signed in, the result of every ride of at least 3 minutes has an **Upload** button, and so does that ride in **History**. Races go on the boards. Any other ride only counts toward your threshold power on the server: of it the server keeps your best 3, 7, 12, and 20 minutes, the date, and the length. Calibration efforts not yet uploaded are sent along with a race, as the server scores it from them. Or tick **Upload my rides automatically** (in **☰ → Settings**, under **Uploads**, or in a result): from then on they go up by themselves in this browser, and after a lost connection at the next start. An upload sends the power of every second, your weight, the bike, and the date. Heart rate only goes with races and test efforts, and only if you tick **Upload my heart rate too** there. You can delete an upload, see below.
- **Global boards:** each course has one, under its row in **Race** and in the result after a race. It lists one best race per rider with name, score, time, and threshold power, for the last 24 months (**Current**) or **All time**. Only signed-in riders see it. A race places once you upload it, if your threshold power was then measured and you were not far under par. A **▲** after a name means that the rider raised their threshold power in the last 30 days.
- **Your uploads:** **☰ → Account** lists what the server has of you, newest first, also uploads whose ride is no longer in this browser. **Delete** takes one off the server, and a race off the global board. This cannot be undone. The server computes your threshold power from what remains, so it can fall, and without the efforts it needs your later races get no score. Scores you already have do not change. The ride stays in your browser, its result and **History** show **Deleted from the server**, and it goes up again only if you press **Upload**. To withdraw your consent for the heart rate of an uploaded race, delete the race.
- **Download my data** (in **☰ → Account**) gives one file with everything the server holds about you: your account, passkeys, sign-in records, and uploads. It holds health and weight data. The [data format](data-format.html) describes it, so an AI agent can read it for you.
- **Sign out** forgets the account in this browser. Your rides stay.
- **Delete my account** (in **☰ → Account**) removes your name, every upload, your board places, and your passkeys from the server. You type `DELETE` to confirm. The data in your browser stays. Your device or password manager keeps its now useless passkeys: delete them there.

### Privacy

The app stores your settings, library, and history on your device. The coach folder is a folder you choose, and an agent only sees what is in it. A coach link carries its content in the address after `#`, which a browser never sends to a server. The one thing the app loads from elsewhere by itself is the map, behind a route and in the route overview: the addresses of the map pictures show which area is looked at. Your rides, route files, and figures are not sent, and **Map background** in the settings turns it off. If you make an account, the [privacy notice](privacy.html) says what it stores.

## Troubleshooting

- **The trainer does not appear in the browser's list.** Wake it by pedalling, and make sure no other app (a phone app, a head unit) is connected: a trainer accepts only one connection.
- **ERG does nothing.** If the trainer does not support target power, the app tells you before the start and runs ERG steps as free steps with the target shown.
- **A dialog is stuck behind another.** Result cards and the threshold power suggestion come first, then the ride dialog.
- **“Resistance looks wrong” appears on a climb.** The app compares your power with the speed and gradient of the last minute. If that fits a much lighter or heavier rider and bike than yours, check your weight in **☰ → Settings**. If it is right, run the **trainer test** (see [Your trainer](#your-trainer)). If the warning stays, the trainer is not giving the resistance the app asks for: the debug drawer (D) shows what was sent. On a route your time is not affected, because it comes from your power.
- **A new version does not show up.** Close the app completely and open it again, or look at **☰ → About** to see which version you have.
