/** Your data on the server (FR-36): the uploads, the account export, and account deletion */
import { useEffect, useState } from 'preact/hooks';
import type { Accounts, Uploaded } from '../account';
import { exportFilename } from '../accountExport';
import { downloadText } from '../download';
import { nameOf } from '../raceUpload';
import type { RouteLibrary } from '../routeLibrary';
import { formatScore } from '../score';
import { TEST_ROUTE } from '../serverCheck';
import type { Uploader } from '../uploader';
import { ConfirmDialog } from './ConfirmDialog';
import { clock } from './format';

const day = (at: number) => new Date(at).toLocaleDateString();
const reason = (e: unknown) => (e instanceof Error ? e.message : String(e));
/** What the rider types to delete the account */
const WORD = 'DELETE';

const kindOf = (u: Uploaded) => {
  if (u.kind === 'ride') return 'Ride';
  if (u.route === TEST_ROUTE) return `Test effort, ${Math.round(u.seconds / 60)} min`;
  return u.kind === 'race' ? 'Race' : 'Calibration race';
};

/** The list in the Account dialog, newest first (FR-36.1) */
export function YourUploads({ uploader, routes }: { uploader: Uploader; routes: RouteLibrary }) {
  const [uploads, setUploads] = useState<Uploaded[]>();
  const [courses, setCourses] = useState(new Map<string, string>());
  const [deleting, setDeleting] = useState<Uploaded>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const load = () =>
    uploader.load().then(setUploads, (e: unknown) => {
      setError(reason(e));
    });
  useEffect(() => {
    void load();
    void routes
      .builtIns()
      .then((all) => setCourses(new Map(all.map((b) => [`builtin:${b.id}`, b.name]))));
  }, []);

  const courseOf = (u: Uploaded) =>
    u.route.startsWith('builtin:') ? (courses.get(u.route) ?? nameOf(u.route)) : undefined;
  const named = (u: Uploaded) =>
    [day(u.date), kindOf(u), courseOf(u)].filter((s) => s !== undefined).join(' · ');

  const remove = (u: Uploaded) => {
    setDeleting(undefined);
    setError(undefined);
    setBusy(true);
    void uploader
      .remove(u.rideId)
      .then(async () => {
        setUploads((all) => all?.filter((x) => x.rideId !== u.rideId));
        await load();
      })
      .catch((e: unknown) => setError(reason(e)))
      .finally(() => setBusy(false));
  };

  return (
    <>
      <h3>Your uploads</h3>
      {!uploads && !error && <p class="hint">Loading…</p>}
      {uploads?.length === 0 && <p class="hint">Nothing of yours is on the server.</p>}
      {!!uploads?.length && (
        <ul class="uploads">
          {uploads.map((u) => (
            <li key={u.rideId}>
              <span>
                <span>{named(u)}</span>
                <span class="hint">
                  {clock(u.seconds)}
                  {u.score !== undefined &&
                    u.par !== undefined &&
                    ` · ${formatScore(u.seconds, u.par)}${u.unofficial ? ', unofficial' : ''}`}
                </span>
              </span>
              <button disabled={busy} onClick={() => setDeleting(u)}>
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p class="error" role="alert">
          {error}
        </p>
      )}
      {deleting && (
        <ConfirmDialog
          title="Delete this upload?"
          message={`${named(deleting)}, ${clock(deleting.seconds)}`}
          confirmLabel="Delete"
          danger
          onConfirm={() => remove(deleting)}
          onCancel={() => setDeleting(undefined)}
        >
          <ul>
            <li>
              It is removed from the server
              {deleting.kind === 'race' && ' and from the global board'}. This cannot be undone.
            </li>
            <li>
              The server computes your threshold power from the uploads that remain, so it can fall.
              Without the efforts it needs, your later races get no score.
            </li>
            <li>The ride stays in this browser.</li>
          </ul>
        </ConfirmDialog>
      )}
    </>
  );
}

/** Download my data (FR-36.3) and Delete my account (FR-36.4) */
export function AccountData(props: {
  accounts: Accounts;
  uploader: Uploader;
  /** The account is gone, or the sign-in turned out to have ended */
  onChanged: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const run = (what: string, task: () => Promise<void>) => {
    setError(undefined);
    setBusy(true);
    void task()
      .catch((e: unknown) => {
        setError(`${what}: ${reason(e)}`);
        props.onChanged();
      })
      .finally(() => setBusy(false));
  };

  const download = () =>
    run('Your data could not be downloaded', async () => {
      const data = await props.accounts.exportData();
      downloadText(exportFilename(Date.now()), JSON.stringify(data, null, 2), 'application/json');
    });

  const remove = () => {
    setConfirming(false);
    run('The account could not be deleted', async () => {
      await props.uploader.deleteAccount();
      props.onChanged();
    });
  };

  return (
    <>
      <h3>Your data</h3>
      <p class="hint">
        The download is one file with everything the server holds about you. It holds your heart
        rate and weight, so keep it to yourself.
      </p>
      <div class="row start">
        <button type="button" disabled={busy} onClick={download}>
          Download my data
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setTyped('');
            setConfirming(true);
          }}
        >
          Delete my account
        </button>
      </div>
      {error && (
        <p class="error" role="alert">
          {error}
        </p>
      )}
      {confirming && (
        <ConfirmDialog
          title="Delete your account?"
          message="Your name, every upload, your places on the boards, and your passkeys are deleted from the server. This cannot be undone. The data in this browser stays."
          confirmLabel="Delete my account"
          danger
          disabled={typed.trim() !== WORD}
          onConfirm={remove}
          onCancel={() => setConfirming(false)}
        >
          <p class="hint">
            Your device or password manager keeps its passkeys, which are then useless. Delete them
            there.
          </p>
          <div class="row start">
            <button type="button" disabled={busy} onClick={download}>
              Download my data
            </button>
          </div>
          {error && (
            <p class="error" role="alert">
              {error}
            </p>
          )}
          <label>
            Type {WORD} to confirm
            <input
              type="text"
              autoComplete="off"
              autoCapitalize="characters"
              value={typed}
              onInput={(e) => setTyped(e.currentTarget.value)}
            />
          </label>
        </ConfirmDialog>
      )}
    </>
  );
}
