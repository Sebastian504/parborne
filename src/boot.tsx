import { render } from 'preact';
import { registerSW } from 'virtual:pwa-register';
import type { ShifterLink, StrapLink, TrainerLink } from './ble/link';
import type { MockShifter, MockTrainer } from './ble/mock';
import { FtmsTrainer } from './ble/ftmsLink';
import { HrStrap } from './ble/hrLink';
import { SerialShifter } from './ble/serialShifter';
import { hasWebSerial } from './ble/support';
import { rememberedDevices } from './rememberedDevices';
import { CoachSync } from './coachSync';
import { Controller } from './controller';
import { downloadFit } from './download';
import { loadSettings } from './settings';
import { RouteLibrary } from './routeLibrary';
import { BOARD_DB, IdbBoardStore, MOCK_BOARD_DB } from './boardStore';
import { IdbRaceStore, MOCK_RACE_DB, RACE_DB } from './raceStore';
import { IdbStore, MOCK_RIDE_DB } from './storage';
import { apart } from './mockStorage';
import { WorkoutLibrary } from './workoutLibrary';
import { ProfileStore } from './powerProfile';
import { TrainerProfiles, TRAINERS_KEY } from './trainerProfile';
import skill from '../skills/parborne-coach-folder/SKILL.md?raw';
import linksSkill from '../skills/parborne-coach-links/SKILL.md?raw';
import { acceptHandOvers, CoachLinks, type TabChannel } from './coachLink';
import { acceptWipe } from './wipe';
import {
  canReload,
  fetchLatestVersion,
  UpdateNotice,
  updateMessage,
  watchForUpdates,
} from './appUpdate';
import { App } from './ui/App';
import './ui/styles.css';

/** The app itself. `takeHash` reads a link from the address bar and removes it. */
export function boot(
  channel: TabChannel | undefined,
  launchHash: string,
  takeHash: () => string,
): void {
  const workoutLibrary = new WorkoutLibrary();
  const routeLibrary = new RouteLibrary();
  // `?mock`: a fake trainer, strap, and shifter, no Bluetooth needed
  const mock = new URLSearchParams(location.search).has('mock');
  // On the live app a fake trainer's rides must never reach the boards or the rider's own data:
  // they have storage of their own and are sent nowhere
  const demo = mock && !import.meta.env.DEV;
  // shortcuts for development, never on the live app
  const devMock = mock && import.meta.env.DEV;
  let mockTrainer: MockTrainer | undefined;

  async function createTrainer(): Promise<TrainerLink> {
    if (!mock) return new FtmsTrainer();
    const { MockTrainer } = await import('./ble/mock');
    if (!mockTrainer) {
      const made = new MockTrainer({
        sawtooth: { periodS: 20, amplitude: 0.3, cadenceAmplitude: 0.02 },
      });
      // the trainer test needs steady readings
      controller.subscribe(() => {
        made.steady = !!controller.trainerTest?.running;
      });
      mockTrainer = made;
    }
    return mockTrainer;
  }

  async function createStrap(): Promise<StrapLink> {
    if (!mock) return new HrStrap();
    const { MockStrap } = await import('./ble/mock');
    return new MockStrap({ bpm: 142 });
  }

  let mockShifter: MockShifter | undefined;
  async function createShifter(): Promise<ShifterLink> {
    if (!mock) return new SerialShifter();
    const { MockShifter } = await import('./ble/mock');
    mockShifter ??= new MockShifter();
    return mockShifter;
  }

  const profile = new ProfileStore(demo ? apart(localStorage) : localStorage);
  // testing needs a threshold power: without one there is no par and there are no rivals
  if (devMock && !profile.profile.ability) {
    const at = new Date().toISOString();
    profile.addCalibration('short', { seconds: 180, watts: 283, at, course: 'mock' });
    profile.addCalibration('long', { seconds: 720, watts: 221, at, course: 'mock' });
  }
  const settings = loadSettings();
  // made before any trainer connects, so that it takes over the old trainer mass setting
  const trainers = new TrainerProfiles(
    localStorage,
    settings.trainerMass,
    mock ? `${TRAINERS_KEY}.mock` : TRAINERS_KEY,
  );
  const controller: Controller = new Controller({
    settings,
    trainers,
    profile,
    library: workoutLibrary,
    routes: routeLibrary,
    store: new IdbStore(indexedDB, demo ? MOCK_RIDE_DB : undefined),
    races: new IdbRaceStore(mock ? MOCK_RACE_DB : RACE_DB),
    boards: new IdbBoardStore(mock ? MOCK_BOARD_DB : BOARD_DB),
    createTrainer,
    createStrap,
    createShifter: mock || hasWebSerial() ? createShifter : undefined,
    remembered: mock ? undefined : rememberedDevices(),
    download: downloadFit,
    // ?mock&nofill: Skip cuts short as with a real trainer
    fillSkips: devMock && !new URLSearchParams(location.search).has('nofill'),
    onRideSaved: demo ? undefined : (ride) => sync.onRideSaved(ride),
    onDiagnostics: demo ? undefined : (text, startedAt) => sync.onDiagnostics(text, startedAt),
  });

  const sync: CoachSync = new CoachSync({
    workouts: workoutLibrary,
    profile,
    routes: routeLibrary,
    getSettings: () => controller.settings,
    getHistory: () => controller.history(),
    skill,
    linksSkill,
    appUrl: `${location.origin}${import.meta.env.BASE_URL}`,
  });
  // without its folder the coach sync writes nothing
  if (!demo) void sync.init();
  void controller.restoreDevices();
  if (!demo) profile.subscribe(() => void sync.onProfileChanged());

  const links: CoachLinks = new CoachLinks(
    {
      rideOn: () =>
        controller.recorder.status === 'running' || controller.recorder.status === 'paused',
      // the question about an interrupted ride comes first
      blocked: () =>
        !controller.recoveryChecked ||
        !!controller.recovered ||
        !!document.querySelector('.overlay'),
      select: (s) => {
        if (s.kind === 'route') {
          controller.selectRoute(s.route, s.id);
          return controller.route;
        }
        controller.selectWorkout(s.resolved, s.values, s.id, s.origin);
        return controller.workout;
      },
      current: () => controller.workout ?? controller.route,
      log: (line) => controller.logEvent(line),
    },
    () => ({
      workouts: workoutLibrary,
      routes: routeLibrary,
      profile: profile.profile,
      folderReady: sync.state === 'ready',
    }),
  );
  if (launchHash) links.submit(launchHash);
  if (channel) {
    acceptHandOvers(channel, (hash) => links.submit(hash));
    // another tab deletes this browser's data: leave the app, so that nothing is written back
    acceptWipe(
      channel,
      () => controller.recorder.status === 'running' || controller.recorder.status === 'paused',
      () => location.replace(`${location.pathname}?wiped`),
    );
  }
  window.addEventListener('hashchange', () => {
    const hash = takeHash();
    if (hash) links.submit(hash);
  });

  // A new version: say so (with its number) in a snack bar, and apply it as soon as nothing
  // would be lost, with one reload. The page also looks for a new version while it stays open
  // (an installed app is often resumed, not launched), when it comes back to the screen and
  // every half hour.
  const updates = new UpdateNotice();
  let announced = false;
  // a trainer test would be lost by a reload, like a result that waits for the rider
  const reloadable = () =>
    canReload(controller.recorder.status, controller.postRide !== undefined) &&
    !controller.trainerTest &&
    // a warm-up would be lost too
    !controller.race;
  const announce = async () => {
    if (announced) return;
    announced = true;
    const version = await fetchLatestVersion(import.meta.env.BASE_URL);
    updates.set(updateMessage(version, reloadable()));
    const apply = () => {
      if (reloadable()) void updateSW(true);
      else setTimeout(apply, 5000);
    };
    setTimeout(apply, 3000); // long enough to read the message
  };
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh: () => void announce(),
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      watchForUpdates(() => void registration.update().catch(() => undefined));
    },
  });
  // For tests in a real browser: the page's private file system stands in for the folder picker
  if (devMock) Object.assign(window, { __trainer: { controller, sync } });

  render(
    <App
      controller={controller}
      getMock={() => (mock ? mockTrainer : undefined)}
      mock={mock}
      sync={sync}
      library={workoutLibrary}
      routes={routeLibrary}
      links={links}
      updates={updates}
    />,
    document.getElementById('app')!,
  );
}
