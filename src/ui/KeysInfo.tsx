import { backdrop } from './backdrop';

const KEYS: { keys: string[]; action: string; note?: string }[] = [
  {
    keys: ['→', '←'],
    action: 'Shift harder / easier',
    note: 'or the big Harder and Easier buttons. Below gear 1 are the bail-out gears',
  },
  {
    keys: ['↑', '↓'],
    action: 'Gradient up / down',
    note: 'on a route: difficulty up / down. Or the − and + buttons',
  },
  { keys: ['Space'], action: 'Start, pause or resume', note: 'or the button in the title bar' },
  {
    keys: ['Enter', 'Enter'],
    action: 'Skip ahead',
    note: 'press twice. Workout: next step. Route: jump to the next gradient change (nothing is recorded for the gap)',
  },
  { keys: ['F'], action: 'Full screen on or off', note: 'Start switches it on by itself' },
];

/** With physical gears the rider shifts the bike: the same keys give the bail-out gears */
const BAIL_OUT_KEYS: (typeof KEYS)[number] = {
  keys: ['→', '←'],
  action: 'Leave / take a bail-out gear',
  note: 'extra easy steps below your own gear. Or the Harder and Easier buttons',
};

/** Key bindings, shown after the onboarding, before the first race, and from the ☰ menu */
export function KeysInfo({ onClose, physical }: { onClose: () => void; physical?: boolean }) {
  return (
    <div class="overlay" role="dialog" aria-label="Controls" {...backdrop(onClose)}>
      <div class="panel keys-panel">
        <h2>Controls</h2>
        <p class="hint">
          Everything is on screen as a button as well, but with the keyboard you can ride without
          taking your hands off the bars.
        </p>
        <dl class="keys">
          {(physical ? [BAIL_OUT_KEYS, ...KEYS.slice(1)] : KEYS).map((k) => (
            <div key={k.action} class="keyrow">
              <dt>
                {k.keys.map((key, i) => (
                  <kbd key={i}>{key}</kbd>
                ))}
              </dt>
              <dd>
                <strong>{k.action}</strong>
                {k.note && <span class="hint"> · {k.note}</span>}
              </dd>
            </div>
          ))}
        </dl>
        {physical && (
          <p class="hint">
            You shift on your bike. In an ERG step, <kbd>→</kbd> and <kbd>←</kbd> raise and lower
            the target power instead.
          </p>
        )}
        <p class="hint">Find this again under ☰ → Controls.</p>
        <div class="row">
          <button class="primary" autofocus onClick={onClose}>
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
