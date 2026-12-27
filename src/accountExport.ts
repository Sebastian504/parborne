/**
 * The account export (FR-36.3): everything the server holds about one rider, as one file. Its
 * fields are described in docs/data-format.md.
 */
import { DATA_FORMAT_URL } from './dataFormat';

export const EXPORT_FORMAT = 'parborne-account';
export const EXPORT_VERSION = 1;

/** What the database function `my_account_data` returns: what the server's sign-in part holds */
export interface SignInData {
  account: { id: string; email: string; signedUp: string; lastSignIn: string | null };
  passkeys: unknown[];
  sessions: unknown[];
  log: unknown[];
}

export interface ExportParts {
  signIn: SignInData;
  profile: { display_name: string; created_at: string } | null;
  /** Rows of the table, every column as it is */
  uploads: Record<string, unknown>[];
  deletedUploads: string[];
}

export const exportFilename = (at: number): string =>
  `parborne-account-${new Date(at).toISOString().slice(0, 10)}.json`;

/** The other way round than the server packs a race's recording: base64 of gzipped JSON */
async function unpacked(packed: string): Promise<unknown> {
  const bytes = Uint8Array.from(atob(packed), (c) => c.charCodeAt(0));
  const gunzip = new DecompressionStream('gzip');
  const writer = gunzip.writable.getWriter();
  // the read below tells of a failure: here it would be told twice
  void writer
    .write(bytes)
    .then(() => writer.close())
    .catch(() => undefined);
  try {
    return await new Response(gunzip.readable).json();
  } catch {
    throw new Error('A recording on the server could not be read.');
  }
}

export async function buildExport(parts: ExportParts, now = Date.now()) {
  const { signIn, profile, uploads, deletedUploads } = parts;
  return {
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    made: new Date(now).toISOString(),
    describedAt: DATA_FORMAT_URL,
    account: {
      ...signIn.account,
      displayName: profile?.display_name ?? null,
      nameSince: profile?.created_at ?? null,
    },
    passkeys: signIn.passkeys,
    signIns: { sessions: signIn.sessions, log: signIn.log },
    uploads: await Promise.all(
      uploads.map(async (row) => ({
        ...row,
        recording: typeof row.recording === 'string' ? await unpacked(row.recording) : null,
      })),
    ),
    deletedUploads,
  };
}

export type AccountExport = Awaited<ReturnType<typeof buildExport>>;
