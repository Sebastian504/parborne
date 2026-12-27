/** The global board of a course, for a signed-in rider (FR-30.7) */
import { createContext } from 'preact';
import { useContext, useRef, useState } from 'preact/hooks';
import type { Accounts, BoardLine } from '../account';
import { bikeName } from '../bikes';
import { formatRaceTime } from '../race';
import { formatScore } from '../score';

/** Undefined in a build without a server */
export const AccountsContext = createContext<Accounts | undefined>(undefined);

/** The months of the Current view */
const CURRENT_MONTHS = 24;

const since = (now: number): string => {
  const d = new Date(now);
  d.setMonth(d.getMonth() - CURRENT_MONTHS);
  return d.toISOString();
};

/** Closed until the rider opens it: only then is the server asked */
export function GlobalBoard({ courseId, course }: { courseId: string; course: string }) {
  const accounts = useContext(AccountsContext);
  const [all, setAll] = useState(false);
  const [lines, setLines] = useState<BoardLine[]>();
  const [error, setError] = useState<string>();
  // only the answer to the last question counts
  const asked = useRef(0);
  if (!accounts?.remembered()) return null;

  const load = (allTime: boolean) => {
    const n = ++asked.current;
    setAll(allTime);
    setLines(undefined);
    setError(undefined);
    accounts.board(courseId, course, allTime ? undefined : since(Date.now())).then(
      (got) => n === asked.current && setLines(got),
      (e: unknown) => n === asked.current && setError(e instanceof Error ? e.message : String(e)),
    );
  };

  return (
    <details class="global-board" onToggle={(e) => e.currentTarget.open && load(all)}>
      <summary>Global board</summary>
      <div class="view-switch" role="group" aria-label="Period">
        <button class="chip" aria-pressed={!all} onClick={() => load(false)}>
          Current
        </button>
        <button class="chip" aria-pressed={all} onClick={() => load(true)}>
          All time
        </button>
      </div>
      {error && <p class="error">{error}</p>}
      {!lines && !error && <p class="hint">Loading the board…</p>}
      {lines?.length === 0 && <p class="hint">No ranked race on this board yet.</p>}
      {!!lines?.length && (
        <div class="board-scroll">
          <table class="race-table board">
            <caption class="sr-only">Global board, best score first</caption>
            <thead>
              <tr>
                <th scope="col">
                  <span aria-hidden="true">#</span>
                  <span class="sr-only">Rank</span>
                </th>
                <th scope="col">Rider</th>
                <th scope="col">Score</th>
                <th scope="col">Time</th>
                <th scope="col">Bike</th>
                <th scope="col">Threshold</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr
                  key={l.place}
                  class={l.mine ? 'new' : undefined}
                  aria-current={l.mine ? 'true' : undefined}
                >
                  <td>{l.place}</td>
                  <td>
                    {l.name}
                    {l.raised && (
                      <span title="Raised threshold power in the last 30 days">
                        {' '}
                        <span aria-hidden="true">▲</span>
                        <span class="sr-only">raised threshold power in the last 30 days</span>
                      </span>
                    )}
                  </td>
                  <td>{formatScore(l.seconds, l.par)}</td>
                  <td>{formatRaceTime(l.seconds)}</td>
                  <td>{bikeName(l.bike)}</td>
                  <td>
                    {Math.round(l.cp)} W{l.wkg !== undefined && ` · ${l.wkg.toFixed(2)} W/kg`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {lines?.some((l) => l.raised) && (
        <p class="hint">▲ Raised threshold power in the last 30 days.</p>
      )}
      <p class="hint">To place on it, upload a race from its result or from History.</p>
    </details>
  );
}
