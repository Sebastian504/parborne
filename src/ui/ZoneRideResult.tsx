/** How well the zone of a zone ride was held (FR-39.7) */
import { raceOnly } from '../race';
import type { Ride } from '../types';
import { sharesText, zoneShares } from '../zoneRide';

export function ZoneRideResult({ ride }: { ride: Ride }) {
  const t = ride.zoneRide;
  // over the route, without the cool-down
  const shares = t && zoneShares(raceOnly(ride).samples, t);
  return shares ? <p class="race-result zone-result">{sharesText(shares, t.zone)}</p> : null;
}
