/** A ride's way onto the server, in its result (FR-30.5) */
import { createContext } from 'preact';
import { useContext, useEffect, useState } from 'preact/hooks';
import type { Controller } from '../controller';
import type { LocalRace } from '../raceUpload';
import { TEST_ROUTE } from '../serverCheck';
import type { Ride } from '../types';
import type { Uploader } from '../uploader';
import { InfoTip } from './InfoTip';

export interface Uploading {
  uploader: Uploader;
  isSignedIn: () => boolean;
  /** Runs `then` once a rider with a name is signed in, asking them to sign in first if needed */
  signedIn: (then: () => void) => void;
}

/** Undefined in a build without a server */
export const UploadContext = createContext<Uploading | undefined>(undefined);

export const PUBLIC_NOTE =
  'Others see your name, score, time, date, threshold power, and W/kg, and ▲ if you raised your threshold power lately. They can race against your best ranked race, which shows how far you were after each second, and from that your power can be estimated. You can delete an upload under Account.';

export function RideUpload({ c, ride }: { c: Controller; ride: Ride }) {
  const uploading = useContext(UploadContext);
  const [races, setRaces] = useState<LocalRace[]>([]);
  const [, setRev] = useState(0);
  const uploader = uploading?.uploader;

  useEffect(() => uploader?.subscribe(() => setRev((n) => n + 1)), [uploader]);
  useEffect(() => {
    let live = true;
    uploader?.uploadsOf(ride.id).then(
      (found) => live && setRaces(found),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [uploader, ride, c.boardRev, c.profile.profile.efforts.length]);

  if (!uploading || !uploader || !races.length) return null;

  const states = races.map((r) => uploader.status(r.id));
  const failed = states.find((s) => s?.state === 'failed');
  const result = ride.scored?.result;
  const ranks = !!result && result.par !== undefined && !result.why && !result.unofficial;
  const other = races.every((r) => r.upload.kind === 'ride');
  const calibration = races.every((r) => r.upload.kind === 'short' || r.upload.kind === 'long');
  const test = races.every((r) => r.upload.route === TEST_ROUTE);
  const what = other ? 'ride' : test ? 'test effort' : calibration ? 'calibration race' : 'race';

  const upload = () => uploading.signedIn(() => void uploader.sendRide(ride.id));
  // from this ride on: earlier ones do not go by themselves
  const always = () =>
    uploading.signedIn(() => uploader.setAuto(true, Math.min(...races.map((r) => r.upload.date))));

  if (states.every((s) => s?.state === 'sent')) {
    return (
      <p class="hint ride-upload" role="status">
        Uploaded.
      </p>
    );
  }
  if (states.some((s) => s?.state === 'sending')) {
    return (
      <p class="hint ride-upload" role="status">
        Uploading…
      </p>
    );
  }
  if (!failed && states.some((s) => s?.state === 'deleted')) {
    return (
      <div class="ride-upload" role="status">
        <span>Deleted from the server</span>
        <button onClick={upload}>Upload</button>
      </div>
    );
  }
  if (failed?.state === 'failed' || uploader.autoWanted()) {
    const since = uploader.autoSince();
    const older = since !== undefined && races.every((r) => r.upload.date < since);
    if (!older || failed) {
      return (
        <div class="ride-upload warn" role="status">
          <span>
            <strong>Not uploaded yet.</strong> {failed?.state === 'failed' && failed.why}
            {since === undefined && !failed && 'You are signed out.'}
          </span>
          <button onClick={upload}>
            {since === undefined ? 'Sign in and upload' : 'Try again'}
          </button>
        </div>
      );
    }
  }
  const offer = ranks && !uploader.autoWanted() && !uploader.quiet();
  return (
    <div class={offer ? 'ride-upload warn' : 'ride-upload'}>
      {offer && <strong>You are not on the global board until you upload.</strong>}
      <button class={offer ? undefined : 'primary'} onClick={upload}>
        Upload this {what}
      </button>
      <InfoTip label="What an upload shows to others">
        {calibration && 'Your later races need it for a score on the server. '}
        {other &&
          'It only counts toward your threshold power on the server, and goes on no board. No heart rate is sent. '}
        {PUBLIC_NOTE}
      </InfoTip>
      {!uploader.autoWanted() && (
        <label class="check">
          <input type="checkbox" checked={false} onChange={always} />
          Upload my rides automatically
        </label>
      )}
      {offer && (
        <button class="link" onClick={() => uploader.setQuiet()}>
          Don’t show again
        </button>
      )}
    </div>
  );
}
