import { useEffect, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import {
  BIKE_CASSETTES,
  CHAINRINGS,
  GEAR_PRESETS,
  presetRange,
  type BikeCassette,
  type Chainrings,
  type GearPreset,
  type InclinationRange,
} from '../gearing';
import type { TrainerProfile } from '../trainerProfile';
import { DEFAULT_SETTINGS, HISTORY_WINDOWS_MIN, type Gearing, type Settings } from '../types';
import { backdrop } from './backdrop';
import { ConfirmDialog } from './ConfirmDialog';
import { UploadSettings } from './UploadSettings';

type NumKey = {
  [K in keyof Settings]-?: Settings[K] extends number ? K : never;
}[keyof Settings];

interface NumField {
  key: NumKey;
  label: string;
  step: number;
  hint?: string;
}

const PHYSICAL: NumField[] = [
  { key: 'chainring', label: 'Chainring teeth', step: 1 },
  { key: 'cog', label: 'Cog teeth', step: 1 },
];
const PHYSICS: NumField[] = [{ key: 'riderMass', label: 'Rider mass (kg)', step: 0.5 }];
/** Kept in the profile of the connected trainer (FR-26.6) */
const TRAINER_MASS: NumField = {
  key: 'trainerMass',
  label: 'Weight the trainer assumes (kg)',
  step: 0.5,
  hint: 'Your trainer guesses how heavy the rider is, to set how hard a climb feels. This is that guess, not your weight (that is rider mass). The trainer test measures it.',
};
const ALL = [...PHYSICAL, ...PHYSICS, TRAINER_MASS];

/** The settings each section's reset button restores */
const SECTIONS = {
  physical: ['chainring', 'cog'],
  virtual: ['gearPreset', 'riderMass'],
  app: [
    'autoPause',
    'reminders',
    'parborneShifters',
    'ghost',
    'aheadGhost',
    'behindGhost',
    'yourGhost',
    'parGhost',
    'mapBackground',
    'historyWindowMin',
    'nextTarget',
  ],
} as const satisfies Record<string, readonly (keyof Settings)[]>;

/** e.g. `50/34 · 11-34 (1.00 – 4.55)` */
function presetLabel(p: GearPreset): string {
  const { low, high } = presetRange(p);
  const range = `${low.toFixed(2)} – ${high.toFixed(2)}`;
  return p === 'default'
    ? `53/34 · 11-38, default (${range})`
    : `${p.replace(' ', ' · ')} (${range})`;
}

function Section(props: {
  title: string;
  hint?: string;
  onReset: () => void;
  children: ComponentChildren;
}) {
  return (
    <section class="set-section">
      <header>
        <h3>{props.title}</h3>
        <button type="button" class="link" onClick={props.onReset}>
          Reset
        </button>
      </header>
      {props.hint && <p class="hint">{props.hint}</p>}
      {props.children}
    </section>
  );
}

export function SettingsPanel(props: {
  settings: Settings;
  onSave: (s: Settings) => void;
  /** Opens the first-run questions again */
  onSetup: () => void;
  /** A ride is on: the gearing and the trainer test wait until it ends */
  lockGearing?: boolean;
  /** The connected trainer; absent without one */
  trainer?: {
    name: string;
    profile?: TrainerProfile;
    range: InclinationRange;
  };
  /** Deletes the profile of the connected trainer at once */
  onDeleteTrainer: () => void;
  /** Closes the settings and opens the trainer test */
  onTrainerTest: () => void;
  onClose: () => void;
  /** Closes the settings and opens the list of ride fields */
  onFields: () => void;
  /** Closes the settings and opens the zones */
  onZones: () => void;
  /** Closes the settings and opens the calibration ride */
  onCalibrate: () => void;
  debugShown: boolean;
  /** Closes the settings and shows or hides the debug drawer */
  onToggleDebug: () => void;
}) {
  const [s, setS] = useState(props.settings);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const trainer = props.trainer;
  const profile = trainer?.profile;
  const max = profile?.maxGradient;
  const made = [profile?.manufacturer, profile?.model].filter(Boolean).join(' ');
  // the trainer may connect, or its profile be deleted, while the dialog is open
  const mass = props.settings.trainerMass;
  useEffect(() => setS((cur) => ({ ...cur, trainerMass: mass })), [mass]);
  const physical = s.gearing === 'physical';
  const unchanged = JSON.stringify(s) === JSON.stringify(props.settings);
  const valid = ALL.every(
    (n) => (physical && PHYSICAL.includes(n)) || (Number.isFinite(s[n.key]) && s[n.key] > 0),
  );

  const reset = (section: keyof typeof SECTIONS) =>
    setS((cur) => {
      const next: Record<string, unknown> = { ...cur };
      for (const k of SECTIONS[section]) next[k] = DEFAULT_SETTINGS[k];
      return next as unknown as Settings;
    });

  const number = (n: NumField) => (
    <label key={n.key}>
      {n.label}
      <input
        type="number"
        step={n.step}
        min="0"
        value={s[n.key]}
        onInput={(e) => {
          const v = e.currentTarget.valueAsNumber;
          setS((cur) => ({ ...cur, [n.key]: v }));
        }}
      />
      {n.hint && <span class="hint">{n.hint}</span>}
    </label>
  );

  return (
    <>
      <div
        class="overlay"
        role="dialog"
        aria-label="Settings"
        {...backdrop(props.onClose, () => unchanged)}
      >
        <form
          class="panel settings"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) props.onSave(s);
          }}
        >
          <h2>Settings</h2>
          <div class="set-body">
            <div class="set-col">
              <section class="set-section">
                <header>
                  <h3>Gearing</h3>
                </header>
                <label>
                  Gears
                  <select
                    value={s.gearing}
                    disabled={props.lockGearing}
                    onChange={(e) => setS({ ...s, gearing: e.currentTarget.value as Gearing })}
                  >
                    <option value="virtual">Virtual gears (the app shifts)</option>
                    <option value="physical">Physical gears (you shift the bike)</option>
                  </select>
                  <span class="hint">
                    {props.lockGearing
                      ? 'Locked during a ride. Change it after you stop.'
                      : physical
                        ? 'The app only simulates the road.'
                        : 'The bike stays in one gear and the app shifts 24 virtual gears.'}
                  </span>
                </label>
                {physical && (
                  <fieldset class="bike-gears">
                    <legend>Your bike’s gears</legend>
                    <label>
                      Chainrings
                      <select
                        value={s.bikeChainrings}
                        onChange={(e) =>
                          setS({ ...s, bikeChainrings: e.currentTarget.value as Chainrings })
                        }
                      >
                        {Object.keys(CHAINRINGS).map((id) => (
                          <option key={id}>{id}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Cassette
                      <select
                        value={s.bikeCassette}
                        onChange={(e) =>
                          setS({ ...s, bikeCassette: e.currentTarget.value as BikeCassette })
                        }
                      >
                        {Object.keys(BIKE_CASSETTES).map((id) => (
                          <option key={id}>{id}</option>
                        ))}
                      </select>
                    </label>
                    <p class="hint">For zone rides, which ease a climb to suit your lowest gear.</p>
                  </fieldset>
                )}
                <button type="button" class="link setup" onClick={props.onSetup}>
                  Guided setup…
                </button>
              </section>
              {!physical && (
                <Section
                  title="Physical bike"
                  hint="What is really on the trainer."
                  onReset={() => reset('physical')}
                >
                  {PHYSICAL.map(number)}
                </Section>
              )}
              <section class="set-section">
                <header>
                  <h3>Ride view</h3>
                </header>
                <button type="button" disabled={!unchanged} onClick={props.onFields}>
                  Ride fields…
                </button>
                <button type="button" disabled={!unchanged} onClick={props.onZones}>
                  Zones…
                </button>
                {!unchanged && <p class="hint">Save or cancel your changes first.</p>}
              </section>
              <Section title="App" onReset={() => reset('app')}>
                <label class="check">
                  <input
                    type="checkbox"
                    checked={s.autoPause}
                    onChange={(e) => setS({ ...s, autoPause: e.currentTarget.checked })}
                  />
                  Auto-pause
                </label>
                <label class="check">
                  <input
                    type="checkbox"
                    role="switch"
                    checked={s.reminders}
                    onChange={(e) => setS({ ...s, reminders: e.currentTarget.checked })}
                  />
                  Reminders before a ride
                </label>
                <p class="hint">
                  Fan, water, towel, food, and power, before a route, race, or workout. The gearing
                  warning stays.
                </p>
                <label class="check">
                  <input
                    type="checkbox"
                    role="switch"
                    checked={s.parborneShifters}
                    onChange={(e) => setS({ ...s, parborneShifters: e.currentTarget.checked })}
                  />
                  Have Parborne shifters
                </label>
                <p class="hint">
                  The handlebar buttons you build yourself, as the user guide describes. Shows{' '}
                  <strong>Connect shifter</strong>. Zwift and other shop-bought shifters do not
                  work.
                </p>
                <label class="check">
                  <input
                    type="checkbox"
                    role="switch"
                    checked={s.ghost}
                    onChange={(e) => setS({ ...s, ghost: e.currentTarget.checked })}
                  />
                  Ghost
                </label>
                <p class="hint">
                  On a route, race your fastest time. In a race, the ghosts below. The gaps go with
                  them.
                </p>
                <fieldset class="ghost-kinds" disabled={!s.ghost}>
                  <legend>Ghosts in a race</legend>
                  {(
                    [
                      ['aheadGhost', 'Rider ahead'],
                      ['behindGhost', 'Rider behind'],
                      ['yourGhost', 'Your best effort'],
                      ['parGhost', 'Par'],
                    ] as const
                  ).map(([key, label]) => (
                    <label class="check" key={key}>
                      <input
                        type="checkbox"
                        role="switch"
                        checked={s[key]}
                        onChange={(e) => setS({ ...s, [key]: e.currentTarget.checked })}
                      />
                      {label}
                    </label>
                  ))}
                </fieldset>
                <p class="hint">
                  The riders ahead and behind are others. They show when you are signed in.
                </p>
                <label class="check">
                  <input
                    type="checkbox"
                    role="switch"
                    checked={s.nextTarget}
                    onChange={(e) => setS({ ...s, nextTarget: e.currentTarget.checked })}
                  />
                  Next target on the home screen
                </label>
                <p class="hint">The effort that would raise your measured threshold power next.</p>
                <label class="check">
                  <input
                    type="checkbox"
                    role="switch"
                    checked={s.mapBackground}
                    onChange={(e) => setS({ ...s, mapBackground: e.currentTarget.checked })}
                  />
                  Map background
                </label>
                <p class="hint">
                  Loads map pictures from OpenTopoMap, for your routes and for the areas you look at
                  in the route overview and the race map. Its server sees your IP address and which
                  area you look at.
                </p>
                <label>
                  Graph window
                  <select
                    value={s.historyWindowMin}
                    onChange={(e) =>
                      setS({
                        ...s,
                        historyWindowMin: Number(
                          e.currentTarget.value,
                        ) as Settings['historyWindowMin'],
                      })
                    }
                  >
                    {HISTORY_WINDOWS_MIN.map((m) => (
                      <option key={m} value={m}>
                        {m} min
                      </option>
                    ))}
                  </select>
                </label>
              </Section>
            </div>
            <div class="set-col">
              <Section
                title="Virtual ride"
                hint="You and the road the trainer simulates. The bike is chosen before a route or a race."
                onReset={() => reset('virtual')}
              >
                {!physical && (
                  <>
                    <h4>Virtual bike</h4>
                    <label>
                      Gear table
                      <select
                        value={s.gearPreset}
                        onChange={(e) =>
                          setS({ ...s, gearPreset: e.currentTarget.value as GearPreset })
                        }
                      >
                        {GEAR_PRESETS.map((p) => (
                          <option key={p} value={p}>
                            {presetLabel(p)}
                          </option>
                        ))}
                      </select>
                    </label>
                  </>
                )}
                <h4>Physics</h4>
                {PHYSICS.map(number)}
              </Section>
              <section class="set-section">
                <header>
                  <h3>Trainer</h3>
                </header>
                {trainer ? (
                  <>
                    <p>
                      <strong>{trainer.name}</strong>
                      {made && ` · ${made}`}
                      {profile?.firmware && ` · firmware ${profile.firmware}`}
                    </p>
                    {number(TRAINER_MASS)}
                    <p class="hint">
                      Highest gradient:{' '}
                      {max
                        ? `${max.atLeast ? 'at least ' : ''}${max.pct} %, measured`
                        : `${trainer.range.maxPct} %, as the trainer reports it`}
                      <br />
                      {profile?.testedAt
                        ? `Last tested on ${new Date(profile.testedAt).toLocaleDateString()}`
                        : 'Not tested yet'}
                    </p>
                    <button
                      type="button"
                      disabled={!unchanged || props.lockGearing}
                      onClick={props.onTrainerTest}
                    >
                      Trainer test…
                    </button>
                    {!unchanged && <p class="hint">Save or cancel your changes first.</p>}
                    {props.lockGearing && <p class="hint">Test it after you stop the ride.</p>}
                    {profile && (
                      <button
                        type="button"
                        class="link setup"
                        onClick={() => setConfirmDelete(true)}
                      >
                        Delete profile
                      </button>
                    )}
                  </>
                ) : (
                  <p class="hint">Connect a trainer to see its profile and to test it.</p>
                )}
              </section>
              <UploadSettings />
              <section class="set-section">
                <header>
                  <h3>Troubleshooting</h3>
                </header>
                {/* both leave the dialog, so unsaved changes have to be settled first */}
                {!physical && (
                  <button type="button" disabled={!unchanged} onClick={props.onCalibrate}>
                    Calibration ride…
                  </button>
                )}
                <button type="button" disabled={!unchanged} onClick={props.onToggleDebug}>
                  {props.debugShown ? 'Hide debug drawer' : 'Show debug drawer'}
                </button>
                {!unchanged && <p class="hint">Save or cancel your changes first.</p>}
              </section>
            </div>
          </div>
          <div class="row set-footer">
            <button type="button" onClick={props.onClose}>
              Cancel
            </button>
            <button type="submit" class="primary" disabled={!valid}>
              Save
            </button>
          </div>
        </form>
      </div>
      {confirmDelete && (
        <ConfirmDialog
          title="Delete this trainer profile?"
          message="Its assumed weight and test result are removed from this device. The trainer starts again with the defaults."
          confirmLabel="Delete profile"
          danger
          onConfirm={() => {
            setConfirmDelete(false);
            props.onDeleteTrainer();
          }}
          onCancel={() => setConfirmDelete(false)}
        />
      )}
    </>
  );
}
