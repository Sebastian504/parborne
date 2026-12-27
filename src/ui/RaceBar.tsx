/**
 * The gaps of a scored race (FR-37.4): large to the riders next ahead and behind, small to your
 * best and to par, and your place. Where there is room, riders further ahead follow, smaller. It
 * has a row of its own, so that it covers no road.
 */
import type { RaceNow } from '../controller';
import { AHEAD_SHOWN } from '../field';
import { gapLabel, ordinal, parGapLabel } from '../race';
import { Gap } from './Ghost';
import { PHONE_SCREEN, useMedia } from './useMedia';
import { useSize } from './useSize';

/** Pixels: what the rider behind and your place take, and a rider further ahead */
const BASE = 280;
const FURTHER = 80;

/** A rider, or that there is none; empty while all are level */
function Rider({
  side,
  rider,
  further,
}: {
  side: 'ahead' | 'behind';
  rider: RaceNow['ahead'];
  further?: boolean;
}) {
  const g = rider && gapLabel(rider.gap);
  // "4 seconds behind Anna": the words of the gap are said of you
  const spoken = g && (g.side === 0 ? `level with ${rider.name}` : `${g.spoken} ${rider.name}`);
  return (
    <div class={`rival ${side}${further ? ' further' : ''}`}>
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
  const [bar, size] = useSize();
  // a phone shows the nearest only
  const phone = useMedia(PHONE_SCREEN);
  // how many columns there is room for, filled or not: they stay as riders are passed
  const more = phone
    ? 0
    : Math.max(0, Math.min(AHEAD_SHOWN - 1, Math.floor((size.w - BASE) / FURTHER)));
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
    <div
      ref={bar}
      class={`racebar${rivals ? ' rivals' : ''}`}
      style={
        rivals && more
          ? {
              gridTemplateColumns: `minmax(0, 1fr) minmax(0, auto) minmax(0, ${1 + 0.8 * more}fr)`,
            }
          : undefined
      }
    >
      {/* behind on the left and ahead on the right, as on the profile */}
      {rivals && <Rider side="behind" rider={behind} />}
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
      {rivals && (
        <div class="rahead">
          <Rider side="ahead" rider={ahead} />
          {Array.from({ length: more }, (_, i) => {
            const rider = race.further?.[i];
            return rider ? (
              <Rider key={rider.name} side="ahead" rider={rider} further />
            ) : (
              <div key={i} class="rival further" />
            );
          })}
        </div>
      )}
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
