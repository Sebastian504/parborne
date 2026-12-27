/** The threshold power over time, and every change of it (FR-35.6) */
import type { LogEntry } from '../progress';
import { MONTHS } from '../powerProfile';

const CAUSE = {
  measured: 'Measured',
  raised: 'Raised',
  declined: 'Declined',
  entered: 'Entered',
} as const;

const day = (iso: string) => {
  const d = new Date(iso);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};

export function ThresholdHistory(props: { log: readonly LogEntry[]; peak?: number }) {
  const { log, peak } = props;
  if (!log.length) return null;
  const first = Date.parse(log[0]!.at);
  const end = Math.max(Date.now(), Date.parse(log[log.length - 1]!.at));
  const span = Math.max(end - first, 86_400_000);
  const all = [...log.map((e) => e.watts), ...(peak === undefined ? [] : [peak])];
  const low = Math.min(...all) - 5;
  const high = Math.max(...all) + 5;
  const x = (at: string) => ((Date.parse(at) - first) / span) * 100;
  const y = (watts: number) => (1 - (watts - low) / (high - low)) * 100;
  // a step line: each value holds until the next one
  const path =
    `M${x(log[0]!.at)},${y(log[0]!.watts)}` +
    log
      .slice(1)
      .map((e) => `H${x(e.at)}V${y(e.watts)}`)
      .join('') +
    'H100';
  return (
    <section class="pp-history">
      <h3>History</h3>
      <div
        class="ph-plot"
        role="img"
        aria-label={`Threshold power since ${day(log[0]!.at)}${peak === undefined ? '' : `, peak ${peak} W`}`}
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {peak !== undefined && <path class="peak" d={`M0,${y(peak)}H100`} />}
          <path d={path} />
        </svg>
        {peak !== undefined && (
          <span class="ph-peak" style={{ top: `${y(peak)}%` }}>
            Peak {peak} W
          </span>
        )}
      </div>
      <ul class="ph-list">
        {[...log].reverse().map((e, i) => (
          <li key={`${e.at}-${i}`}>
            <span>{day(e.at)}</span>
            <strong>{e.watts} W</strong>
            <span>W′ {e.wprime} kJ</span>
            <span>
              {CAUSE[e.cause]}
              {e.ride && ` · ${e.ride}`}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
