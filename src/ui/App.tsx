import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Upcoming } from '../beforeRide';
import { hasWebBluetooth } from '../ble/support';
import type { MockTrainer } from '../ble/mock';
import type { Controller } from '../controller';
import { NUDGE_W } from '../controller';
import type { ConnectionStatus } from '../types';
import { Uploader } from '../uploader';
import { clock, dash, km, num } from './format';
import { FieldsDialog } from './FieldsDialog';
import { RideTiles, useFit } from './RideTiles';
import { ZonesDialog } from './ZonesDialog';
import { powerZone } from '../zones';
import { OFFERED_ZONES, zoneTarget, zoneWatts } from '../zoneRide';
import { CalibrationPanel } from './CalibrationPanel';
import { TrainerTestPanel } from './TrainerTestPanel';
import { Accounts, serverConfig } from '../account';
import { mockFieldSource } from '../mockField';
import { AboutDialog } from './AboutDialog';
import { gearName, nearestGear } from '../omafiets';
import { BeforeRide, beforeRide, type RideChoice } from './BeforeRide';
import { ZoneRideResult } from './ZoneRideResult';
import type { BikeId } from '../bikes';
import { AccountDialog } from './AccountDialog';
import { BackupDialog } from './BackupDialog';
import { HistoryPanel } from './HistoryPanel';
import { SettingsPanel } from './SettingsPanel';
import { WorkoutCard } from './WorkoutCard';
import { WorkoutPanel } from './WorkoutPanel';
import { RouteCard } from './RouteCard';
import { RoutePanel } from './RoutePanel';
import {
  CalibrationResult,
  Coaching,
  RacePanel,
  ScoredReady,
  Warmup,
  WarmupCard,
} from './RaceActivity';
import { raceLength, TimedCard } from './TimedRace';
import { ScoreResult } from './Board';
import { RACE_NAME } from '../abilityRace';
import { Home } from './Home';
import { NoTrainer } from './Tiles';
import { AccountsContext } from './GlobalBoard';
import { RideUpload, UploadContext } from './RideUpload';
import { Onboarding } from './Onboarding';
import { KeysInfo } from './KeysInfo';
import { Menu } from './Menu';
import type { CoachSync } from '../coachSync';
import { CoachFolderPanel } from './CoachFolderPanel';
import { InboxDialog } from './InboxDialog';
import { ConfirmDialog } from './ConfirmDialog';
import { GradientPanel } from './GradientControl';
import { Logo } from './Logo';
import { Milestones } from './Milestones';
import { NeutralBar } from './NeutralBar';
import { Relief } from './Relief';
import { markOnboarded, needsOnboarding, wasOnboarded } from '../settings';
import { loadGetReady, saveGetReady, type GetReady } from '../getReady';
import { loadEffort, type RouteLibrary } from '../routeLibrary';
import { formatTime, makeEstimator, routeFacts, timeParams } from '../routeFacts';
import type { WorkoutLibrary } from '../workoutLibrary';
import { PowerProfileDialog } from './PowerProfileDialog';
import { ResultCard } from './ResultCard';
import { PostRideDialog } from './PostRideDialog';
import { Celebration } from './Celebration';
import { HOME_TARGET_MINUTES } from '../progress';
import { BestTime, RaceResult } from './RaceTimes';
import type { CoachLinks } from '../coachLink';
import { LinkBanner, LinkDialog } from './CoachLinkNotice';
import { totalSeconds } from '../workout';
import { windLabel, type Route } from '../route';
import type { UpdateNotice } from '../appUpdate';

const FOCUS_KEY = 'trainer-app.focus';
/** How long the first Enter keeps Skip armed for the second one */
const SKIP_ARMED_MS = 3000;

interface Props {
  /** The message of a new version waiting to be installed, shown in the snack bar */
  updates: UpdateNotice;
  controller: Controller;
  mock: boolean;
  getMock: () => MockTrainer | undefined;
  sync: CoachSync;
  library: WorkoutLibrary;
  routes: RouteLibrary;
  links: CoachLinks;
}

const STATUS_LABEL: Record<ConnectionStatus, string> = {
  disconnected: 'disconnected',
  connecting: 'connecting…',
  connected: 'connected',
  reconnecting: 'reconnecting…',
};

function useRefresh(c: Controller) {
  const [, set] = useState(0);
  useEffect(() => {
    const off = c.subscribe(() => set((n) => n + 1));
    const id = setInterval(() => set((n) => n + 1), 250);
    return () => {
      off();
      clearInterval(id);
    };
  }, [c]);
}

export function App({
  controller: c,
  mock,
  getMock,
  sync,
  library,
  routes: routeLibrary,
  links,
  updates,
}: Props) {
  useRefresh(c);
  const [, setLinkRev] = useState(0);
  useEffect(() => links.subscribe(() => setLinkRev((n) => n + 1)), [links]);
  // Waiting coach links are applied once no dialog is open (FR-16.7)
  useEffect(() => void links.flush());
  const [showSettings, setShowSettings] = useState(false);
  const [showDebug, setShowDebug] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showBackup, setShowBackup] = useState(false);
  const [showAccount, setShowAccount] = useState(false);
  const [showAbout, setShowAbout] = useState(false);
  const [accounts] = useState(() => {
    const server = serverConfig();
    return server && new Accounts(server);
  });
  // the other riders of a race (FR-37.2)
  useState(() => {
    const server = accounts && {
      signedIn: () => !!accounts.remembered(),
      field: (courseId: string, course: string) => accounts.field(courseId, course),
    };
    // the built app never holds the test riders
    c.fieldSource = import.meta.env.DEV && mock ? mockFieldSource(server) : server;
  });
  // on the live app a fake trainer's races are never uploaded: there is nothing to pick from
  const demo = mock && !import.meta.env.DEV;
  const [uploader] = useState(
    () => accounts && new Uploader(accounts, demo ? async () => [] : () => c.localRaces()),
  );
  /** What waits for the rider to sign in */
  const [afterSignIn, setAfterSignIn] = useState<() => void>();
  const uploading =
    uploader && !demo
      ? {
          uploader,
          isSignedIn: () => !!accounts?.remembered()?.name,
          signedIn: (then: () => void) => {
            if (accounts?.remembered()?.name) return then();
            setAfterSignIn(() => then);
            setShowAccount(true);
          },
        }
      : undefined;
  // automatic upload looks for work at the start, after a ride, and when back online
  useEffect(() => {
    if (!uploader) return;
    let seen = '';
    const look = () => {
      const state = [
        c.boardRev,
        c.recorder.status,
        c.postRide?.id,
        c.profile.profile.efforts.length,
      ].join();
      if (state === seen) return;
      seen = state;
      void uploader.sync();
    };
    const online = () => void uploader.sync();
    look();
    const unsubscribe = c.subscribe(look);
    window.addEventListener('online', online);
    return () => {
      unsubscribe();
      window.removeEventListener('online', online);
    };
  }, [uploader]);
  const [showCal, setShowCal] = useState(false);
  const [showTest, setShowTest] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(needsOnboarding);
  const [showKeys, setShowKeys] = useState(false);
  /** The first race waits for the keys to be closed */
  const [keysThen, setKeysThen] = useState<() => void>();
  const [getReady, setGetReady] = useState(() => loadGetReady(wasOnboarded()));
  const keep = (change: Partial<GetReady>) =>
    setGetReady((was) => {
      const next = { ...was, ...change };
      saveGetReady(next);
      return next;
    });
  /** The one line of the checklist was opened into the box */
  const [checklistOpened, setChecklistOpened] = useState(false);
  /** The checklist was asked for from the menu, so it shows even with every step done */
  const [checklistAsked, setChecklistAsked] = useState(false);
  useEffect(() => {
    if (c.status.trainer === 'connected' && !getReady.trainer) keep({ trainer: true });
  });
  const [showCoach, setShowCoach] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [showFields, setShowFields] = useState(false);
  const [showZones, setShowZones] = useState(false);
  const [fit, setFit] = useFit();
  /** Start the picker at this workout's parameters */
  const [pickId, setPickId] = useState<string>();
  const [pickValues, setPickValues] = useState<{ effort: number }>();
  const coachMessage = sync.message;
  useEffect(() => {
    if (!coachMessage) return;
    const id = window.setTimeout(() => sync.clearMessage(), 8000);
    return () => window.clearTimeout(id);
  }, [coachMessage, sync]);
  const rideOn = c.recorder.status === 'running' || c.recorder.status === 'paused';
  const [snack, setSnack] = useState<string>();
  /** The first Enter arms Skip for the step named here; a second Enter skips it */
  const [skipArmed, setSkipArmed] = useState<string>();
  const skipArmedRef = useRef<string | undefined>(undefined);
  skipArmedRef.current = skipArmed;
  useEffect(() => {
    if (!skipArmed) return;
    const t = setTimeout(() => setSkipArmed(undefined), SKIP_ARMED_MS);
    return () => clearTimeout(t);
  }, [skipArmed]);
  /** What Skip would end now. Undefined while there is nothing to skip in a ride. */
  const canSkip = c.warmingUp || (rideOn && (c.route ? c.canSkipRoute : !!c.currentStep));
  const skipAt = !canSkip
    ? undefined
    : c.warmingUp
      ? 'warm-up'
      : c.route
        ? 'route'
        : `step ${c.position?.index}`;
  const skipLabel = c.warmingUp
    ? 'Skip warm-up'
    : c.route
      ? 'Skip to the next gradient change'
      : 'Skip step';
  const skipAtRef = useRef<string | undefined>(undefined);
  skipAtRef.current = skipAt;
  /** The picker of the kind of ride chosen on the home screen (FR-10.3, FR-11.4) */
  const [picker, setPicker] = useState<'workout' | 'route' | 'race'>();
  /** The dialog before a ride, and what **Continue** does (FR-32.1) */
  const [before, setBefore] = useState<{
    ride: Upcoming;
    go: () => void;
    /** What **Back** undoes; a picker stays open behind the dialog and needs nothing */
    back?: () => void;
  }>();
  const battery = useBattery();
  /** The route picker was opened by the link to the map */
  const [toMap, setToMap] = useState(false);
  /** A ride is chosen and waits for Start, so that the rider can get ready first */
  const [prepared, setPrepared] = useState(false);
  // a coach link chooses a ride too
  const ready = !rideOn && !c.warmingUp && (prepared || links.selected);
  const readyRef = useRef(false);
  readyRef.current = ready;
  const [climbFocus, setClimbFocus] = useState(() => localStorage.getItem(FOCUS_KEY) === 'climb');
  const toggleFocus = () =>
    setClimbFocus((v) => {
      localStorage.setItem(FOCUS_KEY, v ? 'ride' : 'climb');
      return !v;
    });

  /** Switches the browser to full screen and says how to get out again. `quiet` hides failures. */
  const enterFullscreen = (quiet = false) => {
    if (document.fullscreenElement) return;
    const el = document.documentElement;
    if (!el.requestFullscreen) {
      if (!quiet) setSnack('Full screen is not available in this browser.');
      return;
    }
    el.requestFullscreen().then(
      () => setSnack('Full screen. Press F or Esc to exit, or use the ☰ menu.'),
      () => {
        if (!quiet) setSnack('The browser did not allow full screen.');
      },
    );
  };
  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else enterFullscreen();
  };

  /** Home shows whenever no ride is running, paused, chosen, or warming up, and none is shown */
  const home =
    !rideOn &&
    !c.warmingUp &&
    !ready &&
    !c.postRide &&
    !c.ftpResult &&
    c.thresholdOffer === undefined;
  const homeRef = useRef(false);
  homeRef.current = home;

  /** Pause and resume, or start the chosen ride */
  const play = () => {
    if (picker || c.warmingUp) return;
    if (c.recorder.status === 'running' || c.recorder.status === 'paused') c.toggleRecording();
    else if (readyRef.current) startRide();
  };
  /** A tile: open its picker, and meanwhile look in the coach folder's inbox (when set up) */
  const pick = (kind: 'free' | 'workout' | 'route' | 'race', map = false) => {
    void sync.beforeStart();
    setToMap(map);
    if (kind !== 'free') return setPicker(kind);
    c.selectWorkout(undefined);
    prepare();
  };
  const startRide = () => {
    // the browser allows this only straight from a click or a key press
    enterFullscreen(true);
    links.dismiss();
    setPrepared(false);
    setPicker(undefined);
    c.toggleRecording();
  };
  /** The ride is chosen: show it, and wait for Start */
  const prepare = () => {
    links.dismiss();
    setPrepared(true);
    setPicker(undefined);
  };
  const beforeContent = (ride: Upcoming, choice?: { zone: number; bike: BikeId }) =>
    beforeRide(c.rideOutlook(ride, choice), c.settings, battery.current?.charging);
  /** Zone rides: on a route, not a race, and with a threshold power (FR-39.1) */
  const rideChoice = (ride: Upcoming): RideChoice | undefined => {
    const threshold = c.profile.threshold;
    if (ride.kind !== 'route' || !threshold) return undefined;
    const s = c.settings;
    return {
      zones: Array.from({ length: OFFERED_ZONES }, (_, i) =>
        zoneTarget(i + 1, threshold, s.zones.power),
      ),
      zone: s.rideZone,
      ...(s.gearing === 'physical'
        ? { gears: { chainrings: s.bikeChainrings, cassette: s.bikeCassette } }
        : {}),
      onGears: (bikeChainrings, bikeCassette) =>
        c.updateSettings({ ...c.settings, bikeChainrings, bikeCassette }),
    };
  };
  /** Before the warm-up of the first race: the keys once more, then `start` (FR-31) */
  const afterKeys = (ride: Upcoming, start: () => void) => {
    const race = ride.kind === 'calibration' || ride.kind === 'scored';
    if (race && !getReady.keys) setKeysThen(() => start);
    else start();
  };
  /** **Load ride**: first what to have ready, if there is anything to say */
  const load = (ride: Upcoming, go: () => void) => {
    // no reminders during a ride
    if (!rideOn && beforeContent(ride)) setBefore({ ride, go });
    else afterKeys(ride, go);
  };
  /** Back from the ready card: home, with nothing chosen */
  const cancelReady = () => {
    links.dismiss();
    setPrepared(false);
    c.selectWorkout(undefined); // clears a route too
  };

  // Button labels in the title bar, only while it fits on one row
  const bar = useRef<HTMLElement>(null);
  const [labels, setLabels] = useState(true);
  const labelsFailedAt = useRef(0);
  useLayoutEffect(() => {
    const el = bar.current;
    if (!el) return;
    const kids = Array.from(el.children) as HTMLElement[];
    const first = kids[0];
    // Items are centred, so compare the middles: another row is at least a button height lower
    const mid = (k: HTMLElement) => k.offsetTop + k.offsetHeight / 2;
    const wrapped = !!first && kids.some((k) => Math.abs(mid(k) - mid(first)) > 15);
    if (labels && wrapped) {
      labelsFailedAt.current = el.clientWidth;
      setLabels(false);
    } else if (!labels && el.clientWidth > labelsFailedAt.current + 24) {
      setLabels(true); // wider than when they last did not fit: try again
    }
  });

  useEffect(
    () =>
      updates.subscribe(() => {
        setSnack(updates.message);
      }),
    [updates],
  );
  // a threshold power that declined changes targets and zones: say so (FR-28)
  useEffect(() => {
    const check = () => {
      const d = c.profile.takeDecline();
      if (d) {
        setSnack(
          `Your threshold power is now ${d.now} W (was ${d.was} W): no recent effort confirmed it. Workout targets and zones follow. Win it back with one hard effort.`,
        );
      }
    };
    check();
    const id = window.setInterval(check, 60_000);
    return () => window.clearInterval(id);
  }, [c]);
  // tests already ridden can stand in for the races: not in the middle of a ride (FR-28.2)
  useEffect(() => {
    if (rideOn) return;
    const m = c.profile.measureFromTests();
    if (m) {
      setSnack(
        `Your threshold power is now measured from your test efforts: ${m.now} W. No race needed.`,
      );
    }
  }, [c, rideOn, c.profile.profile.efforts]);
  const massWarning = c.massWarning;
  useEffect(() => {
    if (massWarning) setSnack(massWarning.text);
  }, [massWarning?.id]);
  useEffect(() => {
    if (!snack) return;
    // a warning has to be readable from the saddle
    const long = snack === massWarning?.text || snack.startsWith('Your threshold power');
    const t = setTimeout(() => setSnack(undefined), long ? 15000 : 6000);
    return () => clearTimeout(t);
  }, [snack]);

  const [confirmStop, setConfirmStop] = useState(false);
  const stop = () => setConfirmStop(true);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const playRef = useRef(play);
  playRef.current = play;
  const toggleFullscreenRef = useRef(toggleFullscreen);
  toggleFullscreenRef.current = toggleFullscreen;

  useEffect(() => {
    // `:focus-visible` cannot tell: a clicked button matches it as soon as a key is pressed
    let tabbed = false;
    const onPointer = () => {
      tabbed = false;
    };
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === 'Tab') tabbed = true;
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector('.overlay')) return; // a dialog is open: keys belong to it
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(t.tagName)) return;
      // on home only full screen and the debug drawer have keys; Space presses nothing (FR-31.9)
      if (homeRef.current && !['f', 'F', 'd', 'D'].includes(e.key)) {
        if (e.key === ' ') e.preventDefault();
        return;
      }
      if (e.key === 'Enter') {
        // Enter on a control reached with the keyboard presses that control
        if (tabbed && t.matches('a, button, summary, [tabindex]')) return;
        const at = skipAtRef.current;
        if (!at) return;
        e.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur();
        const second = skipArmedRef.current === at;
        skipArmedRef.current = second ? undefined : at;
        setSkipArmed(skipArmedRef.current);
        if (second) c.skip();
        return;
      }
      const act: Record<string, () => void> = {
        ArrowRight: () => c.shift(1),
        ArrowLeft: () => c.shift(-1),
        ArrowUp: () => c.changeGradient(1),
        ArrowDown: () => c.changeGradient(-1),
        ' ': () => playRef.current(),
        f: () => toggleFullscreenRef.current(),
        F: () => toggleFullscreenRef.current(),
        v: () => c.route && toggleFocus(),
        V: () => c.route && toggleFocus(),
        d: () => setShowDebug((v) => !v),
        D: () => setShowDebug((v) => !v),
      };
      const fn = act[e.key];
      if (!fn) return;
      e.preventDefault();
      (document.activeElement as HTMLElement | null)?.blur();
      setSkipArmed(undefined);
      fn();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointer, true);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointer, true);
    };
  }, [c]);

  const physical = c.settings.gearing === 'physical';
  /** The omafiets' one gear, as the nearest one of a real bike (FR-34.6) */
  const one = c.state.oneGear && !c.ergActive ? nearestGear(c.state.omaRatio) : undefined;
  // the warm-up is a flat road, not the course
  const course = c.warmingUp ? undefined : c.route;
  // a race by time shows the clock, not the course (FR-38.4)
  const timed = c.warmingUp ? undefined : c.calibrationRace;
  const climb = !!course && !timed && climbFocus;
  const linkNotice = links.notice;
  // a coach link chooses the ride without **Load ride**: the dialog opens over the ready card
  const askedFor = useRef<typeof linkNotice>(undefined);
  useLayoutEffect(() => {
    if (linkNotice?.kind !== 'ok' || askedFor.current === linkNotice) return;
    askedFor.current = linkNotice;
    const ride: Upcoming | undefined = c.workout
      ? { kind: 'workout', resolved: c.workout.resolved }
      : c.route && { kind: 'route', route: c.route };
    if (ride && beforeContent(ride)) setBefore({ ride, go: () => undefined, back: cancelReady });
  }, [linkNotice]);
  const live = c.state.snapshot();
  const rec = c.recorder;
  const active = rec.status === 'running' || rec.status === 'paused';
  const openTest = () => {
    c.closeTrainerTest();
    setShowTest(true);
  };
  const startLabel =
    rec.status === 'running' ? 'Pause' : rec.status === 'paused' ? 'Resume' : 'Start';
  const targetZone = powerZone(c.currentTarget, c.zones);
  const ergMissing =
    c.status.trainer === 'connected' &&
    !c.ergAvailable &&
    !!c.workout?.steps.some((s) => s.control === 'erg');
  return (
    <AccountsContext.Provider value={accounts}>
      <UploadContext.Provider value={uploading}>
        <main>
          {!hasWebBluetooth() && !mock && (
            <p class="warn">
              Web Bluetooth is not available. Use Chrome or Chromium over HTTPS or localhost. On
              Linux, enable chrome://flags/#enable-experimental-web-platform-features. To try the
              app without hardware, open it with <code>?mock</code>.
            </p>
          )}

          {linkNotice && linkNotice.kind !== 'error' && (
            <LinkBanner notice={linkNotice} onDismiss={() => links.dismiss()} />
          )}

          <header
            class={`topbar${labels ? '' : ' nolabels'}${home ? ' athome' : ''}${mock ? ' mock' : ''}`}
            ref={bar}
          >
            <Logo />
            {home ? (
              <>
                <strong class="wordmark">Parborne</strong>
                {mock && <span class="badge">mock</span>}
                <span class="spacer" />
              </>
            ) : (
              <>
                <DeviceButton
                  label="Trainer"
                  status={c.status.trainer}
                  name={c.trainer?.deviceName}
                  onClick={() =>
                    c.status.trainer === 'disconnected'
                      ? c.connect('trainer')
                      : c.disconnect('trainer')
                  }
                />
                <DeviceButton
                  label="HR (optional)"
                  status={c.status.strap}
                  name={c.strap?.deviceName}
                  onClick={() =>
                    c.status.strap === 'disconnected' ? c.connect('strap') : c.disconnect('strap')
                  }
                />
                {c.showShifter && (
                  <DeviceButton
                    label="Shifter"
                    status={c.status.shifter}
                    name={c.shifter?.deviceName}
                    onClick={() =>
                      c.status.shifter === 'disconnected'
                        ? c.connect('shifter')
                        : c.disconnect('shifter')
                    }
                  />
                )}
                {c.limited && <span class="limited">Resistance limited</span>}
                {c.ergActive && (
                  <span class="badge erg" title="The trainer is holding the target power">
                    ERG
                  </span>
                )}
                {mock && <span class="badge">mock</span>}
                <span class="spacer" />
                <div class="controls">
                  <button
                    class="icon primary"
                    aria-label={startLabel}
                    title={`${startLabel} (space)`}
                    onClick={play}
                    disabled={c.warmingUp}
                  >
                    <span aria-hidden="true">{rec.status === 'running' ? '⏸' : '▶'}</span>
                    <span class="lbl">{startLabel}</span>
                  </button>
                  {(c.workout || c.route) && (
                    <button
                      class={`icon skip${skipAt && skipArmed === skipAt ? ' armed' : ''}`}
                      aria-label={skipLabel}
                      title={`${skipLabel} (Enter twice)`}
                      onClick={() => {
                        setSkipArmed(undefined);
                        c.skip();
                      }}
                      disabled={!c.warmingUp && (c.route ? !c.canSkipRoute : !c.currentStep)}
                    >
                      <span aria-hidden="true">⏭</span>
                      <span class="lbl">Skip</span>
                    </button>
                  )}
                  <button
                    class="icon"
                    aria-label="Stop"
                    title="Stop ride"
                    onClick={stop}
                    disabled={!active}
                  >
                    <span aria-hidden="true">⏹</span>
                    <span class="lbl">Stop</span>
                  </button>
                </div>
                <span class="ridemode" title="Chosen when you press Start">
                  {c.race
                    ? RACE_NAME[c.race.kind]
                    : c.route
                      ? active && rec.ride?.calibration
                        ? RACE_NAME[rec.ride.calibration.kind]
                        : `${active && rec.ride?.scored ? 'Race' : 'Route'}: ${c.route.name}`
                      : c.workout
                        ? `Workout: ${c.workout.resolved.name}`
                        : 'Free ride'}
                </span>
              </>
            )}
            <Menu
              groups={[
                {
                  title: 'Training',
                  items: [
                    { label: 'History', onSelect: () => setShowHistory(true) },
                    {
                      label: c.profile.threshold
                        ? `Power profile · ${c.profile.threshold} W`
                        : 'Power profile · set your threshold power',
                      onSelect: () => setShowProfile(true),
                    },
                    {
                      label:
                        sync.state === 'needs-permission'
                          ? 'Coach folder… (needs access)'
                          : 'Coach folder…',
                      onSelect: () => setShowCoach(true),
                    },
                  ],
                },
                {
                  title: 'App',
                  items: [
                    { label: 'Settings', onSelect: () => setShowSettings(true) },
                    { label: 'Backup data', onSelect: () => setShowBackup(true) },
                    ...(accounts
                      ? [{ label: 'Account', onSelect: () => setShowAccount(true) }]
                      : []),
                    {
                      label: document.fullscreenElement
                        ? 'Exit full screen (F)'
                        : 'Full screen (F)',
                      onSelect: toggleFullscreen,
                    },
                  ],
                },
                {
                  title: 'Help',
                  items: [
                    {
                      label: 'User guide',
                      onSelect: () =>
                        window.open(`${import.meta.env.BASE_URL}user-guide.html`, '_blank'),
                    },
                    ...(home
                      ? [
                          {
                            label: 'Get ready',
                            onSelect: () => {
                              setChecklistAsked(true);
                              setChecklistOpened(true);
                              keep({ show: 'box' });
                            },
                          },
                        ]
                      : []),
                    { label: 'Controls', onSelect: () => setShowKeys(true) },
                    { label: 'About', onSelect: () => setShowAbout(true) },
                  ],
                },
              ]}
            />
          </header>

          {c.errorEntries.map(([slot, m]) => (
            <div class="error-row" role="alert" key={slot}>
              <span class="error">{m}</span>
              <span class="row">
                {!showDebug && <button onClick={() => setShowDebug(true)}>Show details</button>}
                <button onClick={() => c.dismissError(slot)}>Dismiss</button>
              </span>
            </div>
          ))}

          {/* the time of a calibration race is up: its one result, and the cool-down */}
          {c.routeMessage && c.recorder.ride?.calibration && (
            <div class="banner" role="status">
              <div class="banner-text">
                <span>
                  <strong>Time is up</strong> · Cool down on a flat road. Recording continues until
                  you stop.
                </span>
                <CalibrationResult ride={c.recorder.ride} />
              </div>
              <span class="row">
                <button onClick={stop}>Stop ride</button>
                <button onClick={() => c.dismissRouteMessage()}>Dismiss</button>
              </span>
            </div>
          )}
          {c.routeMessage && !c.recorder.ride?.calibration && (
            <div class="banner" role="status">
              <div class="banner-text">
                <span>
                  <strong>Route complete</strong> · {c.route?.name},{' '}
                  {c.route ? km(c.route.length) : ''} km. Recording continues with a 0 % gradient;
                  the gradient keys work as before.
                </span>
                {c.recorder.ride?.scored ? (
                  <ScoreResult c={c} ride={c.recorder.ride} onCalibrate={() => setPicker('race')} />
                ) : (
                  c.recorder.ride && <RaceResult c={c} ride={c.recorder.ride} />
                )}
                {c.recorder.ride && <ZoneRideResult ride={c.recorder.ride} />}
              </div>
              <span class="row">
                <button onClick={stop}>Stop ride</button>
                <button onClick={() => c.dismissRouteMessage()}>Dismiss</button>
              </span>
            </div>
          )}
          {/* its own bar: inside the green one, a race on no board would look fine */}
          {c.routeMessage && c.recorder.ride && <RideUpload c={c} ride={c.recorder.ride} />}

          {active && c.status.trainer === 'disconnected' && (
            <NoTrainer onConnect={() => void c.connect('trainer')} />
          )}

          {c.notice && !home && <p class="warn">{c.notice}</p>}
          {c.workout && !c.notice && ergMissing && (
            <p class="warn">
              {physical
                ? 'This trainer cannot hold a target power. The ERG steps run as gradient steps: shift on your bike to reach the target shown.'
                : 'This trainer cannot hold a target power. The ERG steps run as gear-and-gradient steps: shift to reach the target shown.'}
            </p>
          )}

          {c.warmingUp && <Warmup c={c} />}
          {active && <Coaching c={c} onAgain={() => void c.restartRace().then(prepare)} />}
          {active && c.route && <NeutralBar c={c} />}

          {home ? (
            <Home
              c={c}
              accounts={accounts}
              uploader={uploader}
              library={routeLibrary}
              picking={!!picker}
              mock={mock}
              getReady={getReady}
              opened={checklistOpened}
              asked={checklistAsked}
              onOpen={() => setChecklistOpened(true)}
              onAsked={setChecklistAsked}
              onHide={() => {
                setChecklistAsked(false);
                keep({ show: 'hidden' });
              }}
              onSetup={() => setShowOnboarding(true)}
              onAccount={() => setShowAccount(true)}
              onTile={pick}
              onTest={() => {
                setPickId('builtin:critical-power-test');
                setPickValues({ effort: HOME_TARGET_MINUTES });
                pick('workout');
              }}
            />
          ) : (
            <section class={`centre${climb ? ' climb' : ''}`}>
              <div class="left">
                <Relief gradientPct={c.state.gradient * 100} />
                {timed ? (
                  <TimedCard c={c} kind={timed} />
                ) : course ? (
                  <RouteCard c={c} climb={climbFocus} onToggle={toggleFocus} />
                ) : c.warmingUp ? (
                  <WarmupCard c={c} />
                ) : (
                  <>
                    <WorkoutCard c={c} />
                    <GradientPanel c={c} />
                  </>
                )}
                {/* on a route they stand beside the map, inside the route card */}
                {!course && !c.warmingUp && <Milestones c={c} />}
              </div>
              <RideTiles c={c} climb={climb} onFit={setFit} />
            </section>
          )}

          {ready && !picker && (
            <div class="ready-layer">
              <div class="ready-card" role="region" aria-label="Ready to start">
                <strong class="ready-name">
                  {c.race
                    ? `${RACE_NAME[c.race.kind]}: ${
                        c.race.kind === 'scored' ? c.route?.name : raceLength(c.race.kind)
                      }`
                    : c.route
                      ? c.route.name
                      : c.workout
                        ? c.workout.resolved.name
                        : 'Free ride'}
                </strong>
                {c.race && c.race.kind !== 'scored' && (
                  <span>
                    Ride as far as you can. Have a drink and switch on the fan. It is an all-out
                    effort: start pedalling as soon as you press Start, and do not pause.
                  </span>
                )}
                {c.race?.kind === 'scored' && <ScoredReady c={c} />}
                <span class="hint">
                  {c.route
                    ? 'You are not riding yet. The clock starts when you press Start.'
                    : 'You are not riding yet.'}
                </span>
                {c.readyZone?.zone ? (
                  // a zone ride is not against the best time (FR-39.7)
                  <span>
                    Zone {c.readyZone.zone.target.zone} · {zoneWatts(c.readyZone.zone.target)}
                    {c.readyZone.seconds !== undefined && ` · ${formatTime(c.readyZone.seconds)}`}
                  </span>
                ) : (
                  <>
                    {c.route && !c.race && <RouteEstimate c={c} route={c.route} />}
                    {c.route && !c.race && <BestTime c={c} route={c.route} />}
                  </>
                )}
                {c.status.trainer === 'disconnected' && (
                  <NoTrainer onConnect={() => void c.connect('trainer')} />
                )}
                <button class="primary go" onClick={startRide}>
                  Start <span aria-hidden="true">▶</span>
                </button>
                <button onClick={cancelReady}>Back</button>
              </div>
            </div>
          )}

          {confirmStop && (
            <ConfirmDialog
              title="Stop and finish this ride?"
              message="The ride is saved to your history and can be exported."
              confirmLabel="Stop ride"
              danger
              onConfirm={() => {
                setConfirmStop(false);
                void c.stop();
              }}
              onCancel={() => setConfirmStop(false)}
            />
          )}

          {!home && (
            <footer
              class={`bottombar${c.ergActive ? ' erg' : ''}${physical && !c.ergActive ? ` bailbox${live.bailOut ? ' bail' : ''}` : ''}`}
            >
              <button
                class="shift"
                onClick={() => c.shift(-1)}
                disabled={c.ergActive ? !c.canNudge : !c.canShiftEasier}
                title={c.canNudge ? 'Lower the target power by 5 W for this step' : undefined}
              >
                {c.ergActive ? `−${NUDGE_W} W` : '◀ Easier'}
              </button>
              <div class={`gear${live.bailOut && !c.ergActive ? ' bail' : ''}`}>
                <div class="label">
                  {c.ergActive
                    ? 'Target W'
                    : one
                      ? 'One gear'
                      : live.bailOut || physical
                        ? 'Bail out'
                        : 'Gear'}
                </div>
                <div
                  class={`gear-num${c.ergActive ? ' erg' : ''}`}
                  aria-hidden={live.bailOut ? 'true' : undefined}
                >
                  {c.ergActive
                    ? num(c.currentTarget)
                    : one
                      ? physical
                        ? gearName(one)
                        : live.ratio.toFixed(2)
                      : live.bailOut
                        ? `B${live.bailOut}`
                        : physical
                          ? 'Off'
                          : live.gear}
                </div>
                <span class="sr-only" role="status">
                  {live.bailOut ? `Bail-out gear ${live.bailOut}` : ''}
                </span>
                {(c.ergActive || (!physical && !one)) && (
                  <div class="ratio">
                    {c.ergActive
                      ? [
                          c.nudgeWatts
                            ? `ERG ${c.nudgeWatts > 0 ? '+' : '−'}${Math.abs(c.nudgeWatts)}`
                            : 'ERG',
                          targetZone && `Z${targetZone}`,
                        ]
                          .filter(Boolean)
                          .join(' · ')
                      : live.ratio.toFixed(2)}
                  </div>
                )}
              </div>
              <button
                class="shift"
                onClick={() => c.shift(1)}
                disabled={c.ergActive ? !c.canNudge : !c.canShiftHarder}
                title={c.canNudge ? 'Raise the target power by 5 W for this step' : undefined}
              >
                {c.ergActive ? `+${NUDGE_W} W` : 'Harder ▶'}
              </button>
            </footer>
          )}

          {showDebug && <DebugDrawer c={c} mock={getMock()} onCalibrate={() => setShowCal(true)} />}

          {c.recovered && (
            <div class="overlay" role="dialog" aria-label="Recover ride">
              <div class="panel">
                <h2>Ride interrupted</h2>
                <p>
                  A ride from {new Date(c.recovered.startedAt).toLocaleString()} with{' '}
                  {c.recovered.samples.length} samples was not finished.
                </p>
                <div class="row">
                  <button onClick={() => c.exportRide(c.recovered!)}>Export .fit</button>
                  <button onClick={() => setConfirmDiscard(true)}>Discard</button>
                  <button class="primary" onClick={() => c.resumeRecovered()}>
                    Resume ride
                  </button>
                </div>
              </div>
            </div>
          )}

          {c.recovered && confirmDiscard && (
            <ConfirmDialog
              title="Discard this ride?"
              message="It is deleted from this device and cannot be brought back. To keep a copy, cancel and export the .fit file first."
              confirmLabel="Discard ride"
              danger
              onConfirm={() => {
                setConfirmDiscard(false);
                void c.discardRecovered();
              }}
              onCancel={() => setConfirmDiscard(false)}
            />
          )}

          {c.ftpResult && <ResultCard c={c} />}

          {c.thresholdOffer !== undefined && !c.ftpResult && (
            <div class="overlay" role="dialog" aria-label="Threshold power suggestion">
              <div class="panel">
                <h2>A threshold power?</h2>
                <p>
                  Your best 20 minutes in this ride suggest a threshold power of{' '}
                  <strong>{c.thresholdOffer} W</strong>. It is a rough estimate (95 % of the best 20
                  minute power). The two races measure it properly.
                </p>
                <div class="row">
                  <button onClick={() => c.dismissThresholdOffer()}>Not now</button>
                  <button class="primary" onClick={() => c.acceptThresholdOffer()}>
                    Set as my threshold power
                  </button>
                </div>
              </div>
            </div>
          )}

          {c.celebration && !rideOn && !c.ftpResult && <Celebration c={c} library={routeLibrary} />}

          {c.postRide && !c.celebration && !c.ftpResult && c.thresholdOffer === undefined && (
            <PostRideDialog
              c={c}
              ride={c.postRide}
              onClose={() => c.closePostRide()}
              onCalibrate={() => {
                c.closePostRide();
                setPicker('race');
              }}
            />
          )}

          {showProfile && (
            <PowerProfileDialog
              c={c}
              onClose={() => setShowProfile(false)}
              onRaces={() => {
                setShowProfile(false);
                setPicker('race');
              }}
            />
          )}

          {c.workoutComplete && !c.ftpResult && (
            <div class="overlay" role="dialog" aria-label="Workout complete">
              <div class="panel">
                <h2>Workout complete</h2>
                <p>
                  {c.workout?.resolved.name},{' '}
                  {c.workout ? clock(totalSeconds(c.workout.steps)) : ''} planned. Recording
                  continues in simulation with your last gear and gradient.
                </p>
                <div class="row">
                  <button onClick={() => void c.stop()}>Stop ride</button>
                  <button class="primary" onClick={() => c.dismissWorkoutComplete()}>
                    Keep riding
                  </button>
                </div>
              </div>
            </div>
          )}

          {picker === 'race' && (
            <RacePanel
              controller={c}
              mock={import.meta.env.DEV && mock}
              library={routeLibrary}
              onClose={() => setPicker(undefined)}
              onLoad={load}
              onSelected={() => {
                // the warm-up is ridden from the saddle, like the ride itself; still inside the click
                enterFullscreen(true);
                prepare();
              }}
            />
          )}

          {picker === 'route' && (
            <RoutePanel
              controller={c}
              library={routeLibrary}
              view={toMap ? 'map' : undefined}
              onClose={() => setPicker(undefined)}
              onLoad={load}
              onSelected={prepare}
            />
          )}

          {picker === 'workout' && (
            <WorkoutPanel
              controller={c}
              library={library}
              openId={pickId}
              openValues={pickValues}
              onLoad={load}
              onClose={() => {
                setPickId(undefined);
                setPickValues(undefined);
                setPicker(undefined);
              }}
              onSelected={() => {
                setPickId(undefined);
                setPickValues(undefined);
                prepare();
              }}
            />
          )}

          {before && (
            <BeforeRide
              content={(choice) => beforeContent(before.ride, choice)!}
              ride={rideChoice(before.ride)}
              onBack={() => {
                setBefore(undefined);
                before.back?.();
              }}
              onContinue={(preset, bike, zone) => {
                setBefore(undefined);
                afterKeys(before.ride, () => {
                  before.go();
                  if (preset) c.useGearPreset(preset);
                  if (bike && bike !== 'normal') c.useBike(bike);
                  if (zone !== undefined) {
                    c.updateSettings({ ...c.settings, rideZone: zone });
                    c.useZone(zone);
                  }
                });
              }}
            />
          )}

          {linkNotice?.kind === 'error' && (
            <LinkDialog notice={linkNotice} onClose={() => links.dismiss()} />
          )}

          {showCoach && <CoachFolderPanel sync={sync} onClose={() => setShowCoach(false)} />}

          {sync.pending.length > 0 && (
            <InboxDialog
              items={sync.pending}
              onAdd={() => void sync.addPending()}
              onLater={() => sync.later()}
            />
          )}

          {sync.message && !showCoach && (
            <div class="snack" role="status" onClick={() => sync.clearMessage()}>
              {sync.message}
            </div>
          )}

          {showHistory && <HistoryPanel controller={c} onClose={() => setShowHistory(false)} />}

          {showSettings && (
            <SettingsPanel
              settings={c.settings}
              lockGearing={active}
              trainer={
                c.status.trainer === 'connected' && c.trainerName !== undefined && c.trainer
                  ? {
                      name: c.trainerName,
                      profile: c.trainerProfile,
                      range: c.trainer.inclinationRange,
                    }
                  : undefined
              }
              onDeleteTrainer={() => c.deleteTrainerProfile()}
              onTrainerTest={() => {
                setShowSettings(false);
                openTest();
              }}
              onSetup={() => {
                setShowSettings(false);
                setShowOnboarding(true);
              }}
              onSave={(s) => {
                if (s.trainerMass !== c.settings.trainerMass) c.setTrainerMass(s.trainerMass);
                c.updateSettings(s);
                setShowSettings(false);
              }}
              onClose={() => setShowSettings(false)}
              onFields={() => {
                setShowSettings(false);
                setShowFields(true);
              }}
              onZones={() => {
                setShowSettings(false);
                setShowZones(true);
              }}
              onCalibrate={() => {
                setShowSettings(false);
                setShowCal(true);
              }}
              debugShown={showDebug}
              onToggleDebug={() => {
                setShowSettings(false);
                setShowDebug((v) => !v);
              }}
            />
          )}

          {showFields && (
            <FieldsDialog
              settings={c.settings}
              fit={fit}
              needsCp={!c.profile.threshold}
              onProfile={() => {
                setShowFields(false);
                setShowProfile(true);
              }}
              onChange={(s) => c.updateSettings(s)}
              onClose={() => setShowFields(false)}
            />
          )}

          {showZones && (
            <ZonesDialog
              settings={c.settings}
              ftp={c.profile.threshold}
              readOnly={active}
              onProfile={() => {
                setShowZones(false);
                setShowProfile(true);
              }}
              onSave={(s) => {
                c.updateSettings(s);
                setShowZones(false);
              }}
              onClose={() => setShowZones(false)}
            />
          )}

          {showOnboarding && (
            <Onboarding
              settings={c.settings}
              chosen={wasOnboarded()}
              onImport={() => setShowBackup(true)}
              onSave={(s) => {
                // asked before saving, which counts as set up
                if (!wasOnboarded()) setShowKeys(true);
                c.updateSettings(s);
                markOnboarded();
                setShowOnboarding(false);
              }}
              onSkip={(gearing) => {
                // asked before saving, which counts as set up
                if (!wasOnboarded()) setShowKeys(true);
                c.updateSettings({ ...c.settings, gearing });
                markOnboarded();
                setShowOnboarding(false);
              }}
            />
          )}

          {showBackup && (
            <BackupDialog controller={c} riding={active} onClose={() => setShowBackup(false)} />
          )}

          {showAccount && accounts && uploader && (
            <AccountDialog
              accounts={accounts}
              uploader={uploader}
              routes={routeLibrary}
              then={afterSignIn}
              onClose={() => {
                setShowAccount(false);
                setAfterSignIn(undefined);
              }}
            />
          )}

          {showAbout && <AboutDialog onClose={() => setShowAbout(false)} />}

          {(showKeys || keysThen) && (
            <KeysInfo
              physical={physical}
              onClose={() => {
                setShowKeys(false);
                if (!keysThen) return;
                keep({ keys: true });
                setKeysThen(undefined);
                // still inside the click, which full screen needs
                keysThen();
              }}
            />
          )}

          {snack && (
            <div class="snack" role="status" onClick={() => setSnack(undefined)}>
              {snack}
            </div>
          )}

          {showCal && <CalibrationPanel controller={c} onClose={() => setShowCal(false)} />}

          {showTest && (
            <TrainerTestPanel
              controller={c}
              onClose={() => {
                c.closeTrainerTest();
                setShowTest(false);
              }}
            />
          )}
        </main>
      </UploadContext.Provider>
    </AccountsContext.Provider>
  );
}

/**
 * The battery, for the power reminder (FR-32.2). It is read when the dialog opens, and neither
 * stored nor sent. Not every browser has it.
 */
function useBattery() {
  const battery = useRef<{ charging: boolean } | undefined>(undefined);
  useEffect(() => {
    const nav = navigator as { getBattery?: () => Promise<{ charging: boolean }> };
    void nav
      .getBattery?.()
      .then((b) => (battery.current = b))
      .catch(() => undefined);
  }, []);
  return battery;
}

/** The route's time at the chosen effort (FR-15.11) */
function RouteEstimate({ c, route }: { c: Controller; route: Route }) {
  const p = timeParams(c.settings, c.profile.threshold, loadEffort(), c.difficulty);
  const e = p && makeEstimator(p)(routeFacts(route));
  const parts = [
    route.wind && windLabel(route.wind),
    p && e && `${formatTime(e.seconds)} at ${p.power} W`,
  ].filter(Boolean);
  return parts.length ? <span>{parts.join(' · ')}</span> : null;
}

function DeviceButton(props: {
  label: string;
  status: ConnectionStatus;
  name?: string;
  onClick: () => void;
}) {
  return (
    <button
      class="device"
      title={`${props.name && props.status !== 'disconnected' ? `${props.name}: ` : ''}${STATUS_LABEL[props.status]}`}
      onClick={props.onClick}
    >
      <span class={`dot ${props.status}`} />
      {props.status === 'disconnected' ? `Connect ${props.label}` : props.label}
      {(props.status === 'connecting' || props.status === 'reconnecting') && (
        <small>{STATUS_LABEL[props.status]}</small>
      )}
    </button>
  );
}

/** The fake trainer's rider, for trying the app without hardware */
function MockControls({ mock }: { mock: MockTrainer }) {
  const saw = mock.sawtooth;
  const slider = (
    label: string,
    value: number,
    max: number,
    unit: string,
    set: (v: number) => void,
    disabled = false,
  ) => (
    <label>
      {label}
      <input
        type="range"
        min="0"
        max={max}
        value={value}
        disabled={disabled}
        onInput={(e) => set(e.currentTarget.valueAsNumber)}
      />
      {value} {unit}
    </label>
  );
  const percent = (v = 0) => Math.round(v * 100);
  const fixed = mock.riderPower !== undefined;
  return (
    <div class="mock-controls">
      {slider('Mock cadence', mock.cadence, 130, 'rpm', (v) => (mock.cadence = v))}
      {saw &&
        slider('Cadence variability', percent(saw.cadenceAmplitude), 50, '%', (v) => {
          saw.cadenceAmplitude = v / 100;
        })}
      <label>
        <input
          type="checkbox"
          checked={fixed}
          onChange={(e) => {
            const on = e.currentTarget.checked;
            // start from the middle of the sawtooth, not from where it is now
            mock.steady = true;
            mock.riderPower = on ? Math.round(mock.power) : undefined;
            mock.steady = false;
          }}
        />
        Set the power (otherwise it follows the resistance)
      </label>
      {slider(
        'Mock power',
        Math.round(mock.riderPower ?? mock.power),
        600,
        'W',
        (v) => (mock.riderPower = v),
        !fixed,
      )}
      {saw &&
        slider('Power variability', percent(saw.amplitude), 100, '%', (v) => {
          saw.amplitude = v / 100;
        })}
      <div class="row">
        <button onClick={() => mock.dropConnection()}>Drop trainer</button>
      </div>
    </div>
  );
}

function DebugDrawer(props: { c: Controller; mock?: MockTrainer; onCalibrate: () => void }) {
  const { c, mock } = props;
  const live = c.state.snapshot();
  const [copied, setCopied] = useState<string>();
  const real = c.state.realSpeed();
  const readings = [
    `real speed ${num(real === undefined ? undefined : real * 3.6, 1)} km/h · k ${c.state.k.toFixed(3)} · ${c.settings.gearing} gears · headwind ${num(c.headwind, 1)} m/s`,
    `raw: power ${num(live.power)} W · cadence ${num(live.cadence)} rpm`,
    `last command: ${c.lastSim ? JSON.stringify(c.lastSim) : dash}`,
  ].join('\n');
  const sections = [
    { title: 'Test results', text: c.testLog.join('\n') || dash },
    { title: 'Commands', text: c.commandLog.slice(-8).join('\n') || dash },
    {
      title: 'Session log (also saved to the coach folder)',
      text: c.sessionLog.slice(-30).join('\n') || dash,
      cls: 'session-log',
    },
    { title: 'Reconnects', text: c.reconnectLog.slice(-8).join('\n') || dash },
  ];
  const copy = async () => {
    const parts = [readings, ...sections.map((x) => `${x.title}\n${x.text}`)];
    if (mock) {
      const saw = mock.sawtooth;
      parts.splice(
        1,
        0,
        `mock: cadence ${mock.cadence} rpm ±${Math.round((saw?.cadenceAmplitude ?? 0) * 100)} % · power ${mock.riderPower === undefined ? 'from the resistance' : `${mock.riderPower} W`} ±${Math.round((saw?.amplitude ?? 0) * 100)} %`,
      );
    }
    try {
      await navigator.clipboard.writeText(parts.join('\n\n'));
      setCopied('Copied');
    } catch {
      setCopied('Could not copy');
    }
    setTimeout(() => setCopied(undefined), 2000);
  };
  return (
    <aside class="debug">
      <div class="debug-head">
        <h3>Debug (D to hide)</h3>
        <button onClick={() => void copy()}>{copied ?? 'Copy'}</button>
      </div>
      <div class="debug-body">
        <div class="debug-log">
          <pre>{readings}</pre>
          {c.settings.gearing !== 'physical' && (
            <div class="row start">
              <button onClick={props.onCalibrate}>Calibration ride…</button>
            </div>
          )}
          {sections.map((x) => (
            <section key={x.title}>
              <h4>{x.title}</h4>
              <pre class={x.cls}>{x.text}</pre>
            </section>
          ))}
        </div>
        {mock && <MockControls mock={mock} />}
      </div>
    </aside>
  );
}
