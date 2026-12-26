import { useEffect, useState } from 'preact/hooks';
import type { Accounts, Uploaded } from '../account';
import type { Controller } from '../controller';
import { formatRaceTime } from '../race';
import { withoutHeartRate, type LocalRace } from '../raceUpload';
import { formatScore, UNOFFICIAL_TEXT } from '../score';
import { TEST_ROUTE } from '../serverCheck';

const HEART_KEY = 'parborne-account.heart';

const resultOf = (u: Uploaded, test: boolean) =>
  test
    ? 'Uploaded'
    : u.par === undefined || u.score === undefined
      ? `Uploaded, ${formatRaceTime(u.seconds)}, no score`
      : `Uploaded, ${formatRaceTime(u.seconds)}, ${formatScore(u.seconds, u.par)}${
          u.unofficial ? ` · ${UNOFFICIAL_TEXT[u.unofficial]}` : ''
        }`;

const meanOf = (power: (number | null)[]) =>
  Math.round(power.reduce<number>((a, p) => a + (p ?? 0), 0) / power.length);

/** The races and test efforts in this browser, each to be uploaded with a click (FR-30.5) */
export function UploadList({ c, accounts }: { c: Controller; accounts: Accounts }) {
  const [races, setRaces] = useState<LocalRace[]>();
  const [uploaded, setUploaded] = useState<Map<string, Uploaded>>();
  const [heart, setHeart] = useState(() => localStorage.getItem(HEART_KEY) === '1');
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<{ id?: string; text: string }>();

  const say = (e: unknown, id?: string) =>
    setError({ id, text: e instanceof Error ? e.message : String(e) });

  const load = async () => {
    setRaces(await c.localRaces());
    setUploaded(new Map((await accounts.uploads()).map((u) => [u.rideId, u])));
  };
  useEffect(() => void load().catch((e) => say(e)), []);

  const send = async (race: LocalRace) => {
    setError(undefined);
    setBusy(race.id);
    try {
      await accounts.upload(heart ? race.upload : withoutHeartRate(race.upload));
      await load();
    } catch (e) {
      say(e, race.id);
    }
    setBusy(undefined);
  };

  return (
    <>
      <h3>Your races and tests</h3>
      <label class="check">
        <input
          type="checkbox"
          checked={heart}
          onChange={(e) => {
            const on = e.currentTarget.checked;
            localStorage.setItem(HEART_KEY, on ? '1' : '0');
            setHeart(on);
          }}
        />
        Upload my heart rate too
      </label>
      <p class="hint">
        An upload sends the power of every second, your and your bike’s mass, and the date. Heart
        rate is health data: it is only sent if you tick the box.
      </p>
      {races?.length === 0 && <p class="hint">No races or test efforts in this browser yet.</p>}
      {!!races?.length && (
        <ul class="uploads">
          {races.map((r) => {
            const done = uploaded?.get(r.id);
            return (
              <li key={r.id}>
                <span>
                  {r.name}
                  <span class="hint">
                    {new Date(r.upload.date).toLocaleDateString()},{' '}
                    {formatRaceTime(r.upload.seconds)}
                    {r.upload.route === TEST_ROUTE && `, ${meanOf(r.upload.power)} W`}
                  </span>
                  {done && (
                    <span class="hint">{resultOf(done, r.upload.route === TEST_ROUTE)}</span>
                  )}
                  {error?.id === r.id && (
                    <span class="error" role="alert">
                      {error.text}
                    </span>
                  )}
                </span>
                {!done && uploaded && (
                  <button disabled={!!busy} onClick={() => void send(r)}>
                    {busy === r.id ? 'Uploading…' : 'Upload'}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {error && !error.id && (
        <p class="error" role="alert">
          {error.text}
        </p>
      )}
    </>
  );
}
