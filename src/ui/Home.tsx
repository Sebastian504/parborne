/**
 * The home screen (FR-31): the state of the hardware, what a new rider has left to set up, the
 * four kinds of ride, and a link to the routes. It makes no server request by itself.
 */
import { useEffect, useState } from 'preact/hooks';
import { stateOf } from '../ability';
import type { Accounts } from '../account';
import { hasWebBluetooth } from '../ble/support';
import type { Controller } from '../controller';
import {
  checklist,
  stepsDone,
  type GetReady,
  type GetReadyStep,
  type LocalEffort,
  type StepState,
} from '../getReady';
import { currentCalibration } from '../powerProfile';
import type { LocalRace } from '../raceUpload';
import type { RouteLibrary } from '../routeLibrary';
import { TEST_ROUTE } from '../serverCheck';
import { wasOnboarded } from '../settings';
import type { ConnectionStatus } from '../types';
import type { Uploader } from '../uploader';
import { PUBLIC_NOTE } from './RideUpload';
import { NextTargetLine } from './NextTargetLine';
import { Tiles } from './Tiles';
import { MAP_SCREEN, useMedia } from './useMedia';

interface Props {
  c: Controller;
  /** Absent in a build without a server */
  accounts?: Accounts;
  uploader?: Uploader;
  library: RouteLibrary;
  /** A picker is open over home: what it changed is read again when it closes */
  picking: boolean;
  mock: boolean;
  getReady: GetReady;
  opened: boolean;
  asked: boolean;
  onOpen: () => void;
  onAsked: (asked: boolean) => void;
  onHide: () => void;
  onSetup: () => void;
  onAccount: () => void;
  onTile: (kind: 'free' | 'workout' | 'route' | 'race', map?: boolean) => void;
  /** Open the threshold test with its 12 minute effort */
  onTest: () => void;
}

/** A state is told by its symbol and words, not by colour alone */
const STATE: Record<StepState, { symbol: string; words: string }> = {
  open: { symbol: '○', words: 'To do' },
  half: { symbol: '◐', words: 'Half done' },
  done: { symbol: '✓', words: 'Done' },
};

export function Home(props: Props) {
  const { c, accounts, uploader, getReady } = props;
  const profile = c.profile.profile;
  const now = Date.now();
  const signedIn = !!accounts?.remembered()?.name;
  const canConnect = props.mock || hasWebBluetooth();

  const [races, setRaces] = useState<LocalRace[]>();
  const wantsRaces = !!uploader && signedIn && getReady.show !== 'hidden';
  useEffect(() => {
    if (!wantsRaces || props.picking) return;
    let live = true;
    c.localRaces().then(
      (all) =>
        live && setRaces(all.filter((r) => r.upload.kind === 'short' || r.upload.kind === 'long')),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [c, wantsRaces, props.picking, c.boardRev, profile.efforts]);
  const local: LocalEffort[] | undefined = races?.map((r) => ({
    kind: r.upload.kind,
    sent: uploader?.status(r.id)?.state === 'sent',
    test: r.upload.route === TEST_ROUTE,
  }));

  const steps = checklist({
    setupDone: wasOnboarded(),
    gearing: c.settings.gearing,
    riderMass: c.settings.riderMass,
    trainerSeen: !!getReady.trainer || c.trainers.any,
    trainer: c.status.trainer,
    ability: stateOf(profile.ability, now),
    watts: c.profile.threshold,
    source: profile.ability?.source,
    calibration: currentCalibration(profile, now),
    ...(accounts && uploader
      ? { account: { signedIn, onServer: uploader.serverKinds(), local } }
      : {}),
    now,
    mock: import.meta.env.DEV && props.mock,
  });
  const done = stepsDone(steps);
  const allDone = done === steps.length;

  // once everything is done it goes, and does not come back by itself (FR-31.6)
  useEffect(() => {
    if (allDone && getReady.show !== 'hidden' && !props.asked) props.onHide();
    // asked for and not yet complete: from here on it is the box like any other
    else if (!allDone && props.asked) props.onAsked(false);
  }, [allDone, getReady.show, props.asked]);

  const visible = getReady.show !== 'hidden' && (!allDone || props.asked);
  const box = visible && (getReady.show === 'box' || props.opened);
  const trainerInBox = box && steps.some((s) => s.id === 'trainer' && s.state !== 'done');

  const [routes, setRoutes] = useState<number>();
  useEffect(() => {
    if (props.picking) return;
    let live = true;
    void props.library.builtIns().then((b) => {
      if (live) setRoutes(b.length + props.library.list().length);
    });
    return () => {
      live = false;
    };
  }, [props.library, props.picking]);
  const large = useMedia(MAP_SCREEN);
  const map = large && c.settings.mapBackground;

  const connectTrainer = (
    <button class="primary connect-big" disabled={!canConnect} onClick={() => connect('trainer')}>
      Connect trainer
    </button>
  );
  function connect(device: 'trainer' | 'strap' | 'shifter') {
    void c.connect(device);
  }

  const act: Record<string, () => void> = {
    setup: props.onSetup,
    race: () => props.onTile('race'),
    account: props.onAccount,
  };
  const failed = races
    ?.map((r) => uploader?.status(r.id))
    .find((s) => s?.state === 'failed' || s?.state === 'sending');

  const row = (s: GetReadyStep) => {
    const state = STATE[s.state];
    const head = (
      <>
        <span class="step-state" title={state.words}>
          <span aria-hidden="true">{state.symbol}</span>
          <span class="sr-only">{state.words}: </span>
        </span>
        <strong>{s.title}</strong>
      </>
    );
    const click = s.action && act[s.action];
    return (
      <li key={s.id} class={`ready-step ${s.state}`}>
        {click ? (
          <button class="step-row" onClick={click}>
            {head}
            <span class="step-note">{s.note}</span>
          </button>
        ) : (
          <div class="step-row">
            {head}
            <span class="step-note">
              {s.action === 'connect' ? connectTrainer : s.note}
              {s.action === 'upload' && (
                <>
                  <button
                    class="primary"
                    disabled={failed?.state === 'sending'}
                    onClick={() => void uploader?.sendEfforts()}
                  >
                    {failed?.state === 'sending' ? 'Uploading…' : failed ? 'Try again' : 'Upload'}
                  </button>
                  <span class="hint">{PUBLIC_NOTE}</span>
                  {failed?.state === 'failed' && (
                    <span class="error" role="alert">
                      {failed.why}
                    </span>
                  )}
                </>
              )}
            </span>
          </div>
        )}
      </li>
    );
  };

  const left = steps.length - done;
  return (
    <div class="home">
      <div class="home-body">
        {box && (
          <section class="getready" aria-label="Get ready">
            <header>
              <h2>Get ready</h2>
              <span class="hint">
                {done} of {steps.length} done
              </span>
            </header>
            <ul>{steps.map(row)}</ul>
            <button class="link" onClick={props.onHide}>
              Hide
            </button>
          </section>
        )}
        {visible && !box && (
          <div class="getready line">
            <button class="step-row" aria-expanded="false" onClick={props.onOpen}>
              {left} {left === 1 ? 'thing' : 'things'} left to set up
            </button>
            <button class="link" onClick={props.onHide}>
              Hide
            </button>
          </div>
        )}
        {!trainerInBox && (
          <div class="devices" role="group" aria-label="Devices">
            {c.status.trainer === 'disconnected' ? (
              connectTrainer
            ) : (
              <Device
                label="Trainer"
                status={c.status.trainer}
                name={c.trainer?.deviceName}
                onDisconnect={() => c.disconnect('trainer')}
              />
            )}
            {c.status.strap === 'disconnected' ? (
              <button disabled={!canConnect} onClick={() => connect('strap')}>
                <span class="dot" /> Connect heart rate <span class="hint">(optional)</span>
              </button>
            ) : (
              <Device
                label="Heart rate"
                status={c.status.strap}
                name={c.strap?.deviceName}
                onDisconnect={() => c.disconnect('strap')}
              />
            )}
            {c.showShifter &&
              (c.status.shifter === 'disconnected' ? (
                <button onClick={() => connect('shifter')}>
                  <span class="dot" /> Connect shifter
                </button>
              ) : (
                <Device
                  label="Shifter"
                  status={c.status.shifter}
                  name={c.shifter?.deviceName}
                  onDisconnect={() => c.disconnect('shifter')}
                />
              ))}
          </div>
        )}
        <NextTargetLine c={c} onTest={props.onTest} />
        <Tiles
          measured={c.profile.state === 'measured'}
          onFree={() => props.onTile('free')}
          onWorkout={() => props.onTile('workout')}
          onRoute={() => props.onTile('route')}
          onRace={() => props.onTile('race')}
        />
        {routes !== undefined && (
          <button class="link route-link" onClick={() => props.onTile('route', map)}>
            {map ? `Explore ${routes} routes on the map` : `Browse ${routes} routes`} →
          </button>
        )}
      </div>
    </div>
  );
}

/** A device that is connected, or on its way: a click disconnects it */
function Device(props: {
  label: string;
  status: ConnectionStatus;
  name?: string;
  onDisconnect: () => void;
}) {
  const connected = props.status === 'connected';
  return (
    <button title={connected ? 'Disconnect' : undefined} onClick={props.onDisconnect}>
      <span class={`dot ${props.status}`} /> {props.label}:{' '}
      {connected ? `${props.name ?? 'device'} connected` : `${props.status}…`}
    </button>
  );
}
