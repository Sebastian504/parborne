# Release history

Each heading is a MINOR version, which comes with a new feature (and its PRD in `specs/`). The version is MAJOR.MINOR.REVISION; the revision rises with every update, starts again at 0 with each new minor version, and is not listed here. See `CLAUDE.md` for the rules. Newest first.

## 0.31: Zone rides

- **Ride a route in a power zone.** Before a route, choose **Zone** instead of **Best effort**, and hold Z1 to Z5 from start to finish. The ride view shows the zone beside your power and says **Below**, **On target**, or **Above**.
- **The climbs stay turnable.** With virtual gears the app sets up gears for the ride, so that you can turn 80 rpm on the steepest 500 m. With physical gears it lowers the difficulty for the ride, going by the chainrings and cassette of your bike (**☰ → Settings → Gearing**).
- **How well you held it** is shown after the ride: the share of the time below, in, and above the zone. A zone ride that counts goes into the route’s table, marked with its zone, without a rank. The ride picture names the zone and shows your time in it instead of the average speed.
- **Sorting the route list** now shows its effect at once, also on a phone: your recent routes are shown only while the list is in its order by name.

## 0.30: Timed calibration races

- **Try it without a trainer.** Add `?mock` to the address for a fake one. Its rides are kept apart from yours and are not uploaded.
- **Connect shifter** is shown only with **Have Parborne shifters** switched on in the settings. If you built the shifter, switch it on once.
- **Workouts are cards** in a grid, so a wide screen shows more of them.
- **Races come first.** Until your threshold power is measured, the other courses are folded away, and the dialog says when 1 of 2 races is measured.
- **The keys are shown** after setting up your bike and before your first race, no longer between the warm-up and the race.
- **Tidier results.** A first effort on a route or race course shows no table, and the buttons of the banner after a race are at its right edge.
- **Plainer words.** “Trainer mass” is now the weight the trainer assumes, and your best score is your best effort.
- **3 and 12 minutes.** The two races that measure your threshold power now end by the clock, so you know how long each takes before you start. They are on two new courses, a steady 3.8 % climb that nobody gets to the end of, and no race is too fast to count any more.
- **Pace by the clock.** The screen shows the time left, the pacing phases, and the distance. At the end the road turns flat for a cool-down.
- **A race that can no longer count says so at once,** and offers to start again or to ride on.
- **A shorter result after a ride.** The picture of the ride now heads it, in place of the title and the figures. A new threshold power or a grown sprint reserve has a green milestone on that picture, and the upload is offered there only when you are signed in. The Strava buttons are in one row with the downloads, with the steps behind an **(i)**.
- **A race’s figures end at its finish.** The cool-down counts in no figure, zone time, or picture. The .fit file still has the whole ride.
- What you have measured before stays. Tokyo, Zurich (short), and Montreal remain as routes and race courses.

## 0.29: Rival ghosts

- **Race real riders.** Signed in and with a threshold power, a race shows the rider next ahead of you to catch and the one next behind to stay away from, each riding as they really did, scaled to your par. Pass one and the next appears. Up to four riders ahead are on the profile and the map; on a phone, only the next gap is shown. The climb view’s map has a third view, **Action**, three times as close as the follow view.
- **Your place** on the road, such as 4th of 12, updates as you ride.
- **Your best ghost** is now on by default, and also comes from your uploads, so it is there on a new device.
- **Switch each ghost** off by itself in **☰ → Settings**.
- **Others can race you.** Your best ranked race on a course shows other signed-in riders your name and how far you were after each second. The global board now shows no time of day.

## 0.28: Your data

- **See and delete your uploads.** **☰ → Account** lists what the server has of you. Delete any upload, and it leaves the server and the global board. It does not come back by itself.
- **Download my data** gives everything the server holds about you as one file.
- **Delete my account** removes your name, uploads, board places, and passkeys.
- **Delete all data in this browser**, in **☰ → Backup data**, starts you over.
- The [data format](https://app.parborne.com/data-format.html) of both files is described, so an AI agent can read them for you.

## 0.27: Threshold progress

- **Getting stronger is celebrated.** After a ride that measures or raises your threshold power, a full screen shows the new number: **New best**, or **Welcome back** when you win back what had declined. **Share** makes a picture of a rise.
- **What to ride next.** The home screen shows the effort that would raise your threshold power by 5 W. Two weeks before it would decline, it says what to ride to keep it.
- **History.** The power profile shows your threshold power over time, your peak, and every change.
- **Upload any ride.** A hard effort in a workout, a route, or a free ride now counts on the server too. Such a ride goes on no board, and no heart rate is sent. If you had automatic upload on, it now covers these rides as well.
- **▲ on the global boards** marks a rider who raised their threshold power in the last 30 days.
- Test efforts that complete your measurement now do so as soon as you stop the ride.

## 0.26: Bike types

- **Choose your bike.** Before a route or a race, take the normal bike, a TT bike, a hill-climb bike, or grandma’s omafiets. Which is faster on that road is for you to judge. Times, reminders, and par stay those of the normal bike, so a good choice gives a better score.
- The omafiets has one gear, chosen for the course.
- **Bike weight, CdA, and rolling resistance are no longer settings.** The normal bike is 8 kg, 2 kg lighter than before, so par is faster on climbs.
- Because of that, scores from before are kept but no longer rank, and the global boards start afresh. Your tables of route times stay.
- A new version of the app is now also noticed when you click back into its window, not only after it was minimized.
- A coach now gets the list of built-in workouts and routes from [built-ins.md](https://app.parborne.com/built-ins.md), which is always up to date. Give your coach the new coach links skill.

## 0.25: Neutralized descents

- **Long and steep descents no longer drag on.** They are now **neutral zones**, grey and hatched on the profile and the map: the trainer goes flat, and they pass in 20 to 90 seconds. Pedal or rest. A warning comes 200 m before.
- They do not count: your time, par, ghosts, distance, and averages leave them out, and you ride on at the speed you came in with.
- On Strava the whole road still shows, as if you had coasted the descent, so the activity looks a little longer than your session.
- Routes with a neutral zone, such as Wuling Pass, Petersberg, and Tuscany, start a new table of times. Every other route keeps its times.

## 0.24: Before you ride

- **Before you ride.** **Load ride**, and a coach link, now remind you of the fan, water, a towel, food, and power, depending on how long the ride will take. Turn this off in **☰ → Settings**.
- **A warning for steep climbs.** When the steepest 500 m of a route would mean under 60 rpm in your lowest gear, you learn it before the start. With virtual gears, **Easier gearing** may help for that one ride.
- **Bail-out gears.** Three extra easy steps below your lowest gear, B1 to B3, for when you would stand on the road. With physical gears too, where the handlebar shifter now also works. Route times and scores are not affected.

## 0.23: Home screen

- **A home screen.** The app now opens on the four kinds of ride, with your trainer and heart rate strap above them, and returns there after a ride. The Start dialog is gone.
- **Get ready.** A new rider sees what to set up: the bike, the trainer, measuring your power, and an account. If you used the app before, it is one line. Hide it, or bring it back under **☰ → Help → Get ready**.
- **Upload from home.** Signed in, the last step uploads the efforts that measured your power, so that you get ranked.
- **Explore the routes** with a link below the tiles, straight to the map.
- **Back** on the ready card replaces **Cancel** and **Change**, and the card shows the route’s time estimate.
- The keys are now shown once before your first ride, not after the setup.
- Pedalling with no ride on no longer opens a question, and keys such as Space do nothing on the home screen.
- A new trainer no longer brings up an offer of the trainer test. It stays under **☰ → Settings → Trainer test**.
- Rides with a calibration race or a threshold test effort are no longer removed from **History** when it reaches 30 rides.

## 0.22: Par and scores

- **New built-in route:** Tuscany.
- **Global boards.** Each race course has a board for all riders, scored against par. Open it under the course in **Race**, or after a race. Signed-in riders only; a course race places once you upload it, and shows your name, score, time, and threshold power to other riders.
- **Upload races and test efforts.** Signed in, press **Upload** in a ride’s result or in **History**, or tick **Upload my races and test efforts automatically**. The server computes your time, par, and score itself. Nothing is sent otherwise.
- **About** now has its own item at the end of the menu, instead of a button in Settings.
- **Optional account (☰ → Account).** Sign in with a code sent by e-mail or with a passkey, and pick a display name. It does nothing yet: it is for global boards to come. Riding needs no account.
- The app has moved to **app.parborne.com**. What you saved at the old address does not follow by itself: import a backup of it (**☰ → Backup data**), install the app again, and choose your coach folder and trainer again.
- **Race against par (beta).** Once your threshold power is measured, **Race** lists eight courses, each with your **par**: the time you should need on it. Your score is how far under or over par you finish, so that it means the same for a strong and a weak rider.
- **Par rides with you** as a ghost, with the gap in seconds. You can have your best score ride beside it.
- **Your efforts**, your own best races, on every race course, and your **race form** in the Power profile after three ranked races.
- A race ridden in one piece counts toward your threshold power at its own length, so every hard race makes the next par harder.
- With a threshold power you entered yourself, scores are marked unofficial.
- **New built-in routes:** NY Central Park, Porlock Toll Road, and Worthy Toll Road.
- The ride picture is set in the app’s own font, and its main figures stand on milestones like those of the app: distance and ascent on a route, duration and TSS on a workout, and the result after a test.
- When importing a backup, you can delete the rides, race times, and efforts on the device, and keep only those of the file.
- **A simpler Power profile.** It shows your threshold power and W′, a **power curve** with your best efforts, and which of the two efforts of the measurement are done. A test of 3 or 12 minutes or a race fills each; the 7 minute effort and efforts typed in are gone, and **Measure again** starts over. Race form moved to **Race**.
- **Easier par on long courses.** Beyond 20 minutes, the power expected of you now falls further, closer to what riders really hold. A long race also counts for more toward your threshold power. Courses you finish in under 20 minutes keep their par.
- **A map of the race courses** (desktop and tablet): switch **Race** to **Map** to see every course with its name and the time you should need.
- **A long race course:** Kotor, 25 km and 1234 m of climbing, which takes about 100 minutes or more.
- Buttons have rounded corners again, to go with the milestone.
- In **Race**, the calibration races have their buttons on the right like the other races, and only the one to ride next stands out.
- **☰ → Backup data** saves all your data to one file and brings it in again, on this or another computer.
- **The app is now called Parborne**, with a milestone as its icon. Your rides, settings, and profile stay. The two coach skills are now `parborne-coach-folder` and `parborne-coach-links`.
- Races keep your power and heart rate for every second, on this device, so that they can go on the shared boards later.
- **Free rides get a picture too:** your power over time in the colours of your zones, with time and distance.
- The warm-up before a race now shows a graph of the suggested effort, with a short push before you ease off.

## 0.21: Rider ability

- **Threshold power** is now the one number for training and racing. It takes the place of FTP and critical power: your critical power (else your FTP) is taken over, and it sets workout targets, zones, route time estimates, and ride fields. Critical power is usually a few percent above FTP, so workouts may feel a little harder; lower the value in **☰ → Power profile** if they do.
- **Race (beta):** press **Start**, then **Race**, for two all-out races that measure your threshold power, a short one and a long one, each with a warm-up and pacing prompts. A test series effort you have already ridden counts as a race: with the 3 minute one you only ride the long race, and with the 12 minute one too you are measured at once.
- **Every ride can raise your threshold power.** A measured value cannot be edited, and it declines slowly when no hard effort confirms it for 90 days.
- A ride no longer asks you to set a higher FTP from your best 20 minutes: it raises your threshold power by itself. With none set, it still suggests one.
- Once your threshold power is measured, **Race** says that there is nothing you need to race, and folds the two calibration races away.
- The ride picture is now landscape, so that Strava’s website shows all of it instead of cutting off the top and bottom.
- The built-in "FTP test 20 min", "Critical power test", and "CP intervals" are now "Threshold test 20 min", "Threshold test series", and "Intervals above threshold".

## 0.20: Handlebar shifter

- **Shift with two buttons on the handlebars.** Build them from an Arduino-type board and connect it by USB, then press **Connect Shifter**. They work while another window has focus, and in an ERG step they raise and lower the target power. See the user guide for the wiring; a case to 3D-print comes with the source code. Needs Chrome or Chromium on a computer.
- **The app connects your trainer and heart-rate strap again at the next start**, where the browser allows it. In Chrome this takes a setting once; see the user guide.
- **New built-in routes:** Etna, Kotor, Lanzarote, Mt Blue Sky, Petersberg, and Puerto de la Ragua (from La Calahorra).
- **More built-in routes, most of them short:** Auckland, Cottonwood Canyon, Dutch Headwind Championships (short), Lima, Marburg, Montreal, Porto, Tokyo, and Zurich (short). Some come with a typical local wind.
- **The shifter is connected with its button only.** Reconnecting it by itself could leave it connected but not shifting.
- **Ride time estimates** in the route list are a little closer to the full calculation.
- **Every `.fit` file is now a virtual ride**, and the FIT sport type setting is gone. A route ridden below 100 % difficulty, or with a skip, is saved without positions, so Strava shows no map and matches no segments. Before, it was marked as indoor cycling, and removing the Indoor tag on Strava put it on the leaderboards; check the rides you have already uploaded that way.

## 0.19: Ride history

- **The history shows each ride as a card**, across the whole window, with its main figures and a graph of your power: over the plan for a workout, over the elevation for a route, and coloured by zone for a free ride.
- **30 rides are kept** instead of 10. The app also asks the browser not to discard its data.
- **Delete a ride:** open its card and press **Delete ride**.

## 0.18: Trainer profiles

- **Each trainer has its own profile**, remembered by its name and used as soon as it connects. Your old trainer mass setting goes to the first trainer you connect.
- **Trainer test:** **☰ → Settings → Trainer test** offers two tests, each on its own: one measures, in about four minutes, the rider mass your trainer assumes, so that the resistance fits, and one finds the steepest gradient the trainer really gives. Neither is saved as a ride.
- The trainer mass moved from **Advanced** to the new **Trainer** section of the settings, where you can also delete a profile.
- **Full screen:** starting a ride switches to full screen by itself, and **F** turns it on or off.
- **Skip from the keyboard** is now **Enter** pressed twice (it was **N**): the first press frames the Skip button, the second skips.

## 0.17: Route races

- **Race your own times.** Every route has a table of your 10 fastest times, before and after the ride. A ride counts when you ride it from start to end at 100 % difficulty without a skip. The clock starts when you press **Start**, and keeps running through pauses.
- **The ghost** of your fastest time rides with you on the profile and the map, and shows how many seconds you are ahead or behind. Switch it off with **Ghost** in **☰ → Settings**.
- Times are kept on this device only. Rides from before this version have none.
- **Choosing a ride no longer starts it.** The button now says **Load ride** (it was **Start ride**). The app then shows a big **Start ▶** button, and the ride begins when you press it, so you have time to switch on the fan first.

## 0.16: Wind and route speed

- **Your speed on a route now comes from your power.** The app works it out from your power, weight, drag, rolling resistance, the road, and the wind, as on a real road. The gear you are in, and a trainer that cannot give all the resistance asked for, no longer change your time. Speed builds up, and carries you over a crest.
- **Wind:** a route can have a wind, read from its GPX file. You feel the headwind or tailwind as the road turns, and see it on the map and beside the route figures.
- The built-in **Dutch Headwind Championships** (80 km/h from NNE) is new, and **Mt Ventoux** now has 20 km/h from the north-west.
- The app now changes only the trainer’s gradient, which every trainer applies. The **Gearing mode** setting is gone.
- The time estimate counts the wind, and allows up to 70 km/h downhill instead of 45.

## 0.15: Route overview map

- Choose a route by where it is: the **List / Map** switch in the route picker shows all your routes on a world map. Zoom from the whole world to a single valley, pick a marker to see its route up close, and start the ride from its card.
- The search and the filters work on the map too. Routes are added in the list.
- The map needs a window of at least 700 × 500 px and **Map background**. It loads map pictures from OpenTopoMap for the areas you look at.

## 0.14: Zones

- **Power zones** from your FTP and **heart rate zones** from your maximum heart rate, with Strava’s boundaries. Enter the maximum and change the boundaries in **☰ → Settings → Zones**.
- While riding, power and heart rate fields and the workout target show their zone.
- A route ridden below 100 % difficulty, or with a skip, is saved as indoor cycling, so that Strava matches no segments with it.
- After the ride, the ride dialog shows the time in each zone. The coach folder gets the zones and the times too.

## 0.13: Ride fields

- Choose what you see while riding: **☰ → Settings → Ride fields** switches fields on and off and puts them in your order.
- New fields: power, W/kg, cadence, and heart rate averaged over a few seconds or the ride, normalized power, % of FTP, the power of the current workout step, average speed, VAM and metres climbed on routes, work in kJ, energy in kcal, **W′ left**, and the work above critical power.
- The screen shows as many fields as fit, so a large screen shows more. **Field size** sets how big they are.
- **Hide fields without data** leaves out what there is nothing to show for.
- **W′ left** turns amber or red when it will not comfortably last to the end of your route or workout.
- On a route, the difficulty is outlined in red when it is not 100 %, as the gradient shown is then not the road’s.
- Average cadence now leaves out the time you are not pedaling, everywhere, including the `.fit` file and earlier rides.

## 0.12: Route map

- Fixed: climbs felt far too light and were ridden far too fast, because the app never sent more than about a tenth of the trainer’s highest gradient (2.7 % on a Decathlon RCR). Descents are now sent to the trainer too.
- On a climb, the app warns you if the resistance does not fit your weight, and the session log notes when the resistance is limited.
- The **☰** menu is grouped into **Training**, **App**, and **Help**. The calibration ride and the debug drawer moved to **☰ → Settings**, under **Troubleshooting**.
- Secondary buttons are lighter and have a clearer outline, so they are easier to see.
- The gradient and difficulty **−** and **+** buttons are slanted like the other ride controls.
- In ERG, the **−5 W** and **+5 W** buttons are narrower, next to the target.
- On a route, **Skip** now jumps to the next change of colour in the profile (before, only to the next climb, and not while on one). The skipped part turns grey, and its ascent does not count as climbed. The profile colours short stretches together with their neighbours.
- Routes are now drawn on a dark topographic map from OpenTopoMap, with relief, contours, roads, water, and place names: in the climb view, the ride view, and the route preview.
- In the climb view, the map follows you, about 5 km across. **Whole route** and **Follow** switch between the two.
- The map background is **on by default**. It loads map pictures from OpenTopoMap, whose server sees your IP address and which area you look at. Turn it off with **Map background** in **☰ → Settings**, and the app asks for nothing.
- Without a connection, the route is drawn as a line, as before.
- While the map follows you, your dot now sits back from the middle, so that about two thirds of the map show the road ahead. North is still up.
- The map that follows you now moves smoothly instead of in steps of one second.
- Trainer App is now free software under the GNU General Public License, version 3 or later. **About** links to the source code, the license, and the notices for third-party parts.

## 0.11: Strava hand-off

- The ride dialog has a **Strava** block. **Download .fit and open Strava** downloads the file and opens Strava's upload page in a new tab. **Copy description** copies the figures of the ride as a short text to paste into Strava.
- The app still sends nothing to Strava and needs no account link.
- On phones and other small screens, the ride view has a compact layout, and the shift buttons no longer cover the values.
- **Discard** on an interrupted ride asks before it deletes the ride.
- The button that starts a workout or route says **Start ride** (it was **Select** or **Use these values**).
- The target power is shown large beside your power, and averages and maximums are easier to read.
- The ride dialog names the ride, shows its figures (also for a free ride), and highlights one button: **Download .fit and open Strava**. The plain download is now **Download .fit only**.
- The history shows each ride's route or workout and average power.
- **Esc** closes dialogs, the start dialog and the ride view warn when no trainer is connected, and the first-run questions say what is still missing.
- A ride time past one hour fits its tile.
- In ERG, the buttons read **−5 W** and **+5 W**, with the target between them.
- A workout shows its planned ERG steps as ERG before the ride starts.
- The title bar is shorter once your devices are connected, and the route filters fit on a phone.
- **Stop ride** in **Workout complete** stops at once.
- The route **Camino de St Jacques** is spelled correctly, and the synthetic sample climb is no longer among the built-in routes.
- A new look: pine and chalk colors with green, a narrow typeface from road signs, contour lines that are drawn anew at every launch (closer together when the road is steeper), the gradient in its road color, slanted buttons, and a new logo and app icon.
- **Milestones** show how much is left: distance and climbing on a route, time and steps in a workout, and the next 5 km and 10 minutes in a free ride.
- ERG is now violet everywhere, so green means you.
- The **Start a ride** dialog shows three equal choices, each with its own picture and colour, and closes with **×**.
- In mock mode (`?mock`), **Skip** fills the skipped step or the way to the next climb with the data it would have recorded, to make test rides quickly.
- The frames of buttons, dialogs, and fields are brighter, so they stand out against the dark background.

## 0.10: Ride image

- After **Stop**, a dialog offers the ride instead of downloading the `.fit` by itself: **Download .fit**, and for a route or workout ride a 1080 × 1350 px picture with **Download PNG** and, where the browser can share files, **Share**.
- The route card shows the profile you rode, coloured by gradient, with distance, time, ascent, power, speed, and heart rate. The workout card shows the segments (steps not reached are dimmed) and the result of a test.
- **History** opens the same dialog for past rides.
- The `.fit` file is named like the picture: `2026-12-21-1000-col-de-la-madone.fit`.
- The app has a version number, shown in **☰ → Settings → About**, and a **User guide** as the first item of the **☰** menu. A snack bar announces a new version, and updates now install with one reload, also when the app was only resumed.

## 0.9: Physical gears

- Ride with the bike's own gears: the app only simulates the road. Chosen in the first-run questions or in the settings.

## 0.8: Coach links

- A coach in a chat window can give a link that opens the app with a workout or route selected (and parameters set). A link never starts a ride or changes your library.

## 0.7: Route library

- A route list with search, filters, sorting, favorites, recent routes, elevation thumbnails, and a time estimate from your FTP.
- More built-in routes: Albispass, Gotthard (Tremola), Nufenen Pass, Camino de St Jaques, Col de la Madone, and Wuling Pass.
- Dialogs close with a click on the background when nothing would be lost. ERG eases in from a standstill, and Harder and Easier adjust the target by 5 W.

## 0.6: Workout library

- A workout picker with search, type chips, duration chips, favorites, and recent workouts. Seventeen built-in workouts, and your own can be added and deleted.

## 0.5: Coach folder

- Share a folder with a coach or AI agent on the same computer: workouts and routes go in through `inbox/`, and rides, your power profile, and session logs come out.
- Better FTP test and three critical power tests. Plain-language connection errors that can be dismissed, and a session log.

## 0.4: Climbs

- Ride a real road from a GPX file: the app sets the gradient from the route's profile, scaled by the difficulty (10 to 100 %). Route card with profile and map, skip to the next climb, and built-in routes.
- Start dialog (free ride, workout, or route), first-run onboarding, burger menu, gear tables by chainring and cassette, and confirm dialogs.

## 0.3: Structured workouts

- Workouts of timed steps (steady, free, ramp, max, repeat) with ERG or simulation control, parameters, a target graph, countdowns, skip, FTP estimates, and one lap per step in the `.fit` file.
- Standalone documentation of the workout format.

## 0.2: Ride history graphs

- Rolling graphs of the last 1, 3, 5, or 10 minutes behind the live tiles.

## 0.1: First version

- Virtual gearing of a single-sprocket smart trainer over Bluetooth (FTMS), heart-rate strap, mock devices, recording once per second with pause and recovery, `.fit` export for Strava, ride history, and a calibration ride.
