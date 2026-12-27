/** The warning before a neutral zone, and the countdown through it (FR-33.2) */
import { useRef } from 'preact/hooks';
import type { Controller } from '../controller';

/** "0:42" */
const countdown = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function NeutralBar({ c }: { c: Controller }) {
  const now = c.neutralNow;
  const inZone = !!now && 'left' in now;
  // said once at the start and once at the end; the countdown itself is only text
  const was = useRef(false);
  const said = useRef('');
  if (inZone !== was.current) {
    was.current = inZone;
    said.current = inZone ? 'Neutral zone started' : 'Neutral zone ended';
  }
  return (
    <>
      <span class="sr-only" role="status">
        {said.current}
      </span>
      {now && (
        <div class="neutral-bar">
          {'left' in now
            ? `Neutral zone · ${countdown(now.left)}`
            : `Neutral zone in ${Math.ceil(now.ahead / 10) * 10} m`}
        </div>
      )}
    </>
  );
}
