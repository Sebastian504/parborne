/** The pages a tab shows while, and after, the data of this browser is deleted (FR-36.5) */

export function Wiping({ blocked, error }: { blocked?: boolean; error?: string }) {
  return (
    <main>
      <div class="panel confirm-panel handed-over">
        <p role="status">
          {error
            ? `The data could not be deleted: ${error}`
            : blocked
              ? 'Close the other tabs and windows of Parborne. The data is deleted as soon as they are closed.'
              : 'Deleting your data…'}
        </p>
        {error && (
          <button class="primary" onClick={() => location.reload()}>
            Open Parborne
          </button>
        )}
      </div>
    </main>
  );
}

export function Wiped() {
  return (
    <main>
      <div class="panel confirm-panel handed-over">
        <p role="status">
          The data of this browser was deleted in another tab. You can close this one.
        </p>
        <button class="primary" onClick={() => location.replace(location.pathname)}>
          Open Parborne
        </button>
      </div>
    </main>
  );
}
