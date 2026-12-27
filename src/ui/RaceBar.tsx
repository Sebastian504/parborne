/**
 * The gaps of a scored race (FR-37.4): large to the riders next ahead and behind, small to your
 * best and to par, and your place. It has a row of its own, so that it covers no road.
 */
import type { RaceNow } from '../controller';
import { gapLabel, ordinal, parGapLabel } from '../race';
import { Gap } from './Ghost';

/** One of the two riders, or that there is none; empty while all are level */
function Rider({ side, rider }: { side: 'ahead' | 'behind'; rider: RaceNow['ahead'] }) {
  const g = rider && gapLabel(rider.gap);
  // "4 seconds behind Anna": the words of the gap are said of you
  const spoken = g && (g.side === 0 ? `level with ${rider.name}` : `${g.spoken} ${rider.name}`);
  return (
    <div class={`rival ${side}`}>
      {rider && g ? (
        <>
          <div class="rname" aria-hidden="true">
            {side === 'ahead' ? '▲' : '▼'} {rider.name}
          </div>
          <div class={`gap${g.side < 0 ? ' ahead' : g.side > 0 ? ' behind' : ''}`}>
            <div class="gapval" aria-hidden="true">
              {g.text}
            </div>
            <span class="sr-only">{spoken}</span>
          </div>
        </>
      ) : (
        rider === null && <div class="rnone">No rider {side}</div>
      )}
    </div>
  );
}

function ParLine({ gap }: { gap: number }) {
  const g = parGapLabel(gap);
  return (
    <div class={`gap small${g.side < 0 ? ' ahead' : g.side > 0 ? ' behind' : ''}`}>
      <span class="gapval">{g.text}</span> <span class="glabel">{g.note}</span>
    </div>
  );
}

export function RaceBar({ race }: { race: RaceNow }) {
  const { field, ahead, behind, place, of, best, par } = race;
  // the two places of the riders stay, filled or not, so that nothing moves
  const rivals = field === 'ready';
  const note =
    field === 'loading'
      ? 'Loading the other riders…'
      : field === 'failed'
        ? 'The other riders could not be loaded.'
        : undefined;
  const names = [
    ahead === undefined ? '' : ahead ? `Rider ahead: ${ahead.name}.` : 'No rider ahead.',
    behind === undefined ? '' : behind ? `Rider behind: ${behind.name}.` : 'No rider behind.',
  ].join(' ');
  return (
    <div class={`racebar${rivals ? ' rivals' : ''}`}>
      {rivals && <Rider side="ahead" rider={ahead} />}
      <div class="rmid">
        {place !== undefined && (
          <div class="rplace">
            {ordinal(place)} of {of}
          </div>
        )}
        {best && (
          <div class="rsmall">
            <Gap gap={best.gap} label="Your best" />
          </div>
        )}
        {par && <ParLine gap={par.gap} />}
      </div>
      {rivals && <Rider side="behind" rider={behind} />}
      {note && (
        <div class="rnote hint" role="status">
          {note}
        </div>
      )}
      <div class="sr-only" aria-live="polite">
        {names.trim()}
      </div>
    </div>
  );
}
