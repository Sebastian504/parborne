import { useContext, useEffect, useState } from 'preact/hooks';
import type { Controller } from '../controller';
import { savedWithoutPosition, totals } from '../fit';
import { buildRideCard, cardFigures, cardFilename, cardKind } from '../rideImage';
import { renderCardPng } from '../rideImageRaster';
import { downloadBlob } from '../download';
import {
  copyToClipboard,
  downloadAndOpenStrava,
  STRAVA_UPLOAD_URL,
  stravaDescription,
  stravaSteps,
} from '../stravaHandoff';
import type { Ride } from '../types';
import { highestHeld, isMaxHr } from '../zones';
import { CalibrationResult } from './RaceActivity';
import { InfoTip } from './InfoTip';
import { RaceResult } from './RaceTimes';
import { RideUpload, UploadContext } from './RideUpload';
import { ScoreResult } from './Board';
import { ZoneBars } from './ZoneBars';
import { ZoneRideResult } from './ZoneRideResult';
import { clock, rideTitle } from './format';
import { backdrop } from './backdrop';
import { raceOnly } from '../race';

/** After Stop, and from the history: the .fit file and, for a route or workout ride, the card (FR-18.8) */
export function PostRideDialog(props: {
  c: Controller;
  ride: Ride;
  onClose: () => void;
  /** Only from the history: asks to delete this ride (FR-27.5) */
  onDelete?: () => void;
  /** Opens the calibration races, from a race without a threshold power */
  onCalibrate?: () => void;
}) {
  const { c, ride } = props;
  const [png, setPng] = useState<{ blob: Blob; url: string } | undefined>();
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showText, setShowText] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const ftp = c.profile.threshold;
  const rise = c.rise?.rideId === ride.id ? c.rise : undefined;
  const newSprint = c.sprint?.rideId === ride.id ? c.sprint.now : undefined;
  const filename = cardFilename(ride);
  // signed out, the home screen asks for the upload, not the result
  const signedIn = useContext(UploadContext)?.isSignedIn();
  // the threshold power only when this ride changed it: a race may measure, then raise it
  const res = ride.calibration?.result;
  const measured = res && !res.why ? res : undefined;
  const now = rise?.now ?? measured?.now;
  const newThreshold = now !== (measured?.was ?? rise?.was) ? now : undefined;
  // what the card says on its green milestones, in words
  const gains =
    (newThreshold !== undefined ? `, new threshold power ${newThreshold} W` : '') +
    (newSprint !== undefined ? `, new sprint reserve ${newSprint} kJ` : '');

  useEffect(() => {
    let url: string | undefined;
    let live = true;
    const svg = buildRideCard(ride, { ftp, newThreshold, newSprint });
    if (svg) {
      renderCardPng(svg)
        .then((blob) => {
          if (!live) return;
          url = URL.createObjectURL(blob);
          setPng({ blob, url });
        })
        .catch(() => live && setFailed(true));
    }
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [ride, ftp, newThreshold, newSprint]);

  const file = png && filename ? new File([png.blob], filename, { type: 'image/png' }) : undefined;
  const canShare = !!file && !!navigator.canShare?.({ files: [file] });
  const description = stravaDescription(ride, { ftp });
  const hasCard = !!filename && !failed;
  const name = rideTitle(ride);
  // A heart rate held above the stored maximum is offered as the new one (FR-22.4)
  const stored = c.settings.maxHr;
  const held = highestHeld(ride.samples);
  const status = c.recorder.status;
  const higher =
    stored && isMaxHr(held) && held > stored && status !== 'running' && status !== 'paused'
      ? held
      : undefined;
  // Without a card to show them, the dialog names the ride and lists its figures
  // (the duration is already in the line under the name)
  const figures = hasCard
    ? []
    : cardFigures(ride, cardKind(ride) ?? 'free', { ftp }).filter(
        (f) => f.label !== 'Time' && f.label !== 'Duration',
      );

  return (
    <div class="overlay" role="dialog" aria-label="Ride finished" {...backdrop(props.onClose)}>
      <div class="panel ride-dialog">
        {hasCard ? (
          png ? (
            <img class="ride-card" src={png.url} alt={`Ride card: ${name}${gains}`} />
          ) : (
            <p class="hint">Drawing the card…</p>
          )
        ) : (
          <>
            <h2>{name}</h2>
            <p>
              {new Date(ride.startedAt).toLocaleString()} · {clock(totals(raceOnly(ride)).timerSec)}
              {gains}
            </p>
            {failed && <p class="warn">The card could not be drawn in this browser.</p>}
            {figures.length > 0 && (
              <dl class="ride-figures">
                {figures.map((f) => (
                  <div key={f.label}>
                    <dt>{f.label}</dt>
                    <dd>{f.value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </>
        )}
        {/* above the results, so that a race on no board is not overlooked */}
        {signedIn && <RideUpload c={c} ride={ride} />}
        <CalibrationResult ride={ride} notesOnly />
        {ride.scored ? (
          <ScoreResult c={c} ride={ride} onCalibrate={props.onCalibrate} />
        ) : (
          !ride.calibration && <RaceResult c={c} ride={ride} />
        )}
        <ZoneRideResult ride={ride} />
        <div class="row start ride-actions">
          <button onClick={() => c.exportRide(ride)}>Download .fit only</button>
          {png && filename && (
            <button onClick={() => downloadBlob(filename, png.blob)}>Download PNG</button>
          )}
          {canShare && file && (
            <button
              onClick={() =>
                void navigator.share({ files: [file], title: name }).catch(() => undefined)
              }
            >
              Share
            </button>
          )}
          {description && (
            <button
              onClick={() =>
                void copyToClipboard(description).then((ok) => {
                  if (!ok) return setShowText(true);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                })
              }
            >
              {copied ? 'Copied' : 'Copy description'}
            </button>
          )}
          <button
            class="primary"
            onClick={() => setBlocked(!downloadAndOpenStrava(() => c.exportRide(ride)))}
          >
            Download .fit and open Strava
          </button>
          <InfoTip label="How to put this ride on Strava">
            {stravaSteps(hasCard, canShare).map((t, n) => (
              <span key={t} class="tip-step">
                {n + 1}. {t}
              </span>
            ))}
          </InfoTip>
        </div>
        {blocked && (
          <p class="hint">
            The browser blocked the new tab.{' '}
            <a href={STRAVA_UPLOAD_URL} target="_blank" rel="noopener noreferrer">
              {STRAVA_UPLOAD_URL}
            </a>
          </p>
        )}
        {showText && description && (
          <textarea
            readOnly
            rows={2}
            value={description}
            onFocus={(e) => e.currentTarget.select()}
          />
        )}
        {savedWithoutPosition(ride) && (
          <p class="hint">
            Ridden below 100 % difficulty or with a skip, so the file has no positions: Strava shows
            no map and matches no segments.
          </p>
        )}
        <ZoneBars ride={ride} />
        {higher && (
          <div class="row left max-hr" role="status">
            <span>
              Maximum heart rate {higher}, yours is {stored}.
            </span>
            <button onClick={() => c.updateSettings({ ...c.settings, maxHr: higher })}>
              Use {higher}
            </button>
          </div>
        )}
        <div class="row">
          {props.onDelete && (
            <button class="danger delete-ride" onClick={props.onDelete}>
              Delete ride
            </button>
          )}
          <button onClick={props.onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
