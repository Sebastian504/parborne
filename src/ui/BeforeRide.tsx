import { useEffect, useRef, useState } from 'preact/hooks';
import { cadenceAt, gearingByBike, reminders, WARN_RPM, type Outlook } from '../beforeRide';
import { BIKE_CHOICES, BIKES, type BikeId } from '../bikes';
import { gearTable, type GearPreset } from '../gearing';
import { gearName } from '../omafiets';
import { formatDuration } from '../routeFacts';
import type { Settings } from '../types';
import { backdrop } from './backdrop';
import { InfoTip } from './InfoTip';

/** What the dialog holds; undefined when it has nothing to say (FR-32.1) */
export function beforeRide(o: Outlook, settings: Settings, charging: boolean | undefined) {
  const gearing = gearingByBike(o, settings);
  const list = settings.reminders ? reminders(o.seconds, charging) : [];
  if (!o.choose && !gearing.normal?.advice && !list.length) return undefined;
  return { name: o.name, seconds: o.seconds, choose: !!o.choose, gearing, list };
}

export type BeforeRideContent = NonNullable<ReturnType<typeof beforeRide>>;

export function BeforeRide(props: {
  content: BeforeRideContent;
  onBack: () => void;
  /** `preset`: the easier gearing chosen for this ride; `bike`: the chosen one (FR-34.2) */
  onContinue: (preset?: GearPreset, bike?: BikeId) => void;
}) {
  const { name, seconds, choose, gearing, list } = props.content;
  const [preset, setPreset] = useState<GearPreset>();
  // the normal bike every time
  const [bike, setBike] = useState<BikeId>('normal');
  const go = useRef<HTMLButtonElement>(null);
  useEffect(() => go.current?.focus(), []);

  const { speed, advice, one } = gearing[bike] ?? {};
  let warning;
  if (one?.cadence !== undefined) {
    warning = (
      <p role="status">Steepest 500 m: about {Math.round(one.cadence)} rpm in this gear.</p>
    );
  } else if (advice?.gearing === 'physical') {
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
        {choose && (
          <fieldset class="before-bikes">
            <legend>Bike</legend>
            {BIKE_CHOICES.map((id) => {
              const b = BIKES[id];
              return (
                <div key={id}>
                  <label class="check">
                    <input
                      type="radio"
                      name="bike"
                      value={id}
                      checked={bike === id}
                      onChange={() => setBike(id)}
                    />
                    {b.name}
                  </label>
                  <InfoTip label={`About the ${b.name} bike`}>
                    {b.text}
                    <br />
                    {b.massKg} kg · CdA {b.cda} · crr {b.crr}
                  </InfoTip>
                </div>
              );
            })}
          </fieldset>
        )}
        {one?.keep && (
          <p role="status">
            Omafiets: take {one.keep.above ? 'a gear' : 'about'} {gearName(one.keep)} and don’t
            shift.
          </p>
        )}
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
          <button
            class="primary"
            ref={go}
            // the omafiets has one gear: an easier table is nothing to it
            onClick={() => props.onContinue(bike === 'omafiets' ? undefined : preset, bike)}
          >
            Continue
          </button>
        </div>
      </div>
    </div>
  );
}
