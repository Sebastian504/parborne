/**
 * On the home screen of a rider with a measured ability: the effort that would raise it next
 * (FR-35.4), or, shortly before it declines, the effort that keeps it (FR-35.5).
 */
import { stateOf, valuesAt } from '../ability';
import type { Controller } from '../controller';
import { defendNotice, HOME_TARGET_MINUTES, nextTarget, type EffortGoal } from '../progress';
import { shortDate } from './Measurement';

/** "270 W for 12 min" */
export const goalText = (e: EffortGoal) => `${e.watts} W for ${e.minutes} min`;

export const orList = (parts: string[]) =>
  parts.length < 3
    ? parts.join(' or ')
    : `${parts.slice(0, -1).join(', ')}, or ${parts[parts.length - 1]}`;

export function NextTargetLine({ c, onTest }: { c: Controller; onTest: () => void }) {
  const profile = c.profile.profile;
  const a = profile.ability;
  const now = Date.now();
  if (!a || stateOf(a, now) !== 'measured') return null;

  const defend = defendNotice(a, now);
  if (defend) {
    return (
      <section class="target-line warn" aria-label="Defend your threshold power">
        <strong>
          Ride one hard effort before {shortDate(new Date(defend.by).toISOString())} to keep{' '}
          {defend.watts} W.
        </strong>
        <span>{orList(defend.efforts.map(goalText))}.</span>
      </section>
    );
  }
  if (!c.settings.nextTarget) return null;
  const next = nextTarget(valuesAt(a, now), profile.peak);
  const effort = next.efforts.find((e) => e.minutes === HOME_TARGET_MINUTES)!;
  return (
    <section class="target-line" aria-label="Next target">
      <strong>
        {next.best === undefined
          ? `Next: ${next.watts} W`
          : `Your best is ${next.best} W. Next step back: ${next.watts} W`}
      </strong>
      <span>
        Hold {goalText(effort)}.{' '}
        <button class="link" onClick={onTest}>
          Ride the test
        </button>
      </span>
      <button
        class="link"
        aria-label="Hide the next target"
        title="Show it again under ☰ → Settings"
        onClick={() => c.updateSettings({ ...c.settings, nextTarget: false })}
      >
        Hide
      </button>
    </section>
  );
}
