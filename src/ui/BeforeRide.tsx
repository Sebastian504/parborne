import { useEffect, useRef, useState } from 'preact/hooks';
import {
  cadenceAt,
  climbingSpeed,
  gearingAdvice,
  reminders,
  WARN_RPM,
  type Outlook,
} from '../beforeRide';
import { gearTable, type GearPreset } from '../gearing';
import { bodyOf } from '../physics';
import { formatDuration } from '../routeFacts';
import type { Settings } from '../types';
import { backdrop } from './backdrop';

/** What the dialog holds; undefined when it has nothing to say (FR-32.1) */
export function beforeRide(o: Outlook, settings: Settings, charging: boolean | undefined) {
  const speed =
    o.route && o.power !== undefined
      ? climbingSpeed(o.route, o.difficulty ?? 100, o.power, bodyOf(settings))
      : undefined;
  const advice =
    speed === undefined ? undefined : gearingAdvice(speed, settings.gearing, settings.gearPreset);
  const list = settings.reminders ? reminders(o.seconds, charging) : [];
  if (!advice && !list.length) return undefined;
  return { name: o.name, seconds: o.seconds, speed, advice, list };
}

export type BeforeRideContent = NonNullable<ReturnType<typeof beforeRide>>;

export function BeforeRide(props: {
  content: BeforeRideContent;
  onBack: () => void;
  /** `preset`: the easier gearing chosen for this ride */
  onContinue: (preset?: GearPreset) => void;
}) {
  const { name, seconds, speed, advice, list } = props.content;
  const [preset, setPreset] = useState<GearPreset>();
  const go = useRef<HTMLButtonElement>(null);
  useEffect(() => go.current?.focus(), []);

  let warning;
  if (advice?.gearing === 'physical') {
    warning = (
      <p>
        You need {advice.chainring}×{advice.cog} or easier for {WARN_RPM} rpm on the steepest 500 m.
        Bail-out gears help.
      </p>
    );
  } else if (advice) {
    const rpm = preset ? cadenceAt(speed!, gearTable(preset)[0]!) : advice.cadence;
    warning = (
      <>
        <p role="status">
          Steepest 500 m: about {Math.round(rpm)} rpm in your lowest gear
          {preset && ' with the easier gearing, for this ride only'}.
          {(preset ? rpm < WARN_RPM : advice.bailOut) && ' Bail-out gears help.'}
        </p>
        {advice.easier && !preset && (
          <button
            onClick={() => {
              setPreset(advice.easier);
              go.current?.focus();
            }}
          >
            Easier gearing
          </button>
        )}
      </>
    );
  }

  return (
    <div class="overlay" {...backdrop(props.onBack)}>
      <div class="panel before-ride" role="dialog" aria-modal="true" aria-labelledby="before-title">
        <h2 id="before-title">Before you ride</h2>
        <p class="hint">
          {name}
          {seconds !== undefined && ` · about ${formatDuration(seconds)}`}
        </p>
        {warning && (
          <section class="before-gearing">
            <h3>
              <span aria-hidden="true">⚠ </span>Gearing
            </h3>
            {warning}
          </section>
        )}
        {list.length > 0 && (
          <section>
            <h3>Have ready</h3>
            <dl class="before-list">
              {list.map((r) => (
                <div key={r.id}>
                  <dt>{r.label}</dt>
                  <dd>{r.text}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}
        <div class="row">
          <button onClick={props.onBack}>Back</button>
          <button class="primary" ref={go} onClick={() => props.onContinue(preset)}>
            Continue
          </button>
        </div>
      </div>
    </div>
  );
}
