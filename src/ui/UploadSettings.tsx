/** What goes to the server by itself (FR-30.5): a section of the settings, in effect at once */
import { useContext, useEffect, useState } from 'preact/hooks';
import { PUBLIC_NOTE, UploadContext } from './RideUpload';

export function UploadSettings() {
  const uploading = useContext(UploadContext);
  const [, setRev] = useState(0);
  const uploader = uploading?.uploader;
  useEffect(() => uploader?.subscribe(() => setRev((n) => n + 1)), [uploader]);
  // a build without a server
  if (!uploading || !uploader) return null;
  return (
    <section class="set-section">
      <header>
        <h3>Uploads</h3>
      </header>
      {uploading.isSignedIn() ? (
        <>
          <label class="check">
            <input
              type="checkbox"
              checked={uploader.autoSince() !== undefined}
              onChange={(e) => uploader.setAuto(e.currentTarget.checked)}
            />
            Upload my rides automatically
          </label>
          <p class="hint">
            From now on, in this browser. {PUBLIC_NOTE} Without it, use Upload in a ride’s result or
            in History.
          </p>
          <label class="check">
            <input
              type="checkbox"
              checked={uploader.heart()}
              onChange={(e) => uploader.setHeart(e.currentTarget.checked)}
            />
            Upload my heart rate too
          </label>
          <p class="hint">
            An upload sends the power of every second and the date, and for a race also your and
            your bike’s mass. Of a ride that is not a race the server keeps only your best efforts.
            Heart rate is health data: it is only sent with races and test efforts, and only if you
            tick the box. These two boxes take effect at once.
          </p>
        </>
      ) : (
        <>
          <p class="hint">Sign in to put your races on the global boards.</p>
          <button type="button" onClick={() => uploading.signedIn(() => undefined)}>
            Sign in…
          </button>
        </>
      )}
    </section>
  );
}
