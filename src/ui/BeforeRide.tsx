import { useEffect, useRef, useState } from 'preact/hooks';
import {
  cadenceAt,
  gearingByBike,
  reminders,
  WARN_RPM,
  type Outlook,
  type ZonePlan,
} from '../beforeRide';
import { BIKE_CHOICES, BIKES, type BikeId } from '../bikes';
import {
  BIKE_CASSETTES,
  CHAINRINGS,
  gearTable,
  type BikeCassette,
  type Chainrings,
  type GearPreset,
} from '../gearing';
import { gearName } from '../omafiets';
import { formatDuration } from '../routeFacts';
import type { Settings, ZoneTarget } from '../types';
import { ZONE_RPM, zoneLabel } from '../zoneRide';
import { backdrop } from './backdrop';
import { InfoTip } from './InfoTip';

/** What the dialog holds; undefined when it has nothing to say (FR-32.1) */
export function beforeRide(o: Outlook, settings: Settings, charging: boolean | undefined) {
  // a zone ride has an aim of its own in place of the gearing warning (FR-39)
  const gearing = o.zone ? {} : gearingByBike(o, settings);
  const list = settings.reminders ? reminders(o.seconds, charging) : [];
  if (!o.choose && !gearing.normal?.advice && !list.length) return undefined;
  return { name: o.name, seconds: o.seconds, choose: !!o.choose, gearing, list, zone: o.zone };
}

export type BeforeRideContent = NonNullable<ReturnType<typeof beforeRide>>;

/** The **Ride** section of a route (FR-39.1) */
export interface RideChoice {
  /** Z1 to Z5 in watts */
  zones: ZoneTarget[];
  /** Preselected under **Zone** */
  zone: number;
  /** Physical gears: the gears of the rider's bike (FR-39.5) */
  gears?: { chainrings: Chainrings; cassette: BikeCassette };
  onGears: (chainrings: Chainrings, cassette: BikeCassette) => void;
}

export function BeforeRide(props: {
  /** What the dialog holds for the choice made in it */
  content: (choice?: { zone: number; bike: BikeId }) => BeforeRideContent;
  /** Absent where there is no zone ride */
  ride?: RideChoice;
  onBack: () => void;
  /** `preset`: the easier gearing; `bike`: the chosen one (FR-34.2); `zone`: a zone ride */
  onContinue: (preset?: GearPreset, bike?: BikeId, zone?: number) => void;
}) {
  const { ride } = props;
  const [preset, setPreset] = useState<GearPreset>();
  // the normal bike, and as fast as you can, every time
  const [bike, setBike] = useState<BikeId>('normal');
  const [zoned, setZoned] = useState(false);
  const [zone, setZone] = useState(ride?.zone ?? 2);
  const chosen = ride && zoned ? zone : undefined;
  const choice = chosen === undefined ? undefined : { zone: chosen, bike };
  const { name, seconds, choose, gearing, list, zone: plan } = props.content(choice);
  const chooseZone = (on: boolean) => {
    setZoned(on);
    // one gear cannot hold a zone
    if (on && bike === 'omafiets') setBike('normal');
  };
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
                      disabled={zoned && id === 'omafiets'}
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
        {ride && (
          <fieldset class="before-ride-kind">
            <legend>Ride</legend>
            <label class="check">
              <input type="radio" name="kind" checked={!zoned} onChange={() => chooseZone(false)} />
              Best effort
            </label>
            <div class="before-zone">
              <label class="check">
                <input type="radio" name="kind" checked={zoned} onChange={() => chooseZone(true)} />
                Zone
              </label>
              <select
                aria-label="Power zone"
                value={zone}
                onChange={(e) => {
                  setZone(Number(e.currentTarget.value));
                  chooseZone(true);
                }}
              >
                {ride.zones.map((z) => (
                  <option key={z.zone} value={z.zone}>
                    {zoneLabel(z)}
                  </option>
                ))}
              </select>
            </div>
            {plan && <ZoneSetup ride={ride} plan={plan} />}
            {zoned && <p class="hint">The omafiets has one gear, so it is not for a zone ride.</p>}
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
            onClick={() =>
              props.onContinue(bike === 'omafiets' || zoned ? undefined : preset, bike, chosen)
            }
          >
            Continue
          </button>
        </div>
      </div>
    </div>
  );
}

/** What the app has set up for the zone, and for a bike with physical gears, which it has */
function ZoneSetup({ ride, plan }: { ride: RideChoice; plan: ZonePlan }) {
  const { physical, virtual, difficulty, target } = plan;
  const { gears } = ride;
  if (!physical || !gears) {
    return virtual?.ownTable ? (
      <p role="status">Gears set up for Z{target.zone} on this route, for this ride only.</p>
    ) : null;
  }
  const low = gearName(physical.lowest);
  return (
    <>
      <div class="before-gears">
        <label>
          Chainrings
          <select
            value={gears.chainrings}
            onChange={(e) => ride.onGears(e.currentTarget.value as Chainrings, gears.cassette)}
          >
            {Object.keys(CHAINRINGS).map((id) => (
              <option key={id}>{id}</option>
            ))}
          </select>
        </label>
        <label>
          Cassette
          <select
            value={gears.cassette}
            onChange={(e) => ride.onGears(gears.chainrings, e.currentTarget.value as BikeCassette)}
          >
            {Object.keys(BIKE_CASSETTES).map((id) => (
              <option key={id}>{id}</option>
            ))}
          </select>
        </label>
      </div>
      <p role="status">
        Your lowest gear: {low}.
        {difficulty < 100 &&
          physical.enough &&
          ` Difficulty ${difficulty} % for this ride, so that you can hold Z${target.zone} at ${ZONE_RPM} rpm in ${low}.`}
        {!physical.enough &&
          ` Difficulty ${difficulty} % for this ride. Even so ${low} is too hard to hold Z${target.zone} at ${ZONE_RPM} rpm on the steepest 500 m. Bail-out gears help.`}
      </p>
    </>
  );
}
