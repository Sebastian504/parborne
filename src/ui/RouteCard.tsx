import { useMemo, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import type { Controller } from '../controller';
import {
  ascentRemaining,
  elevationAt,
  gradientAt,
  headwindAt,
  headwindLabel,
  type Route,
} from '../route';
import { Gap, type Marker } from './Ghost';
import { RaceBar } from './RaceBar';
import { DifficultyControl } from './GradientControl';
import { km } from './format';
import { Milestones } from './Milestones';
import { bandColor, mapGeometry, RouteMap, RouteProfile } from './RouteViews';
import { PHONE_SCREEN, useMedia } from './useMedia';
import { useSize } from './useSize';
import { WindMark } from './WindMark';

const signed = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)}`;

const WIDE_ASPECT = 2.6;
/** The climb view's last choice of map view (FR-20.4) */
const MAP_VIEW_KEY = 'trainer-app.map-view';
/** In the order the button goes through them, each with its words on the button */
const MAP_VIEWS = { whole: 'Whole route', follow: 'Follow', action: 'Action' } as const;
type MapView = keyof typeof MAP_VIEWS;
const NEXT_VIEW: Record<MapView, MapView> = { whole: 'follow', follow: 'action', action: 'whole' };

type Corner = 'tl' | 'tr' | 'bl' | 'br';
const CORNERS: Corner[] = ['tl', 'tr', 'bl', 'br'];
/** Size of a corner block of stats, as a share of the map box */
const BLOCK_W = 0.27;
const BLOCK_H = 0.38;

/** The side of the profile where it is lower, so a big number there covers nothing */
export function emptierSide(route: Route): 'left' | 'right' {
  const e = route.elevation;
  const q = Math.max(1, Math.floor(e.length / 4));
  const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
  return mean(e.slice(0, q)) <= mean(e.slice(-q)) ? 'left' : 'right';
}

/**
 * The two corners of the map box the route leaves emptiest, where the stats go (FR-11.8).
 * The route is drawn as large as fits, so a diagonal route leaves two opposite corners free.
 */
export function freeCorners(route: Route, w: number, h: number): [Corner, Corner] {
  if (w <= 0 || h <= 0) return ['tl', 'br'];
  const geo = mapGeometry(route);
  const s = Math.min(w / geo.width, h / geo.height);
  const offX = (w - geo.width * s) / 2;
  const offY = (h - geo.height * s) / 2;
  const ink: Record<Corner, number> = { tl: 0, tr: 0, bl: 0, br: 0 };
  for (const p of geo.pts) {
    const x = offX + p.x * s;
    const y = offY + p.y * s;
    const col = x < w * BLOCK_W ? 'l' : x > w * (1 - BLOCK_W) ? 'r' : undefined;
    const row = y < h * BLOCK_H ? 't' : y > h * (1 - BLOCK_H) ? 'b' : undefined;
    if (col && row) ink[`${row}${col}` as Corner]++;
  }
  let best: [Corner, Corner] = ['tl', 'br'];
  let bestInk = Infinity;
  for (let i = 0; i < 4; i++) {
    for (let j = i + 1; j < 4; j++) {
      const a = CORNERS[i] as Corner;
      const b = CORNERS[j] as Corner;
      // opposite corners read better than two on one side, so they win a tie
      const diagonal = a[0] !== b[0] && a[1] !== b[1];
      const cost = ink[a] + ink[b] + (diagonal ? 0 : 0.5);
      if (cost < bestInk) {
        bestInk = cost;
        best = [a, b];
      }
    }
  }
  return best;
}

function Stat(props: { label: string; value: string }) {
  return (
    <div class="rstat">
      <div class="glabel">{props.label}</div>
      <div class="rval">{props.value}</div>
    </div>
  );
}

function Block(props: { corner: Corner; children: ComponentChildren }) {
  return <div class={`rblock ${props.corner}`}>{props.children}</div>;
}

/** Elevation profile, map and climb numbers (FR-11.8). */
export function RouteCard({
  c,
  climb,
  onToggle,
}: {
  c: Controller;
  climb: boolean;
  onToggle: () => void;
}) {
  const r = c.route;
  const [boxRef, box] = useSize();
  const [view, setView] = useState<MapView>(() => {
    const kept = localStorage.getItem(MAP_VIEW_KEY);
    return kept === 'whole' || kept === 'action' ? kept : 'follow';
  });
  const follow = view !== 'whole';
  const tiles = c.settings.mapBackground;
  const phone = useMedia(PHONE_SCREEN);
  const still = useMedia('(prefers-reduced-motion: reduce)');
  const toggleMapView = () => {
    localStorage.setItem(MAP_VIEW_KEY, NEXT_VIEW[view]);
    setView(NEXT_VIEW[view]);
  };
  const side = useMemo(() => (r ? emptierSide(r) : 'left'), [r]);
  const corners = useMemo(() => (r ? freeCorners(r, box.w, box.h) : undefined), [r, box.w, box.h]);
  if (!r) return null;
  // The last ride stays in the recorder after Stop, so check that one is on
  const status = c.recorder.status;
  const started = !!c.recorder.ride?.route && (status === 'running' || status === 'paused');
  // through a neutral zone the marker runs, or jumps for those who want no motion (FR-33.2)
  const d = started ? Math.min(c.shownPosition(still), r.length) : 0;
  const at = started ? d : undefined;
  const ghost = c.ghostNow;
  const race = c.raceNow;
  const left = c.ghostLeft;
  const ghosts: Marker[] = ghost ? [{ kind: 'ghost', position: ghost.position }] : [];
  // drawn in this order, the next riders ahead and behind last, on top
  for (const kind of ['par', 'best'] as const) {
    const g = race?.[kind];
    if (g) ghosts.push({ kind, position: g.position });
  }
  const rivals = [
    ...[...(race?.further ?? [])].reverse().map((g) => ['ahead', g] as const),
    ['behind', race?.behind] as const,
    ['ahead', race?.ahead] as const,
  ];
  // a phone has no room for the other riders: their gaps in the bar tell of them
  for (const [kind, g] of phone ? [] : rivals) {
    if (g) ghosts.push({ kind, position: g.position, name: g.name });
  }
  // Ride view: a wide route gets the full width, with the numbers below it
  const wide = mapGeometry(r).aspect > WIDE_ASPECT;

  // after the finish there is no wind
  const wind = c.routeComplete ? undefined : r.wind;
  const headwind = wind && headwindLabel(headwindAt(r, d));

  const stats = [
    { label: 'Ridden km', value: km(d) },
    { label: 'Remaining km', value: km(r.length - d) },
    { label: 'Ascent remaining m', value: String(Math.round(ascentRemaining(r, d))) },
    { label: 'Elevation m', value: String(Math.round(elevationAt(r, d))) },
  ];

  return (
    <div class={`wcard rcard ${climb ? 'cv' : wide ? 'wide' : 'tall'}`}>
      <div class={race ? 'rtop raced' : 'rtop'}>
        <div class="wname rhead">
          <span>
            {r.name}
            <span class="hint">
              {' '}
              · {km(r.length)} km · +{Math.round(r.ascent)} m
            </span>
          </span>
          <button
            class="focus"
            onClick={onToggle}
            title="Switch between ride values and the climb view (V)"
            aria-pressed={climb}
          >
            {climb ? '⤡' : '⤢'}
            <span class="flabel">{climb ? ' Ride view' : ' Climb view'}</span>
          </button>
        </div>
        {race && <RaceBar race={race} />}
      </div>
      <div class="pwrap">
        <RouteProfile
          route={r}
          at={at}
          gaps={started ? c.recorder.ride?.route?.gaps : undefined}
          ghosts={ghosts}
        />
        <div class={`pover ${side === 'left' ? 'at-l' : 'at-r'}`}>
          <div class="grad">
            <div class="glabel">Gradient %</div>
            <div class="gval" style={{ color: bandColor(gradientAt(r, d)) }}>
              {signed(c.state.gradient * 100)}
            </div>
          </div>
          {climb && <DifficultyControl c={c} />}
          {ghost && <Gap gap={ghost.gap} />}
          {left && (
            <div class="ghost-left" role="status">
              Ghost left: {left.charAt(0).toLowerCase() + left.slice(1)}
            </div>
          )}
        </div>
      </div>
      {climb ? (
        <div class="mapbox" ref={boxRef}>
          <RouteMap
            route={r}
            at={at}
            ghosts={ghosts}
            tiles={tiles}
            follow={follow}
            action={view === 'action'}
          />
          {wind && <WindMark wind={wind} />}
          {tiles && (
            <button type="button" class="map-view" onClick={toggleMapView}>
              {MAP_VIEWS[NEXT_VIEW[view]]}
            </button>
          )}
          {/* the milestones take the right side, so the other numbers go to a corner on the left.
              In the follow view the route has no free corner; a narrow map keeps the bottom for
              the attribution. */}
          <Block
            corner={
              tiles && (follow || box.w < 620)
                ? 'tl'
                : (corners?.find((k) => k.endsWith('l')) ?? 'tl')
            }
          >
            <Stat {...(stats[0] as (typeof stats)[number])} />
            <Stat {...(stats[3] as (typeof stats)[number])} />
            {headwind && <div class="headwind">{headwind}</div>}
          </Block>
          <Milestones c={c} />
        </div>
      ) : (
        <div class="rrow">
          <RouteMap route={r} at={at} ghosts={ghosts} tiles={tiles} />
          {wind && <WindMark wind={wind} />}
          <div class="rside">
            <DifficultyControl c={c} />
            <dl class="rnums">
              {/* what is left stands on the milestones beside the map */}
              {[stats[0]!, stats[3]!].map((s) => (
                <div key={s.label}>
                  <dt>{s.label}</dt>
                  <dd>{s.value}</dd>
                </div>
              ))}
            </dl>
            {headwind && <div class="headwind">{headwind}</div>}
          </div>
          <Milestones c={c} />
        </div>
      )}
    </div>
  );
}
