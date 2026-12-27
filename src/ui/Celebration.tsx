/**
 * The full screen after a ride that measured or raised the threshold power (FR-35.2): a large
 * milestone, what changes, and the picture to share.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Celebration as Occasion, Controller } from '../controller';
import { downloadBlob } from '../download';
import { formatRaceTime } from '../race';
import { buildRiseCard } from '../rideImage';
import { renderCardPng } from '../rideImageRaster';
import type { RouteLibrary } from '../routeLibrary';
import { Relief } from './Relief';
import { useMedia } from './useMedia';

const COUNT_MS = 2000;
/** A short, a middle, and a long race course */
const PAR_COURSES = ['builtin:tokyo', 'builtin:albispass-from-z-rich', 'builtin:col-de-la-madone'];
const MIDDLE = PAR_COURSES[1]!;

const TITLE = {
  measured: 'Your threshold power',
  best: 'New best',
  comeback: 'Welcome back',
} as const;

const parTime = (s: number) => formatRaceTime(Math.round(s)).replace(/\.\d$/, '');

/** From `from` to `to` over two seconds, or at once without movement */
function useCount(from: number, to: number, still: boolean): number {
  const [value, setValue] = useState(still ? to : from);
  useEffect(() => {
    if (still || from === to) return setValue(to);
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const share = Math.min(1, Math.max(0, (now - start) / COUNT_MS));
      // fast at first, then settling on the number
      setValue(Math.round(from + (to - from) * (1 - (1 - share) ** 3)));
      if (share < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [from, to, still]);
  return value;
}

interface CoursePar {
  name: string;
  now: number;
  was?: number;
}

/**
 * The par times to show: three courses after a measurement; after a rise the course last raced,
 * else a middle one, with what it was.
 */
function usePars(c: Controller, library: RouteLibrary, o: Occasion): CoursePar[] {
  const [pars, setPars] = useState<CoursePar[]>([]);
  useEffect(() => {
    let live = true;
    void (async () => {
      const builtIns = await library.builtIns();
      let ids = PAR_COURSES;
      if (o.kind !== 'measured') {
        const raced = await c.boards.all().catch(() => []);
        const last = [...raced].sort((a, b) => b.date - a.date)[0];
        ids = [builtIns.some((b) => b.id === last?.route) ? last!.route : MIDDLE];
      }
      const out: CoursePar[] = [];
      for (const id of ids) {
        const found = builtIns.find((b) => b.id === id);
        const loaded = found && (await library.loadBuiltIn(found));
        if (!loaded?.ok) continue;
        const now = c.parNow(loaded.value)?.par.seconds;
        if (now === undefined) continue;
        const was =
          o.kind !== 'measured' && o.before ? c.parOn(loaded.value, o.before).seconds : undefined;
        out.push({ name: found!.name, now, was });
      }
      if (live) setPars(out);
    })();
    return () => {
      live = false;
    };
  }, [c, library, o]);
  return pars;
}

/** The picture is drawn at once, so that **Share** can hand it over straight from the click */
function useRisePicture(o: Occasion): Blob | undefined {
  const [png, setPng] = useState<Blob>();
  useEffect(() => {
    if (o.kind === 'measured') return;
    let live = true;
    const svg = buildRiseCard({ title: TITLE[o.kind], was: o.was, now: o.now, date: o.date });
    renderCardPng(svg).then(
      (blob) => live && setPng(blob),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [o]);
  return png;
}

export function Celebration(props: { c: Controller; library: RouteLibrary }) {
  const { c, library } = props;
  const o = c.celebration!;
  const still = useMedia('(prefers-reduced-motion: reduce)');
  const watts = o.kind === 'measured' ? o.watts : o.now;
  const shown = useCount(o.kind === 'measured' ? watts : o.was, watts, still);
  const pars = usePars(c, library, o);
  const png = useRisePicture(o);
  const go = useRef<HTMLButtonElement>(null);
  useEffect(() => go.current?.focus(), []);

  const title = TITLE[o.kind];
  const wkg = (watts / c.settings.riderMass).toFixed(2);
  const lines: string[] = [];
  if (o.kind === 'measured') {
    if (o.more) lines.push(`${o.more} W more than before.`);
  } else {
    lines.push(`+${o.now - o.was} W, was ${o.was} W.`);
    if (o.kind === 'comeback') {
      lines.push(o.toPeak ? `${o.toPeak} W to your best.` : 'Back to your best.');
    }
    if (o.sprint) lines.push(`Your sprint reserve grew too: W′ ${o.sprint.now} kJ.`);
    if (o.far) lines.push('Too strong for this par. Your next race ranks.');
  }
  const harder =
    o.kind !== 'measured' &&
    pars.map(
      (p) =>
        `Par is now harder: ${p.name} ${parTime(p.now)}${p.was === undefined || parTime(p.was) === parTime(p.now) ? '' : ` (was ${parTime(p.was)})`}.`,
    );

  const share = () => {
    if (!png) return;
    const name = `parborne-${new Date(o.date).toISOString().slice(0, 10)}-${watts}w.png`;
    const file = new File([png], name, { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) {
      void navigator.share({ files: [file], title }).catch(() => undefined);
    } else downloadBlob(name, png);
  };

  return (
    <div
      class="overlay celebrate"
      role="dialog"
      aria-modal="true"
      aria-labelledby="celebrate-title"
      aria-describedby="celebrate-said"
    >
      <div class="celebrate-lines" aria-hidden="true">
        <Relief gradientPct={4} />
      </div>
      <div class="celebrate-body">
        <h2 id="celebrate-title">{title}</h2>
        <p id="celebrate-said" class="sr-only">
          {watts} W, {wkg} W/kg. {lines.join(' ')}
        </p>
        <dl class="stones" aria-hidden="true">
          <div class="stone big">
            <dt>Threshold</dt>
            <dd>
              <b>{shown}</b> <span>W · {wkg} W/kg</span>
            </dd>
          </div>
        </dl>
        {lines.map((l) => (
          <p key={l} class="celebrate-line">
            {l}
          </p>
        ))}
        {o.kind === 'measured' ? (
          pars.length > 0 && (
            <table class="celebrate-pars">
              <caption>Your par</caption>
              <tbody>
                {pars.map((p) => (
                  <tr key={p.name}>
                    <th scope="row">{p.name}</th>
                    <td>{parTime(p.now)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        ) : (
          <p class="hint">Workout targets and zones follow. {harder}</p>
        )}
        <div class="row">
          {o.kind !== 'measured' && (
            <button disabled={!png} onClick={share}>
              Share
            </button>
          )}
          <button ref={go} class="primary" onClick={() => c.closeCelebration()}>
            Continue
          </button>
        </div>
      </div>
    </div>
  );
}
